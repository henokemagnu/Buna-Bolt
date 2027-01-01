import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';

const TEMP_STORE_PATH = path.join(os.tmpdir(), `buna-bolt-overhaul-test-${process.pid}.json`);
process.env['BUNA_BOLT_STORE_PATH'] = TEMP_STORE_PATH;
test.after(() => {
  try {
    if (fs.existsSync(TEMP_STORE_PATH)) fs.unlinkSync(TEMP_STORE_PATH);
  } catch {
    // Ignore cleanup errors
  }
});

import {
  CEREMONY_AVATAR_IDS,
  isValidCeremonyAvatarId,
} from '../src/services/coffeeCeremonyAvatars.ts';
import {
  CUSTOM_AVATAR_MAX_CHARS,
  resolveInGameAvatar,
  sanitizeAvatarId,
  sanitizeAvatarOrPresetUrl,
  sanitizeAvatarPhotoUrl,
  sanitizeCustomAvatarDataUrl,
} from '../src/services/profileHelpers.ts';
import {
  clampCropPan,
  computeCoverScale,
  computeCropDrawTransform,
  getRotatedDimensions,
  MAX_UPLOAD_FILE_BYTES,
  validateAvatarImageFile,
} from '../src/services/avatarUpload.ts';
import {
  compareLeaderboardEntries,
  createServerDefaultProfile,
  createServerUserAccount,
  CredentialImmutableError,
  deleteServerAccountCompletely,
  findServerUserByPhoneNumber,
  findServerUserByTelegramId,
  getServerAvatarOverride,
  hashPasswordScrypt,
  listServerLeaderboard,
  resetServerProfileAndScore,
  saveServerProfile,
  submitServerLeaderboardRun,
  syncServerProfileBestToLeaderboard,
  toPublicServerUserRecord,
  updateServerUserAccount,
  updateServerUserAvatar,
} from './store.ts';
import {
  buildReconciledLeaderboardSnapshot,
  reconcileCloudAndLocalProfiles,
} from '../src/services/progression.ts';
import { updateLocalUserAvatarAndSession } from '../src/services/userStore.ts';

test('strict 18-value ceremony avatarId allowlist blocks external URLs, SVG/script injection, and allows safe WebP crops', () => {
  assert.equal(CEREMONY_AVATAR_IDS.length, 18);
  for (const id of CEREMONY_AVATAR_IDS) {
    assert.equal(isValidCeremonyAvatarId(id), true);
    assert.equal(sanitizeAvatarId(id), id);
    const dataUrl = sanitizeAvatarOrPresetUrl(id);
    assert.ok(dataUrl && dataUrl.startsWith('data:image/svg+xml'));
  }

  assert.equal(isValidCeremonyAvatarId('custom_upload'), false);
  assert.equal(sanitizeAvatarId('https://t.me/i/userpic/320/user.jpg'), null);
  assert.equal(sanitizeAvatarPhotoUrl('https://t.me/i/userpic/320/user.jpg'), null);
  assert.equal(sanitizeAvatarPhotoUrl('data:image/jpeg;base64,/9j/4AAQ='), null);
  assert.equal(sanitizeAvatarOrPresetUrl('data:image/png;base64,iVBORw0KGgo='), null);
  assert.equal(sanitizeAvatarOrPresetUrl('javascript:alert(1)'), null);

  const sampleWebp = `data:image/webp;base64,${'UklGRiQAAABXRUJQVlA4IBgAAAAwAQCdASoBAAEAAwA0JaQAA3AA/vuUAAA='}`;
  assert.equal(sanitizeCustomAvatarDataUrl(sampleWebp), sampleWebp);
  assert.equal(sanitizeCustomAvatarDataUrl('https://t.me/i/userpic/320/user.jpg'), null);
  assert.equal(sanitizeCustomAvatarDataUrl('data:image/svg+xml,<svg/>'), null);
  assert.equal(sanitizeCustomAvatarDataUrl('javascript:alert(1)'), null);
  assert.equal(
    sanitizeCustomAvatarDataUrl(`data:image/webp;base64,${'A'.repeat(CUSTOM_AVATAR_MAX_CHARS)}`),
    null,
  );
  assert.equal(fs.existsSync('src/services/avatarUpload.ts'), true);
  assert.equal(fs.existsSync('src/components/AvatarCropModal.tsx'), true);
});

test('registered credentials are permanently locked and unregistered phones never create shadow accounts', async () => {
  const tgId = '995511001';
  const uid = `tg_${tgId}`;
  deleteServerAccountCompletely(tgId, uid);

  try {
    assert.equal(findServerUserByPhoneNumber('+251911999111'), null);
    assert.equal(findServerUserByPhoneNumber('+251911999111'), null);

    const pwHash = await hashPasswordScrypt('SecurePass99');
    createServerUserAccount({
      telegramId: tgId,
      displayName: 'Locked Runner',
      username: 'locked_runner_1',
      phoneNumber: '+251911999111',
      passwordHash: pwHash,
      avatarId: 'jebena_pour',
      photoUrl: 'https://t.me/i/userpic/320/ignored.jpg',
    });

    const otherHash = await hashPasswordScrypt('OtherPass88');
    assert.throws(
      () => updateServerUserAccount({ telegramId: tgId, displayName: 'Locked Runner', username: 'changed_name' }),
      CredentialImmutableError,
    );
    assert.throws(
      () => updateServerUserAccount({ telegramId: tgId, displayName: 'Locked Runner', phoneNumber: '+251922888222' }),
      CredentialImmutableError,
    );
    assert.throws(
      () => updateServerUserAccount({ telegramId: tgId, displayName: 'Locked Runner', passwordHash: otherHash }),
      CredentialImmutableError,
    );

    const updated = updateServerUserAccount({
      telegramId: tgId,
      displayName: 'Updated Display',
      username: 'locked_runner_1',
      phoneNumber: '+251911999111',
      avatarId: 'sini_trio',
      photoUrl: 'https://t.me/i/userpic/320/still_ignored.jpg',
    });
    assert.equal(updated.avatarId, 'sini_trio');
    assert.ok(updated.photoUrl?.startsWith('data:image/svg+xml'));
  } finally {
    deleteServerAccountCompletely(tgId, uid);
  }
});

test('cross-device sync uses monotonic revision and resetAtMs epoch without advancing stale timestamps', () => {
  const tgId = '995511002';
  const uid = `tg_${tgId}`;
  deleteServerAccountCompletely(tgId, uid);

  try {
    const t0 = Date.UTC(2026, 6, 1, 12, 0, 0);
    createServerUserAccount({
      telegramId: tgId,
      displayName: 'Sync Runner',
      username: 'sync_runner_2',
      phoneNumber: '+251911999222',
      photoUrl: null,
    });

    const base = createServerDefaultProfile(uid, 'Sync Runner');
    base.bestScore = 4200;
    base.totalSini = 250;
    base.updatedAtMs = t0 + 5000;
    const saved = saveServerProfile(uid, 'Sync Runner', base, t0 + 5000);
    const savedRev = saved.revision ?? 0;
    assert.ok(savedRev >= 1);

    const stale = createServerDefaultProfile(uid, 'Old Name');
    stale.bestScore = 100;
    stale.totalSini = 10;
    stale.updatedAtMs = t0 + 1000;
    const afterStale = saveServerProfile(uid, 'Old Name', stale, t0 + 9000);
    assert.equal(afterStale.bestScore, 4200);
    assert.equal(afterStale.revision, savedRev);
    assert.equal(afterStale.updatedAtMs, t0 + 5000);

    const resetMs = t0 + 20_000;
    const resetProfile = resetServerProfileAndScore(uid, 'Sync Runner', resetMs);
    assert.equal(resetProfile.bestScore, 0);
    assert.equal(resetProfile.resetAtMs, resetMs);

    const { merged, hasLocalLead } = reconcileCloudAndLocalProfiles(resetProfile, saved);
    assert.equal(hasLocalLead, false);
    assert.equal(merged.bestScore, 0);
    assert.equal(merged.totalSini, 0);
  } finally {
    deleteServerAccountCompletely(tgId, uid);
  }
});

test('leaderboard tie-breaking is deterministic and UI wires safe custom upload + cropper controls cleanly', () => {
  const tgA = '995511003';
  const tgB = '995511004';
  deleteServerAccountCompletely(tgA, `tg_${tgA}`);
  deleteServerAccountCompletely(tgB, `tg_${tgB}`);

  try {
    const t0 = Date.UTC(2026, 6, 2, 12, 0, 0);
    createServerUserAccount({ telegramId: tgA, displayName: 'Tie A', username: 'tie_a_1', phoneNumber: '+251911999333', avatarId: 'abol_round', photoUrl: null });
    createServerUserAccount({ telegramId: tgB, displayName: 'Tie B', username: 'tie_b_2', phoneNumber: '+251911999444', avatarId: 'baraka_round', photoUrl: null });

    submitServerLeaderboardRun(`tg_${tgB}`, 'Tie B', { distance: 1000, multiplier: 1, sini: 0, powerups: 0, rekebots: 0 }, t0 + 100);
    submitServerLeaderboardRun(`tg_${tgA}`, 'Tie A', { distance: 1000, multiplier: 1, sini: 0, powerups: 0, rekebots: 0 }, t0 + 200);

    const board = listServerLeaderboard(10, t0 + 500).filter((e) => e.userId === `tg_${tgA}` || e.userId === `tg_${tgB}`);
    assert.equal(board.length, 2);
    assert.equal(board[0].userId, `tg_${tgB}`);
    assert.equal(board[1].userId, `tg_${tgA}`);
    assert.equal(board[0].avatarId, 'baraka_round');
    assert.equal(board[1].avatarId, 'abol_round');
  } finally {
    deleteServerAccountCompletely(tgA, `tg_${tgA}`);
    deleteServerAccountCompletely(tgB, `tg_${tgB}`);
  }

  const modalsSrc = fs.readFileSync('src/components/Modals.tsx', 'utf8');
  const lbSlice = modalsSrc.slice(
    modalsSrc.indexOf('export function LeaderboardModal'),
    modalsSrc.indexOf('interface SettingsModalProps'),
  );
  assert.ok(!lbSlice.includes('t.syncSyncing'), 'LeaderboardModal must not render syncing text');
  assert.ok(!lbSlice.includes('t.loadingRankings'), 'LeaderboardModal must not render loading text');
  assert.ok(!lbSlice.includes('t.syncLive'), 'LeaderboardModal must not render Live badge');
  assert.equal(
    (lbSlice.match(/data-testid="leaderboard-retry-btn"/g) || []).length,
    2,
    'LeaderboardModal must only have one Retry button per mutually-exclusive branch (inline OR blocking error)',
  );
  assert.ok(lbSlice.includes('data-testid="leaderboard-title"'), 'LeaderboardModal title must have stable testid');
  const titleTagStart = lbSlice.indexOf('data-testid="leaderboard-title"');
  const titleTagSlice = lbSlice.slice(titleTagStart, lbSlice.indexOf('>', titleTagStart) + 1);
  assert.ok(!titleTagSlice.includes('truncate'), 'LeaderboardModal title must not truncate with ellipsis');
  assert.ok(titleTagSlice.includes('clamp('), 'LeaderboardModal title must use responsive clamp font sizing');
  assert.ok(lbSlice.includes('data-testid="leaderboard-error-code"'), 'LeaderboardModal must surface exact error code');
  assert.ok(lbSlice.includes('data-testid="leaderboard-inline-error"'), 'LeaderboardModal must show non-blocking inline error when rows exist');

  assert.equal(fs.existsSync('src/firebase.ts'), false, 'src/firebase.ts must be deleted');
  assert.equal(fs.existsSync('src/services/firestoreLeaderboard.ts'), false, 'src/services/firestoreLeaderboard.ts must be deleted');

  const serverSrc = fs.readFileSync('server.ts', 'utf8');
  assert.ok(!serverSrc.includes('firestore.googleapis.com'), 'server.ts must not call Firestore REST API');
  assert.ok(!serverSrc.includes('firebase-applet-config.json'), 'server.ts must not read firebase-applet-config.json');
  for (const route of [
    "app.post('/api/auth/signup'",
    "app.post('/api/auth/signin'",
    "app.post('/api/sync'",
    "app.get('/api/leaderboard'",
    "app.post('/api/leaderboard/submit'",
    "app.delete('/api/account'",
  ]) {
    assert.ok(serverSrc.includes(route), `server.ts must expose ${route}`);
  }

  const titleSrc = fs.readFileSync('src/components/TitleOverlay.tsx', 'utf8');
  assert.ok(!titleSrc.includes('Syncing...'), 'TitleOverlay must not render Syncing pill');

  const profileSlice = modalsSrc.slice(modalsSrc.indexOf('export function ProfileModal'));
  assert.ok(profileSlice.includes('type="file"'), 'ProfileModal must expose Upload Picture file input');
  assert.ok(profileSlice.includes('accept="image/jpeg,image/png,image/webp"'), 'ProfileModal upload input must restrict to JPG/PNG/WebP');
  assert.ok(profileSlice.includes('Upload Picture'), 'ProfileModal must label Upload Picture CTA');
  assert.ok(profileSlice.includes('profile-remove-photo-btn'), 'ProfileModal must preserve Venn-diagram remove button');
  assert.ok(profileSlice.includes('permanently locked after Sign-Up'), 'ProfileModal must show locked credentials notice');

  const onboardingSrc = fs.readFileSync('src/components/OnboardingAuthModal.tsx', 'utf8');
  assert.ok(onboardingSrc.includes('type="file"'), 'OnboardingAuthModal Sign-Up picker must expose Upload Picture file input');
  assert.ok(onboardingSrc.includes('accept="image/jpeg,image/png,image/webp"'), 'OnboardingAuthModal upload input must restrict to JPG/PNG/WebP');
  assert.ok(onboardingSrc.includes('Upload Picture'), 'OnboardingAuthModal must label Upload Picture CTA');
  assert.ok(onboardingSrc.includes('auth-profile-remove-photo-btn'), 'OnboardingAuthModal must preserve Venn-diagram remove button');
  assert.ok(onboardingSrc.includes('t.me/spursfanforever (Heni Martin)'), 'Forgot password view must point to Support');

  const cropModalSrc = fs.readFileSync('src/components/AvatarCropModal.tsx', 'utf8');
  assert.ok(cropModalSrc.includes('Rotate 90°'), 'AvatarCropModal must include Rotate 90° button');
  assert.ok(cropModalSrc.includes('Reset Crop'), 'AvatarCropModal must include Reset Crop button');
  assert.ok(cropModalSrc.includes('Apply Crop'), 'AvatarCropModal must include Apply Crop button');
  assert.ok(cropModalSrc.includes('aspect-square'), 'AvatarCropModal must enforce a locked 1:1 square stage');
});

test('leaderboard achievedAtMs tie-breaking, snapshot seeding, SSE stream, and client sync guards', () => {
  // Tie-break prefers achievedAtMs ASC over updatedAtMs, then userId ASC
  const entryLateAchievedEarlyUpdate = {
    userId: 'tg_100',
    runnerName: 'LateAchieved',
    score: 5000,
    bestScore: 5000,
    distance: 500,
    multiplier: 1,
    sini: 0,
    powerups: 0,
    rekebots: 0,
    characterId: 'abebe' as const,
    updatedAtMs: 1000,
    achievedAtMs: 2000,
  };
  const entryEarlyAchievedLateUpdate = {
    userId: 'tg_200',
    runnerName: 'EarlyAchieved',
    score: 5000,
    bestScore: 5000,
    distance: 500,
    multiplier: 1,
    sini: 0,
    powerups: 0,
    rekebots: 0,
    characterId: 'selam' as const,
    updatedAtMs: 9000,
    achievedAtMs: 1500,
  };
  assert.ok(compareLeaderboardEntries(entryEarlyAchievedLateUpdate, entryLateAchievedEarlyUpdate) < 0);

  const entrySameAchievedA = { ...entryEarlyAchievedLateUpdate, userId: 'tg_alpha' };
  const entrySameAchievedB = { ...entryEarlyAchievedLateUpdate, userId: 'tg_beta' };
  assert.ok(compareLeaderboardEntries(entrySameAchievedA, entrySameAchievedB) < 0);

  // buildReconciledLeaderboardSnapshot seeds real signed-in bestScore > 0 and never inserts fake/zero rows
  const zeroProfile = createServerDefaultProfile('tg_555', 'Zero Runner');
  zeroProfile.bestScore = 0;
  const emptySeeded = buildReconciledLeaderboardSnapshot([], zeroProfile);
  assert.equal(emptySeeded.length, 0);

  const guestProfile = createServerDefaultProfile('guest_local', 'Guest');
  guestProfile.bestScore = 9999;
  assert.equal(buildReconciledLeaderboardSnapshot([], guestProfile).length, 0);

  const zeroRunButScoreProfile = createServerDefaultProfile('tg_555', 'New Runner');
  zeroRunButScoreProfile.bestScore = 3200;
  zeroRunButScoreProfile.runsCompleted = 0;
  assert.equal(buildReconciledLeaderboardSnapshot([], zeroRunButScoreProfile).length, 0);

  const activeProfile = createServerDefaultProfile('tg_555', 'Real Runner');
  activeProfile.bestScore = 3200;
  activeProfile.bestDistance = 410;
  activeProfile.runsCompleted = 1;
  const seeded = buildReconciledLeaderboardSnapshot([], activeProfile, {
    username: 'real_runner',
    avatarId: 'jebena_pour',
  });
  assert.equal(seeded.length, 1);
  assert.equal(seeded[0].userId, 'tg_555');
  assert.equal(seeded[0].score, 3200);
  assert.equal(seeded[0].avatarId, 'jebena_pour');

  const boosted = buildReconciledLeaderboardSnapshot(seeded, activeProfile, { avatarId: 'jebena_pour' }, 4100);
  assert.equal(boosted.length, 1);
  assert.equal(boosted[0].score, 4100);

  // Server SSE route + monotonic seq contract
  const serverSrc = fs.readFileSync('server.ts', 'utf8');
  assert.ok(serverSrc.includes("app.get('/api/leaderboard/stream'"), 'server.ts must expose SSE stream route');
  assert.ok(serverSrc.includes('let leaderboardSeq'), 'server.ts must track monotonic leaderboardSeq');
  assert.ok(serverSrc.includes('seq: leaderboardSeq'), 'server.ts must include seq in syncMeta');

  // Client sync guards: diagnostic log, keepalive unload flush, 1500ms live throttle, monotonic seq guard
  const appSrc = fs.readFileSync('src/App.tsx', 'utf8');
  assert.ok(appSrc.includes('[leaderboard:diag]'), 'App.tsx must log [leaderboard:diag]');
  assert.ok(appSrc.includes('keepalive: true'), 'App.tsx must flush live best with keepalive: true');
  assert.ok(appSrc.includes('< 1500'), 'App.tsx must throttle live run pushes to 1500ms');
  assert.ok(appSrc.includes('leaderboardSeqRef'), 'App.tsx must guard out-of-order responses with leaderboardSeqRef');
  assert.ok(appSrc.includes('/api/leaderboard/stream'), 'App.tsx must subscribe to /api/leaderboard/stream');

  // Regression guard: activeSession must be declared before leaderboardEntries lazy initializer (prevents TDZ crash)
  const activeSessionDeclIdx = appSrc.indexOf('const [activeSession, setActiveSession]');
  const leaderboardInitIdx = appSrc.indexOf('buildReconciledLeaderboardSnapshot(loadCachedLeaderboard(), profile, activeSession)');
  assert.ok(activeSessionDeclIdx !== -1 && leaderboardInitIdx !== -1, 'Both activeSession and leaderboardEntries init must exist');
  assert.ok(activeSessionDeclIdx < leaderboardInitIdx, 'activeSession must be initialized before leaderboardEntries reads it');

  // ErrorBoundary logs unminified stack + componentStack in console and exposes safe Clear Cache recovery
  const errBoundarySrc = fs.readFileSync('src/components/ErrorBoundary.tsx', 'utf8');
  assert.ok(errBoundarySrc.includes('componentDidCatch'), 'ErrorBoundary must implement componentDidCatch');
  assert.ok(errBoundarySrc.includes('componentStack'), 'ErrorBoundary must log componentStack');
  assert.ok(errBoundarySrc.includes('error-boundary-reload-btn'), 'ErrorBoundary must expose Reload button');
  assert.ok(errBoundarySrc.includes('error-boundary-clear-cache-btn'), 'ErrorBoundary must expose Clear Cache & Reload button');
  assert.ok(errBoundarySrc.includes('clearTransientClientCachesPreservingAccount'), 'ErrorBoundary must preserve registered account caches on cache reset');

  // Single-line GLOBAL LEADERBOARD header fit across all Mini App widths
  const modalsSrc = fs.readFileSync('src/components/Modals.tsx', 'utf8');
  const titleTagStart = modalsSrc.indexOf('data-testid="leaderboard-title"');
  const titleTagSlice = modalsSrc.slice(titleTagStart, modalsSrc.indexOf('>', titleTagStart) + 1);
  assert.ok(titleTagSlice.includes('whitespace-nowrap'), 'leaderboard-title must stay single-line across all widths');
  assert.ok(!titleTagSlice.includes('whitespace-normal'), 'leaderboard-title must not wrap on narrow screens');

  // Canonical server leaderboard payload aliases
  assert.ok(serverSrc.includes('tg_user_id: entry.userId'), 'server.ts must expose canonical tg_user_id alias');
  assert.ok(serverSrc.includes('achievedAt: achievedAtMs'), 'server.ts must expose canonical achievedAt alias');
  assert.ok(serverSrc.includes('updatedAt: entry.updatedAtMs'), 'server.ts must expose canonical updatedAt alias');

  // Post-spring zero-GC camera clearance clamp in world.ts
  const worldSrc = fs.readFileSync('src/game/world.ts', 'utf8');
  assert.ok(worldSrc.includes('resolveCutsceneCameraClearance('), 'world.ts must apply post-spring camera collision clearance');
  assert.ok(worldSrc.includes('clampCameraLookSlope('), 'world.ts must clamp post-spring look slope');
});

test('square cropper geometry clamps pan/zoom without empty margins across rotations and validates files', () => {
  assert.equal(validateAvatarImageFile({ name: 'photo.jpg', type: 'image/jpeg', size: 1024 }).valid, true);
  assert.equal(validateAvatarImageFile({ name: 'photo.png', type: 'image/png', size: 2048 }).valid, true);
  assert.equal(validateAvatarImageFile({ name: 'photo.webp', type: 'image/webp', size: 2048 }).valid, true);
  assert.equal(validateAvatarImageFile({ name: 'bad.svg', type: 'image/svg+xml', size: 512 }).valid, false);
  assert.equal(validateAvatarImageFile({ name: 'bad.gif', type: 'image/gif', size: 512 }).valid, false);
  assert.equal(validateAvatarImageFile({ name: 'empty.jpg', type: 'image/jpeg', size: 0 }).valid, false);
  assert.equal(validateAvatarImageFile({ name: 'huge.webp', type: 'image/webp', size: MAX_UPLOAD_FILE_BYTES + 1 }).valid, false);

  // Landscape 1600x900 photo at 0° vs 90° rotation inside a 280x280 square stage
  assert.deepEqual(getRotatedDimensions(1600, 900, 0), { width: 1600, height: 900 });
  assert.deepEqual(getRotatedDimensions(1600, 900, 90), { width: 900, height: 1600 });

  const scale0 = computeCoverScale(1600, 900, 0, 280);
  assert.ok(Math.abs(scale0 - 280 / 900) < 1e-6);
  const pan0At1x = clampCropPan({
    panX: 9999,
    panY: 9999,
    zoom: 1,
    imageWidth: 1600,
    imageHeight: 900,
    rotationDeg: 0,
    viewportSize: 280,
  });
  // Vertical is exact cover height at zoom=1 -> maxPanY=0; horizontal overflows -> maxPanX > 0
  assert.equal(pan0At1x.maxPanY, 0);
  assert.equal(pan0At1x.panY, 0);
  assert.ok(pan0At1x.maxPanX > 100);
  assert.equal(pan0At1x.panX, pan0At1x.maxPanX);

  const transform90 = computeCropDrawTransform({
    imageWidth: 1600,
    imageHeight: 900,
    viewportSize: 280,
    zoom: 2,
    panX: -5000,
    panY: 5000,
    rotationDeg: 90,
  });
  assert.equal(transform90.rotationDeg, 90);
  assert.equal(transform90.zoom, 2);
  assert.ok(transform90.centerX >= 0 && transform90.centerY >= 0);
  // Drawn half-width must always reach >= viewport/2 from clamped center
  const rotatedDims90 = getRotatedDimensions(1600, 900, 90);
  const halfW = (rotatedDims90.width * transform90.effectiveScale) / 2;
  const halfH = (rotatedDims90.height * transform90.effectiveScale) / 2;
  assert.ok(transform90.centerX - halfW <= 1e-6 && transform90.centerX + halfW >= 280 - 1e-6);
  assert.ok(transform90.centerY - halfH <= 1e-6 && transform90.centerY + halfH >= 280 - 1e-6);
});

test('server custom WebP avatar persistence, monotonic cross-device sync, reset preservation, and account deletion', () => {
  const tgId = '995511099';
  const uid = `tg_${tgId}`;
  deleteServerAccountCompletely(tgId, uid);

  const customWebp1 = `data:image/webp;base64,${'UklGRiQAAABXRUJQVlA4IBgAAAAwAQCdASoBAAEAAwA0JaQAA3AA/vuUAAA='}`;
  const customWebp2 = `data:image/webp;base64,${'UklGRkoAAABXRUJQVlA4ID4AAAAQAgCdASoCAAMAAUAmJZgCdAEO+gAA/v8AAA=='}`;

  try {
    const t0 = Date.UTC(2026, 7, 1, 10, 0, 0);
    const created = createServerUserAccount(
      {
        telegramId: tgId,
        displayName: 'Crop Runner',
        username: 'crop_runner_99',
        phoneNumber: '+251911999899',
        profileImageMode: 'custom',
        avatarId: null,
        customAvatarUrl: customWebp1,
        avatarUpdatedAt: t0,
        photoUrl: 'https://t.me/i/userpic/320/ignored.jpg',
      },
      t0,
    );
    assert.equal(created.profileImageMode, 'custom');
    assert.equal(created.avatarId, null);
    assert.equal(created.customAvatarUrl, customWebp1);
    assert.equal(created.photoUrl, customWebp1);

    // Submit score and check leaderboard renders custom WebP avatar
    submitServerLeaderboardRun(
      uid,
      'Crop Runner',
      { distance: 1250, multiplier: 2, sini: 5, powerups: 1, rekebots: 0 },
      t0 + 1000,
    );
    const board1 = listServerLeaderboard(10, t0 + 1500).filter((e) => e.userId === uid);
    assert.equal(board1.length, 1);
    assert.equal(board1[0].profileImageMode, 'custom');
    assert.equal(board1[0].customAvatarUrl, customWebp1);
    assert.equal(board1[0].avatarId, null);

    // Update to newer custom crop
    const updatedCustom = updateServerUserAccount(
      {
        telegramId: tgId,
        displayName: 'Crop Runner',
        profileImageMode: 'custom',
        avatarId: null,
        customAvatarUrl: customWebp2,
        avatarUpdatedAt: t0 + 5000,
        photoUrl: customWebp2,
      },
      t0 + 5000,
    );
    assert.equal(updatedCustom.customAvatarUrl, customWebp2);

    // Stale offline device cannot overwrite newer custom avatar with older preset
    const afterStalePreset = updateServerUserAccount(
      {
        telegramId: tgId,
        displayName: 'Crop Runner',
        profileImageMode: 'preset',
        avatarId: 'jebena_pour',
        customAvatarUrl: null,
        avatarUpdatedAt: t0 + 2000,
        photoUrl: null,
      },
      t0 + 6000,
    );
    assert.equal(afterStalePreset.profileImageMode, 'custom');
    assert.equal(afterStalePreset.customAvatarUrl, customWebp2);

    // Newer clear (Venn-diagram X) clears both customAvatarUrl and avatarId cleanly
    const cleared = updateServerUserAccount(
      {
        telegramId: tgId,
        displayName: 'Crop Runner',
        profileImageMode: 'preset',
        avatarId: null,
        customAvatarUrl: null,
        avatarUpdatedAt: t0 + 8000,
        photoUrl: null,
      },
      t0 + 8000,
    );
    assert.equal(cleared.profileImageMode, 'preset');
    assert.equal(cleared.customAvatarUrl, null);
    assert.equal(cleared.avatarId, null);
    assert.equal(cleared.photoUrl, null);

    // Re-apply custom crop, verify Reset All Progress preserves account avatar while resetting score
    updateServerUserAccount(
      {
        telegramId: tgId,
        displayName: 'Crop Runner',
        profileImageMode: 'custom',
        avatarId: null,
        customAvatarUrl: customWebp1,
        avatarUpdatedAt: t0 + 9000,
        photoUrl: customWebp1,
      },
      t0 + 9000,
    );
    const resetProfile = resetServerProfileAndScore(uid, 'Crop Runner', t0 + 10_000);
    assert.equal(resetProfile.bestScore, 0);
    const resolvedAfterReset = resolveInGameAvatar(
      updateServerUserAccount(
        { telegramId: tgId, displayName: 'Crop Runner' },
        t0 + 11_000,
      ),
    );
    assert.equal(resolvedAfterReset.profileImageMode, 'custom');
    assert.equal(resolvedAfterReset.customAvatarUrl, customWebp1);
  } finally {
    deleteServerAccountCompletely(tgId, uid);
  }
});

test('updateServerUserAvatar & updateLocalUserAvatarAndSession save cropped avatars without username or credential checks', async () => {
  const tgId = '9988776611';
  const uid = `tg_${tgId}`;
  const customWebp = 'data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=';
  const now = 1_780_000_000_000;

  try {
    // 1. Even if store.users[tgId] does not exist yet on disk (recovered verified_init_data session),
    // updateServerUserAvatar MUST succeed without throwing "Username is required and cannot be empty."
    const orphanAvatarRes = updateServerUserAvatar(
      {
        telegramId: tgId,
        profileImageMode: 'custom',
        avatarId: null,
        customAvatarUrl: customWebp,
        avatarUpdatedAt: now,
        photoUrl: customWebp,
      },
      now,
    );
    assert.equal(orphanAvatarRes.account, null);
    assert.equal(orphanAvatarRes.avatar.profileImageMode, 'custom');
    assert.equal(orphanAvatarRes.avatar.customAvatarUrl, customWebp);
    assert.equal(findServerUserByTelegramId(tgId), null); // No shadow account created!
    assert.equal(getServerAvatarOverride(uid)?.customAvatarUrl, customWebp);

    // 2. Client local avatar-only update succeeds cleanly with zero username/name/age/gender/country checks
    const memMap = new Map<string, string>();
    const memStorage = {
      getItem: (k: string) => memMap.get(k) ?? null,
      setItem: (k: string, v: string) => {
        memMap.set(k, v);
      },
      removeItem: (k: string) => {
        memMap.delete(k);
      },
    };
    const localOnly = updateLocalUserAvatarAndSession(
      {
        telegramId: tgId,
        uid,
        displayNameFallback: 'Recovered Runner',
        profileImageMode: 'custom',
        avatarId: null,
        customAvatarUrl: customWebp,
        avatarUpdatedAt: now + 100,
        photoUrl: customWebp,
      },
      memStorage,
      now + 100,
    );
    assert.equal(localOnly.account, null);
    assert.equal(localOnly.session.profileImageMode, 'custom');
    assert.equal(localOnly.session.customAvatarUrl, customWebp);

    // 3. When registered account exists, updateServerUserAvatar updates ONLY avatar fields and keeps
    // username, phoneNumber, passwordHash, and displayName strictly immutable
    const passwordHash = await hashPasswordScrypt('SecurePass!123');
    const created = createServerUserAccount(
      {
        telegramId: tgId,
        displayName: 'Immutable Runner',
        username: 'immutable_runner',
        phoneNumber: '+251911223344',
        passwordHash,
        photoUrl: null,
      },
      now + 500,
    );
    // Pre-existing avatar override carried over cleanly and cleared from avatarOverrides
    assert.equal(created.customAvatarUrl, customWebp);
    assert.equal(getServerAvatarOverride(uid), null);

    const newWebp = 'data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/BBB=';
    const saved = updateServerUserAvatar(
      {
        telegramId: tgId,
        profileImageMode: 'custom',
        avatarId: null,
        customAvatarUrl: newWebp,
        avatarUpdatedAt: now + 1000,
        photoUrl: newWebp,
      },
      now + 1000,
    );
    assert.ok(saved.account);
    assert.equal(saved.account.username, 'immutable_runner');
    assert.equal(saved.account.phoneNumber, '+251911223344');
    assert.equal(saved.account.passwordHash, passwordHash);
    assert.equal(saved.account.displayName, 'Immutable Runner');
    assert.equal(saved.account.customAvatarUrl, newWebp);
    assert.equal(saved.avatar.customAvatarUrl, newWebp);
  } finally {
    deleteServerAccountCompletely(tgId, uid);
  }
});

test('server mounts dedicated /api/profile/avatar and crop UI decouples from username validation', () => {
  const serverSource = fs.readFileSync(path.resolve('server.ts'), 'utf8');
  assert.ok(serverSource.includes("app.post('/api/profile/avatar'"));
  assert.ok(serverSource.includes("app.put('/api/profile/avatar'"));
  assert.ok(serverSource.includes('updateServerUserAvatar('));

  const modalsSource = fs.readFileSync(path.resolve('src/components/Modals.tsx'), 'utf8');
  assert.ok(modalsSource.includes('onSaveAvatar'));

  const cropModalSource = fs.readFileSync(path.resolve('src/components/AvatarCropModal.tsx'), 'utf8');
  assert.ok(cropModalSource.includes('flex-1 min-h-0 overflow-y-auto'));
  assert.ok(cropModalSource.includes('setApplyError(null)'));
});

test('new sign-ups read live Top 10 immediately while excluded until finishing their first run, and Reset re-excludes until new run', () => {
  const veteranTg = '995500111';
  const veteranUid = `tg_${veteranTg}`;
  const newbieTg = '995500222';
  const newbieUid = `tg_${newbieTg}`;
  const t0 = Date.UTC(2026, 4, 20, 12, 0, 0);

  deleteServerAccountCompletely(veteranTg, veteranUid);
  deleteServerAccountCompletely(newbieTg, newbieUid);

  try {
    // Seed an existing ranked veteran player on the Global Leaderboard
    createServerUserAccount(
      {
        telegramId: veteranTg,
        displayName: 'Veteran Runner',
        username: 'veteran_addis',
        phoneNumber: '+251911550111',
        photoUrl: null,
      },
      t0,
    );
    const vetRun = submitServerLeaderboardRun(
      veteranUid,
      'Veteran Runner',
      { runId: 'vet_run_001', distance: 2500, multiplier: 2, sini: 50, powerups: 1, rekebots: 5 },
      t0 + 500,
    );
    assert.equal(vetRun.submitted, true);
    assert.equal(vetRun.entry.score, 5065);

    // Register a brand-new player on /api/auth/signup equivalent: explicit 0-run flags, no leaderboard entry
    const newbie = createServerUserAccount(
      {
        telegramId: newbieTg,
        displayName: 'Newcomer Addis',
        username: 'newcomer_addis',
        phoneNumber: '+251911550222',
        photoUrl: null,
      },
      t0 + 1000,
    );
    assert.equal(newbie.hasCompletedRun, false);
    assert.equal(newbie.runsCount, 0);
    assert.equal(newbie.bestScore, 0);
    assert.equal(newbie.leaderboardEligible, false);

    const newbiePublic = toPublicServerUserRecord(newbie);
    assert.equal(newbiePublic.hasCompletedRun, false);
    assert.equal(newbiePublic.runsCount, 0);
    assert.equal(newbiePublic.bestScore, 0);
    assert.equal(newbiePublic.leaderboardEligible, false);

    // Forged/premature profile save or sync-best MUST NOT insert 0-run player onto leaderboard
    saveServerProfile(
      newbieUid,
      'Newcomer Addis',
      { uid: newbieUid, bestScore: 99999, runsCompleted: 0, updatedAtMs: t0 + 1500 },
      t0 + 1500,
    );
    const forcedSync = syncServerProfileBestToLeaderboard(newbieUid, 'Newcomer Addis', t0 + 1600, {
      bestScore: 99999,
      bestDistance: 4000,
      updatedAtMs: t0 + 1600,
    });
    assert.equal(forcedSync.synced, false);

    // Newcomer can immediately read live leaderboard of existing eligible players while excluded
    const initialBoard = listServerLeaderboard(10, t0 + 1700);
    assert.ok(initialBoard.some((e) => e.userId === veteranUid && e.score === 5065));
    assert.equal(initialBoard.some((e) => e.userId === newbieUid), false);

    // Completing a 0-score run increments runsCount to 1 without inserting a 0-score placeholder row
    const zeroRun = submitServerLeaderboardRun(
      newbieUid,
      'Newcomer Addis',
      { runId: 'newbie_zero_001', distance: 0, multiplier: 1, sini: 0, powerups: 0, rekebots: 0 },
      t0 + 1800,
    );
    assert.equal(zeroRun.submitted, false);
    const afterZeroUser = findServerUserByTelegramId(newbieTg);
    assert.equal(afterZeroUser?.hasCompletedRun, true);
    assert.equal(afterZeroUser?.runsCount, 1);
    assert.equal(listServerLeaderboard(10, t0 + 1900).some((e) => e.userId === newbieUid), false);

    // Completing a positive-score run enters Newcomer onto the leaderboard
    const firstScoringRun = submitServerLeaderboardRun(
      newbieUid,
      'Newcomer Addis',
      { runId: 'newbie_run_002', distance: 3000, multiplier: 2, sini: 20, powerups: 0, rekebots: 0 },
      t0 + 2500,
    );
    assert.equal(firstScoringRun.submitted, true);
    assert.equal(firstScoringRun.entry.score, 6020);

    const rankedUser = findServerUserByTelegramId(newbieTg);
    assert.equal(rankedUser?.hasCompletedRun, true);
    assert.equal(rankedUser?.runsCount, 2);
    assert.equal(rankedUser?.bestScore, 6020);
    assert.equal(rankedUser?.leaderboardEligible, true);

    const liveBoard = listServerLeaderboard(10, t0 + 2600);
    assert.equal(liveBoard[0]?.userId, newbieUid);
    assert.equal(liveBoard[1]?.userId, veteranUid);

    // Reset All Progress preserves account identity while resetting eligibility to 0 runs
    const resetMs = t0 + 10_000;
    const resetProfile = resetServerProfileAndScore(newbieUid, 'Newcomer Addis', resetMs);
    assert.equal(resetProfile.runsCompleted, 0);
    assert.equal(resetProfile.bestScore, 0);

    const afterResetUser = findServerUserByTelegramId(newbieTg);
    assert.ok(afterResetUser);
    assert.equal(afterResetUser.username, 'newcomer_addis');
    assert.equal(afterResetUser.hasCompletedRun, false);
    assert.equal(afterResetUser.runsCount, 0);
    assert.equal(afterResetUser.bestScore, 0);
    assert.equal(afterResetUser.leaderboardEligible, false);

    // Veteran remains visible on leaderboard while Reset player is excluded again
    const boardAfterReset = listServerLeaderboard(10, resetMs + 100);
    assert.ok(boardAfterReset.some((e) => e.userId === veteranUid));
    assert.equal(boardAfterReset.some((e) => e.userId === newbieUid), false);

    // Finishing a post-reset run re-ranks Newcomer cleanly
    const postResetRun = submitServerLeaderboardRun(
      newbieUid,
      'Newcomer Addis',
      { runId: 'newbie_run_post_reset', distance: 1200, multiplier: 1, sini: 0, powerups: 0, rekebots: 0 },
      resetMs + 2000,
    );
    assert.equal(postResetRun.submitted, true);
    assert.equal(listServerLeaderboard(10, resetMs + 2000).some((e) => e.userId === newbieUid && e.score === 1200), true);

    // Server & client structural guards
    const serverSrc = fs.readFileSync(path.resolve('server.ts'), 'utf8');
    assert.ok(serverSrc.includes('account.hasCompletedRun || (account.runsCount ?? 0) >= 1'));
    const appSrc = fs.readFileSync(path.resolve('src/App.tsx'), 'utf8');
    assert.ok(appSrc.includes('if ((profileRef.current?.runsCompleted ?? 0) < 1) return;'));
    assert.ok(appSrc.includes('currentUserAvatarId={activeSession?.avatarId ?? telegramUser?.avatarId ?? null}'));
    assert.ok(appSrc.includes('currentUserProfileImageMode={activeSession?.profileImageMode ?? telegramUser?.profileImageMode ?? \'preset\'}'));
    assert.ok(appSrc.includes('currentUserCustomAvatarUrl={activeSession?.customAvatarUrl ?? telegramUser?.customAvatarUrl ?? null}'));

    const modalsSrc = fs.readFileSync(path.resolve('src/components/Modals.tsx'), 'utf8');
    assert.ok(modalsSrc.includes('leaderboard-unranked-notice'));
    assert.ok(modalsSrc.includes('leaderboard-self-badge'));
    assert.ok(modalsSrc.includes('YOU'));
    assert.ok(modalsSrc.includes('border-[#38bdf8]'));
    assert.ok(modalsSrc.includes('leaderboard-pinned-self-row'));
    assert.ok(modalsSrc.includes('leaderboard-pinned-rank-number'));
    assert.ok(modalsSrc.includes('11+'));
  } finally {
    deleteServerAccountCompletely(veteranTg, veteranUid);
    deleteServerAccountCompletely(newbieTg, newbieUid);
  }
});





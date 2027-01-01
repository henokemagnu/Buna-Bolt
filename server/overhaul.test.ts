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
  sanitizeAvatarId,
  sanitizeAvatarOrPresetUrl,
  sanitizeAvatarPhotoUrl,
} from '../src/services/profileHelpers.ts';
import {
  compareLeaderboardEntries,
  createServerDefaultProfile,
  createServerUserAccount,
  CredentialImmutableError,
  deleteServerAccountCompletely,
  findServerUserByPhoneNumber,
  hashPasswordScrypt,
  listServerLeaderboard,
  resetServerProfileAndScore,
  saveServerProfile,
  submitServerLeaderboardRun,
  updateServerUserAccount,
} from './store.ts';
import {
  buildReconciledLeaderboardSnapshot,
  reconcileCloudAndLocalProfiles,
} from '../src/services/progression.ts';

test('strict 18-value ceremony avatarId allowlist blocks external URLs, uploads, and unknown IDs', () => {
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
  assert.equal(fs.existsSync('src/services/avatarUpload.ts'), false);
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

test('leaderboard tie-breaking is deterministic and UI has zero syncing badges or upload controls', () => {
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
  assert.ok(!profileSlice.includes('type="file"'), 'ProfileModal must not allow file uploads');
  assert.ok(profileSlice.includes('permanently locked after Sign-Up'), 'ProfileModal must show locked credentials notice');

  const onboardingSrc = fs.readFileSync('src/components/OnboardingAuthModal.tsx', 'utf8');
  assert.ok(!onboardingSrc.includes('type="file"'), 'OnboardingAuthModal must not allow file uploads');
  assert.ok(onboardingSrc.includes('t.me/spursfanforever (Heni Martin)'), 'Forgot password view must point to Support');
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

  const activeProfile = createServerDefaultProfile('tg_555', 'Real Runner');
  activeProfile.bestScore = 3200;
  activeProfile.bestDistance = 410;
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

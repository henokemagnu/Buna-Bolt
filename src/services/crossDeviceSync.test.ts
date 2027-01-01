import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clearAllLocalProgressAndCaches,
  compareLeaderboardEntriesClient,
  createDefaultProfile,
  evaluateHighScoreCelebration,
  getPendingProfileSync,
  getPerUserCacheKey,
  isStrictlyNewPersonalBest,
  getPerUserPendingProfileKey,
  getPerUserPendingRunsKey,
  getQueuedPendingRuns,
  hasPendingSyncForUser,
  loadCachedLeaderboard,
  loadLocalProfile,
  queuePendingProfileSync,
  queuePendingRunSubmission,
  reconcileCloudAndLocalProfiles,
  saveLocalProfile,
} from './progression';
import {
  compareLeaderboardEntries,
  createServerDefaultProfile,
  createServerUserAccount,
  deleteServerAccountCompletely,
  listServerLeaderboard,
  resetServerProfileAndScore,
  saveServerProfile,
  submitServerLeaderboardRun,
  syncServerProfileBestToLeaderboard,
} from '../../server/store';

const TEMP_STORE_PATH = path.join(os.tmpdir(), `buna-bolt-cross-device-test-${process.pid}.json`);
process.env['BUNA_BOLT_STORE_PATH'] = TEMP_STORE_PATH;
test.after(() => {
  try {
    if (fs.existsSync(TEMP_STORE_PATH)) fs.unlinkSync(TEMP_STORE_PATH);
  } catch {
    // Ignore cleanup errors
  }
});

function installMockLocalStorage(): Map<string, string> {
  const backing = new Map<string, string>();
  const mockStorage: Storage = {
    get length() {
      return backing.size;
    },
    clear() {
      backing.clear();
    },
    getItem(key: string) {
      return backing.has(key) ? backing.get(key)! : null;
    },
    key(index: number) {
      return Array.from(backing.keys())[index] ?? null;
    },
    removeItem(key: string) {
      backing.delete(key);
    },
    setItem(key: string, value: string) {
      backing.set(key, String(value));
    },
  };
  Object.defineProperty(globalThis, 'localStorage', {
    value: mockStorage,
    configurable: true,
    writable: true,
  });
  return backing;
}

test('Canonical per-user cache keys isolate Telegram accounts cleanly', () => {
  const backing = installMockLocalStorage();
  assert.equal(getPerUserCacheKey('tg_1001'), 'bunabolt_cache_1001');
  assert.equal(getPerUserCacheKey('1001'), 'bunabolt_cache_1001');
  assert.equal(getPerUserCacheKey(null), 'bunabolt_cache_guest');
  assert.equal(getPerUserPendingProfileKey('tg_1001'), 'bunabolt_pending_profile_1001');
  assert.equal(getPerUserPendingRunsKey('tg_1001'), 'bunabolt_pending_runs_1001');

  const userA = {
    ...createDefaultProfile('tg_1001', 'Abebe A'),
    bestScore: 4250,
    totalSini: 980,
    totalRekebots: 35,
  };
  saveLocalProfile(userA, 'tg_1001');

  // Switching to User B on the same device must NOT inherit User A's scores
  const loadedB = loadLocalProfile('tg_2002');
  assert.equal(loadedB.uid, 'tg_2002');
  assert.equal(loadedB.bestScore, 0);
  assert.equal(loadedB.totalSini, 0);
  assert.equal(loadedB.totalRekebots, 0);

  // User A cache remains intact under its canonical key
  const loadedA = loadLocalProfile('tg_1001');
  assert.equal(loadedA.bestScore, 4250);
  assert.equal(loadedA.totalSini, 980);
  assert.equal(backing.has('bunabolt_cache_1001'), true);
});

test('reconcileCloudAndLocalProfiles merges scores monotonically and unions unlocks across devices', () => {
  const serverProfile = {
    ...createDefaultProfile('tg_555', 'Selam Player'),
    bestScore: 3100,
    bestDistance: 850,
    runsCompleted: 4,
    totalSini: 500,
    totalRekebots: 25,
    unlockedRunners: ['abebe', 'selam'] as ('abebe' | 'selam' | 'dawit')[],
    unlockedOutfits: {
      abebe: ['default', 'outfit_2'] as ('default' | 'outfit_2' | 'outfit_3')[],
      selam: ['default'] as ('default' | 'outfit_2' | 'outfit_3')[],
      dawit: ['default'] as ('default' | 'outfit_2' | 'outfit_3')[],
    },
    upgrades: {
      multiplierSiniTier: 2,
      surpriseBoxCadenceTier: 0,
      powerUpAbundanceTier: 1,
    },
    powerUpLevels: {
      buna_magnet: 3,
      jebena_boost: 1,
      teff_shield: 0,
    },
    updatedAtMs: 2_000_000,
  };

  // Device B played offline and reached higher distance, unlocked Selam's outfit_2, and upgraded jebena_boost
  const localProfile = {
    ...createDefaultProfile('tg_555', 'Selam Player'),
    bestScore: 4400,
    bestDistance: 1120,
    runsCompleted: 5,
    totalSini: 640,
    totalRekebots: 20,
    unlockedRunners: ['abebe'] as ('abebe' | 'selam' | 'dawit')[],
    unlockedOutfits: {
      abebe: ['default'] as ('default' | 'outfit_2' | 'outfit_3')[],
      selam: ['default', 'outfit_2'] as ('default' | 'outfit_2' | 'outfit_3')[],
      dawit: ['default'] as ('default' | 'outfit_2' | 'outfit_3')[],
    },
    selectedRunner: 'selam' as const,
    equippedOutfits: {
      abebe: 'outfit_2' as const,
      selam: 'outfit_2' as const,
      dawit: 'default' as const,
    },
    upgrades: {
      multiplierSiniTier: 1,
      surpriseBoxCadenceTier: 2,
      powerUpAbundanceTier: 1,
    },
    powerUpLevels: {
      buna_magnet: 1,
      jebena_boost: 4,
      teff_shield: 2,
    },
    updatedAtMs: 2_500_000,
  };

  const { merged, hasLocalLead } = reconcileCloudAndLocalProfiles(serverProfile, localProfile);
  assert.equal(hasLocalLead, true);
  assert.equal(merged.bestScore, 4400);
  assert.equal(merged.bestDistance, 1120);
  assert.equal(merged.runsCompleted, 5);
  assert.equal(merged.totalSini, 640);
  assert.equal(merged.totalRekebots, 25); // monotonic max from server
  assert.deepEqual(merged.unlockedRunners.sort(), ['abebe', 'selam']);
  assert.deepEqual(merged.unlockedOutfits?.abebe.sort(), ['default', 'outfit_2']);
  assert.deepEqual(merged.unlockedOutfits?.selam.sort(), ['default', 'outfit_2']);
  assert.equal(merged.upgrades?.multiplierSiniTier, 2);
  assert.equal(merged.upgrades?.surpriseBoxCadenceTier, 2);
  assert.equal(merged.powerUpLevels.buna_magnet, 3);
  assert.equal(merged.powerUpLevels.jebena_boost, 4);
  assert.equal(merged.powerUpLevels.teff_shield, 2);
  assert.equal(merged.selectedRunner, 'selam');
  assert.equal(merged.equippedOutfits?.selam, 'outfit_2');
});

test('reconcileCloudAndLocalProfiles ignores foreign local profile records', () => {
  const serverProfile = {
    ...createDefaultProfile('tg_111', 'User One'),
    bestScore: 500,
    updatedAtMs: 1_000_000,
  };
  const foreignLocal = {
    ...createDefaultProfile('tg_999', 'Other User'),
    bestScore: 99_999,
    totalSini: 50_000,
    updatedAtMs: 2_000_000,
  };

  const { merged, hasLocalLead } = reconcileCloudAndLocalProfiles(serverProfile, foreignLocal);
  assert.equal(hasLocalLead, false);
  assert.equal(merged.bestScore, 500);
  assert.equal(merged.totalSini, 0);
});

test('Server reset timestamp guard prevents stale device cache from resurrecting wiped progress', () => {
  const uid = 'tg_sync_reset_test_1';
  const resetTimestamp = 5_000_000;

  // Device A resets progress on server
  const resetProfile = resetServerProfileAndScore(uid, 'Reset Tester', resetTimestamp);
  assert.equal(resetProfile.bestScore, 0);
  assert.equal(resetProfile.resetAtMs, resetTimestamp);

  // Device B reconnects with an older local cache from before the reset
  const staleDeviceB = {
    ...createDefaultProfile(uid, 'Reset Tester'),
    bestScore: 7800,
    bestDistance: 2100,
    totalSini: 1400,
    totalRekebots: 60,
    unlockedRunners: ['abebe', 'selam', 'dawit'] as ('abebe' | 'selam' | 'dawit')[],
    unlockedOutfits: {
      abebe: ['default', 'outfit_2', 'outfit_3'] as ('default' | 'outfit_2' | 'outfit_3')[],
      selam: ['default'] as ('default' | 'outfit_2' | 'outfit_3')[],
      dawit: ['default'] as ('default' | 'outfit_2' | 'outfit_3')[],
    },
    updatedAtMs: resetTimestamp - 10_000,
  };

  // Client reconciliation discards Device B's stale cache
  const { merged, hasLocalLead } = reconcileCloudAndLocalProfiles(resetProfile, staleDeviceB);
  assert.equal(hasLocalLead, false);
  assert.equal(merged.bestScore, 0);
  assert.equal(merged.totalSini, 0);
  assert.deepEqual(merged.unlockedRunners, ['abebe']);
  assert.deepEqual(merged.unlockedOutfits?.abebe, ['default']);

  // Even if Device B tries to PUT its stale cache directly to saveServerProfile, server rejects resurrection
  const serverAfterStalePut = saveServerProfile(uid, 'Reset Tester', staleDeviceB, resetTimestamp + 500);
  assert.equal(serverAfterStalePut.bestScore, 0);
  assert.equal(serverAfterStalePut.totalSini, 0);
  assert.deepEqual(serverAfterStalePut.unlockedOutfits?.abebe, ['default']);
});

test('saveServerProfile enforces monotonic high scores, outfits, and upgrades across concurrent devices', () => {
  const uid = 'tg_sync_monotonic_test_2';
  const base = createServerDefaultProfile(uid, 'MultiDevice Runner');

  // Device A saves high score + unlocked Abebe Tibeb Streetwear + upgraded magnet
  saveServerProfile(
    uid,
    'MultiDevice Runner',
    {
      ...base,
      bestScore: 5200,
      bestDistance: 1400,
      totalSini: 800,
      totalRekebots: 40,
      unlockedOutfits: {
        abebe: ['default', 'outfit_2'],
        selam: ['default'],
        dawit: ['default'],
      },
      equippedOutfits: {
        abebe: 'outfit_2',
        selam: 'default',
        dawit: 'default',
      },
      upgrades: {
        multiplierSiniTier: 3,
        surpriseBoxCadenceTier: 1,
        powerUpAbundanceTier: 0,
      },
      updatedAtMs: 1_000_000,
    },
    1_000_000,
  );

  // Device B saves a lower score run and does not yet have outfit_2 or tier 3 in its payload
  const afterDeviceB = saveServerProfile(
    uid,
    'MultiDevice Runner',
    {
      ...base,
      bestScore: 1900,
      bestDistance: 520,
      totalSini: 950,
      totalRekebots: 45,
      unlockedRunners: ['abebe', 'dawit'],
      unlockedOutfits: {
        abebe: ['default'],
        selam: ['default'],
        dawit: ['default'],
      },
      upgrades: {
        multiplierSiniTier: 1,
        surpriseBoxCadenceTier: 2,
        powerUpAbundanceTier: 0,
      },
      updatedAtMs: 1_005_000,
    },
    1_005_000,
  );

  assert.equal(afterDeviceB.bestScore, 5200);
  assert.equal(afterDeviceB.bestDistance, 1400);
  assert.equal(afterDeviceB.totalSini, 950);
  assert.equal(afterDeviceB.totalRekebots, 45);
  assert.deepEqual(afterDeviceB.unlockedRunners.sort(), ['abebe', 'dawit']);
  assert.deepEqual(afterDeviceB.unlockedOutfits?.abebe.sort(), ['default', 'outfit_2']);
  assert.equal(afterDeviceB.upgrades?.multiplierSiniTier, 3);
  assert.equal(afterDeviceB.upgrades?.surpriseBoxCadenceTier, 2);

  // Unregistered orphan profile writes MUST never appear on the global leaderboard.
  assert.equal(
    listServerLeaderboard(50).some((e) => e.userId === uid || e.runnerName === 'MultiDevice Runner'),
    false,
  );
});

test('loadCachedLeaderboard strips stale synthetic test fixtures from device cache', () => {
  const backing = installMockLocalStorage();
  backing.set(
    'buna_bolt_leaderboard_cache_v1',
    JSON.stringify({
      version: 2,
      entries: [
        {
          userId: 'tg_sync_monotonic_test_2',
          runnerName: 'MultiDevice Runner',
          score: 5200,
          distance: 1400,
          multiplier: 1,
          sini: 0,
          powerups: 0,
          rekebots: 0,
          characterId: 'abebe',
        },
        {
          userId: 'tg_44556677',
          runnerName: 'Selam K',
          score: 1850,
          distance: 620,
          multiplier: 2,
          sini: 30,
          powerups: 1,
          rekebots: 2,
          characterId: 'selam',
        },
      ],
    }),
  );
  const loaded = loadCachedLeaderboard();
  assert.equal(loaded.length, 1);
  assert.equal(loaded[0]?.userId, 'tg_44556677');
  assert.equal(loaded[0]?.runnerName, 'Selam K');
});

test('Pending offline queues are isolated per Telegram user ID and cleared selectively', () => {
  installMockLocalStorage();

  const p1 = {
    ...createDefaultProfile('tg_301', 'Player 301'),
    bestScore: 1500,
    updatedAtMs: 1000,
  };
  queuePendingProfileSync(p1);
  queuePendingRunSubmission({
    runId: 'run_offline_301',
    uid: 'tg_301',
    runnerName: 'Player 301',
    distance: 400,
    multiplier: 2,
    sini: 30,
    powerups: 1,
    rekebots: 1,
    characterId: 'abebe',
    queuedAt: 1000,
  });

  assert.equal(hasPendingSyncForUser('tg_301'), true);
  assert.equal(hasPendingSyncForUser('tg_302'), false);
  assert.equal(getPendingProfileSync('tg_301')?.bestScore, 1500);
  assert.equal(getQueuedPendingRuns('tg_301').length, 1);
  assert.equal(getQueuedPendingRuns('tg_302').length, 0);

  clearAllLocalProgressAndCaches('tg_301');
  assert.equal(hasPendingSyncForUser('tg_301'), false);
});

test('syncServerProfileBestToLeaderboard blocks 0-run accounts, syncs post-run bests, respects resetAtMs, and never resurrects deleted accounts', () => {
  const tgId = '994433221';
  const uid = `tg_${tgId}`;
  const t0 = Date.UTC(2026, 4, 1, 10, 0, 0);
  deleteServerAccountCompletely(tgId, uid);

  try {
    const account = createServerUserAccount(
      {
        telegramId: tgId,
        displayName: 'Dawit Real',
        username: 'dawit_real_pb',
        photoUrl: null,
        phoneNumber: '+251911443322',
        country: 'ET',
      },
      t0,
    );
    assert.equal(account.hasCompletedRun, false);
    assert.equal(account.runsCount, 0);
    assert.equal(account.bestScore, 0);
    assert.equal(account.leaderboardEligible, false);

    // Before completing any run, syncServerProfileBestToLeaderboard MUST NOT promote 0-run account
    const preRunSync = syncServerProfileBestToLeaderboard(uid, 'Dawit Real', t0 + 500, {
      bestScore: 437513,
      bestDistance: 12000,
      updatedAtMs: t0 + 400,
    });
    assert.equal(preRunSync.synced, false);
    assert.equal(preRunSync.entry, null);
    assert.equal(listServerLeaderboard(10, t0 + 500).some((e) => e.userId === uid), false);

    // Completing first validated run commits eligibility and ranks player
    const firstRun = submitServerLeaderboardRun(
      uid,
      'Dawit Real',
      { runId: 'dawit_run_1', distance: 5000, multiplier: 2, sini: 100, powerups: 0, rekebots: 10 },
      t0 + 1000,
    );
    assert.equal(firstRun.submitted, true);
    assert.equal(firstRun.entry.score, 10130);

    // Cross-device high score backfill (437513) now reconciles cleanly once player has runsCount >= 1
    const backfill = syncServerProfileBestToLeaderboard(uid, 'Dawit Real', t0 + 1500, {
      bestScore: 437513,
      bestDistance: 12000,
      updatedAtMs: t0 + 1400,
    });
    assert.equal(backfill.synced, true);
    assert.equal(backfill.profileBestScore, 437513);
    assert.equal(backfill.entry?.score, 437513);

    const topAfterBackfill = listServerLeaderboard(10, t0 + 2000);
    const dawitRow = topAfterBackfill.find((e) => e.userId === uid);
    assert.ok(dawitRow);
    assert.equal(dawitRow.score, 437513);

    // Reset All Progress on server resets eligibility back to unranked (0 runs)
    const resetMs = t0 + 10_000;
    const wiped = resetServerProfileAndScore(uid, 'Dawit Real', resetMs);
    assert.equal(wiped.bestScore, 0);
    assert.equal(wiped.runsCompleted, 0);
    assert.equal(listServerLeaderboard(10, resetMs + 100).some((e) => e.userId === uid), false);

    // Stale pre-reset device candidate (437513) MUST be rejected by resetAtMs + run-eligibility guards
    const staleResurrect = syncServerProfileBestToLeaderboard(uid, 'Dawit Real', resetMs + 2000, {
      bestScore: 437513,
      bestDistance: 12000,
      updatedAtMs: resetMs - 500,
    });
    assert.equal(staleResurrect.synced, false);
    assert.equal(staleResurrect.profileBestScore, 0);
    assert.equal(listServerLeaderboard(10, resetMs + 2000).some((e) => e.userId === uid), false);

    // Post-reset legitimate run commits eligibility again and enters leaderboard
    const postResetRun = submitServerLeaderboardRun(
      uid,
      'Dawit Real',
      { runId: 'dawit_run_post_reset', distance: 9500, multiplier: 1, sini: 0, powerups: 0, rekebots: 0 },
      resetMs + 5000,
    );
    assert.equal(postResetRun.submitted, true);
    assert.equal(listServerLeaderboard(10, resetMs + 5000).find((e) => e.userId === uid)?.score, 9500);

    // Explicit Delete Account removes permanently and blocks future sync-best resurrection
    deleteServerAccountCompletely(tgId, uid);
    const afterDelete = syncServerProfileBestToLeaderboard(uid, 'Dawit Real', resetMs + 9000, {
      bestScore: 500000,
      bestDistance: 15000,
      updatedAtMs: resetMs + 8500,
    });
    assert.equal(afterDelete.synced, false);
    assert.equal(afterDelete.entry, null);
    assert.equal(listServerLeaderboard(10, resetMs + 9000).some((e) => e.userId === uid), false);
  } finally {
    deleteServerAccountCompletely(tgId, uid);
  }
});

test('Client and server leaderboard comparators agree on score DESC, updatedAtMs ASC, userId ASC tie-breaking', () => {
  const base = {
    runnerName: 'Runner',
    distance: 1000,
    multiplier: 1,
    sini: 0,
    powerups: 0,
    rekebots: 0,
    characterId: 'abebe' as const,
  };
  const entries = [
    { ...base, userId: 'tg_902', score: 5000, updatedAtMs: 2000 },
    { ...base, userId: 'tg_903', score: 7000, updatedAtMs: 3000 },
    { ...base, userId: 'tg_901', score: 5000, updatedAtMs: 1000 },
    { ...base, userId: 'tg_900', score: 5000, updatedAtMs: 1000 },
  ];
  const serverOrder = [...entries].sort(compareLeaderboardEntries).map((e) => e.userId);
  const clientOrder = [...entries].sort(compareLeaderboardEntriesClient).map((e) => e.userId);
  assert.deepEqual(serverOrder, ['tg_903', 'tg_900', 'tg_901', 'tg_902']);
  assert.deepEqual(clientOrder, serverOrder);
});

test('evaluateHighScoreCelebration strictly gates record-break celebrations and calculates deltas accurately', () => {
  // Never celebrate when run score is 0
  assert.deepEqual(evaluateHighScoreCelebration(0, 0), {
    isNewHighScore: false,
    highScoreDelta: 0,
    finalScore: 0,
    previousBestScore: 0,
  });
  assert.deepEqual(evaluateHighScoreCelebration(0, 500), {
    isNewHighScore: false,
    highScoreDelta: 0,
    finalScore: 0,
    previousBestScore: 500,
  });

  // Never celebrate when score ties existing record
  assert.deepEqual(evaluateHighScoreCelebration(500, 500), {
    isNewHighScore: false,
    highScoreDelta: 0,
    finalScore: 500,
    previousBestScore: 500,
  });

  // Never celebrate when score is strictly lower than previous record
  assert.deepEqual(evaluateHighScoreCelebration(499, 500), {
    isNewHighScore: false,
    highScoreDelta: 0,
    finalScore: 499,
    previousBestScore: 500,
  });

  // Celebrate when score strictly beats previous record and compute accurate delta
  assert.deepEqual(evaluateHighScoreCelebration(501, 500), {
    isNewHighScore: true,
    highScoreDelta: 1,
    finalScore: 501,
    previousBestScore: 500,
  });
  assert.deepEqual(evaluateHighScoreCelebration(1200, 500), {
    isNewHighScore: true,
    highScoreDelta: 700,
    finalScore: 1200,
    previousBestScore: 500,
  });

  // First run with positive score correctly celebrates and sets delta
  assert.deepEqual(evaluateHighScoreCelebration(350, 0), {
    isNewHighScore: true,
    highScoreDelta: 350,
    finalScore: 350,
    previousBestScore: 0,
  });

  // Guard against NaN or negative numbers
  assert.deepEqual(evaluateHighScoreCelebration(-50, 100), {
    isNewHighScore: false,
    highScoreDelta: 0,
    finalScore: 0,
    previousBestScore: 100,
  });
  assert.deepEqual(evaluateHighScoreCelebration(Number.NaN, 100), {
    isNewHighScore: false,
    highScoreDelta: 0,
    finalScore: 0,
    previousBestScore: 100,
  });

  // isStrictlyNewPersonalBest requires strictly positive score
  assert.equal(isStrictlyNewPersonalBest(0, 0), false);
  assert.equal(isStrictlyNewPersonalBest(10, 0), true);
  assert.equal(isStrictlyNewPersonalBest(10, 10), false);
  assert.equal(isStrictlyNewPersonalBest(9, 10), false);
  assert.equal(isStrictlyNewPersonalBest(11, 10), true);

  // Verify Modals.tsx wires HighScoreCelebrationOverlay and strict gating
  const modalsSrc = fs.readFileSync('src/components/Modals.tsx', 'utf8');
  assert.ok(modalsSrc.includes('import { HighScoreCelebrationOverlay } from \'./HighScoreCelebrationOverlay\';'));
  assert.ok(modalsSrc.includes('showCelebrationOverlay && isNewHighScore'));
  assert.ok(modalsSrc.includes('isNewHighScore && leaderboardSyncStatus === \'saved\''));
  assert.ok(modalsSrc.includes('isNewHighScore && leaderboardSyncStatus === \'queued\''));
  assert.ok(modalsSrc.includes('isNewHighScore ? t.newPersonalBest : t.bunaSpilled'));

  // Verify HighScoreCelebrationOverlay component exists and has required elements
  const overlaySrc = fs.readFileSync('src/components/HighScoreCelebrationOverlay.tsx', 'utf8');
  assert.ok(overlaySrc.includes('data-testid="high-score-celebration-overlay"'));
  assert.ok(overlaySrc.includes('data-testid="celebration-high-score"'));
  assert.ok(overlaySrc.includes('data-testid="celebration-score-delta"'));
  assert.ok(overlaySrc.includes('data-testid="celebration-sync-status"'));
  assert.ok(overlaySrc.includes('backdrop-blur-md'));
  assert.ok(overlaySrc.includes('motion-reduce:transition-none'));
  assert.ok(overlaySrc.includes('Tap anywhere to continue'));

  // Verify App.tsx captures runStartingBestScore and passes celebration props
  const appSrc = fs.readFileSync('src/App.tsx', 'utf8');
  assert.ok(appSrc.includes('evaluateHighScoreCelebration'));
  assert.ok(appSrc.includes('runStartingBestScoreRef.current = profileRef.current.bestScore;'));
  assert.ok(appSrc.includes('isNewHighScore={highScoreCelebrationResult.isNewHighScore}'));
  assert.ok(appSrc.includes('previousBestScore={highScoreCelebrationResult.previousBestScore}'));
  assert.ok(appSrc.includes('highScoreDelta={highScoreCelebrationResult.highScoreDelta}'));
});



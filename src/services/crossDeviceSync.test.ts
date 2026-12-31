import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clearAllLocalProgressAndCaches,
  createDefaultProfile,
  getPendingProfileSync,
  getPerUserCacheKey,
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
  createServerDefaultProfile,
  listServerLeaderboard,
  resetServerProfileAndScore,
  saveServerProfile,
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

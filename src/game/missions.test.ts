import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BASE_SET_COUNT,
  computeNextMissionStats,
  createEmptyMissionStats,
  evaluateMissions,
  getActiveMissionSet,
  getCompletedMissionsGrouped,
  getMissionsForSet,
  getSetCompletionReward,
  getSetThemeInfo,
  MISSIONS,
  normalizeMissionId,
  sanitizeMissionIds,
} from './missions';
import { localizeMission, localizeSetTheme } from './missionI18n';
import { LANGUAGE_OPTIONS } from './i18n';
import {
  applyRunToProfile,
  createDefaultProfile,
  reconcileCloudAndLocalProfiles,
} from '../services/progression';
import {
  deleteServerAccountCompletely,
  resetServerProfileAndScore,
  saveServerProfile,
} from '../../server/store';
import type { RunStats } from './types';

function makeRun(overrides: Partial<RunStats> = {}): RunStats {
  return {
    distance: 0,
    multiplierLevel: 1,
    coinsCollected: 0,
    rekebotsCollected: 0,
    powerupsCollected: 0,
    score: 0,
    jumpsCount: 0,
    slidesCount: 0,
    laneChangesCount: 0,
    closeDodgesCount: 0,
    acrobaticCombosCount: 0,
    jebenaBoostsCollected: 0,
    noReviveDistance: 0,
    cleanNoHitSiniStreak: 0,
    cleanNoHitDistance: 0,
    speed: 14,
    activePowerUp: { type: null, remaining: 0, duration: 0 },
    hasShield: false,
    funnyQuip: null,
    revivesUsed: 0,
    rekebotsSpentInRun: 0,
    surpriseBoxesCollected: 0,
    milestoneTier: 0,
    ...overrides,
  };
}

test('6 curated escalating sets (18 missions) transition seamlessly into Endless Prestige Set 7+', () => {
  assert.equal(BASE_SET_COUNT, 6);
  assert.equal(MISSIONS.length, 18);

  const expectedCounts = [0, 1200, 20, 550, 140, 1000, 1800];
  for (let s = 1; s <= BASE_SET_COUNT; s++) {
    const batch = getMissionsForSet(s);
    assert.equal(batch.length, 3);
    assert.equal(batch[0].target, expectedCounts[s]);
    assert.ok(batch.every((m) => m.setNumber === s));
  }

  // Every set increases in risk: Sets 1-2 cumulative -> Set 3+ introduce single_run -> Set 5 no-revive/streak -> Set 6 full single_run
  assert.ok(getMissionsForSet(1).every((m) => m.scope === 'cumulative'));
  assert.ok(getMissionsForSet(2).every((m) => m.scope === 'cumulative'));
  assert.ok(getMissionsForSet(3).some((m) => m.scope === 'single_run'));
  assert.ok(getMissionsForSet(5).some((m) => m.statKey === 'bestNoReviveDistance'));
  assert.ok(getMissionsForSet(5).some((m) => m.statKey === 'bestCleanSiniStreak'));
  assert.ok(getMissionsForSet(6).every((m) => m.scope === 'single_run'));

  // Prestige Sets 7..16 rotate through all 4 archetypes and escalate monotonically per cycle
  for (let s = 7; s <= 16; s++) {
    const batch = getMissionsForSet(s);
    assert.equal(batch.length, 3);
    assert.ok(batch.every((m) => m.setNumber === s && m.setThemeKey === 'missionThemePrestige'));
  }
  assert.ok(getMissionsForSet(11)[0].target > getMissionsForSet(7)[0].target);
  assert.ok(getMissionsForSet(12)[0].target > getMissionsForSet(8)[0].target);
  assert.ok(getMissionsForSet(13)[0].target > getMissionsForSet(9)[0].target);
  assert.ok(getMissionsForSet(14)[0].target > getMissionsForSet(10)[0].target);
});

test('set completion rewards scale Rekebots 3..8 and grant +1 Agelgel on every even set', () => {
  assert.deepEqual(getSetCompletionReward(1), { rekebots: 3, agelgels: 0 });
  assert.deepEqual(getSetCompletionReward(2), { rekebots: 4, agelgels: 1 });
  assert.deepEqual(getSetCompletionReward(3), { rekebots: 5, agelgels: 0 });
  assert.deepEqual(getSetCompletionReward(4), { rekebots: 6, agelgels: 1 });
  assert.deepEqual(getSetCompletionReward(5), { rekebots: 7, agelgels: 0 });
  assert.deepEqual(getSetCompletionReward(6), { rekebots: 8, agelgels: 1 });
  assert.deepEqual(getSetCompletionReward(7), { rekebots: 8, agelgels: 0 });
  assert.deepEqual(getSetCompletionReward(8), { rekebots: 8, agelgels: 1 });

  // Completing Set 2 via applyRunToProfile grants +4 Rekebots and +1 bonus Agelgel without touching run Agelgel pickup count
  const set1Ids = getMissionsForSet(1).map((m) => m.id);
  const beforeSet2 = {
    ...createDefaultProfile('tg_test_set2', 'Runner'),
    completedMissionIds: set1Ids,
  };
  const set2Res = applyRunToProfile(
    beforeSet2,
    makeRun({
      slidesCount: 20,
      laneChangesCount: 45,
      powerupsCollected: 4,
      surpriseBoxesCollected: 0,
    }),
    2,
  );
  assert.equal(set2Res.setCompleted, true);
  assert.equal(set2Res.bonusRekebots, 4);
  assert.equal(set2Res.bonusAgelgels, 1);
  assert.equal(set2Res.updatedProfile.totalRekebots, 4);
  assert.equal(set2Res.updatedProfile.freeSurpriseBoxes, 1);
});

test('single_run missions require hitting target in one run rather than accumulating across runs', () => {
  const set1And2Ids = [
    ...getMissionsForSet(1).map((m) => m.id),
    ...getMissionsForSet(2).map((m) => m.id),
  ];
  let profile = {
    ...createDefaultProfile('tg_single_run', 'Mercato Runner'),
    completedMissionIds: set1And2Ids,
  };

  // Run 1: 350m (below Set 3 target of 550m in a single run)
  const res1 = applyRunToProfile(profile, makeRun({ distance: 350 }), 3);
  profile = res1.updatedProfile;
  assert.equal(profile.missionStats.bestRunDistance, 350);
  assert.ok(!profile.completedMissionIds.includes('m_s3_0'));

  // Run 2: 350m again (700m combined, still < 550m in a single run)
  const res2 = applyRunToProfile(profile, makeRun({ distance: 350 }), 3);
  profile = res2.updatedProfile;
  assert.equal(profile.missionStats.bestRunDistance, 350);
  assert.ok(!profile.completedMissionIds.includes('m_s3_0'));

  // Run 3: 560m in a single run completes m_s3_0
  const res3 = applyRunToProfile(profile, makeRun({ distance: 560 }), 3);
  assert.ok(res3.newlyCompletedMissions.some((m) => m.id === 'm_s3_0'));
});

test('no-revive and clean-streak mission stats enforce exact rules and lock after Save Me', () => {
  const baseline = createEmptyMissionStats();
  const next = computeNextMissionStats(
    baseline,
    makeRun({
      distance: 1400,
      revivesUsed: 1,
      noReviveDistance: 850,
      cleanNoHitSiniStreak: 78,
      cleanNoHitDistance: 610,
      closeDodgesCount: 31,
      acrobaticCombosCount: 9,
      jebenaBoostsCollected: 3,
      milestoneTier: 1,
    }),
  );

  assert.equal(next.bestNoReviveDistance, 850);
  assert.equal(next.bestCleanSiniStreak, 78);
  assert.equal(next.bestCleanDistance, 610);
  assert.equal(next.bestRunCloseDodges, 31);
  assert.equal(next.bestRunAcrobaticCombos, 9);
  assert.equal(next.bestRunJebenaBoosts, 3);
  assert.equal(next.totalMilestonesCleared, 1);

  const evalSet5 = evaluateMissions(
    { ...next, totalAgelgels: 2 },
    [...getMissionsForSet(1), ...getMissionsForSet(2), ...getMissionsForSet(3), ...getMissionsForSet(4)].map(
      (m) => m.id,
    ),
    5,
  );
  // 850m < 1000m fails No-Revive Ascent even though total distance was 1400m
  assert.ok(!evalSet5.newlyCompleted.some((m) => m.id === 'm_s5_0'));
  assert.ok(evalSet5.newlyCompleted.some((m) => m.id === 'm_s5_1'));
  assert.ok(evalSet5.newlyCompleted.some((m) => m.id === 'm_s5_2'));
});

test('legacy mission IDs migrate cleanly and completed groups expose accurate per-set rewards', () => {
  assert.equal(normalizeMissionId('m_dist_300'), 'm_s1_0');
  assert.equal(normalizeMissionId('m_slide_10'), 'm_s2_1');
  assert.equal(normalizeMissionId('m_rekebot_15'), 'm_s3_2');
  assert.equal(normalizeMissionId('invalid_id'), null);

  const migrated = sanitizeMissionIds(['m_dist_300', 'm_sini_40', 'm_rekebot_4', 'm_s1_0', 'bad']);
  assert.deepEqual(migrated, ['m_s1_0', 'm_s1_1', 'm_s1_2']);

  const groups = getCompletedMissionsGrouped([
    ...migrated,
    ...getMissionsForSet(2).map((m) => m.id),
  ]);
  assert.equal(groups.length, 2);
  assert.deepEqual(groups[0].reward, { rekebots: 3, agelgels: 0 });
  assert.deepEqual(groups[1].reward, { rekebots: 4, agelgels: 1 });
});

test('all 8 locales translate curated Sets 1-6, Prestige Set 7+, and set themes with zero uninterpolated placeholders', () => {
  const allCuratedAndPrestige = [
    ...MISSIONS,
    ...getMissionsForSet(7),
    ...getMissionsForSet(8),
    ...getMissionsForSet(9),
    ...getMissionsForSet(10),
  ];

  for (const langOpt of LANGUAGE_OPTIONS) {
    for (let s = 1; s <= 10; s++) {
      const themeInfo = getSetThemeInfo(s);
      const themeText = localizeSetTheme(themeInfo.themeKey, themeInfo.district, langOpt.code);
      assert.ok(themeText.length > 0, `Missing set theme for ${langOpt.code} set ${s}`);
      assert.ok(!/\{[a-zA-Z0-9_]+\}/.test(themeText), `Unreplaced token in ${themeText}`);
    }

    for (const mission of allCuratedAndPrestige) {
      const loc = localizeMission(mission, langOpt.code);
      assert.ok(loc.title.length > 0);
      assert.ok(loc.description.length > 0);
      assert.ok(!/\{[a-zA-Z0-9_]+\}/.test(loc.title), `Unreplaced token in title ${loc.title}`);
      assert.ok(
        !/\{[a-zA-Z0-9_]+\}/.test(loc.description),
        `Unreplaced token in desc ${loc.description}`,
      );
    }
  }
});

test('cross-device profile sync preserves extended missionStats and Reset All Progress clears them', () => {
  const tgId = 'mission_sync_991';
  const uid = `tg_${tgId}`;
  deleteServerAccountCompletely(tgId, uid);

  try {
    const serverBase = saveServerProfile(
      uid,
      'Sync Runner',
      {
        ...createDefaultProfile(uid, 'Sync Runner'),
        completedMissionIds: ['m_s1_0', 'm_s1_1', 'm_s1_2'],
        missionStats: {
          ...createEmptyMissionStats(),
          totalLaneChanges: 32,
          bestRunCloseDodges: 14,
        },
        updatedAtMs: 10_000,
      },
      10_000,
    );

    const localDeviceB = {
      ...createDefaultProfile(uid, 'Sync Runner'),
      completedMissionIds: ['m_s2_0'],
      missionStats: {
        ...createEmptyMissionStats(),
        totalSlides: 20,
        totalLaneChanges: 40,
        bestNoReviveDistance: 890,
        bestCleanSiniStreak: 64,
      },
      updatedAtMs: 12_000,
    };

    const { merged, hasLocalLead } = reconcileCloudAndLocalProfiles(serverBase, localDeviceB, null);
    assert.equal(hasLocalLead, true);
    assert.deepEqual(merged.completedMissionIds, ['m_s1_0', 'm_s1_1', 'm_s1_2', 'm_s2_0']);
    assert.equal(merged.missionStats.totalLaneChanges, 40);
    assert.equal(merged.missionStats.bestRunCloseDodges, 14);
    assert.equal(merged.missionStats.bestNoReviveDistance, 890);
    assert.equal(merged.missionStats.bestCleanSiniStreak, 64);

    const wiped = resetServerProfileAndScore(uid, 'Sync Runner', 20_000);
    assert.deepEqual(wiped.completedMissionIds, []);
    assert.deepEqual(wiped.missionStats, createEmptyMissionStats());
  } finally {
    deleteServerAccountCompletely(tgId, uid);
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  activatePowerUp,
  activatePowerUpInStack,
  AUNTIE_CLOSE_Z,
  AUNTIE_MIRROR_DELAY_SEC,
  AUNTIE_OUTPACED_Z,
  BASE_SPEED,
  buildHudDrainBars,
  calculateFinalScore,
  canCollectItem,
  clampLane,
  classifyBajajCrashScenario,
  computeBridgeSiniSpacing,
  computePowerUpProgress,
  computeSiniIdlePose,
  consumePowerUpInStack,
  createInitialAuntiePursuit,
  createInitialPowerUpStack,
  createInitialRunnerPhysics,
  DISTANCE_MILESTONE_METERS,
  DODGE_DURATION,
  DODGE_SETTLE_DURATION,
  doesRunnerCollideWithObstacle,
  evaluateDistanceMilestoneCrossing,
  evaluateSiniFlightBezier,
  evaluateSiniPopScale,
  FLIRTY_EMOTES,
  generateTrackPattern,
  getBaseSpeedForDistance,
  getDifficultyTierForRunTime,
  getDistanceMilestoneTier,
  getDrainBarColorChannels,
  getActivePowerUpTypes,
  getObstacleDensityMultiplier,
  getObstacleSpacingForSpeed,
  getPrimaryActivePowerUp,
  getRekebotSpawnIntervalMeters,
  getSpeedForRunTime,
  hasActivePowerUp,
  IDLE_EMOTE_THRESHOLD_SEC,
  interpolateDrainBarColor,
  isPatternPassable,
  JEBENA_NITRO_SPEED_MULTIPLIER,
  LAND_RECOVERY_DURATION,
  LANE_POSITIONS,
  MAX_ACTIVE_POWERUPS,
  MILESTONE_OBSTACLE_DENSITY_STEP,
  MILESTONE_SPEED_STEP_MULTIPLIER,
  pickNextFlirtyEmote,
  pickNextIdleEmote,
  POWERUP_AIR_Y,
  POWERUP_GROUND_Y,
  POWERUP_URGENCY_RATIO,
  getPowerUpSpawnY,
  queueAuntieMirroredAction,
  REKEBOT_AIR_Y,
  resolveBajajHitOutcome,
  resolveEffectiveRunSpeed,
  resolvePowerUpReplacement,
  resolveUnshieldedObstacleHit,
  shiftLane,
  shouldFreezeSimulationForState,
  getSiniAbundanceMultiplier,
  getSiniSpawnChance,
  SINI_ABUNDANCE_STEP_METERS,
  SINI_ABUNDANCE_STEP_MULTIPLIER,
  SINI_BRIDGE_MAX_SPACING,
  SINI_BRIDGE_MIN_SPACING,
  SINI_BRIDGE_SPAWN_CHANCE,
  SINI_MAGNET_UNLATCH_DURATION,
  SINI_MAX_STREAK,
  SINI_MIN_STREAK,
  SINI_PRIMARY_SPAWN_CHANCE,
  SINI_ROW_SPACING,
  SCORE_PER_POWERUP_SECOND,
  SCORE_PER_REKEBOT,
  SCORE_PER_SINI,
  SINI_SPIN_SPEED_RAD,
  SLIDE_DURATION,
  stepAuntiePursuit,
  stepRunnerPhysics,
  stepSiniMagnetMotion,
  STUMBLE_DURATION,
  tickPowerUp,
  tickPowerUpStack,
  triggerJump,
  triggerSlide,
  triggerStumble,
  getPowerUpDuration,
  getPowerUpUpgradeCost,
  POWERUP_MAX_LEVEL,
  POWERUP_STEP_BONUS,
  POWERUP_BASE_SPAWN_CHANCE,
  POWERUP_ABUNDANCE_STEP,
  POWERUP_SPAWN_WEIGHTS,
  pickPowerUpType,
  POWERUP_LABELS,
  SEFED_SHRINK_WINDOW_SECONDS,
  computeSefedAuraScale,
  SURPRISE_BOX_AIR_Y,
  SURPRISE_BOX_COST_SINI,
  SURPRISE_BOX_INTERVALS_METERS,
  SURPRISE_BOX_LOOT_TABLE,
  UPGRADE_COSTS,
  UPGRADE_MAX_TIER,
  getMultiplierSiniRule,
  getPowerUpSpawnChance,
  getSurpriseBoxIntervalMeters,
  getUpgradeCost,
  MULTIPLIER_SINI_TIERS,
  MULTIPLIER_SINI_WAVE_PROBABILITY,
  pickSiniCollectibleMultiplier,
  resolveActiveSiniMultiplierForDistance,
  rollSurpriseBoxReward,
  canOfferRevive,
  computeReviveSpend,
  getAvailableRekebotsForRevive,
  getReviveCost,
  isObstacleInReviveClearZone,
  MAX_REVIVES_PER_RUN,
  resetAuntieAfterRevive,
  REVIVE_CLEAR_AHEAD_Z,
  REVIVE_CLEAR_BEHIND_Z,
  REVIVE_INVULNERABILITY_SECONDS,
  SAVE_ME_COUNTDOWN_SECONDS,
  SAVE_ME_FLOG_DELAY_SECONDS,
  shouldIgnoreObstacleCollision,
} from './rules';
import { LANGUAGE_OPTIONS, TRANSLATIONS } from './i18n';
import {
  getActiveMissionSet,
  getCompletedMissionsGrouped,
  getMissionsForSet,
  getMultiplierForCompletedMissions,
  isValidMissionId,
  MISSIONS,
  SET_COMPLETION_REKEBOT_REWARD,
} from './missions';
import {
  applyRunToProfile,
  createDefaultProfile,
  deductBankedRekebots,
  discardRunUnopenedAgelgels,
  initRunUnopenedAgelgels,
  openFreeSurpriseBox,
  openRunUnopenedAgelgel,
  purchaseProfileUpgrade,
  purchaseSurpriseBox,
  reconcileCloudAndLocalProfiles,
  resetProgressProfile,
  sanitizeProfilePayload,
  upgradePowerUp,
} from '../services/progression';
import { sanitizeServerProfile } from '../../server/store';
import { RUNNER_CHARACTERS } from './types';

test('scoring formula adds +1 per Sini, +3 per Rekebot, and +5/sec per active power-up', () => {
  assert.equal(SCORE_PER_SINI, 1);
  assert.equal(SCORE_PER_REKEBOT, 3);
  assert.equal(SCORE_PER_POWERUP_SECOND, 5);
  assert.equal(calculateFinalScore(150, 2, 40, 3, 25), 150 * 2 + 40 * 1 + 3 * 3 + 25);
  assert.equal(calculateFinalScore(150.9, 2, 40, 0, 0), 340);
  assert.equal(calculateFinalScore(0, 1, 25, 2, 10), 25 + 6 + 10);
  // Floating-point edge just under integer still grants the completed +5s point
  assert.equal(calculateFinalScore(0, 1, 0, 0, 24.99999999), 25);
});

test('progressive difficulty increases speed by run time and keeps obstacle spacing fair', () => {
  const s0 = getSpeedForRunTime(0);
  const s30 = getSpeedForRunTime(30);
  const s120 = getSpeedForRunTime(120);
  assert.ok(s30 > s0);
  assert.ok(s120 > s30);

  const gap0 = getObstacleSpacingForSpeed(s0, 0);
  const gap120 = getObstacleSpacingForSpeed(s120, 2000);
  // Reaction time gap / speed must always remain >= 1.05s
  assert.ok(gap0 / s0 >= 1.049);
  assert.ok(gap120 / s120 >= 1.049);
});

test('obstacle patterns never create an impassable 3-lane tall wall', () => {
  for (let i = 0; i < 200; i++) {
    const pattern = generateTrackPattern(i * 25);
    assert.equal(isPatternPassable(pattern.obstacles), true);
  }
  assert.equal(
    isPatternPassable([
      { lane: 0, kind: 'bajaj_parked', zOffset: 0 },
      { lane: 1, kind: 'stacked_burlap', zOffset: 0 },
      { lane: 2, kind: 'bajaj_parked', zOffset: 0 },
    ]),
    false,
  );
});

test('runner physics handles lane clamping, jump arc, fast-fall slide, and collision rules', () => {
  const physics = createInitialRunnerPhysics();
  assert.equal(physics.lane, 1);
  assert.equal(shiftLane(physics, -1), true);
  assert.equal(physics.lane, 0);
  assert.equal(shiftLane(physics, -1), false);
  assert.equal(clampLane(99), 2);

  // Jump over low market cart
  assert.equal(triggerJump(physics), true);
  for (let i = 0; i < 12; i++) stepRunnerPhysics(physics, 0.02);
  assert.ok(physics.y > 1.0);
  assert.equal(doesRunnerCollideWithObstacle(physics.x, physics.y, false, 0, 'market_cart', 0), false);

  // Fast-fall slide clears overhead woven_arch
  triggerSlide(physics);
  for (let i = 0; i < 25; i++) stepRunnerPhysics(physics, 0.02);
  assert.equal(physics.isSliding, true);
  assert.equal(doesRunnerCollideWithObstacle(physics.x, physics.y, true, 0, 'woven_arch', 0), false);
  // Standing without slide hits woven_arch
  assert.equal(doesRunnerCollideWithObstacle(physics.x, 0, false, 0, 'woven_arch', 0), true);

  // Even at peak jump height, runner cannot jump over a parked Bajaj
  const jumpPhysics = createInitialRunnerPhysics();
  assert.equal(triggerJump(jumpPhysics), true);
  let maxJumpY = 0;
  for (let i = 0; i < 40; i++) {
    stepRunnerPhysics(jumpPhysics, 0.02);
    maxJumpY = Math.max(maxJumpY, jumpPhysics.y);
    assert.equal(
      doesRunnerCollideWithObstacle(jumpPhysics.x, jumpPhysics.y, false, 1, 'bajaj_parked', 0),
      true,
    );
  }
  assert.ok(maxJumpY > 2.0);
});

test('power-up expiration cleanly terminates active effect', () => {
  let state = activatePowerUp('buna_magnet', 5.0);
  assert.equal(state.type, 'buna_magnet');
  state = tickPowerUp(state, 3.0);
  assert.equal(state.type, 'buna_magnet');
  assert.equal(state.remaining, 2.0);
  state = tickPowerUp(state, 2.5);
  assert.equal(state.type, null);
  assert.equal(state.remaining, 0);
});

test('idle emote threshold is 10s and avoids consecutive repeats', () => {
  assert.equal(IDLE_EMOTE_THRESHOLD_SEC, 10);
  let prev = pickNextIdleEmote(null);
  for (let i = 0; i < 25; i++) {
    const next = pickNextIdleEmote(prev);
    assert.notEqual(next, prev);
    prev = next;
  }
});

test('flirty emotes stay within flirty set and avoid consecutive repeats', () => {
  let prev = pickNextFlirtyEmote(null);
  assert.ok(FLIRTY_EMOTES.includes(prev));
  for (let i = 0; i < 25; i++) {
    const next = pickNextFlirtyEmote(prev);
    assert.ok(FLIRTY_EMOTES.includes(next));
    assert.notEqual(next, prev);
    prev = next;
  }
});

test('missions gate strictly in infinite sets of 3 and award escalating Rekebots per completed set', () => {
  // Set 1 should always be active initially and show exactly 3 missions
  const initialSet = getActiveMissionSet([]);
  assert.equal(initialSet.setNumber, 1);
  assert.equal(initialSet.missions.length, 3);
  assert.equal(SET_COMPLETION_REKEBOT_REWARD, 3);

  // Finishing 2 of 3 missions in Set 1 awards NO set Rekebot bonus and NO mission Sini bonus
  const partialSet1Profile = createDefaultProfile();
  const run1 = applyRunToProfile(partialSet1Profile, {
    distance: 1500,
    multiplierLevel: 1,
    coinsCollected: 110,
    rekebotsCollected: 0,
    powerupsCollected: 4, // Would satisfy Set 2 if unlocked
    score: 580,
    jumpsCount: 5, // Needs 15 total jumps to finish Set 1
    slidesCount: 22, // Would satisfy Set 2 if unlocked
    laneChangesCount: 50, // Would satisfy Set 2 if unlocked
    speed: 20,
    activePowerUp: { type: null, remaining: 0, duration: 0 },
    hasShield: false,
    funnyQuip: null,
  });

  assert.equal(run1.newlyCompletedMissions.length, 2);
  assert.equal(run1.setCompleted, false);
  assert.equal(run1.bonusRekebots, 0);
  assert.equal(run1.bonusAgelgels, 0);
  assert.equal(run1.updatedProfile.totalSini, 110);
  assert.equal(run1.updatedProfile.totalRekebots, 0);
  assert.equal(run1.updatedProfile.completedMissionIds.length, 2);
  assert.equal(getMultiplierForCompletedMissions(run1.updatedProfile.completedMissionIds), 1);
  // Still locked on Set 1 because Market Cart Leap (15 Jumps) is 5/15
  assert.equal(getActiveMissionSet(run1.updatedProfile.completedMissionIds).setNumber, 1);
  // Locked Set 2 stats did not accumulate while Set 1 was active
  assert.equal(run1.updatedProfile.missionStats.totalSlides, 0);
  assert.equal(run1.updatedProfile.missionStats.totalLaneChanges, 0);
  assert.equal(run1.updatedProfile.missionStats.totalPowerups, 0);

  // Finishing the 3rd mission of Set 1 unlocks Set 2, awards +3 Rekebots, and resets missionStats fresh
  const run2 = applyRunToProfile(run1.updatedProfile, {
    distance: 100,
    multiplierLevel: 1,
    coinsCollected: 10,
    rekebotsCollected: 1,
    powerupsCollected: 0,
    score: 100,
    jumpsCount: 10,
    slidesCount: 0,
    speed: 20,
    activePowerUp: { type: null, remaining: 0, duration: 0 },
    hasShield: false,
    funnyQuip: null,
  });
  assert.equal(run2.newlyCompletedMissions.length, 1);
  assert.equal(run2.setCompleted, true);
  assert.equal(run2.bonusRekebots, 3);
  assert.equal(run2.bonusAgelgels, 0);
  assert.equal(run2.updatedProfile.totalSini, 120); // Only run coins (110 + 10), no per-mission Sini
  assert.equal(run2.updatedProfile.totalRekebots, 4); // 1 collected + 3 set reward
  assert.equal(run2.updatedProfile.completedMissionIds.length, 3);
  assert.equal(getMultiplierForCompletedMissions(run2.updatedProfile.completedMissionIds), 2);
  assert.equal(getActiveMissionSet(run2.updatedProfile.completedMissionIds).setNumber, 2);
  assert.equal(run2.updatedProfile.missionStats.totalDistance, 0);
  assert.equal(run2.updatedProfile.missionStats.totalSini, 0);
  assert.equal(run2.updatedProfile.missionStats.totalJumps, 0);

  // Completing all 18 base missions (Sets 1–6) seamlessly unlocks Set 7 Prestige and scales forever
  const baseDoneIds = MISSIONS.map((m) => m.id);
  const set7 = getActiveMissionSet(baseDoneIds);
  assert.equal(set7.setNumber, 7);
  assert.equal(set7.isPrestige, true);
  assert.equal(set7.missions.length, 3);
  assert.equal(getMultiplierForCompletedMissions(baseDoneIds), 7);
  assert.ok(set7.missions.every((m) => isValidMissionId(m.id)));

  // Prestige sets continue escalating targets and multiplier keeps growing
  const set11 = getMissionsForSet(11);
  const set15 = getMissionsForSet(15);
  assert.ok(set11[0].target > set7.missions[0].target);
  assert.ok(set15[0].target > set11[0].target);

  const manyIds = [
    ...baseDoneIds,
    ...getMissionsForSet(7).map((m) => m.id),
    ...getMissionsForSet(8).map((m) => m.id),
    ...getMissionsForSet(9).map((m) => m.id),
  ];
  assert.equal(getActiveMissionSet(manyIds).setNumber, 10);
  assert.equal(getMultiplierForCompletedMissions(manyIds), 10);
});

test('single run locked to one mission set never jumps into or spills stats into next set before game over', () => {
  const freshProfile = createDefaultProfile();
  const oversizedRun = {
    distance: 4500, // exceeds Set 1 (1200m) and later sets
    multiplierLevel: 1,
    coinsCollected: 250, // exceeds Set 1 (100 sini)
    rekebotsCollected: 4,
    powerupsCollected: 12, // would finish Set 2 powerups
    score: 12000,
    jumpsCount: 40, // exceeds Set 1 (15 jumps)
    slidesCount: 30, // would finish Set 2 slides
    laneChangesCount: 60, // would finish Set 2 lane changes
    speed: 24,
    activePowerUp: { type: null, remaining: 0, duration: 0 },
    hasShield: false,
    funnyQuip: null,
  };

  // Evaluate locked to Set 1: only Set 1 completes, zero Set 2 stats carry over
  const settled = applyRunToProfile(freshProfile, oversizedRun, 1);
  assert.equal(settled.newlyCompletedMissions.length, 3);
  assert.ok(settled.newlyCompletedMissions.every((m) => getMissionsForSet(1).some((s) => s.id === m.id)));
  assert.equal(settled.setCompleted, true);
  assert.equal(settled.bonusRekebots, 3);
  assert.equal(settled.bonusAgelgels, 0);
  assert.equal(settled.updatedProfile.completedMissionIds.length, 3);
  assert.equal(getActiveMissionSet(settled.updatedProfile.completedMissionIds).setNumber, 2);
  assert.equal(settled.updatedProfile.missionStats.totalDistance, 0);
  assert.equal(settled.updatedProfile.missionStats.totalSini, 0);
  assert.equal(settled.updatedProfile.missionStats.totalRekebots, 0);
  assert.equal(settled.updatedProfile.missionStats.totalJumps, 0);
  assert.equal(settled.updatedProfile.missionStats.totalSlides, 0);
  assert.equal(settled.updatedProfile.missionStats.totalLaneChanges, 0);
  assert.equal(settled.updatedProfile.missionStats.totalPowerups, 0);

  // Re-evaluating the already-completed locked Set 1 never jumps to Set 2 or double-awards bonus
  const repeat = applyRunToProfile(settled.updatedProfile, oversizedRun, 1);
  assert.equal(repeat.newlyCompletedMissions.length, 0);
  assert.equal(repeat.setCompleted, false);
  assert.equal(repeat.bonusRekebots, 0);
  assert.equal(repeat.bonusAgelgels, 0);
  assert.equal(repeat.updatedProfile.completedMissionIds.length, 3);
  assert.equal(repeat.updatedProfile.missionStats.totalJumps, 0);
  assert.equal(repeat.updatedProfile.missionStats.totalSlides, 0);
  assert.equal(repeat.updatedProfile.missionStats.totalPowerups, 0);
});

test('auntie starts in camera frame, slowly gets outpaced, surges on unshielded hit, and catches on second hit', () => {
  const pursuit = createInitialAuntiePursuit(0);
  assert.equal(pursuit.z, AUNTIE_CLOSE_Z);
  // Early hit within initial chase window catches runner immediately
  assert.equal(resolveUnshieldedObstacleHit({ ...pursuit }), 'gameover');

  // After ~5 seconds of clean running, Auntie is outpaced behind camera frame (z > 4.15)
  for (let i = 0; i < 160; i++) {
    stepAuntiePursuit(pursuit, 0, i * 0.05, 0.05);
  }
  assert.ok(pursuit.z > 7.5 && pursuit.z <= AUNTIE_OUTPACED_Z);

  // Hitting an obstacle without shield while Auntie is outpaced causes her to surge closer into frame
  const hitResult = resolveUnshieldedObstacleHit(pursuit);
  assert.equal(hitResult, 'surge');
  for (let i = 0; i < 40; i++) {
    stepAuntiePursuit(pursuit, 0, 8 + i * 0.05, 0.05);
  }
  assert.ok(pursuit.z < 3.0);

  // Hitting another obstacle while she is surging close triggers gameover
  assert.equal(resolveUnshieldedObstacleHit(pursuit), 'gameover');
});

test('rekebots spawn high in the air, follow multiplier distance intervals, and require jumping', () => {
  assert.ok(REKEBOT_AIR_Y >= 2.4);
  assert.equal(getRekebotSpawnIntervalMeters(1), 1000);
  assert.equal(getRekebotSpawnIntervalMeters(2), 950);
  assert.equal(getRekebotSpawnIntervalMeters(3), 900);
  assert.equal(getRekebotSpawnIntervalMeters(16), 250);
  assert.equal(getRekebotSpawnIntervalMeters(17), 200);
  assert.equal(getRekebotSpawnIntervalMeters(30), 200);

  // Random chunks without explicit Rekebot flag never spawn Rekebots
  for (let i = 0; i < 100; i++) {
    const p = generateTrackPattern(i * 25, Math.random, false);
    assert.equal(p.collectibles.some((c) => c.kind === 'rekebot'), false);
  }
  // Scheduled Rekebot chunks always include 1 airborne Rekebot
  const scheduled = generateTrackPattern(1000, Math.random, true);
  const rek = scheduled.collectibles.find((c) => c.kind === 'rekebot');
  assert.ok(rek && rek.y === REKEBOT_AIR_Y);

  // Running on the ground underneath a Rekebot never collects it
  assert.equal(canCollectItem('rekebot', 0, false, REKEBOT_AIR_Y, 0, 0), false);
  // Jumping up into range collects the high Rekebot
  assert.equal(canCollectItem('rekebot', 1.85, true, REKEBOT_AIR_Y, 0.1, 0.1), true);
  // Grounded Sini cups are still collectible while running
  assert.equal(canCollectItem('sini', 0, false, 0.72, 0.1, 0.1), true);
});

test('runner character unlock costs match configured prices', () => {
  const byId = Object.fromEntries(RUNNER_CHARACTERS.map((c) => [c.id, c.costSini]));
  assert.equal(byId.abebe, 0);
  assert.equal(byId.selam, 2000);
  assert.equal(byId.dawit, 4500);
});

test('six-state runner transitions handle ease-out dodge, landing squash, fast-drop roll, and stumble recovery', () => {
  const s = createInitialRunnerPhysics();

  // Lateral dodge: deterministic 6-10 frame ease-out with settle overshoot tail
  assert.equal(shiftLane(s, 1), true);
  assert.equal(s.dodgeDir, 1);
  assert.equal(s.dodgeElapsed, 0);
  stepRunnerPhysics(s, DODGE_DURATION * 0.5);
  assert.ok(s.x > LANE_POSITIONS[1] && s.x < LANE_POSITIONS[2]);
  // Ease-out travels > 75% of the distance by halfway through
  assert.ok(s.x / LANE_POSITIONS[2] > 0.75);
  stepRunnerPhysics(s, DODGE_DURATION * 0.5);
  assert.equal(s.x, LANE_POSITIONS[2]);
  assert.equal(s.dodgeSettleTimer, DODGE_SETTLE_DURATION);
  stepRunnerPhysics(s, DODGE_SETTLE_DURATION);
  assert.equal(s.dodgeDir, 0);

  // Jump -> landing squash recovery
  assert.equal(triggerJump(s), true);
  assert.equal(s.jumpElapsed, 0);
  stepRunnerPhysics(s, 0.05);
  assert.ok(s.y > 0.4);
  assert.ok(s.jumpElapsed > 0);
  // Step until landing
  let landed = false;
  for (let i = 0; i < 60 && !landed; i++) {
    landed = stepRunnerPhysics(s, 1 / 60).landed;
  }
  assert.equal(landed, true);
  assert.ok(s.landRecoveryTimer > 0 && s.landRecoveryTimer <= LAND_RECOVERY_DURATION);

  // Airborne fast-drop cancels jump straight into full 360-degree roll on landing
  assert.equal(triggerJump(s), true);
  stepRunnerPhysics(s, 0.1);
  assert.equal(triggerSlide(s), false);
  assert.equal(s.fastDropping, true);
  let slid = false;
  for (let i = 0; i < 40 && !slid; i++) {
    slid = stepRunnerPhysics(s, 1 / 60).slidFromBuffer;
  }
  assert.equal(slid, true);
  assert.equal(s.fastDropping, false);
  assert.equal(s.isSliding, true);
  assert.ok(s.slideTimer > 0 && s.slideTimer <= SLIDE_DURATION);
  assert.equal(stepRunnerPhysics(s, SLIDE_DURATION).rollEnded, true);
  assert.equal(s.isSliding, false);

  // Stumble trigger stores contact side and recovers cleanly
  triggerStumble(s, -1);
  assert.equal(s.stumbleSide, -1);
  assert.equal(s.stumbleTimer, STUMBLE_DURATION);
  stepRunnerPhysics(s, STUMBLE_DURATION);
  assert.equal(s.stumbleTimer, 0);
});

test('bajaj hits resolve Nitro phase-through, Teff Shield block, instant gameover, and 4 crash scenarios', () => {
  // Outcome matrix
  assert.equal(resolveBajajHitOutcome(true, false), 'phase_through');
  assert.equal(resolveBajajHitOutcome(true, true), 'phase_through');
  assert.equal(resolveBajajHitOutcome(false, true), 'shield_block');
  assert.equal(resolveBajajHitOutcome(false, false), 'instant_gameover');

  // 1. Frontal head-on crash
  assert.deepEqual(
    classifyBajajCrashScenario({
      runnerX: 0,
      runnerY: 0,
      bajajX: 0,
      isJumping: false,
      isSliding: false,
      fastDropping: false,
      dodgeDir: 0,
      laneVelocity: 0,
    }),
    { scenario: 'frontal', side: 1 },
  );

  // 2. Side-swipe lane-dodge crash (pushed away from Bajaj center)
  assert.deepEqual(
    classifyBajajCrashScenario({
      runnerX: -0.65,
      runnerY: 0,
      bajajX: 0,
      isJumping: false,
      isSliding: false,
      fastDropping: false,
      dodgeDir: 1,
      laneVelocity: 9.5,
    }),
    { scenario: 'side', side: -1 },
  );

  // 3. Mid-jump airborne windshield/roof crash
  assert.deepEqual(
    classifyBajajCrashScenario({
      runnerX: 0.4,
      runnerY: 1.2,
      bajajX: 0,
      isJumping: true,
      isSliding: false,
      fastDropping: false,
      dodgeDir: 0,
      laneVelocity: 0,
    }),
    { scenario: 'airborne', side: 1 },
  );

  // 4. Low slide/fast-drop crash takes highest priority
  assert.deepEqual(
    classifyBajajCrashScenario({
      runnerX: 0.25,
      runnerY: 0.6,
      bajajX: 0,
      isJumping: true,
      isSliding: false,
      fastDropping: true,
      dodgeDir: 1,
      laneVelocity: 8,
    }),
    { scenario: 'slide', side: 1 },
  );
});

test('auntie dodges tall hazards, jumps carts, slides arches, fast-drops, and safely mirrors runner moves', () => {
  // 1. Parked Bajaj ahead in center lane -> Auntie banks to an open safe lane
  const a1 = createInitialAuntiePursuit(0);
  a1.x = 0;
  a1.lane = 1;
  a1.targetX = 0;
  stepAuntiePursuit(
    a1,
    0,
    0.1,
    0.05,
    [
      { lane: 1, x: LANE_POSITIONS[1], z: a1.z - 2.2, kind: 'bajaj_parked' },
      { lane: 0, x: LANE_POSITIONS[0], z: a1.z - 2.4, kind: 'stacked_burlap' },
    ],
    18,
  );
  assert.equal(a1.dodgeDir, 1);
  assert.equal(a1.lane, 2); // only open lane when center & left are blocked
  assert.equal(a1.mood, 'dodge');

  // 2. Market cart ahead -> Auntie jumps cleanly
  const a2 = createInitialAuntiePursuit(0);
  a2.x = 0;
  stepAuntiePursuit(
    a2,
    0,
    0.1,
    0.05,
    [{ lane: 1, x: 0, z: a2.z - 2.0, kind: 'market_cart' }],
    16,
  );
  assert.equal(a2.isJumping, true);
  assert.equal(a2.mood, 'jump');
  assert.ok(a2.y > 0);

  // 3. Overhead woven arch while airborne -> Auntie fast-drops and transitions into low slide on landing
  stepAuntiePursuit(
    a2,
    0,
    0.2,
    0.016,
    [{ lane: 1, x: 0, z: a2.z - 1.5, kind: 'woven_arch' }],
    16,
  );
  assert.equal(a2.fastDropping, true);
  assert.equal(a2.mood, 'slide');
  for (let i = 0; i < 30 && a2.isJumping; i++) {
    stepAuntiePursuit(a2, 0, 0.25 + i * 0.016, 0.016, [], 16);
  }
  assert.equal(a2.isJumping, false);
  assert.equal(a2.isSliding, true);
  assert.equal(a2.mood, 'slide');

  // 4. Delayed player mirroring fires after delay on open road
  const a3 = createInitialAuntiePursuit(0);
  queueAuntieMirroredAction(a3, 'jump', 1.0);
  stepAuntiePursuit(a3, 0, 1.05, 0.05, [], 15);
  assert.equal(a3.isJumping, false);
  stepAuntiePursuit(a3, 0, 1.0 + AUNTIE_MIRROR_DELAY_SEC + 0.01, 0.02, [], 15);
  assert.equal(a3.isJumping, true);

  // 5. Mirroring into a tall Bajaj is blocked for safety
  const a4 = createInitialAuntiePursuit(0);
  a4.x = 0;
  a4.lane = 1;
  queueAuntieMirroredAction(a4, 'lane_right', 1.0);
  stepAuntiePursuit(
    a4,
    0,
    1.0 + AUNTIE_MIRROR_DELAY_SEC + 0.02,
    0.02,
    [{ lane: 2, x: LANE_POSITIONS[2], z: a4.z - 1.5, kind: 'bajaj_parked' }],
    15,
  );
  assert.notEqual(a4.lane, 2);
});

test('sini collectible pipeline covers idle wave/shadow, expanded collider, pop, magnet unlatch+pull, and Bezier HUD convergence', () => {
  // 1. Spin rate strictly inside 180-270 deg/sec, consecutive phase shift creates rolling wave, high Sini shrinks shadow
  assert.ok(SINI_SPIN_SPEED_RAD >= Math.PI && SINI_SPIN_SPEED_RAD <= Math.PI * 1.5);
  const lowA = computeSiniIdlePose(0.72, 1.0, 0.0, 0.016);
  const lowB = computeSiniIdlePose(0.72, 1.0, 1.4, 0.016);
  assert.notEqual(lowA.bobOffset, lowB.bobOffset);
  const highArc = computeSiniIdlePose(2.15, 1.0, 0.0, 0.016);
  assert.ok(highArc.shadowScale < lowA.shadowScale);
  assert.ok(highArc.shadowOpacity < lowA.shadowOpacity);

  // 2. Expanded forgiving collider captures edge grazing Sini without loosening Rekebot jump rule
  assert.equal(canCollectItem('sini', 0, false, 0.72, 1.15, 1.25), true);
  assert.equal(canCollectItem('rekebot', 0, false, 2.55, 0, 0), false);

  // 3. Contact scale pop peaks near 1.25x mid-pop
  assert.ok(evaluateSiniPopScale(0.55) >= 1.24 && evaluateSiniPopScale(0.55) <= 1.26);

  // 4. Buna Magnet: outward unlatch kick first, then aggressive ease-in acceleration with tilt toward runner
  const unlatch = stepSiniMagnetMotion({
    x: 2.2,
    y: 0.72,
    z: -4.0,
    unlatchDirX: 1,
    unlatchDirY: 0.5,
    unlatchDirZ: -0.5,
    magnetElapsed: 0.02,
    targetX: 0,
    targetY: 0.88,
    targetZ: 0,
    dt: 0.016,
  });
  assert.ok(unlatch.x > 2.2 && unlatch.y > 0.72); // outward/upward unlatch anticipation
  assert.equal(unlatch.arrived, false);

  const whip = stepSiniMagnetMotion({
    x: 2.2,
    y: 0.9,
    z: -2.0,
    unlatchDirX: 1,
    unlatchDirY: 0.5,
    unlatchDirZ: -0.5,
    magnetElapsed: SINI_MAGNET_UNLATCH_DURATION + 0.16,
    targetX: -2.2,
    targetY: 1.5,
    targetZ: 0,
    dt: 0.032,
  });
  assert.ok(whip.x < 2.2 && whip.z > -2.0);
  assert.ok(Math.abs(whip.tiltZ) > 0.1);
  assert.ok(whip.spinSpeedMultiplier > 2.5);

  // 5. Quadratic Bezier HUD flight bows outward/downward first, then lands cleanly at top-left HUD icon
  const start = evaluateSiniFlightBezier(200, 520, 40, 68, 0, 1, 400, 800);
  const mid = evaluateSiniFlightBezier(200, 520, 40, 68, 0.25, 1, 400, 800);
  const end = evaluateSiniFlightBezier(200, 520, 40, 68, 1, 1, 400, 800);
  assert.ok(mid.x > start.x || mid.y > 420); // curved bow rather than straight diagonal snap
  assert.ok(Math.hypot(end.x - 40, end.y - 68) < 0.01);
  assert.ok(end.scale < mid.scale && mid.scale < start.scale);
});

test('all power-ups including Magnet Tena Adam spawn high in the air and require jumping to collect', () => {
  assert.ok(POWERUP_AIR_Y >= 2.4);
  assert.equal(getPowerUpSpawnY('teff_shield'), POWERUP_AIR_Y);
  assert.equal(getPowerUpSpawnY('jebena_boost'), POWERUP_AIR_Y);
  assert.equal(getPowerUpSpawnY('buna_magnet'), POWERUP_AIR_Y);

  // Ground running never collects airborne Shield, Nitro, or Magnet Tena Adam
  assert.equal(canCollectItem('powerup', 0, false, POWERUP_AIR_Y, 0, 0, 'teff_shield'), false);
  assert.equal(canCollectItem('powerup', 0, false, POWERUP_AIR_Y, 0, 0, 'jebena_boost'), false);
  assert.equal(canCollectItem('powerup', 0, false, POWERUP_AIR_Y, 0, 0, 'buna_magnet'), false);
  // Jumping up into range collects all airborne power-ups cleanly
  assert.equal(canCollectItem('powerup', 1.85, true, POWERUP_AIR_Y, 0.1, 0.1, 'teff_shield'), true);
  assert.equal(canCollectItem('powerup', 1.85, true, POWERUP_AIR_Y, 0.1, 0.1, 'jebena_boost'), true);
  assert.equal(canCollectItem('powerup', 1.85, true, POWERUP_AIR_Y, 0.1, 0.1, 'buna_magnet'), true);

  // Pattern generator places all spawned power-ups at POWERUP_AIR_Y
  let seenAirPowerup = false;
  for (let i = 0; i < 400; i++) {
    const p = generateTrackPattern(i * 25, Math.random, false);
    for (const c of p.collectibles) {
      if (c.kind === 'powerup') {
        assert.equal(c.y, POWERUP_AIR_Y);
        seenAirPowerup = true;
      }
    }
  }
  assert.equal(seenAirPowerup, true);
});

test('speed increases smoothly by 10% every 1 minute of running with no upper limit', () => {
  const s0 = getSpeedForRunTime(0);
  const s1m = getSpeedForRunTime(60);
  const s2m = getSpeedForRunTime(120);
  const s3m = getSpeedForRunTime(180);
  const s15m = getSpeedForRunTime(900);
  const s25m = getSpeedForRunTime(1500);

  assert.ok(Math.abs(s1m / s0 - 1.1) < 1e-6);
  assert.ok(Math.abs(s2m / s1m - 1.1) < 1e-6);
  assert.ok(Math.abs(s3m / s2m - 1.1) < 1e-6);
  assert.ok(s15m > 50);
  assert.ok(s25m > s15m);
});

test('track patterns reduce Sini spawn by 50%, keeping straight 3-5 streaks and 1m-3m bridges', () => {
  let sawGapBridge = false;
  let sawZeroSiniChunk = false;
  let totalSinis = 0;
  const sampleCount = 500;
  const observedBridgeSteps = new Set<number>();

  for (let i = 0; i < sampleCount; i++) {
    const pattern = generateTrackPattern(i * 20);
    const sinis = pattern.collectibles
      .filter((c) => c.kind === 'sini')
      .sort((a, b) => b.zOffset - a.zOffset);
    totalSinis += sinis.length;

    if (sinis.length === 0) {
      sawZeroSiniChunk = true;
      continue;
    }

    const primaryStreak = sinis.filter((s) => s.zOffset >= -6.5);
    const bridgeStreak = sinis.filter((s) => s.zOffset < -7.5);

    if (primaryStreak.length > 0) {
      assert.ok(
        primaryStreak.length >= SINI_MIN_STREAK && primaryStreak.length <= SINI_MAX_STREAK,
        `Expected 3-5 primary Sini, got ${primaryStreak.length}`,
      );
      const lane0 = primaryStreak[0].lane;
      for (let k = 0; k < primaryStreak.length; k++) {
        assert.equal(primaryStreak[k].x, undefined);
        assert.equal(primaryStreak[k].lane, lane0);
        if (k > 0) {
          const dz = Math.abs(primaryStreak[k - 1].zOffset - primaryStreak[k].zOffset);
          assert.ok(Math.abs(dz - SINI_ROW_SPACING) < 0.01);
        }
      }
    }

    if (bridgeStreak.length > 0) {
      sawGapBridge = true;
      assert.ok(
        bridgeStreak.length >= SINI_MIN_STREAK && bridgeStreak.length <= SINI_MAX_STREAK,
        `Expected 3-5 bridge Sini, got ${bridgeStreak.length}`,
      );
      const bridgeLane = bridgeStreak[0].lane;
      for (let k = 0; k < bridgeStreak.length; k++) {
        assert.equal(bridgeStreak[k].x, undefined);
        assert.equal(bridgeStreak[k].lane, bridgeLane);
        if (k > 0) {
          const dz = Math.abs(bridgeStreak[k - 1].zOffset - bridgeStreak[k].zOffset);
          assert.ok(
            dz >= SINI_BRIDGE_MIN_SPACING - 0.001 && dz <= SINI_BRIDGE_MAX_SPACING + 0.001,
            `Expected 1m-3m bridge Sini spacing, got ${dz}`,
          );
          observedBridgeSteps.add(Math.round(dz * 10));
        }
      }
    }

    for (const s of sinis) {
      const sx = s.x ?? LANE_POSITIONS[s.lane];
      for (const obs of pattern.obstacles) {
        if (obs.kind === 'bajaj_parked' || obs.kind === 'stacked_burlap') {
          const ox = LANE_POSITIONS[obs.lane];
          if (Math.abs(s.zOffset - obs.zOffset) < 1.5) {
            assert.ok(Math.abs(sx - ox) > 1.8, 'Sini spawned inside a tall obstacle');
          }
        }
      }
    }
  }

  // Average Sini per chunk should reflect +10% increase over 33% (~2.9 avg)
  assert.ok(Math.abs(SINI_PRIMARY_SPAWN_CHANCE - 0.363) < 1e-6);
  assert.ok(Math.abs(SINI_BRIDGE_SPAWN_CHANCE - 0.363) < 1e-6);
  const avgPerChunk = totalSinis / sampleCount;
  assert.ok(avgPerChunk >= 2.2 && avgPerChunk <= 3.6, `Unexpected avg Sini/chunk: ${avgPerChunk}`);
  assert.equal(sawGapBridge, true);
  assert.equal(sawZeroSiniChunk, true);
  assert.ok(observedBridgeSteps.size >= 6, 'Bridge spacing should vary randomly across 1m-3m');

  // Verify obstacle-aware bridge spacing adapts between tall recovery vs jump/slide momentum
  const tallStep = computeBridgeSiniSpacing(
    [{ lane: 0, kind: 'bajaj_parked', zOffset: 0 }],
    16,
    4,
    () => 0.5,
  );
  const cartStep = computeBridgeSiniSpacing(
    [{ lane: 0, kind: 'market_cart', zOffset: 0 }],
    16,
    4,
    () => 0.5,
  );
  assert.ok(tallStep > cartStep);
  assert.ok(tallStep >= 1.75 && tallStep <= 3.0);
  assert.ok(cartStep >= 1.2 && cartStep <= 2.45);
});

test('game difficulty escalates every 2 minutes while guaranteeing passability and reaction window', () => {
  assert.equal(getDifficultyTierForRunTime(0), 0);
  assert.equal(getDifficultyTierForRunTime(119), 0);
  assert.equal(getDifficultyTierForRunTime(120), 1);
  assert.equal(getDifficultyTierForRunTime(240), 2);
  assert.equal(getDifficultyTierForRunTime(360), 3);

  // Spacing tightens cleanly at higher 2-minute tiers while preserving >= 1.05s reaction gap
  const s0 = getSpeedForRunTime(0);
  const gapTier0 = getObstacleSpacingForSpeed(s0, 0, 0);
  const gapTier2 = getObstacleSpacingForSpeed(s0, 0, 240);
  assert.ok(gapTier2 < gapTier0);
  assert.ok(gapTier2 / s0 >= 1.049);

  let obsCountTier0 = 0;
  let obsCountTier3 = 0;
  let sawThreeLaneGauntlet = false;
  for (let i = 0; i < 300; i++) {
    const p0 = generateTrackPattern(200, Math.random, false, s0, 0);
    const p3 = generateTrackPattern(200, Math.random, false, getSpeedForRunTime(360), 360);
    assert.equal(isPatternPassable(p0.obstacles), true);
    assert.equal(isPatternPassable(p3.obstacles), true);
    obsCountTier0 += p0.obstacles.length;
    obsCountTier3 += p3.obstacles.length;
    if (p3.obstacles.length === 3) {
      sawThreeLaneGauntlet = true;
    }
    // No Sini inside tall obstacles even in 3-lane gauntlets
    for (const s of p3.collectibles.filter((c) => c.kind === 'sini')) {
      for (const obs of p3.obstacles) {
        if ((obs.kind === 'bajaj_parked' || obs.kind === 'stacked_burlap') && Math.abs(s.zOffset - obs.zOffset) < 1.5) {
          assert.notEqual(s.lane, obs.lane);
        }
      }
    }
  }
  assert.ok(obsCountTier3 > obsCountTier0);
  assert.equal(sawThreeLaneGauntlet, true);
});

test('power-up durations scale correctly per upgrade level up to level 5', () => {
  assert.equal(getPowerUpDuration('buna_magnet', 0), 8.0);
  assert.equal(getPowerUpDuration('buna_magnet', 1), 13.0);
  assert.equal(getPowerUpDuration('buna_magnet', 5), 33.0);
  // Clamping
  assert.equal(getPowerUpDuration('buna_magnet', -1), 8.0);
  assert.equal(getPowerUpDuration('buna_magnet', 10), 33.0);

  assert.equal(getPowerUpDuration('jebena_boost', 0), 5.0);
  assert.equal(getPowerUpDuration('jebena_boost', 1), 10.0);
  assert.equal(getPowerUpDuration('jebena_boost', 5), 30.0);

  assert.equal(getPowerUpDuration('teff_shield', 0), 10.0);
  assert.equal(getPowerUpDuration('teff_shield', 1), 15.0);
  assert.equal(getPowerUpDuration('teff_shield', 5), 35.0);
});

test('power-up upgrade costs follow calibrated tier costs and cap at max level', () => {
  assert.equal(getPowerUpUpgradeCost(0), 250);
  assert.equal(getPowerUpUpgradeCost(1), 500);
  assert.equal(getPowerUpUpgradeCost(2), 1000);
  assert.equal(getPowerUpUpgradeCost(3), 2000);
  assert.equal(getPowerUpUpgradeCost(4), 4000);
  assert.equal(getPowerUpUpgradeCost(5), null);
  assert.equal(getPowerUpUpgradeCost(6), null);
});

test('upgradePowerUp service enforces balances, deducts costs, and increments levels', () => {
  let profile = createDefaultProfile('test_user', 'Tester');
  profile.totalSini = 700;

  // Level 0 -> 1 costs 250
  const step1 = upgradePowerUp(profile, 'buna_magnet');
  assert.equal(step1.success, true);
  assert.equal(step1.updatedProfile.powerUpLevels.buna_magnet, 1);
  assert.equal(step1.updatedProfile.totalSini, 450);

  // Level 1 -> 2 costs 500 (balance 450 is insufficient)
  const step2 = upgradePowerUp(step1.updatedProfile, 'buna_magnet');
  assert.equal(step2.success, false);
  assert.equal(step2.updatedProfile.powerUpLevels.buna_magnet, 1);
  assert.equal(step2.updatedProfile.totalSini, 450);

  // With enough Sini, upgrade further
  profile = { ...step1.updatedProfile, totalSini: 10000 };
  const step3 = upgradePowerUp(profile, 'buna_magnet'); // to 2
  const step4 = upgradePowerUp(step3.updatedProfile, 'buna_magnet'); // to 3
  const step5 = upgradePowerUp(step4.updatedProfile, 'buna_magnet'); // to 4
  const step6 = upgradePowerUp(step5.updatedProfile, 'buna_magnet'); // to 5 (max)
  assert.equal(step6.updatedProfile.powerUpLevels.buna_magnet, 5);

  // Trying to upgrade past max level returns failure
  const stepMax = upgradePowerUp(step6.updatedProfile, 'buna_magnet');
  assert.equal(stepMax.success, false);
  assert.equal(stepMax.updatedProfile.powerUpLevels.buna_magnet, 5);
});

test('surprise box costs 300 Sini and generates only 1-3 Rekebots or 300-1000 Sini in steps of 100 with higher gifts rarer', () => {
  assert.equal(SURPRISE_BOX_COST_SINI, 300);

  const allowedSiniAmounts = new Set([300, 400, 500, 600, 700, 800, 900, 1000]);
  const allowedRekebotAmounts = new Set([1, 2, 3]);

  const siniCounts: Record<number, number> = {};
  const rekebotCounts: Record<number, number> = {};

  for (let i = 0; i < 2000; i++) {
    const reward = rollSurpriseBoxReward();
    if (reward.type === 'sini') {
      assert.ok(allowedSiniAmounts.has(reward.amount), `Invalid Sini amount: ${reward.amount}`);
      assert.equal(reward.amount % 100, 0, `Sini amount not in 100 gap: ${reward.amount}`);
      siniCounts[reward.amount] = (siniCounts[reward.amount] ?? 0) + 1;
    } else {
      assert.ok(allowedRekebotAmounts.has(reward.amount), `Invalid Rekebot amount: ${reward.amount}`);
      rekebotCounts[reward.amount] = (rekebotCounts[reward.amount] ?? 0) + 1;
    }
  }

  // Higher gifts are rarer:
  // 300/400 Sini should be substantially more common than 1000 Sini
  assert.ok((siniCounts[300] ?? 0) > (siniCounts[1000] ?? 0));
  assert.ok((siniCounts[400] ?? 0) > (siniCounts[900] ?? 0));
  // 1 Rekebot should be more common than 3 Rekebots
  assert.ok((rekebotCounts[1] ?? 0) > (rekebotCounts[3] ?? 0));
});

test('purchaseSurpriseBox service deducts 300 Sini and deposits reward', () => {
  const poorProfile = createDefaultProfile('p1', 'Poor Runner');
  poorProfile.totalSini = 200;
  const failRes = purchaseSurpriseBox(poorProfile);
  assert.equal(failRes.success, false);
  assert.equal(failRes.updatedProfile.totalSini, 200);

  const richProfile = createDefaultProfile('p2', 'Rich Runner');
  richProfile.totalSini = 1000;
  richProfile.totalRekebots = 5;

  // Deterministic mock reward test with predictable rng
  // First entry in SURPRISE_BOX_LOOT_TABLE is 300 Sini (weight 26 out of 100, so rng = 0.05 rolls 300 Sini)
  const roll300 = purchaseSurpriseBox(richProfile, () => 0.05);
  assert.equal(roll300.success, true);
  assert.equal(roll300.reward?.type, 'sini');
  assert.equal(roll300.reward?.amount, 300);
  // Net change: -300 + 300 = 1000
  assert.equal(roll300.updatedProfile.totalSini, 1000);

  // Roll Rekebot reward (3 Rekebots is in the final range 99.0 to 100.0, e.g. rng = 0.999)
  const rollRekebot = purchaseSurpriseBox(richProfile, () => 0.999);
  assert.equal(rollRekebot.success, true);
  assert.equal(rollRekebot.reward?.type, 'rekebot');
  assert.equal(rollRekebot.reward?.amount, 3);
  // Net change: -300 Sini, +3 Rekebots -> 700 Sini, 8 Rekebots
  assert.equal(rollRekebot.updatedProfile.totalSini, 700);
  assert.equal(rollRekebot.updatedProfile.totalRekebots, 8);
});

test('concurrent 3-slot power-up stack runs all 3 buffs, refreshes matching slots, and evicts soonest-expiring on a 4th distinct buff', () => {
  assert.equal(MAX_ACTIVE_POWERUPS, 3);

  let stack = createInitialPowerUpStack();
  assert.equal(stack.slots.length, 0);

  // (a) Activate all 3 distinct power-up types simultaneously
  stack = activatePowerUpInStack(stack, 'buna_magnet', 8.0);
  stack = activatePowerUpInStack(stack, 'jebena_boost', 5.5);
  stack = activatePowerUpInStack(stack, 'teff_shield', 10.0);

  assert.equal(stack.slots.length, 3);
  assert.equal(hasActivePowerUp(stack, 'buna_magnet'), true);
  assert.equal(hasActivePowerUp(stack, 'jebena_boost'), true);
  assert.equal(hasActivePowerUp(stack, 'teff_shield'), true);
  // Soonest-expiring slot (jebena_boost 5.5s) leads primary compat snapshot
  assert.equal(stack.slots[0].type, 'jebena_boost');
  assert.equal(getPrimaryActivePowerUp(stack).type, 'jebena_boost');

  // Tick 3.0s independently across all 3 slots (3 active slots * 3.0s = 9.0 active seconds = +45 score)
  let ticked = tickPowerUpStack(stack, 3.0);
  stack = ticked.next;
  assert.equal(ticked.expiredTypes.length, 0);
  assert.equal(ticked.activeSeconds, 9.0);
  assert.equal(ticked.activeSeconds * SCORE_PER_POWERUP_SECOND, 45);
  assert.equal(stack.slots[0].type, 'jebena_boost');
  assert.equal(stack.slots[0].remaining, 2.5);
  assert.equal(stack.slots[1].type, 'buna_magnet');
  assert.equal(stack.slots[1].remaining, 5.0);
  assert.equal(stack.slots[2].type, 'teff_shield');
  assert.equal(stack.slots[2].remaining, 7.0);

  // (b) Picking up a matching slot resets it back to full upgraded duration without exceeding 3
  stack = activatePowerUpInStack(stack, 'jebena_boost', 5.5);
  assert.equal(stack.slots.length, 3);
  assert.equal(stack.slots.find((s) => s.type === 'jebena_boost')?.remaining, 5.5);

  // (c) Deterministic eviction of soonest-expiring slot when a 4th distinct power-up is picked up while 3 are active
  // Currently remaining: buna_magnet (5.0s), jebena_boost (5.5s), teff_shield (7.0s) -> buna_magnet is soonest!
  const fourthType = 'extra_boost' as unknown as import('./types').PowerUpType;
  const evictedStack = activatePowerUpInStack(stack, fourthType, 9.0, 3);
  assert.equal(evictedStack.slots.length, 3);
  assert.equal(hasActivePowerUp(evictedStack, 'buna_magnet'), false);
  assert.equal(hasActivePowerUp(evictedStack, 'jebena_boost'), true);
  assert.equal(hasActivePowerUp(evictedStack, 'teff_shield'), true);
  assert.equal(hasActivePowerUp(evictedStack, fourthType), true);

  // Consuming Gasha Shield removes only teff_shield while keeping magnet & nitro active
  stack = consumePowerUpInStack(stack, 'teff_shield');
  assert.equal(stack.slots.length, 2);
  assert.equal(hasActivePowerUp(stack, 'teff_shield'), false);
  assert.equal(hasActivePowerUp(stack, 'buna_magnet'), true);
  assert.equal(hasActivePowerUp(stack, 'jebena_boost'), true);

  // Independent expiration drains each remaining slot cleanly (buna_magnet caps at its remaining 5.0s, teff_shield already removed -> wait: stack now has buna_magnet 5.0s & jebena_boost 5.5s -> 5.0 + 5.1 = 10.1 active seconds)
  ticked = tickPowerUpStack(stack, 5.1);
  assert.deepEqual(ticked.expiredTypes, ['buna_magnet']);
  assert.ok(Math.abs(ticked.activeSeconds - 10.1) < 1e-9);
  stack = ticked.next;
  assert.equal(stack.slots.length, 1);
  assert.equal(stack.slots[0].type, 'jebena_boost');

  ticked = tickPowerUpStack(stack, 0.5);
  assert.deepEqual(ticked.expiredTypes, ['jebena_boost']);
  assert.equal(ticked.next.slots.length, 0);
  assert.equal(getPrimaryActivePowerUp(ticked.next).type, null);
});

test('HUD drain bars calculate right-to-left progress, map green->amber->red colors, and flag final 20% urgency with no countdown text', () => {
  // (d) Right-to-left normalized progress calculation
  assert.equal(computePowerUpProgress(8, 8), 1);
  assert.equal(computePowerUpProgress(4, 8), 0.5);
  assert.equal(computePowerUpProgress(1, 10), 0.1);
  assert.equal(computePowerUpProgress(-1, 8), 0);
  assert.equal(computePowerUpProgress(12, 8), 1);

  // (e) Green (1.0) -> Amber/Yellow (0.5) -> Red (0.0) RGB mapping
  const fullRgb = getDrainBarColorChannels(1.0);
  assert.deepEqual(fullRgb, { r: 34, g: 197, b: 94 });
  assert.equal(interpolateDrainBarColor(1.0), 'rgb(34, 197, 94)');

  const midRgb = getDrainBarColorChannels(0.5);
  assert.deepEqual(midRgb, { r: 234, g: 179, b: 8 });
  assert.equal(interpolateDrainBarColor(0.5), 'rgb(234, 179, 8)');

  const lowRgb = getDrainBarColorChannels(0.0);
  assert.deepEqual(lowRgb, { r: 239, g: 68, b: 68 });
  assert.equal(interpolateDrainBarColor(0.0), 'rgb(239, 68, 68)');

  // View-model sorting & final 20% visual urgency flag (no countdownLabel/seconds fields)
  const bars = buildHudDrainBars([
    { type: 'buna_magnet', remaining: 6.4, duration: 8.0, sequence: 1 },
    { type: 'jebena_boost', remaining: 1.0, duration: 5.5, sequence: 2 },
    { type: 'teff_shield', remaining: 5.0, duration: 10.0, sequence: 3 },
  ]);

  assert.equal(bars.length, 3);
  assert.equal(bars[0].type, 'jebena_boost');
  assert.equal(bars[0].isUrgent, true);
  assert.ok(bars[0].progress <= POWERUP_URGENCY_RATIO);
  assert.equal('countdownLabel' in bars[0], false);

  assert.equal(bars[1].type, 'teff_shield');
  assert.equal(bars[1].progress, 0.5);
  assert.equal(bars[1].barColor, 'rgb(234, 179, 8)');
  assert.equal(bars[1].isUrgent, false);

  assert.equal(bars[2].type, 'buna_magnet');
  assert.equal(bars[2].progress, 0.8);
  assert.equal(bars[2].isUrgent, false);
});

test('multi-language HUD labels cover en, am, ar (RTL), and all configured locales cleanly', () => {
  const rtlCodes = LANGUAGE_OPTIONS.filter((opt) => opt.dir === 'rtl').map((opt) => opt.code);
  assert.deepEqual(rtlCodes, ['ar']);

  for (const opt of LANGUAGE_OPTIONS) {
    const dict = TRANSLATIONS[opt.code];
    assert.ok(dict.score.trim().length > 0);
    assert.ok(dict.powerUpMagnet.trim().length > 0);
    assert.ok(dict.powerUpNitro.trim().length > 0);
    assert.ok(dict.powerUpShield.trim().length > 0);
  }
});

test('sini abundance increases by 2% for every 1000m run and caps spawn chance at 1.0', () => {
  assert.equal(SINI_ABUNDANCE_STEP_METERS, 1000);
  assert.equal(SINI_ABUNDANCE_STEP_MULTIPLIER, 1.02);

  // Under 1000m uses base abundance (1.0x)
  assert.equal(getSiniAbundanceMultiplier(-100), 1);
  assert.equal(getSiniAbundanceMultiplier(0), 1);
  assert.equal(getSiniAbundanceMultiplier(999.9), 1);

  // Discrete +2% compounding per completed 1000m
  assert.ok(Math.abs(getSiniAbundanceMultiplier(1000) - 1.02) < 1e-12);
  assert.ok(Math.abs(getSiniAbundanceMultiplier(2500) - Math.pow(1.02, 2)) < 1e-12);
  assert.ok(Math.abs(getSiniAbundanceMultiplier(10000) - Math.pow(1.02, 10)) < 1e-12);

  // Spawn chances scale accordingly and clamp at 1.0
  assert.equal(getSiniSpawnChance(SINI_PRIMARY_SPAWN_CHANCE, 0), SINI_PRIMARY_SPAWN_CHANCE);
  assert.ok(
    Math.abs(
      getSiniSpawnChance(SINI_PRIMARY_SPAWN_CHANCE, 1000) - SINI_PRIMARY_SPAWN_CHANCE * 1.02,
    ) < 1e-12,
  );
  assert.equal(getSiniSpawnChance(SINI_PRIMARY_SPAWN_CHANCE, 100000), 1);

  // Deterministic RNG check: a roll just above base chance spawns nothing at 0m, but spawns Sini at 1000m
  const between0And1k = (SINI_PRIMARY_SPAWN_CHANCE + getSiniSpawnChance(SINI_PRIMARY_SPAWN_CHANCE, 1000)) / 2;
  let calls = 0;
  const fixedRng = () => {
    calls += 1;
    // Let spawn chance checks return between0And1k; keep other rolls modest
    return between0And1k;
  };
  const at0m = generateTrackPattern(0, fixedRng);
  const at1000m = generateTrackPattern(1000, fixedRng);
  assert.ok(calls > 0);
  assert.equal(at0m.collectibles.filter((c) => c.kind === 'sini').length, 0);
  assert.ok(at1000m.collectibles.filter((c) => c.kind === 'sini').length > 0);
});

test('multiplier Sini progression enforces exact tier thresholds (1x, 2x red, 3x blue) and ~40% partial waves', () => {
  assert.equal(MULTIPLIER_SINI_TIERS.length, 6);
  assert.equal(MULTIPLIER_SINI_WAVE_PROBABILITY, 0.4);

  // Tier 0: baseline 1x only at any distance
  assert.equal(resolveActiveSiniMultiplierForDistance(0, 0), 1);
  assert.equal(resolveActiveSiniMultiplierForDistance(0, 5000), 1);

  // Tier 1: 2x Red after 2500m
  assert.equal(getMultiplierSiniRule(1).primaryThresholdMeters, 2500);
  assert.equal(resolveActiveSiniMultiplierForDistance(1, 2499), 1);
  assert.equal(resolveActiveSiniMultiplierForDistance(1, 2500), 2);

  // Tier 2: 2x Red after 2000m
  assert.equal(getMultiplierSiniRule(2).primaryThresholdMeters, 2000);
  assert.equal(resolveActiveSiniMultiplierForDistance(2, 1999), 1);
  assert.equal(resolveActiveSiniMultiplierForDistance(2, 2000), 2);

  // Tier 3: 3x Blue after 3000m (keeps 2x Red from 2000m..2999m)
  assert.equal(getMultiplierSiniRule(3).primaryThresholdMeters, 3000);
  assert.equal(resolveActiveSiniMultiplierForDistance(3, 1999), 1);
  assert.equal(resolveActiveSiniMultiplierForDistance(3, 2500), 2);
  assert.equal(resolveActiveSiniMultiplierForDistance(3, 3000), 3);

  // Tier 4: 3x Blue after 2500m (keeps 2x Red from 2000m..2499m)
  assert.equal(getMultiplierSiniRule(4).primaryThresholdMeters, 2500);
  assert.equal(resolveActiveSiniMultiplierForDistance(4, 2100), 2);
  assert.equal(resolveActiveSiniMultiplierForDistance(4, 2500), 3);

  // Tier 5: 3x Blue & 2x Red after 2000m
  assert.equal(getMultiplierSiniRule(5).primaryThresholdMeters, 2000);
  assert.equal(getMultiplierSiniRule(5).redThresholdMeters, 2000);
  assert.equal(getMultiplierSiniRule(5).blueThresholdMeters, 2000);
  assert.equal(resolveActiveSiniMultiplierForDistance(5, 1999), 1);
  assert.equal(resolveActiveSiniMultiplierForDistance(5, 2000), 3);

  // Inactive before threshold
  assert.equal(pickSiniCollectibleMultiplier(5, 1999, () => 0.1), 1);
  assert.equal(pickSiniCollectibleMultiplier(5, 1999, () => 0.3), 1);

  // When both 2x Red & 3x Blue are unlocked (Tier 5 >= 2000m):
  // 40% chance of multiplier cup, with more 2x Red (60% of boosted = 24%) and rarer 3x Blue (40% of boosted = 16%)
  assert.equal(pickSiniCollectibleMultiplier(5, 2200, () => 0.1), 2); // < 0.24 -> 2x Red
  assert.equal(pickSiniCollectibleMultiplier(5, 2200, () => 0.23), 2); // < 0.24 -> 2x Red
  assert.equal(pickSiniCollectibleMultiplier(5, 2200, () => 0.25), 3); // 0.24..0.40 -> 3x Blue
  assert.equal(pickSiniCollectibleMultiplier(5, 2200, () => 0.39), 3); // 0.24..0.40 -> 3x Blue
  assert.equal(pickSiniCollectibleMultiplier(5, 2200, () => 0.41), 1); // >= 0.40 -> 1x Yellow
  assert.equal(pickSiniCollectibleMultiplier(5, 2200, () => 0.85), 1); // >= 0.40 -> 1x Yellow

  // When only 2x Red is active (Tier 2 at 2200m or Tier 3 at 2500m):
  assert.equal(pickSiniCollectibleMultiplier(2, 2200, () => 0.2), 2);
  assert.equal(pickSiniCollectibleMultiplier(2, 2200, () => 0.39), 2);
  assert.equal(pickSiniCollectibleMultiplier(2, 2200, () => 0.41), 1);
  assert.equal(pickSiniCollectibleMultiplier(3, 2500, () => 0.1), 2);
  assert.equal(pickSiniCollectibleMultiplier(3, 2500, () => 0.45), 1);

  // Statistical distribution test over 10,000 rolls
  const counts = { 1: 0, 2: 0, 3: 0 };
  let pseudoState = 42;
  const pseudoRng = () => {
    pseudoState = (pseudoState * 9301 + 49297) % 233280;
    return pseudoState / 233280;
  };
  for (let i = 0; i < 10000; i++) {
    const mult = pickSiniCollectibleMultiplier(5, 2500, pseudoRng);
    counts[mult] += 1;
  }
  // ~60% 1x Yellow (expect 5700..6300)
  assert.ok(counts[1] > 5700 && counts[1] < 6300, `Expected ~60% 1x, got ${counts[1]}`);
  // ~24% 2x Red (expect 2100..2700)
  assert.ok(counts[2] > 2100 && counts[2] < 2700, `Expected ~24% 2x, got ${counts[2]}`);
  // ~16% 3x Blue (expect 1300..1900)
  assert.ok(counts[3] > 1300 && counts[3] < 1900, `Expected ~16% 3x, got ${counts[3]}`);
  // Confirm 2x Red is more common than 3x Blue
  assert.ok(counts[2] > counts[3], `Expected 2x Red (${counts[2]}) to exceed 3x Blue (${counts[3]})`);

  // Track patterns mix 1x, 2x, and 3x within rows
  let seqIdx = 0;
  const seqRng = () => {
    const vals = [0.1, 0.3, 0.85, 0.15, 0.28, 0.85, 0.1, 0.85, 0.35, 0.85, 0.2];
    const v = vals[seqIdx % vals.length] ?? 0.5;
    seqIdx += 1;
    return v;
  };
  const mixed2xChunks = Array.from({ length: 12 }, () =>
    generateTrackPattern(2600, seqRng, false, 18, 45, { multiplierSiniTier: 1 })
      .collectibles.filter((c) => c.kind === 'sini'),
  );
  assert.ok(
    mixed2xChunks.some(
      (chunk) => chunk.some((c) => c.siniMultiplier === 1) && chunk.some((c) => c.siniMultiplier === 2),
    ),
    'Expected at least one single streak to mix 1x and 2x Sinis together',
  );

  seqIdx = 0;
  const mixedAllChunks = Array.from({ length: 16 }, () =>
    generateTrackPattern(2600, seqRng, false, 18, 45, { multiplierSiniTier: 5 })
      .collectibles.filter((c) => c.kind === 'sini'),
  );
  assert.ok(
    mixedAllChunks.some(
      (chunk) =>
        chunk.some((c) => c.siniMultiplier === 1) &&
        chunk.some((c) => c.siniMultiplier === 2) &&
        chunk.some((c) => c.siniMultiplier === 3),
    ),
    'Expected at least one single streak to mix 1x, 2x, and 3x Sinis all together in the same row',
  );
});

test('Surprise Box cadence intervals drop from 5000m to 1000m across tiers 0-5 and spawn cleanly in open lanes', () => {
  assert.deepEqual([...SURPRISE_BOX_INTERVALS_METERS], [5000, 4000, 3000, 2000, 1500, 1000]);
  assert.equal(getSurpriseBoxIntervalMeters(0), 5000);
  assert.equal(getSurpriseBoxIntervalMeters(1), 4000);
  assert.equal(getSurpriseBoxIntervalMeters(2), 3000);
  assert.equal(getSurpriseBoxIntervalMeters(3), 2000);
  assert.equal(getSurpriseBoxIntervalMeters(4), 1500);
  assert.equal(getSurpriseBoxIntervalMeters(5), 1000);
  assert.equal(getSurpriseBoxIntervalMeters(99), 1000);

  const withoutBox = generateTrackPattern(5000, Math.random, false, 18, 60, {
    spawnSurpriseBox: false,
  });
  assert.equal(withoutBox.collectibles.some((c) => c.kind === 'surprise_box'), false);

  const withBox = generateTrackPattern(5000, () => 0.5, false, 18, 60, {
    spawnSurpriseBox: true,
  });
  const box = withBox.collectibles.find((c) => c.kind === 'surprise_box');
  assert.ok(box, 'Scheduled chunk should spawn an in-run Surprise Box pickup');
  assert.equal(isPatternPassable(withBox.obstacles), true);
  assert.equal(box!.y, SURPRISE_BOX_AIR_Y);
  assert.ok(SURPRISE_BOX_AIR_Y >= 2.4, 'Surprise Box must spawn high in the air');
  // Running on ground (not jumping) cannot collect airborne Surprise Box
  assert.equal(
    canCollectItem('surprise_box', 0, false, box!.y, 0.1, 0.1),
    false,
  );
  // Jumping runner reaches the airborne Surprise Box
  assert.equal(
    canCollectItem('surprise_box', 1.85, true, box!.y, 0.1, 0.1),
    true,
  );
});

test('Upgrades economy, atomic deduction, free Surprise Box tokens, server/client sanitization, and i18n work end-to-end', () => {
  assert.deepEqual([...UPGRADE_COSTS], [250, 500, 1000, 2000, 4000]);
  assert.equal(UPGRADE_MAX_TIER, 5);
  assert.equal(getUpgradeCost(0), 250);
  assert.equal(getUpgradeCost(4), 4000);
  assert.equal(getUpgradeCost(5), null);

  // Insufficient Sini blocks upgrade cleanly without mutating state
  let profile = createDefaultProfile();
  profile.totalSini = 200;
  const blocked = purchaseProfileUpgrade(profile, 'multiplierSiniTier');
  assert.equal(blocked.success, false);
  assert.equal(blocked.updatedProfile.totalSini, 200);
  assert.equal(blocked.updatedProfile.upgrades?.multiplierSiniTier, 0);

  // Purchase Tiers 1..5 atomically
  profile.totalSini = 8000;
  for (let t = 1; t <= 5; t++) {
    const res = purchaseProfileUpgrade(profile, 'multiplierSiniTier');
    assert.equal(res.success, true);
    assert.equal(res.updatedProfile.upgrades?.multiplierSiniTier, t);
    profile = res.updatedProfile;
  }
  // 8000 - (250 + 500 + 1000 + 2000 + 4000) = 250 remaining
  assert.equal(profile.totalSini, 250);
  assert.equal(profile.upgrades?.multiplierSiniTier, 5);
  const maxed = purchaseProfileUpgrade(profile, 'multiplierSiniTier');
  assert.equal(maxed.success, false);

  // Upgrade Surprise Box Cadence Tier 1
  const boxUpgrade = purchaseProfileUpgrade(profile, 'surpriseBoxCadenceTier');
  assert.equal(boxUpgrade.success, true);
  assert.equal(boxUpgrade.updatedProfile.upgrades?.surpriseBoxCadenceTier, 1);
  assert.equal(boxUpgrade.updatedProfile.totalSini, 0);
  profile = boxUpgrade.updatedProfile;

  // Collecting Agelgels in a run tracks runUnopenedAgelgels separately without banking into persistent freeSurpriseBoxes
  const runPayload = {
    distance: 2500,
    multiplierLevel: 1,
    coinsCollected: 40,
    rekebotsCollected: 1,
    surpriseBoxesCollected: 2,
    powerupsCollected: 0,
    score: 2600,
    jumpsCount: 5,
    slidesCount: 2,
    speed: 19,
    activePowerUp: { type: null, remaining: 0, duration: 0 },
    hasShield: false,
    funnyQuip: null,
  };
  const runResult = applyRunToProfile(profile, runPayload);
  profile = runResult.updatedProfile;
  assert.equal(profile.freeSurpriseBoxes, 0);

  // Run-scoped Agelgels open one by one on Game Over without touching persistent freeSurpriseBoxes
  let runUnopened = initRunUnopenedAgelgels(runPayload);
  assert.equal(runUnopened, 2);
  const siniBeforeRunOpen = profile.totalSini;
  const rekebotsBeforeRunOpen = profile.totalRekebots;
  const runOpen = openRunUnopenedAgelgel(profile, runUnopened, () => 0.1);
  assert.equal(runOpen.success, true);
  assert.ok(runOpen.reward);
  assert.equal(runOpen.remainingAgelgels, 1);
  runUnopened = runOpen.remainingAgelgels;
  profile = runOpen.updatedProfile;
  assert.equal(profile.freeSurpriseBoxes, 0);
  if (runOpen.reward?.type === 'sini') {
    assert.equal(profile.totalSini, siniBeforeRunOpen + runOpen.reward.amount);
  } else if (runOpen.reward?.type === 'rekebot') {
    assert.equal(profile.totalRekebots, rekebotsBeforeRunOpen + runOpen.reward.amount);
  }

  // Persistent freeSurpriseBoxes (e.g., from mission set rewards) open independently via openFreeSurpriseBox
  const profileWithMissionBox = sanitizeProfilePayload({ ...profile, freeSurpriseBoxes: 2 });
  const siniBeforeFreeOpen = profileWithMissionBox.totalSini;
  const freeOpen = openFreeSurpriseBox(profileWithMissionBox, () => 0.1);
  assert.equal(freeOpen.success, true);
  assert.ok(freeOpen.reward);
  assert.equal(freeOpen.updatedProfile.freeSurpriseBoxes, 1);
  if (freeOpen.reward?.type === 'sini') {
    assert.equal(freeOpen.updatedProfile.totalSini, siniBeforeFreeOpen + freeOpen.reward.amount);
  }
  profile = sanitizeProfilePayload({ ...freeOpen.updatedProfile, freeSurpriseBoxes: 0 });

  // Client & Server sanitization preserve and clamp upgrade tiers & freeSurpriseBoxes
  const sanitizedClient = sanitizeProfilePayload({
    ...profile,
    upgrades: { multiplierSiniTier: 99, surpriseBoxCadenceTier: -2, powerUpAbundanceTier: 7 },
    freeSurpriseBoxes: 3,
  });
  assert.equal(sanitizedClient.upgrades?.multiplierSiniTier, 5);
  assert.equal(sanitizedClient.upgrades?.surpriseBoxCadenceTier, 0);
  assert.equal(sanitizedClient.upgrades?.powerUpAbundanceTier, 5);
  assert.equal(sanitizedClient.freeSurpriseBoxes, 3);

  const sanitizedServer = sanitizeServerProfile('tg_123', 'Tester', {
    upgrades: { multiplierSiniTier: 4, surpriseBoxCadenceTier: 99, powerUpAbundanceTier: 3 },
    freeSurpriseBoxes: 2,
  });
  assert.equal(sanitizedServer.upgrades?.multiplierSiniTier, 4);
  assert.equal(sanitizedServer.upgrades?.surpriseBoxCadenceTier, 5);
  assert.equal(sanitizedServer.upgrades?.powerUpAbundanceTier, 3);
  assert.equal(sanitizedServer.freeSurpriseBoxes, 2);

  // Translations cover tabUpgrades, upgrade titles, and run Agelgel discard warnings across all 8 locales
  for (const opt of LANGUAGE_OPTIONS) {
    const dict = TRANSLATIONS[opt.code];
    assert.ok(dict.tabUpgrades.trim().length > 0);
    assert.ok(dict.upgradeMultiplierTitle.trim().length > 0);
    assert.ok(dict.upgradeSurpriseTitle.trim().length > 0);
    assert.ok(dict.upgradeAbundanceTitle.trim().length > 0);
    assert.ok(dict.upgradeAbundanceTagline.trim().length > 0);
    assert.ok(dict.upgradeAbundancePrompt.trim().length > 0);
    assert.ok(dict.openFreeSurpriseBox.trim().length > 0);
    assert.ok(dict.openRunAgelgels.trim().length > 0);
    assert.ok(dict.unopenedAgelgelsLostWarning.trim().length > 0);
    assert.ok(dict.leaveDiscardsAgelgelsSub.trim().length > 0);
  }
});

test('Unopened run-collected Agelgels discard cleanly on Game Over exit without corrupting synced inventory or reset state', async () => {
  const baseProfile = sanitizeProfilePayload({
    ...createDefaultProfile('local_runner', 'Agelgel Runner'),
    totalSini: 400,
    totalRekebots: 5,
    freeSurpriseBoxes: 1, // e.g., earned earlier from a completed Mission Set
  });

  // Collect 2 run Agelgels during gameplay (including surviving Save Me)
  const endedRun = {
    distance: 1800,
    multiplierLevel: 1,
    coinsCollected: 60,
    rekebotsCollected: 2,
    surpriseBoxesCollected: 2,
    powerupsCollected: 1,
    score: 1866,
    jumpsCount: 8,
    slidesCount: 4,
    revivesUsed: 1,
    rekebotsSpentInRun: 1,
    speed: 17,
    activePowerUp: { type: null, remaining: 0, duration: 0 },
    hasShield: false,
    funnyQuip: null,
  };

  const applied = applyRunToProfile(baseProfile, endedRun, 1);
  let profile = applied.updatedProfile;
  // Persistent inventory keeps its pre-existing 1 mission box, NOT the 2 road pickups
  assert.equal(profile.freeSurpriseBoxes, 1);
  assert.equal(profile.totalSini, 460);
  assert.equal(profile.totalRekebots, 6);

  // Case A: Player opens 1 of 2 on Game Over, then leaves -> 1 reward kept, 1 discarded
  let runUnopened = initRunUnopenedAgelgels(endedRun);
  assert.equal(runUnopened, 2);
  const firstOpen = openRunUnopenedAgelgel(profile, runUnopened, () => 0.25);
  assert.equal(firstOpen.success, true);
  assert.equal(firstOpen.remainingAgelgels, 1);
  profile = firstOpen.updatedProfile;
  runUnopened = firstOpen.remainingAgelgels;
  // Persistent mission box remains intact
  assert.equal(profile.freeSurpriseBoxes, 1);

  const siniAfterOneOpen = profile.totalSini;
  const rekebotsAfterOneOpen = profile.totalRekebots;

  // Player leaves Game Over via Run Again / Main Menu / dismissal -> remaining 1 is discarded
  runUnopened = discardRunUnopenedAgelgels();
  assert.equal(runUnopened, 0);

  // Trying to open after discard/exit is rejected and grants nothing
  const postDiscardOpen = openRunUnopenedAgelgel(profile, runUnopened, () => 0.5);
  assert.equal(postDiscardOpen.success, false);
  assert.equal(postDiscardOpen.remainingAgelgels, 0);
  assert.equal(postDiscardOpen.updatedProfile.totalSini, siniAfterOneOpen);
  assert.equal(postDiscardOpen.updatedProfile.totalRekebots, rekebotsAfterOneOpen);
  assert.equal(postDiscardOpen.updatedProfile.freeSurpriseBoxes, 1);

  // Cross-device reconciliation preserves rewards from opened Agelgel without resurrecting discarded pickups
  const { merged } = reconcileCloudAndLocalProfiles(
    { ...baseProfile, uid: 'tg_999', updatedAtMs: 1000 },
    { ...profile, uid: 'tg_999', updatedAtMs: 2000 },
  );
  assert.equal(merged.freeSurpriseBoxes, 1);
  assert.equal(merged.totalSini, siniAfterOneOpen);
  assert.equal(merged.totalRekebots, rekebotsAfterOneOpen);

  // Reset All Progress resets persistent freeSurpriseBoxes and runUnopenedAgelgels cleanly to 0
  const wiped = await resetProgressProfile('local_runner', 'Agelgel Runner');
  assert.equal(wiped.freeSurpriseBoxes, 0);
  assert.equal(discardRunUnopenedAgelgels(), 0);
});

test('Power-Up Abundance adds +5% road spawn chance per tier (14% to 39%) with Gasha Shield reduced by 50% and persists cleanly', () => {
  assert.equal(POWERUP_BASE_SPAWN_CHANCE, 0.14);
  assert.equal(POWERUP_ABUNDANCE_STEP, 0.05);
  assert.deepEqual(
    [-1, 0, 1, 2, 3, 4, 5, 9].map((t) => getPowerUpSpawnChance(t)),
    [0.14, 0.14, 0.19, 0.24, 0.29, 0.34, 0.39, 0.39],
  );

  // Deterministic boundary check: constant roll 0.16 fails Tier 0 (14%) and succeeds Tier 1 (19%)
  const tier0Chunk = generateTrackPattern(100, () => 0.16, false, 18, 10, {
    powerUpAbundanceTier: 0,
  });
  assert.equal(tier0Chunk.collectibles.some((c) => c.kind === 'powerup'), false);

  const tier1Chunk = generateTrackPattern(100, () => 0.16, false, 18, 10, {
    powerUpAbundanceTier: 1,
  });
  assert.equal(tier1Chunk.collectibles.some((c) => c.kind === 'powerup'), true);

  // Constant roll 0.36 fails Tier 4 (34%) and succeeds Tier 5 (39%)
  const tier4Chunk = generateTrackPattern(100, () => 0.36, false, 18, 10, {
    powerUpAbundanceTier: 4,
  });
  assert.equal(tier4Chunk.collectibles.some((c) => c.kind === 'powerup'), false);

  const tier5Chunk = generateTrackPattern(100, () => 0.36, false, 18, 10, {
    powerUpAbundanceTier: 5,
  });
  assert.equal(tier5Chunk.collectibles.some((c) => c.kind === 'powerup'), true);

  // Deterministic PRNG empirical check: Tier 5 (~39%) boosts overall drops with Gasha Shield at 50% of original share (1/3 -> 1/6)
  assert.deepEqual(POWERUP_SPAWN_WEIGHTS, { buna_magnet: 5, jebena_boost: 5, teff_shield: 2 });
  assert.equal(pickPowerUpType(() => 0.0), 'buna_magnet');
  assert.equal(pickPowerUpType(() => 5 / 12 - 0.001), 'buna_magnet');
  assert.equal(pickPowerUpType(() => 5 / 12 + 0.001), 'jebena_boost');
  assert.equal(pickPowerUpType(() => 10 / 12 - 0.001), 'jebena_boost');
  assert.equal(pickPowerUpType(() => 10 / 12 + 0.001), 'teff_shield');
  assert.equal(pickPowerUpType(() => 0.999), 'teff_shield');

  let seed = 1337;
  const seededRng = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0x100000000;
  };
  let tier0Drops = 0;
  for (let i = 0; i < 3000; i++) {
    const chunk = generateTrackPattern(200, seededRng, false, 18, 10, { powerUpAbundanceTier: 0 });
    if (chunk.collectibles.some((c) => c.kind === 'powerup')) tier0Drops += 1;
  }
  const typeCounts = { buna_magnet: 0, jebena_boost: 0, teff_shield: 0 };
  let tier5Drops = 0;
  for (let i = 0; i < 3000; i++) {
    const chunk = generateTrackPattern(200, seededRng, false, 18, 10, { powerUpAbundanceTier: 5 });
    const pu = chunk.collectibles.find((c) => c.kind === 'powerup');
    if (pu?.powerUpType) {
      tier5Drops += 1;
      typeCounts[pu.powerUpType] += 1;
    }
  }
  assert.ok(Math.abs(tier0Drops / 3000 - 0.14) < 0.025, `Expected ~14%, got ${tier0Drops / 3000}`);
  assert.ok(Math.abs(tier5Drops / 3000 - 0.39) < 0.025, `Expected ~39%, got ${tier5Drops / 3000}`);
  const expectedShares = { buna_magnet: 5 / 12, jebena_boost: 5 / 12, teff_shield: 2 / 12 };
  for (const k of ['buna_magnet', 'jebena_boost', 'teff_shield'] as const) {
    const share = typeCounts[k] / tier5Drops;
    assert.ok(
      Math.abs(share - expectedShares[k]) < 0.05,
      `Expected ~${(expectedShares[k] * 100).toFixed(1)}% share for ${k}, got ${(share * 100).toFixed(1)}%`,
    );
  }

  // Purchase economy: insufficient Sini rejected cleanly, Tiers 1..5 deduct 250..4000 Sini
  let profile = createDefaultProfile();
  assert.equal(profile.upgrades?.powerUpAbundanceTier, 0);
  profile.totalSini = 249;
  const tooPoor = purchaseProfileUpgrade(profile, 'powerUpAbundanceTier');
  assert.equal(tooPoor.success, false);
  assert.equal(tooPoor.error, 'Not enough Sini');
  assert.equal(tooPoor.updatedProfile.totalSini, 249);
  assert.equal(tooPoor.updatedProfile.upgrades?.powerUpAbundanceTier, 0);

  profile.totalSini = 7750;
  for (let t = 1; t <= 5; t++) {
    const res = purchaseProfileUpgrade(profile, 'powerUpAbundanceTier');
    assert.equal(res.success, true);
    assert.equal(res.updatedProfile.upgrades?.powerUpAbundanceTier, t);
    profile = res.updatedProfile;
  }
  assert.equal(profile.totalSini, 0);
  assert.equal(profile.upgrades?.powerUpAbundanceTier, 5);
  const pastMax = purchaseProfileUpgrade(profile, 'powerUpAbundanceTier');
  assert.equal(pastMax.success, false);
});

test('Save Me! revive costs double 1→2→4→8→16 and stop after 5 revives', () => {
  assert.equal(MAX_REVIVES_PER_RUN, 5);
  assert.equal(SAVE_ME_FLOG_DELAY_SECONDS, 1.0);
  assert.equal(SAVE_ME_COUNTDOWN_SECONDS, 5);
  assert.ok(REVIVE_INVULNERABILITY_SECONDS >= 1.5 && REVIVE_INVULNERABILITY_SECONDS <= 2.0);

  const expected = [1, 2, 4, 8, 16];
  for (let i = 0; i < expected.length; i++) {
    assert.equal(canOfferRevive(i), true);
    assert.equal(getReviveCost(i), expected[i]);
  }
  assert.equal(canOfferRevive(5), false);
  assert.equal(getReviveCost(5), null);
  assert.equal(canOfferRevive(99), false);
  assert.equal(getReviveCost(99), null);
});

test('Save Me! spends banked + current run Rekebots cleanly without altering score', () => {
  // Banked-only spend
  const bankedOnly = computeReviveSpend(5, 0, 0, 0);
  assert.equal(bankedOnly.canAfford, true);
  assert.equal(bankedOnly.cost, 1);
  assert.equal(bankedOnly.deductFromBanked, 1);
  assert.equal(bankedOnly.deductFromRun, 0);
  assert.equal(bankedOnly.nextBanked, 4);
  assert.equal(bankedOnly.nextRunSpent, 0);

  // Run-only spend when banked is 0
  const runOnly = computeReviveSpend(0, 2, 0, 1); // cost = 2
  assert.equal(runOnly.canAfford, true);
  assert.equal(runOnly.cost, 2);
  assert.equal(runOnly.deductFromBanked, 0);
  assert.equal(runOnly.deductFromRun, 2);
  assert.equal(runOnly.nextBanked, 0);
  assert.equal(runOnly.nextRunSpent, 2);

  // Mixed spend: banked 2 + run 3 (0 spent) = 5 available; cost 4 -> 2 banked + 2 run
  const mixed = computeReviveSpend(2, 3, 0, 2); // cost = 4
  assert.equal(mixed.canAfford, true);
  assert.equal(mixed.deductFromBanked, 2);
  assert.equal(mixed.deductFromRun, 2);
  assert.equal(mixed.nextBanked, 0);
  assert.equal(mixed.nextRunSpent, 2);
  assert.equal(getAvailableRekebotsForRevive(mixed.nextBanked, 3, mixed.nextRunSpent), 1);

  // Insufficient balance -> clean rejection with zero deductions
  const short = computeReviveSpend(2, 3, 0, 3); // cost = 8, available = 5
  assert.equal(short.canAfford, false);
  assert.equal(short.cost, 8);
  assert.equal(short.deductFromBanked, 0);
  assert.equal(short.deductFromRun, 0);
  assert.equal(short.nextBanked, 2);
  assert.equal(short.nextRunSpent, 0);

  // End-of-run reconciliation conserves total Rekebots while preserving score
  const profile = createDefaultProfile('tg_revive_test', 'Revive Runner');
  profile.totalRekebots = 2;
  const ded = deductBankedRekebots(profile, mixed.deductFromBanked);
  assert.equal(ded.success, true);
  assert.equal(ded.updatedProfile.totalRekebots, 0);

  const runScore = calculateFinalScore(500, 1, 10, 3, 0);
  const { updatedProfile: finalProfile } = applyRunToProfile(ded.updatedProfile, {
    distance: 500,
    multiplierLevel: 1,
    coinsCollected: 10,
    rekebotsCollected: 3,
    rekebotsSpentInRun: mixed.nextRunSpent,
    powerupsCollected: 0,
    score: runScore,
    jumpsCount: 5,
    slidesCount: 2,
    speed: 20,
    activePowerUp: { type: null, remaining: 0, duration: 0 },
    hasShield: false,
    funnyQuip: null,
    revivesUsed: 3,
  });
  // Started 2 banked + collected 3 in run - spent 4 = 1 remaining banked
  assert.equal(finalProfile.totalRekebots, 1);
  assert.equal(finalProfile.bestScore, runScore);

  // Cannot deduct more than banked
  const badDed = deductBankedRekebots(finalProfile, 2);
  assert.equal(badDed.success, false);
  assert.equal(badDed.updatedProfile.totalRekebots, 1);
});

test('Save Me! shockwave clearance zone, invulnerability grace, Auntie reset, and all 8 locales', () => {
  assert.equal(shouldIgnoreObstacleCollision(REVIVE_INVULNERABILITY_SECONDS), true);
  assert.equal(shouldIgnoreObstacleCollision(0.01), true);
  assert.equal(shouldIgnoreObstacleCollision(0), false);
  assert.equal(shouldIgnoreObstacleCollision(-0.1), false);

  assert.equal(isObstacleInReviveClearZone(REVIVE_CLEAR_BEHIND_Z), true);
  assert.equal(isObstacleInReviveClearZone(0), true);
  assert.equal(isObstacleInReviveClearZone(REVIVE_CLEAR_AHEAD_Z), true);
  assert.equal(isObstacleInReviveClearZone(REVIVE_CLEAR_BEHIND_Z + 1), false);
  assert.equal(isObstacleInReviveClearZone(REVIVE_CLEAR_AHEAD_Z - 1), false);

  const auntie = createInitialAuntiePursuit(0);
  auntie.z = AUNTIE_CLOSE_Z;
  auntie.surgeTimer = 4.2;
  auntie.isJumping = true;
  auntie.y = 1.1;
  auntie.mood = 'scold';
  resetAuntieAfterRevive(auntie, -2.1);
  assert.equal(auntie.z, AUNTIE_OUTPACED_Z);
  assert.equal(auntie.surgeTimer, 0);
  assert.equal(auntie.isJumping, false);
  assert.equal(auntie.y, 0);
  assert.equal(auntie.mood, 'chase');
  assert.equal(auntie.queuedActions.length, 0);

  for (const opt of LANGUAGE_OPTIONS) {
    const tr = TRANSLATIONS[opt.code];
    assert.ok(tr.saveMeTitle.length > 0, `Missing saveMeTitle for ${opt.code}`);
    assert.ok(tr.saveMeSubtitle.includes('{used}') && tr.saveMeSubtitle.includes('{max}'));
    assert.ok(tr.saveMeBtn.includes('{cost}'));
    assert.ok(tr.saveMeSkip.length > 0);
    assert.ok(tr.saveMeNotEnough.length > 0);
    assert.ok(tr.saveMeBalance.includes('{count}'));
  }
});

test('Completed missions list groups correctly by set with full/partial flags and 8 locales', () => {
  // 1. Zero completed missions returns empty array
  assert.deepEqual(getCompletedMissionsGrouped([]), []);

  // 2. Partial completion within Set 1 (plus legacy ID auto-migration)
  const partialSet1 = ['m_dist_300', 'm_sini_40'];
  const groupsPartial = getCompletedMissionsGrouped(partialSet1);
  assert.equal(groupsPartial.length, 1);
  assert.equal(groupsPartial[0].setNumber, 1);
  assert.equal(groupsPartial[0].isFullyCompleted, false);
  assert.equal(groupsPartial[0].completedCount, 2);
  assert.equal(groupsPartial[0].totalCount, 3);
  assert.equal(groupsPartial[0].missions.length, 2);
  assert.equal(groupsPartial[0].missions[0].id, 'm_s1_0');
  assert.equal(groupsPartial[0].missions[1].id, 'm_s1_1');

  // 3. Full Set 1 completed
  const fullSet1 = ['m_s1_0', 'm_s1_1', 'm_s1_2'];
  const groupsFull1 = getCompletedMissionsGrouped(fullSet1);
  assert.equal(groupsFull1.length, 1);
  assert.equal(groupsFull1[0].setNumber, 1);
  assert.equal(groupsFull1[0].isFullyCompleted, true);
  assert.equal(groupsFull1[0].completedCount, 3);
  assert.equal(groupsFull1[0].totalCount, 3);
  assert.deepEqual(groupsFull1[0].reward, { rekebots: 3, agelgels: 0 });

  // 4. Multi-set completion: Set 1 complete (3), Set 2 complete (3), Set 3 partial (1)
  const multiSet = [
    'm_s1_0',
    'm_s1_1',
    'm_s1_2', // Set 1
    'm_s2_0',
    'm_s2_1',
    'm_s2_2', // Set 2
    'm_s3_0', // Set 3
  ];
  const groupsMulti = getCompletedMissionsGrouped(multiSet);
  assert.equal(groupsMulti.length, 3);
  assert.equal(groupsMulti[0].setNumber, 1);
  assert.equal(groupsMulti[0].isFullyCompleted, true);
  assert.equal(groupsMulti[0].completedCount, 3);
  assert.deepEqual(groupsMulti[0].reward, { rekebots: 3, agelgels: 0 });

  assert.equal(groupsMulti[1].setNumber, 2);
  assert.equal(groupsMulti[1].isFullyCompleted, true);
  assert.equal(groupsMulti[1].completedCount, 3);
  assert.deepEqual(groupsMulti[1].reward, { rekebots: 4, agelgels: 1 });

  assert.equal(groupsMulti[2].setNumber, 3);
  assert.equal(groupsMulti[2].isFullyCompleted, false);
  assert.equal(groupsMulti[2].completedCount, 1);
  assert.equal(groupsMulti[2].totalCount, 3);
  assert.equal(groupsMulti[2].missions[0].id, 'm_s3_0');

  // 5. Dynamic infinite set grouping (e.g., Set 4)
  const dynamicSet4 = ['m_s4_0', 'm_s4_1', 'm_s4_2'];
  const groupsDynamic = getCompletedMissionsGrouped([...fullSet1, ...dynamicSet4]);
  assert.equal(groupsDynamic.length, 2);
  assert.equal(groupsDynamic[0].setNumber, 1);
  assert.equal(groupsDynamic[1].setNumber, 4);
  assert.equal(groupsDynamic[1].isFullyCompleted, true);
  assert.equal(groupsDynamic[1].completedCount, 3);
  assert.deepEqual(groupsDynamic[1].reward, { rekebots: 6, agelgels: 1 });

  // 6. Verify i18n keys across all 8 supported languages
  for (const opt of LANGUAGE_OPTIONS) {
    const tr = TRANSLATIONS[opt.code];
    assert.ok(tr.completedMissionsTitle.length > 0, `Missing completedMissionsTitle for ${opt.code}`);
    assert.ok(tr.backToActiveMissions.length > 0, `Missing backToActiveMissions for ${opt.code}`);
    assert.ok(tr.noCompletedSetsYet.length > 0, `Missing noCompletedSetsYet for ${opt.code}`);
    assert.ok(tr.noCompletedSetsDesc.length > 0, `Missing noCompletedSetsDesc for ${opt.code}`);
    assert.ok(tr.setCompletedBadge.includes('{number}'), `Missing {number} in setCompletedBadge for ${opt.code}`);
    assert.ok(tr.setInProgressBadge.includes('{number}'), `Missing {number} in setInProgressBadge for ${opt.code}`);
    assert.ok(tr.viewCompletedMissions.length > 0, `Missing viewCompletedMissions for ${opt.code}`);
  }
});

test('Active elapsing power-ups are excluded from spawning while preserving weights and drop cadence', () => {
  // Single active excluded: Jebena Nitro active -> only Magnet (5/7) and Shield (2/7)
  assert.equal(pickPowerUpType(() => 0.0, ['jebena_boost']), 'buna_magnet');
  assert.equal(pickPowerUpType(() => 5 / 7 - 0.001, ['jebena_boost']), 'buna_magnet');
  assert.equal(pickPowerUpType(() => 5 / 7 + 0.001, ['jebena_boost']), 'teff_shield');
  assert.equal(pickPowerUpType(() => 0.999, ['jebena_boost']), 'teff_shield');

  // Single active excluded: Shield active -> Magnet (5/10) and Nitro (5/10)
  assert.equal(pickPowerUpType(() => 0.49, ['teff_shield']), 'buna_magnet');
  assert.equal(pickPowerUpType(() => 0.51, ['teff_shield']), 'jebena_boost');

  // Two active excluded -> always returns the single remaining inactive type
  assert.equal(pickPowerUpType(() => 0.1, ['buna_magnet', 'jebena_boost']), 'teff_shield');
  assert.equal(pickPowerUpType(() => 0.9, ['buna_magnet', 'teff_shield']), 'jebena_boost');
  assert.equal(pickPowerUpType(() => 0.5, ['jebena_boost', 'teff_shield']), 'buna_magnet');

  // All three active -> returns null (no spawn)
  assert.equal(pickPowerUpType(() => 0.2, ['buna_magnet', 'jebena_boost', 'teff_shield']), null);

  // generateTrackPattern with all 3 active spawns zero power-ups even on guaranteed roll
  const allActiveChunk = generateTrackPattern(500, () => 0.01, false, 18, 10, {
    powerUpAbundanceTier: 5,
    activePowerUpTypes: ['buna_magnet', 'jebena_boost', 'teff_shield'],
  });
  assert.equal(allActiveChunk.collectibles.some((c) => c.kind === 'powerup'), false);

  // Empirical check with Jebena Nitro active: 0 nitro spawns, preserved overall ~39% drop rate at tier 5
  let seed = 4242;
  const seededRng = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0x100000000;
  };
  let totalDrops = 0;
  let nitroDrops = 0;
  let magnetDrops = 0;
  let shieldDrops = 0;
  for (let i = 0; i < 2000; i++) {
    const chunk = generateTrackPattern(500, seededRng, false, 18, 10, {
      powerUpAbundanceTier: 5,
      activePowerUpTypes: ['jebena_boost'],
    });
    const pu = chunk.collectibles.find((c) => c.kind === 'powerup');
    if (pu?.powerUpType) {
      totalDrops += 1;
      if (pu.powerUpType === 'jebena_boost') nitroDrops += 1;
      if (pu.powerUpType === 'buna_magnet') magnetDrops += 1;
      if (pu.powerUpType === 'teff_shield') shieldDrops += 1;
    }
  }
  assert.equal(nitroDrops, 0, 'Active Jebena Nitro must never spawn');
  assert.ok(Math.abs(totalDrops / 2000 - 0.39) < 0.03, `Expected ~39% drop rate, got ${totalDrops / 2000}`);
  assert.ok(Math.abs(magnetDrops / totalDrops - 5 / 7) < 0.06, `Expected ~71.4% magnet share, got ${magnetDrops / totalDrops}`);
  assert.ok(Math.abs(shieldDrops / totalDrops - 2 / 7) < 0.06, `Expected ~28.6% shield share, got ${shieldDrops / totalDrops}`);
});

test('Ahead-track power-up reconciliation swaps matching active pickups, clears on 3-slot lock, and re-enables immediately on expiry', () => {
  // 1. Stack tracking reflects only remaining > 0 slots and clears immediately on tick expiry or consume
  let stack = createInitialPowerUpStack();
  assert.deepEqual(getActivePowerUpTypes(stack), []);

  stack = activatePowerUpInStack(stack, 'jebena_boost', 4.0);
  assert.deepEqual(getActivePowerUpTypes(stack), ['jebena_boost']);

  // Ahead-track Jebena pickup swaps into eligible Magnet or Shield; non-matching ahead pickup stays untouched
  assert.deepEqual(
    resolvePowerUpReplacement('jebena_boost', getActivePowerUpTypes(stack), () => 0.1),
    { action: 'swap', nextType: 'buna_magnet' },
  );
  assert.deepEqual(
    resolvePowerUpReplacement('jebena_boost', getActivePowerUpTypes(stack), () => 0.9),
    { action: 'swap', nextType: 'teff_shield' },
  );
  assert.deepEqual(
    resolvePowerUpReplacement('buna_magnet', getActivePowerUpTypes(stack), () => 0.5),
    { action: 'keep' },
  );

  // 2. Two active buffs -> matching ahead pickups swap cleanly to the lone remaining type
  stack = activatePowerUpInStack(stack, 'buna_magnet', 6.0);
  assert.deepEqual(
    resolvePowerUpReplacement('buna_magnet', getActivePowerUpTypes(stack), () => 0.2),
    { action: 'swap', nextType: 'teff_shield' },
  );

  // 3. All three active simultaneously -> ahead matching pickups are cleared leaving the lane open
  stack = activatePowerUpInStack(stack, 'teff_shield', 5.0);
  assert.equal(getActivePowerUpTypes(stack).length, 3);
  assert.deepEqual(
    resolvePowerUpReplacement('jebena_boost', getActivePowerUpTypes(stack), () => 0.2),
    { action: 'clear' },
  );

  // 4. Simulation freeze during Pause / Save Me! / 3-2-1 Resuming keeps timers intact without expiring or drifting
  assert.equal(shouldFreezeSimulationForState('paused'), true);
  assert.equal(shouldFreezeSimulationForState('saveme'), true);
  assert.equal(shouldFreezeSimulationForState('resuming'), true);

  // 5. Immediate re-eligibility when Jebena Nitro timer reaches zero (0s cooldown buffer)
  const ticked = tickPowerUpStack(stack, 4.0);
  assert.ok(ticked.expiredTypes.includes('jebena_boost'));
  const activeAfterExpiry = getActivePowerUpTypes(ticked.next);
  assert.equal(activeAfterExpiry.includes('jebena_boost'), false);
  assert.deepEqual(
    resolvePowerUpReplacement('buna_magnet', activeAfterExpiry, () => 0.2),
    { action: 'swap', nextType: 'jebena_boost' },
  );

  // 6. Shield absorption immediately frees teff_shield eligibility; fresh reset clears all locks
  const afterShieldHit = consumePowerUpInStack(ticked.next, 'teff_shield');
  assert.deepEqual(getActivePowerUpTypes(afterShieldHit), ['buna_magnet']);
  assert.deepEqual(getActivePowerUpTypes(createInitialPowerUpStack()), []);
});

test('Sefed (ሰፌድ) shrinks smoothly during its final 1 second and updates labels across all 8 locales', () => {
  assert.equal(SEFED_SHRINK_WINDOW_SECONDS, 1.0);
  assert.equal(POWERUP_LABELS.teff_shield.title, 'Sefed (ሰፌድ)');

  // Inactive returns 0
  assert.equal(computeSefedAuraScale(false, 5.0, 1.0), 0);
  // Expired returns 0
  assert.equal(computeSefedAuraScale(true, 0, 1.0), 0);
  assert.equal(computeSefedAuraScale(true, -0.2, 1.0), 0);

  // Full breathing scale when >= 1.0s remains
  const fullScale = computeSefedAuraScale(true, 3.0, 0);
  const boundaryScale = computeSefedAuraScale(true, 1.0, 0);
  assert.ok(Math.abs(fullScale - 1.0) < 0.05);
  assert.ok(Math.abs(boundaryScale - fullScale) < 0.001);

  // Smooth monotonic shrink across the final 1.0s down to 0
  const s08 = computeSefedAuraScale(true, 0.8, 0);
  const s05 = computeSefedAuraScale(true, 0.5, 0);
  const s02 = computeSefedAuraScale(true, 0.2, 0);
  assert.ok(s08 > s05 && s05 > s02 && s02 > 0, `Expected monotonic shrink, got ${s08}, ${s05}, ${s02}`);
  assert.ok(Math.abs(s05 - 0.5) < 0.05, `Expected ~0.5 mid-shrink scale, got ${s05}`);

  // All 8 locales display Sefed (ሰፌድ) instead of Gasha Shield
  for (const opt of LANGUAGE_OPTIONS) {
    const label = TRANSLATIONS[opt.code].powerUpShield;
    assert.ok(label.includes('ሰፌድ'), `Expected ሰፌድ in powerUpShield for ${opt.code}, got "${label}"`);
    assert.ok(!/gasha|ጋሻ|гаша|加沙|جاشا/i.test(label), `Old Gasha label lingered in ${opt.code}: "${label}"`);
  }
});

test('1000m milestones scale base running speed by +5% and isolate Jebena Nitro cleanly', () => {
  assert.equal(DISTANCE_MILESTONE_METERS, 1000);
  assert.equal(MILESTONE_SPEED_STEP_MULTIPLIER, 1.05);
  assert.equal(JEBENA_NITRO_SPEED_MULTIPLIER, 2.0);

  // Milestone tier boundaries
  assert.equal(getDistanceMilestoneTier(-50), 0);
  assert.equal(getDistanceMilestoneTier(Number.NaN), 0);
  assert.equal(getDistanceMilestoneTier(0), 0);
  assert.equal(getDistanceMilestoneTier(999.99), 0);
  assert.equal(getDistanceMilestoneTier(1000), 1);
  assert.equal(getDistanceMilestoneTier(1999.99), 1);
  assert.equal(getDistanceMilestoneTier(2000), 2);
  assert.equal(getDistanceMilestoneTier(5400), 5);

  // Compound +5% per 1000m milestone on baseSpeed
  const s0 = getBaseSpeedForDistance(0);
  const s999 = getBaseSpeedForDistance(999.9);
  const s1000 = getBaseSpeedForDistance(1000);
  const s2000 = getBaseSpeedForDistance(2000);
  const s5000 = getBaseSpeedForDistance(5000);

  assert.equal(s0, BASE_SPEED);
  assert.equal(s999, BASE_SPEED);
  assert.ok(Math.abs(s1000 - BASE_SPEED * 1.05) < 1e-9);
  assert.ok(Math.abs(s2000 - BASE_SPEED * Math.pow(1.05, 2)) < 1e-9);
  assert.ok(Math.abs(s5000 - BASE_SPEED * Math.pow(1.05, 5)) < 1e-9);

  // Jebena Nitro applies strictly on top of current baseSpeed and restores cleanly on expiration
  const preNitro = resolveEffectiveRunSpeed(950, false);
  assert.equal(preNitro.milestoneTier, 0);
  assert.equal(preNitro.baseSpeed, BASE_SPEED);
  assert.equal(preNitro.effectiveSpeed, BASE_SPEED);

  const nitroBeforeCross = resolveEffectiveRunSpeed(980, true);
  assert.equal(nitroBeforeCross.baseSpeed, BASE_SPEED);
  assert.equal(nitroBeforeCross.effectiveSpeed, BASE_SPEED * 2.0);

  // Crossing 1000m while Nitro is active updates underlying baseSpeed cleanly
  const nitroAfterCross = resolveEffectiveRunSpeed(1050, true);
  assert.equal(nitroAfterCross.milestoneTier, 1);
  assert.ok(Math.abs(nitroAfterCross.baseSpeed - BASE_SPEED * 1.05) < 1e-9);
  assert.ok(Math.abs(nitroAfterCross.effectiveSpeed - BASE_SPEED * 1.05 * 2.0) < 1e-9);

  // When Nitro expires at 1120m, speed returns exactly to tier-1 baseSpeed (zero inflation/drift)
  const postNitro = resolveEffectiveRunSpeed(1120, false);
  assert.equal(postNitro.milestoneTier, 1);
  assert.ok(Math.abs(postNitro.baseSpeed - BASE_SPEED * 1.05) < 1e-9);
  assert.equal(postNitro.effectiveSpeed, postNitro.baseSpeed);
});

test('1000m milestones escalate obstacle appearance by +1% per milestone while preserving fairness', () => {
  assert.equal(MILESTONE_OBSTACLE_DENSITY_STEP, 0.01);
  assert.equal(getObstacleDensityMultiplier(0), 1.0);
  assert.equal(getObstacleDensityMultiplier(999), 1.0);
  assert.ok(Math.abs(getObstacleDensityMultiplier(1000) - 1.01) < 1e-9);
  assert.ok(Math.abs(getObstacleDensityMultiplier(5000) - 1.05) < 1e-9);
  assert.ok(Math.abs(getObstacleDensityMultiplier(10000) - 1.1) < 1e-9);

  // Compare obstacle counts at 0m vs 5000m vs 10000m using deterministic PRNG
  const countObstaclesAtDistance = (dist: number) => {
    let seed = 1337;
    const rng = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 0x100000000;
    };
    const baseSpeed = getBaseSpeedForDistance(dist);
    const spacing = getObstacleSpacingForSpeed(baseSpeed, dist, 0);
    // Reaction time window must always stay >= 1.05s regardless of milestone tier
    assert.ok(
      spacing / baseSpeed >= 1.0499,
      `Expected >= 1.05s reaction gap at ${dist}m, got ${spacing / baseSpeed}s`,
    );

    let totalObstacles = 0;
    for (let i = 0; i < 600; i++) {
      const pattern = generateTrackPattern(dist, rng, false, baseSpeed, 0);
      assert.equal(isPatternPassable(pattern.obstacles), true);
      totalObstacles += pattern.obstacles.length;
    }
    return totalObstacles;
  };

  const obs0 = countObstaclesAtDistance(0);
  const obs5k = countObstaclesAtDistance(5000);
  const obs10k = countObstaclesAtDistance(10000);
  assert.ok(obs5k > obs0, `Expected 5000m obstacles (${obs5k}) > 0m (${obs0})`);
  assert.ok(obs10k > obs5k, `Expected 10000m obstacles (${obs10k}) > 5000m (${obs5k})`);
});

test('evaluateDistanceMilestoneCrossing triggers once per 1000m and coalesces multi-tier jumps', () => {
  // Below 1000m does not trigger
  const r0 = evaluateDistanceMilestoneCrossing(999.9, 0);
  assert.equal(r0.nextLastShownMilestone, 0);
  assert.equal(r0.crossedMilestone, null);

  // Crossing 1000m triggers 1000m once
  const r1 = evaluateDistanceMilestoneCrossing(1002, 0);
  assert.equal(r1.nextLastShownMilestone, 1);
  assert.deepEqual(r1.crossedMilestone, { tier: 1, distanceMeters: 1000 });

  // Staying inside 1000-1999m never re-triggers
  const r1Repeat = evaluateDistanceMilestoneCrossing(1850, r1.nextLastShownMilestone);
  assert.equal(r1Repeat.nextLastShownMilestone, 1);
  assert.equal(r1Repeat.crossedMilestone, null);

  // Frame drop / Jebena Nitro jumping 1850m -> 4120m emits only the highest reached milestone (4000m)
  const rJump = evaluateDistanceMilestoneCrossing(4120, r1Repeat.nextLastShownMilestone);
  assert.equal(rJump.nextLastShownMilestone, 4);
  assert.deepEqual(rJump.crossedMilestone, { tier: 4, distanceMeters: 4000 });

  // Subsequent frame inside tier 4 stays quiet
  const r4Quiet = evaluateDistanceMilestoneCrossing(4500, rJump.nextLastShownMilestone);
  assert.equal(r4Quiet.nextLastShownMilestone, 4);
  assert.equal(r4Quiet.crossedMilestone, null);
});



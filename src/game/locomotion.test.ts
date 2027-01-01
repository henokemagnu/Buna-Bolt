import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampLocomotionDt,
  computeLocomotionCollider,
  createInitialLocomotionState,
  expBlendFactor,
  getOutfitClothSafetyLimits,
  LOCOMOTION_FAST_FALL_BUFFER_SEC,
  LOCOMOTION_FAST_FALL_HEIGHT,
  LOCOMOTION_INPUT_BUFFER_SEC,
  LOCOMOTION_MAX_CAMERA_BANK_RAD,
  LOCOMOTION_MAX_DT_SEC,
  LOCOMOTION_ROLL_HEIGHT,
  LOCOMOTION_SKID_HEIGHT,
  LOCOMOTION_SLIDE_HEIGHT,
  LOCOMOTION_STANDING_HEIGHT,
  resetLocomotionState,
  selectGroundManeuverVariant,
  selectJumpVariant,
  selectLaneSwitchVariant,
  stepLocomotionController,
  type LocomotionContextProbe,
} from './locomotion';
import {
  createInitialRunnerPhysics,
  DODGE_DURATION,
  doesRunnerCollideWithObstacle,
  shiftLane,
  stepRunnerPhysics,
  triggerJump,
  triggerSlide,
} from './rules';

function makeProbe(overrides: Partial<LocomotionContextProbe> = {}): LocomotionContextProbe {
  return {
    nearestObstacleKind: null,
    nearestObstacleZ: -30,
    speedNorm: 0.2,
    hasNitro: false,
    isAirborne: false,
    airborneHeight: 0,
    ...overrides,
  };
}

test('clampLocomotionDt guards spikes, negatives, and non-finite deltas', () => {
  assert.equal(clampLocomotionDt(0.016), 0.016);
  assert.equal(clampLocomotionDt(0.25), LOCOMOTION_MAX_DT_SEC);
  assert.equal(clampLocomotionDt(0), 0);
  assert.equal(clampLocomotionDt(-0.04), 0);
  assert.equal(clampLocomotionDt(Number.NaN), 0);
  assert.equal(clampLocomotionDt(Number.POSITIVE_INFINITY), 0);
  assert.ok(expBlendFactor(18, 0.016) > 0 && expBlendFactor(18, 0.016) < 1);
  assert.equal(expBlendFactor(18, 0), 0);
});

test('140ms input buffering and instant cancel rules stay responsive', () => {
  const physics = createInitialRunnerPhysics();
  assert.equal(LOCOMOTION_INPUT_BUFFER_SEC, 0.14);
  assert.equal(LOCOMOTION_FAST_FALL_BUFFER_SEC, 0.28);

  // Ground slide -> immediate jump cancel clears slide & slide buffer
  assert.equal(triggerSlide(physics), true);
  assert.equal(physics.isSliding, true);
  physics.slideBufferTimer = 0.1;
  assert.equal(triggerJump(physics), true);
  assert.equal(physics.isSliding, false);
  assert.equal(physics.isJumping, true);
  assert.equal(physics.slideBufferTimer, 0);

  // Airborne jump input buffers for exact 140ms window
  assert.equal(triggerJump(physics), false);
  assert.equal(physics.jumpBufferTimer, LOCOMOTION_INPUT_BUFFER_SEC);

  // Airborne down input triggers fast-fall slam, clears jump buffer, and arms landing roll buffer
  physics.y = 1.1;
  assert.equal(triggerSlide(physics), false);
  assert.equal(physics.fastDropping, true);
  assert.equal(physics.jumpBufferTimer, 0);
  assert.equal(physics.slideBufferTimer, LOCOMOTION_FAST_FALL_BUFFER_SEC);

  // Reversing direction mid-cut flags feint snap reversal
  const cut = createInitialRunnerPhysics();
  assert.equal(shiftLane(cut, 1), true);
  assert.equal(cut.reversingPriorCut, false);
  cut.dodgeElapsed = DODGE_DURATION * 0.4;
  assert.equal(shiftLane(cut, -1), true);
  assert.equal(cut.reversingPriorCut, true);
});

test('stepRunnerPhysics substeps large deltas without tunneling and keeps motion finite', () => {
  const physics = createInitialRunnerPhysics();
  triggerJump(physics);
  const res = stepRunnerPhysics(physics, 0.5);
  assert.equal(res.landed, false);
  assert.ok(physics.isJumping);
  assert.ok(Number.isFinite(physics.y) && physics.y > 0);
  assert.ok(Math.abs(physics.jumpElapsed - 0.5) < 1e-6);

  // Large delta that spans landing must clamp cleanly to y === 0 without tunneling below road
  const landRes = stepRunnerPhysics(physics, 1.0);
  assert.equal(landRes.landed, true);
  assert.equal(physics.y, 0);
  assert.equal(physics.vy, 0);
  assert.equal(physics.isJumping, false);
});

test('context selectors choose all four jump, ground, and lane-switch variants', () => {
  // Jump variants
  assert.equal(selectJumpVariant(makeProbe({ hasNitro: true })), 'nitro_surge');
  assert.equal(
    selectJumpVariant(makeProbe({ nearestObstacleKind: 'stacked_burlap', nearestObstacleZ: -6 })),
    'hurdle_tuck',
  );
  assert.equal(
    selectJumpVariant(makeProbe({ nearestObstacleKind: 'bajaj_parked', nearestObstacleZ: -5 })),
    'hurdle_tuck',
  );
  assert.equal(
    selectJumpVariant(makeProbe({ nearestObstacleKind: 'market_cart', nearestObstacleZ: -6 })),
    'hurdle_tuck',
  );
  assert.equal(
    selectJumpVariant(makeProbe({ nearestObstacleKind: 'market_cart', nearestObstacleZ: -10.5, speedNorm: 0.2 })),
    'stride_vault',
  );
  assert.equal(
    selectJumpVariant(makeProbe({ nearestObstacleKind: null, speedNorm: 0.65 })),
    'gap_bound',
  );

  // Ground maneuver variants
  assert.equal(
    selectGroundManeuverVariant(makeProbe({ isAirborne: true, airborneHeight: 0.8 }), 0, false),
    'fast_fall_slam',
  );
  assert.equal(
    selectGroundManeuverVariant(makeProbe({ nearestObstacleKind: 'woven_arch', nearestObstacleZ: -5, speedNorm: 0.8 }), 3, true),
    'low_slide',
  );
  assert.equal(
    selectGroundManeuverVariant(makeProbe({ nearestObstacleKind: null, speedNorm: 0.2 }), 0, true),
    'shoulder_roll',
  );
  assert.equal(
    selectGroundManeuverVariant(makeProbe({ nearestObstacleKind: null, speedNorm: 0.2 }), 2, false),
    'shoulder_roll',
  );
  assert.equal(
    selectGroundManeuverVariant(makeProbe({ nearestObstacleKind: null, speedNorm: 0.72 }), 1, false),
    'asphalt_skid',
  );
  assert.equal(
    selectGroundManeuverVariant(makeProbe({ nearestObstacleKind: null, speedNorm: 0.2 }), 1, false),
    'low_slide',
  );

  // Lane-switch variants
  assert.equal(selectLaneSwitchVariant(true, false, 0.2, false), 'aerial_drift');
  assert.equal(selectLaneSwitchVariant(false, true, 0.2, false), 'feint_snap');
  assert.equal(selectLaneSwitchVariant(false, false, 0.6, false), 'high_speed_swerve');
  assert.equal(selectLaneSwitchVariant(false, false, 0.1, true), 'high_speed_swerve');
  assert.equal(selectLaneSwitchVariant(false, false, 0.2, false), 'crossover_cut');
});

test('synchronized collider matches slide, roll, skid, fast-fall, and hurdle tuck poses', () => {
  const state = createInitialLocomotionState();

  // Low slide clears overhead woven arch
  computeLocomotionCollider(state.collider, {
    mode: 'slide',
    runnerY: 0,
    jumpVariant: 'stride_vault',
    groundVariant: 'low_slide',
    laneVariant: 'crossover_cut',
    fastDropping: false,
    slideProgress: 0.4,
    jumpProgress: 0,
  });
  assert.equal(state.collider.height, LOCOMOTION_SLIDE_HEIGHT);
  assert.equal(state.collider.canClearOverheadArch, true);
  assert.equal(
    doesRunnerCollideWithObstacle(0, 0, true, 1, 'woven_arch', 0, state.collider),
    false,
  );

  // Shoulder roll and asphalt skid heights stay distinctly grounded
  computeLocomotionCollider(state.collider, {
    mode: 'slide',
    runnerY: 0,
    jumpVariant: 'stride_vault',
    groundVariant: 'shoulder_roll',
    laneVariant: 'crossover_cut',
    fastDropping: false,
    slideProgress: 0.3,
    jumpProgress: 0,
  });
  assert.equal(state.collider.height, LOCOMOTION_ROLL_HEIGHT);
  assert.equal(state.collider.canClearOverheadArch, true);

  computeLocomotionCollider(state.collider, {
    mode: 'slide',
    runnerY: 0,
    jumpVariant: 'stride_vault',
    groundVariant: 'asphalt_skid',
    laneVariant: 'crossover_cut',
    fastDropping: false,
    slideProgress: 0.3,
    jumpProgress: 0,
  });
  assert.equal(state.collider.height, LOCOMOTION_SKID_HEIGHT);
  assert.equal(state.collider.canClearOverheadArch, true);

  // Airborne fast-fall uses tucked slam height
  computeLocomotionCollider(state.collider, {
    mode: 'jump',
    runnerY: 0.85,
    jumpVariant: 'stride_vault',
    groundVariant: 'fast_fall_slam',
    laneVariant: 'aerial_drift',
    fastDropping: true,
    slideProgress: 0,
    jumpProgress: 0.5,
  });
  assert.equal(state.collider.height, LOCOMOTION_FAST_FALL_HEIGHT);
  assert.equal(state.collider.canClearOverheadArch, false);

  // Hurdle tuck peak clearance bonus allows fair clear over market_cart
  computeLocomotionCollider(state.collider, {
    mode: 'jump',
    runnerY: 0.82,
    jumpVariant: 'hurdle_tuck',
    groundVariant: 'low_slide',
    laneVariant: 'crossover_cut',
    fastDropping: false,
    slideProgress: 0,
    jumpProgress: 0.5,
  });
  assert.ok(state.collider.bottomY >= 0.95);
  assert.equal(
    doesRunnerCollideWithObstacle(0, 0.82, false, 1, 'market_cart', 0, state.collider),
    false,
  );

  // Reset restores neutral standing silhouette
  resetLocomotionState(state, 1);
  assert.equal(state.collider.height, LOCOMOTION_STANDING_HEIGHT);
  assert.equal(state.collider.bottomY, 0);
  assert.equal(state.collider.canClearOverheadArch, false);
  assert.equal(state.cameraBankTargetRad, 0);
  assert.equal(state.secondaryTargets.clothLagX, 0);
  assert.equal(state.secondaryTargets.hairLagX, 0);
});

test('controller caps camera bank at 3.5 degrees, enforces outfit-safe cloth limits, and emits dust events', () => {
  const state = createInitialLocomotionState();

  // Crossover cut dust & camera bank cap
  const crossoverDust = stepLocomotionController(state, {
    dt: 0.016,
    mode: 'run',
    runnerY: 0,
    lane: 2,
    dodgeDir: 1,
    dodgeProgress: 0.5,
    laneVelocity: 40,
    speedNorm: 1.0,
    hasNitro: true,
    fastDropping: false,
    slideProgress: 0,
    jumpProgress: 0,
    landed: false,
    jumpedFromBuffer: false,
    slidFromBuffer: false,
    crossedLaneTriggered: true,
    reversingPriorCut: false,
    outfitId: 'outfit_2',
    contextProbe: makeProbe({ speedNorm: 1.0, hasNitro: true }),
  });
  assert.equal(crossoverDust, 'crossover');
  assert.equal(state.laneVariant, 'high_speed_swerve');
  assert.ok(Math.abs(state.cameraBankTargetRad) <= LOCOMOTION_MAX_CAMERA_BANK_RAD + 1e-9);

  // Outfit-safe secondary cloth bounds verified across all three outfits
  for (const outfitId of ['default', 'outfit_2', 'outfit_3'] as const) {
    const limits = getOutfitClothSafetyLimits(outfitId);
    stepLocomotionController(state, {
      dt: 0.016,
      mode: 'jump',
      runnerY: 1.2,
      lane: 2,
      dodgeDir: -1,
      dodgeProgress: 0.5,
      laneVelocity: -28,
      speedNorm: 1.2,
      hasNitro: true,
      fastDropping: false,
      slideProgress: 0,
      jumpProgress: 0.4,
      landed: false,
      jumpedFromBuffer: true,
      slidFromBuffer: false,
      crossedLaneTriggered: false,
      reversingPriorCut: false,
      outfitId,
      contextProbe: makeProbe({ speedNorm: 1.2, hasNitro: true, isAirborne: true, airborneHeight: 1.2 }),
    });
    assert.ok(state.secondaryTargets.clothLagX >= limits.clothPitchMin - 1e-9);
    assert.ok(state.secondaryTargets.clothLagX <= limits.clothPitchMax + 1e-9);
    assert.ok(Math.abs(state.secondaryTargets.clothLagZ) <= limits.clothRollMax + 1e-9);
    assert.ok(state.secondaryTargets.hairLagX <= limits.hairPitchMax + 1e-9);
    assert.ok(Math.abs(state.secondaryTargets.hairLagZ) <= limits.hairRollMax + 1e-9);
  }

  // Fast-fall straight into buffered shoulder roll emits slam dust (not plain landing)
  stepLocomotionController(state, {
    dt: 0.016,
    mode: 'jump',
    runnerY: 0.9,
    lane: 2,
    dodgeDir: 0,
    dodgeProgress: 0,
    laneVelocity: 0,
    speedNorm: 0.4,
    hasNitro: false,
    fastDropping: true,
    slideProgress: 0,
    jumpProgress: 0.7,
    landed: false,
    jumpedFromBuffer: false,
    slidFromBuffer: false,
    crossedLaneTriggered: false,
    reversingPriorCut: false,
    outfitId: 'default',
    contextProbe: makeProbe({ isAirborne: true, airborneHeight: 0.9, speedNorm: 0.4 }),
  });
  const slamDust = stepLocomotionController(state, {
    dt: 0.016,
    mode: 'slide',
    runnerY: 0,
    lane: 2,
    dodgeDir: 0,
    dodgeProgress: 0,
    laneVelocity: 0,
    speedNorm: 0.4,
    hasNitro: false,
    fastDropping: false,
    slideProgress: 0.02,
    jumpProgress: 0,
    landed: true,
    jumpedFromBuffer: false,
    slidFromBuffer: true,
    crossedLaneTriggered: false,
    reversingPriorCut: false,
    outfitId: 'default',
    contextProbe: makeProbe({ speedNorm: 0.4 }),
  });
  assert.equal(slamDust, 'slam');
  assert.equal(state.groundVariant, 'shoulder_roll');

  // Sustained asphalt slide periodically emits skid dust puffs
  let skidEmitted = false;
  for (let i = 0; i < 10; i += 1) {
    const evt = stepLocomotionController(state, {
      dt: 0.03,
      mode: 'slide',
      runnerY: 0,
      lane: 2,
      dodgeDir: 0,
      dodgeProgress: 0,
      laneVelocity: 0,
      speedNorm: 0.4,
      hasNitro: false,
      fastDropping: false,
      slideProgress: 0.1 + i * 0.05,
      jumpProgress: 0,
      landed: false,
      jumpedFromBuffer: false,
      slidFromBuffer: false,
      crossedLaneTriggered: false,
      reversingPriorCut: false,
      outfitId: 'default',
      contextProbe: makeProbe({ speedNorm: 0.4 }),
    });
    if (evt === 'skid') {
      skidEmitted = true;
      break;
    }
  }
  assert.equal(skidEmitted, true);
});

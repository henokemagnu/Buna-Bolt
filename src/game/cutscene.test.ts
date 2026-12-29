import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  AUNTIE_FULL_STRIDE_METERS,
  createDoorPhysicsState,
  createScalarSpring,
  createVec3Spring,
  evaluateCameraRollRad,
  evaluateDoorOpenFactor,
  evaluateLaunchTimeline,
  evaluateStreetScrollOffset,
  GAMEPLAY_CAMERA_FOV,
  GAMEPLAY_CAMERA_LOOK,
  GAMEPLAY_CAMERA_POS,
  impulseDoorPhysics,
  KITCHEN_ARCHWAY_WALL_X,
  KITCHEN_DOOR_MAX_OVERSHOOT_RAD,
  KITCHEN_DOOR_OPEN_ANGLE_RAD,
  KITCHEN_DOOR_WALL_X,
  KITCHEN_RUNNER_START_X,
  KITCHEN_RUNNER_START_Z,
  LAUNCH_AUDIO_CUE_TIMES,
  LAUNCH_AUNTIE_STEP_MARKS_SEC,
  LAUNCH_DURATION_SEC,
  LAUNCH_HUD_FADE_START_SEC,
  LAUNCH_REACTION_END_SEC,
  LAUNCH_STEP_MARKS_SEC,
  resetDoorPhysicsState,
  resetScalarSpring,
  RUNNER_FULL_STRIDE_METERS,
  setDoorCloseTarget,
  stepDoorPhysics,
  stepScalarSpring,
  stepVec3Spring,
} from './cutscene';

describe('Kitchen Heist-to-Garden 2.0s Launch Cutscene Timeline', () => {
  it('enforces a strict 2.0s total cap with finite values everywhere', () => {
    assert.equal(LAUNCH_DURATION_SEC, 2.0);
    for (let i = 0; i <= 120; i++) {
      const t = (i / 120) * LAUNCH_DURATION_SEC;
      const s = evaluateLaunchTimeline(t);
      assert.ok(Number.isFinite(s.lobbyUiOpacity));
      assert.ok(Number.isFinite(s.hudOpacity));
      assert.ok(Number.isFinite(s.doorOpenFactor));
      assert.ok(Number.isFinite(s.lightingBlend));
      assert.ok(Number.isFinite(s.runnerPos.x));
      assert.ok(Number.isFinite(s.runnerPos.y));
      assert.ok(Number.isFinite(s.runnerPos.z));
      assert.ok(Number.isFinite(s.runnerSpeed));
      assert.ok(Number.isFinite(s.runnerCentrifugalBank));
      assert.ok(Number.isFinite(s.runnerRecoilSquash));
      assert.ok(Number.isFinite(s.runnerShoulderRaise));
      assert.ok(Number.isFinite(s.auntiePos.x));
      assert.ok(Number.isFinite(s.auntiePos.y));
      assert.ok(Number.isFinite(s.auntiePos.z));
      assert.ok(Number.isFinite(s.auntieSpeed));
      assert.ok(Number.isFinite(s.auntieLungeLean));
      assert.ok(Number.isFinite(s.cameraPos.x));
      assert.ok(Number.isFinite(s.cameraPos.y));
      assert.ok(Number.isFinite(s.cameraPos.z));
      assert.ok(Number.isFinite(s.cameraLook.x));
      assert.ok(Number.isFinite(s.cameraLook.y));
      assert.ok(Number.isFinite(s.cameraLook.z));
      assert.ok(Number.isFinite(s.cameraRollRad));
      assert.ok(Number.isFinite(s.cameraFov));
      assert.ok(s.lobbyUiOpacity >= 0 && s.lobbyUiOpacity <= 1);
      assert.ok(s.hudOpacity >= 0 && s.hudOpacity <= 1);
      assert.ok(s.lightingBlend >= 0 && s.lightingBlend <= 1);
    }
  });

  it('fades lobby chrome out (0.00..0.25s) and HUD in over exact 0.50s (1.50..2.00s)', () => {
    assert.equal(LAUNCH_HUD_FADE_START_SEC, 1.5);
    assert.equal(evaluateLaunchTimeline(0).lobbyUiOpacity, 1);
    assert.ok(evaluateLaunchTimeline(0.12).lobbyUiOpacity < 1);
    assert.ok(evaluateLaunchTimeline(0.12).lobbyUiOpacity > 0);
    assert.equal(evaluateLaunchTimeline(0.25).lobbyUiOpacity, 0);

    assert.equal(evaluateLaunchTimeline(1.48).hudOpacity, 0);
    assert.ok(evaluateLaunchTimeline(1.75).hudOpacity > 0);
    assert.ok(evaluateLaunchTimeline(1.75).hudOpacity < 1);
    assert.equal(evaluateLaunchTimeline(LAUNCH_DURATION_SEC).hudOpacity, 1);
  });

  it('bursts Auntie from back-right archway with comic shout pop, anticipation squash & startled runner reaction', () => {
    const start = evaluateLaunchTimeline(0);
    assert.equal(start.auntieVisible, true);
    assert.ok(start.auntiePos.x > KITCHEN_ARCHWAY_WALL_X);
    assert.equal(start.runnerPos.x, KITCHEN_RUNNER_START_X);
    assert.equal(start.runnerPos.z, KITCHEN_RUNNER_START_Z);

    const recoilPeak = evaluateLaunchTimeline(0.12);
    assert.ok(recoilPeak.runnerRecoilSquash > 0.7);
    assert.ok(recoilPeak.runnerShoulderRaise > 0.6);

    const catchBeat = evaluateLaunchTimeline(0.24);
    assert.equal(catchBeat.shoutPopVisible, true);
    assert.equal(catchBeat.runnerFearAmount, 1);
    assert.ok(catchBeat.auntiePos.x < KITCHEN_ARCHWAY_WALL_X);
    assert.ok(catchBeat.auntieLungeLean > 0.25);
    assert.ok(catchBeat.auntieMamaseyaRaise > 0.7);

    const reactionEnd = evaluateLaunchTimeline(LAUNCH_REACTION_END_SEC);
    assert.equal(reactionEnd.shoutPopVisible, false);
  });

  it('sends runner slamming left door, dashing ~2m in the moonlit garden, and banking right into lane 0', () => {
    const impact = evaluateLaunchTimeline(0.58);
    assert.ok(impact.runnerArmPush > 0.6, 'outstretched hand should peak right on door contact frame');

    const burst = evaluateLaunchTimeline(0.8);
    assert.ok(burst.runnerPos.x < KITCHEN_DOOR_WALL_X);
    assert.ok(burst.runnerSpeed > 4);

    const gardenTurn = evaluateLaunchTimeline(1.18);
    assert.ok(gardenTurn.runnerPos.x < -3.2, `expected ~2m garden dash past doorway, got x=${gardenTurn.runnerPos.x}`);
    assert.ok(Math.abs(evaluateLaunchTimeline(1.36).runnerCentrifugalBank) > 0.05);

    const end = evaluateLaunchTimeline(LAUNCH_DURATION_SEC);
    assert.equal(end.done, true);
    assert.equal(end.runnerPos.x, 0);
    assert.equal(end.runnerPos.y, 0);
    assert.equal(end.runnerPos.z, 0);
    assert.equal(end.runnerYaw, Math.PI);
    assert.equal(end.runnerCentrifugalBank, 0);
  });

  it('simulates real angular spring/hinge physics with latch breakaway pop, overshoot bounce, and latch reset', () => {
    const door = createDoorPhysicsState();
    assert.equal(door.latched, true);
    assert.equal(door.angleRad, 0);

    impulseDoorPhysics(door, 11.5, KITCHEN_DOOR_OPEN_ANGLE_RAD, 52, 5.6, 0.035);
    assert.equal(door.latched, false);
    assert.ok(door.latchPopDelaySec > 0);

    // First frame stays near latch deflection before releasing main queued impulse
    stepDoorPhysics(door, 1 / 60);
    assert.ok(door.angleRad < 0.05);

    let peakAngle = 0;
    for (let i = 0; i < 60; i++) {
      stepDoorPhysics(door, 1 / 60);
      if (door.angleRad > peakAngle) peakAngle = door.angleRad;
    }
    assert.ok(peakAngle > KITCHEN_DOOR_OPEN_ANGLE_RAD, 'physics door should overshoot stop slightly');
    assert.ok(peakAngle <= KITCHEN_DOOR_MAX_OVERSHOOT_RAD + 1e-6);

    // Closing springs door back smoothly into frame latch
    setDoorCloseTarget(door, -2.2);
    for (let i = 0; i < 120; i++) {
      stepDoorPhysics(door, 1 / 60);
    }
    assert.equal(door.angleRad, 0);
    assert.equal(door.latched, true);

    impulseDoorPhysics(door, 8.0, KITCHEN_DOOR_OPEN_ANGLE_RAD);
    resetDoorPhysicsState(door);
    assert.equal(door.angleRad, 0);
    assert.equal(door.angularVelocity, 0);
    assert.equal(door.latchPopDelaySec, 0);
    assert.equal(door.queuedImpulse, 0);
    assert.equal(door.latched, true);
  });

  it('keeps scalar and vec3 springs stable under huge lag spikes via clamped dt', () => {
    const s = createScalarSpring(0);
    const afterSpike = stepScalarSpring(s, 1, 18, 0.9, 2.5); // 2.5s freeze spike must clamp safely to <= 0.05s
    assert.ok(Number.isFinite(afterSpike));
    assert.ok(afterSpike > 0 && afterSpike < 1.25);

    for (let i = 0; i < 120; i++) {
      stepScalarSpring(s, 1, 18, 1.0, 1 / 60);
    }
    assert.ok(Math.abs(s.value - 1) < 0.002);

    resetScalarSpring(s, 0);
    assert.equal(s.value, 0);
    assert.equal(s.velocity, 0);

    const v = createVec3Spring(0, 0, 0);
    stepVec3Spring(v, 3, 2, -5, 18, 1.0, 5.0);
    assert.ok(Number.isFinite(v.x) && Math.abs(v.x) < 4);
    assert.ok(Number.isFinite(v.y) && Math.abs(v.y) < 3);
    assert.ok(Number.isFinite(v.z) && Math.abs(v.z) < 6);
  });

  it('keeps reference door closed before 0.55s and fully open by 1.05s', () => {
    assert.equal(evaluateDoorOpenFactor(0), 0);
    assert.equal(evaluateDoorOpenFactor(0.54), 0);
    assert.ok(evaluateDoorOpenFactor(0.75) > 0.5);
    assert.equal(evaluateDoorOpenFactor(1.05), 1);
  });

  it('cross-fades lighting smoothly and settles camera roll (~5° bank) to 0° and FOV to 60° at 2.00s', () => {
    assert.equal(evaluateLaunchTimeline(0).lightingBlend, 0);
    assert.equal(evaluateLaunchTimeline(LAUNCH_DURATION_SEC).lightingBlend, 1);

    assert.equal(evaluateCameraRollRad(0), 0);
    assert.ok(Math.abs(evaluateCameraRollRad(0.92)) > 0.05);
    assert.ok(Math.abs(evaluateCameraRollRad(0.92)) <= (5.1 * Math.PI) / 180);
    assert.equal(evaluateCameraRollRad(LAUNCH_DURATION_SEC), 0);

    const end = evaluateLaunchTimeline(LAUNCH_DURATION_SEC);
    assert.deepEqual(end.cameraPos, GAMEPLAY_CAMERA_POS);
    assert.deepEqual(end.cameraLook, GAMEPLAY_CAMERA_LOOK);
    assert.equal(end.cameraFov, GAMEPLAY_CAMERA_FOV);
    assert.equal(end.cameraRollRad, 0);
  });

  it('keeps street scroll paused during kitchen/garden dash and ramps onto road', () => {
    assert.equal(evaluateStreetScrollOffset(0, 14.5), 0);
    assert.equal(evaluateStreetScrollOffset(1.28, 14.5), 0);
    const mid = evaluateStreetScrollOffset(1.65, 14.5);
    const end = evaluateStreetScrollOffset(LAUNCH_DURATION_SEC, 14.5);
    assert.ok(mid > 0);
    assert.ok(end > mid);
  });

  it('orders all audio cues, stride constants, and footstep marks chronologically strictly inside 2.00s', () => {
    assert.ok(RUNNER_FULL_STRIDE_METERS > 1.2 && RUNNER_FULL_STRIDE_METERS < 2.0);
    assert.ok(AUNTIE_FULL_STRIDE_METERS > 1.0 && AUNTIE_FULL_STRIDE_METERS < 2.0);
    assert.ok(LAUNCH_AUDIO_CUE_TIMES.auntieShout < LAUNCH_AUDIO_CUE_TIMES.latchCreak);
    assert.ok(LAUNCH_AUDIO_CUE_TIMES.latchCreak < LAUNCH_AUDIO_CUE_TIMES.doorBurst);
    assert.ok(LAUNCH_AUDIO_CUE_TIMES.doorBurst < LAUNCH_AUDIO_CUE_TIMES.beanSpill);
    assert.ok(LAUNCH_AUDIO_CUE_TIMES.beanSpill < LAUNCH_AUDIO_CUE_TIMES.cameraWhoosh);
    assert.ok(LAUNCH_AUDIO_CUE_TIMES.cameraWhoosh < LAUNCH_DURATION_SEC);
    for (let i = 1; i < LAUNCH_STEP_MARKS_SEC.length; i++) {
      assert.ok(LAUNCH_STEP_MARKS_SEC[i] > LAUNCH_STEP_MARKS_SEC[i - 1]);
    }
    for (let i = 1; i < LAUNCH_AUNTIE_STEP_MARKS_SEC.length; i++) {
      assert.ok(LAUNCH_AUNTIE_STEP_MARKS_SEC[i] > LAUNCH_AUNTIE_STEP_MARKS_SEC[i - 1]);
    }
    assert.ok(LAUNCH_STEP_MARKS_SEC[LAUNCH_STEP_MARKS_SEC.length - 1] < LAUNCH_DURATION_SEC);
  });
});

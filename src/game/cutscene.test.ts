import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  AUNTIE_CAPSULE_RADIUS,
  AUNTIE_FULL_STRIDE_METERS,
  CAMERA_MAX_HEIGHT_M,
  CAMERA_MAX_PITCH_SLOPE,
  CAMERA_MIN_HEIGHT_M,
  CAMERA_SAFE_STREET_HALF_WIDTH,
  checkCapsuleClearance,
  createDoorPhysicsState,
  createScalarSpring,
  createVec3Spring,
  DOOR_SAFE_OPEN_ANGLE_RAD,
  evaluateCameraRollRad,
  evaluateDoorOpenFactor,
  evaluateGameOverCameraPose,
  evaluateLaunchTimeline,
  evaluateStreetScrollOffset,
  GAMEPLAY_CAMERA_FOV,
  GAMEPLAY_CAMERA_LOOK,
  GAMEPLAY_CAMERA_POS,
  getKitchenLobbyCamera,
  impulseDoorPhysics,
  KITCHEN_ARCHWAY_WALL_X,
  KITCHEN_DOOR_MAX_OVERSHOOT_RAD,
  KITCHEN_DOOR_OPEN_ANGLE_RAD,
  KITCHEN_DOOR_WALL_X,
  KITCHEN_LOBBY_FOV,
  KITCHEN_RUNNER_START_X,
  KITCHEN_RUNNER_START_Z,
  KITCHEN_STATIC_OBSTACLES,
  LAUNCH_AUDIO_CUE_TIMES,
  LAUNCH_AUNTIE_STEP_MARKS_SEC,
  LAUNCH_DURATION_SEC,
  LAUNCH_HUD_FADE_START_SEC,
  LAUNCH_REACTION_END_SEC,
  LAUNCH_STEP_MARKS_SEC,
  MAX_LAUNCH_CAMERA_ROLL_RAD,
  MIN_CHARACTER_SEPARATION_M,
  resetDoorPhysicsState,
  resetScalarSpring,
  RUNNER_CAPSULE_RADIUS,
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

  it('bursts Auntie centered from back-right archway with comic shout pop, anticipation squash & startled runner reaction', () => {
    const start = evaluateLaunchTimeline(0);
    assert.equal(start.auntieVisible, true);
    assert.ok(start.auntiePos.x > KITCHEN_ARCHWAY_WALL_X);
    assert.equal(start.runnerPos.x, KITCHEN_RUNNER_START_X);
    assert.equal(start.runnerPos.z, KITCHEN_RUNNER_START_Z);

    const recoilPeak = evaluateLaunchTimeline(0.1);
    assert.ok(recoilPeak.runnerRecoilSquash > 0.7);
    assert.ok(recoilPeak.runnerShoulderRaise > 0.55);

    const catchBeat = evaluateLaunchTimeline(0.24);
    assert.equal(catchBeat.shoutPopVisible, true);
    assert.equal(catchBeat.runnerFearAmount, 1);
    assert.ok(catchBeat.auntiePos.x < KITCHEN_ARCHWAY_WALL_X);
    assert.ok(catchBeat.auntieLungeLean > 0.25);
    assert.ok(catchBeat.auntieMamaseyaRaise > 0.7);

    const reactionEnd = evaluateLaunchTimeline(LAUNCH_REACTION_END_SEC);
    assert.equal(reactionEnd.shoutPopVisible, false);
  });

  it('reaches out on latch side, exits cleanly into moonlit garden, and banks right into lane 0', () => {
    const latchPush = evaluateLaunchTimeline(LAUNCH_AUDIO_CUE_TIMES.doorBurst);
    assert.ok(latchPush.runnerArmPush > 0.65, 'latch-side hand should reach cleanly when unlatching door');

    const burst = evaluateLaunchTimeline(0.8);
    assert.ok(burst.runnerPos.x < KITCHEN_DOOR_WALL_X);
    assert.ok(burst.runnerSpeed > 4);

    const gardenTurn = evaluateLaunchTimeline(1.22);
    assert.ok(gardenTurn.runnerPos.x < -3.7, `expected ~2m garden dash past doorway, got x=${gardenTurn.runnerPos.x}`);
    assert.ok(Math.abs(evaluateLaunchTimeline(1.5).runnerCentrifugalBank) > 0.05);

    const end = evaluateLaunchTimeline(LAUNCH_DURATION_SEC);
    assert.equal(end.done, true);
    assert.equal(end.runnerPos.x, 0);
    assert.equal(end.runnerPos.y, 0);
    assert.equal(end.runnerPos.z, 0);
    assert.equal(end.runnerYaw, Math.PI);
    assert.equal(end.runnerCentrifugalBank, 0);
  });

  it('maintains ZERO capsule/box overlaps for runner & Auntie across all 240 steps with real door physics', () => {
    const door = createDoorPhysicsState();
    let fired = false;
    let runnerCrossedThresholdAt = -1;
    let auntieCrossedThresholdAt = -1;
    const totalSteps = 240;
    const dt = LAUNCH_DURATION_SEC / totalSteps;

    for (let i = 0; i <= totalSteps; i++) {
      const t = i * dt;
      if (!fired && t >= LAUNCH_AUDIO_CUE_TIMES.doorBurst) {
        fired = true;
        impulseDoorPhysics(door, 13.8, KITCHEN_DOOR_OPEN_ANGLE_RAD, 58, 6.2, 0.025);
      }
      if (i > 0) {
        stepDoorPhysics(door, dt);
      }

      const s = evaluateLaunchTimeline(t, {
        baseSpeed: 14.5,
        doorAngleRad: door.angleRad,
      });

      // Evaluate clearance in kitchen/garden frame (stage translates by +streetScrollOffset)
      const rLocalZ = s.runnerPos.z - s.streetScrollOffset;
      const rClear = checkCapsuleClearance(
        s.runnerPos.x,
        rLocalZ,
        RUNNER_CAPSULE_RADIUS,
        door.angleRad,
        KITCHEN_STATIC_OBSTACLES,
      );
      assert.ok(
        rClear.clear,
        `Runner overlapped '${rClear.blockerId}' at t=${t.toFixed(3)}s (margin=${rClear.minMargin.toFixed(4)}m, pos=(${s.runnerPos.x.toFixed(2)}, ${rLocalZ.toFixed(2)}), doorDeg=${((door.angleRad * 180) / Math.PI).toFixed(1)})`,
      );

      // Door must already be >= 95 deg before runner chest reaches doorway wall plane
      if (runnerCrossedThresholdAt < 0 && s.runnerPos.x - RUNNER_CAPSULE_RADIUS <= KITCHEN_DOOR_WALL_X) {
        runnerCrossedThresholdAt = t;
        assert.ok(
          door.angleRad >= DOOR_SAFE_OPEN_ANGLE_RAD,
          `Door only ${((door.angleRad * 180) / Math.PI).toFixed(1)} deg when runner chest crossed threshold at t=${t.toFixed(3)}s`,
        );
      }

      if (s.auntieVisible) {
        const aLocalZ = s.auntiePos.z - s.streetScrollOffset;
        const aClear = checkCapsuleClearance(
          s.auntiePos.x,
          aLocalZ,
          AUNTIE_CAPSULE_RADIUS,
          door.angleRad,
          KITCHEN_STATIC_OBSTACLES,
        );
        assert.ok(
          aClear.clear,
          `Auntie overlapped '${aClear.blockerId}' at t=${t.toFixed(3)}s (margin=${aClear.minMargin.toFixed(4)}m, pos=(${s.auntiePos.x.toFixed(2)}, ${aLocalZ.toFixed(2)}), doorDeg=${((door.angleRad * 180) / Math.PI).toFixed(1)})`,
        );

        if (auntieCrossedThresholdAt < 0 && s.auntiePos.x - AUNTIE_CAPSULE_RADIUS <= KITCHEN_DOOR_WALL_X) {
          auntieCrossedThresholdAt = t;
          assert.ok(
            door.angleRad >= DOOR_SAFE_OPEN_ANGLE_RAD,
            `Door only ${((door.angleRad * 180) / Math.PI).toFixed(1)} deg when Auntie crossed threshold at t=${t.toFixed(3)}s`,
          );
        }

        const sep = Math.hypot(s.auntiePos.x - s.runnerPos.x, s.auntiePos.z - s.runnerPos.z);
        assert.ok(
          sep >= MIN_CHARACTER_SEPARATION_M - 1e-3,
          `Runner & Auntie closer than separation buffer (${sep.toFixed(3)}m < ${MIN_CHARACTER_SEPARATION_M}m) at t=${t.toFixed(3)}s`,
        );
      }
    }

    assert.ok(runnerCrossedThresholdAt > 0.5 && runnerCrossedThresholdAt < 1.0);
    assert.ok(auntieCrossedThresholdAt > runnerCrossedThresholdAt);
  });

  it('prevents threshold clipping even if door stays closed or lags mid-swing', () => {
    for (const forcedAngle of [0, (45 * Math.PI) / 180, (88 * Math.PI) / 180]) {
      const s = evaluateLaunchTimeline(0.95, { doorAngleRad: forcedAngle });
      assert.ok(
        s.runnerPos.x - RUNNER_CAPSULE_RADIUS > KITCHEN_DOOR_WALL_X,
        `Runner should hold clear inside doorway when door is only ${((forcedAngle * 180) / Math.PI).toFixed(0)} deg`,
      );
      const sAuntie = evaluateLaunchTimeline(1.18, { doorAngleRad: forcedAngle });
      assert.ok(
        sAuntie.auntiePos.x - AUNTIE_CAPSULE_RADIUS > KITCHEN_DOOR_WALL_X,
        `Auntie should hold clear inside doorway when door is only ${((forcedAngle * 180) / Math.PI).toFixed(0)} deg`,
      );
    }
  });

  it('simulates real angular spring/hinge physics with latch breakaway pop, overshoot bounce, and latch reset', () => {
    const door = createDoorPhysicsState();
    assert.equal(door.latched, true);
    assert.equal(door.angleRad, 0);

    impulseDoorPhysics(door, 13.8, KITCHEN_DOOR_OPEN_ANGLE_RAD, 58, 6.2, 0.025);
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

  it('keeps door physics, scalar, and vec3 springs stable under mobile lag spikes via clamped dt', () => {
    const door = createDoorPhysicsState();
    impulseDoorPhysics(door, 13.8, KITCHEN_DOOR_OPEN_ANGLE_RAD, 58, 6.2, 0.025);
    const lagged = stepDoorPhysics(door, 0.35);
    assert.ok(Number.isFinite(lagged.angleRad));
    assert.ok(door.angleRad <= KITCHEN_DOOR_MAX_OVERSHOOT_RAD + 1e-6);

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

  it('keeps reference door closed before 0.44s and fully open cleanly by 1.00s', () => {
    assert.equal(evaluateDoorOpenFactor(0), 0);
    assert.equal(evaluateDoorOpenFactor(0.43), 0);
    assert.ok(evaluateDoorOpenFactor(0.62) > 0.8);
    assert.equal(evaluateDoorOpenFactor(1.0), 1);
  });

  it('cross-fades lighting smoothly and settles gentle dynamic bank (<= 3°) to 0° and FOV to 60° at 2.00s', () => {
    assert.equal(evaluateLaunchTimeline(0).lightingBlend, 0);
    assert.equal(evaluateLaunchTimeline(LAUNCH_DURATION_SEC).lightingBlend, 1);

    assert.equal(evaluateCameraRollRad(0), 0);
    let maxAbsRoll = 0;
    for (let i = 0; i <= 240; i++) {
      const r = Math.abs(evaluateCameraRollRad((i / 240) * LAUNCH_DURATION_SEC));
      if (r > maxAbsRoll) maxAbsRoll = r;
    }
    assert.ok(maxAbsRoll > 0.02, `Expected gentle dynamic bank > 0.02 rad, got ${maxAbsRoll}`);
    assert.ok(
      maxAbsRoll <= MAX_LAUNCH_CAMERA_ROLL_RAD + 1e-6,
      `Camera bank exceeded 3.0°: ${((maxAbsRoll * 180) / Math.PI).toFixed(3)}°`,
    );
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

  it('keeps launch camera continuous with zero snaps, flips, underground dips, or wall/traffic clipping', () => {
    for (const isNarrow of [false, true]) {
      const door = createDoorPhysicsState();
      let fired = false;
      const totalSteps = 240;
      const dt = LAUNCH_DURATION_SEC / totalSteps;
      let prevSample = evaluateLaunchTimeline(0, { isNarrow, doorAngleRad: door.angleRad });
      let prevDirX = prevSample.cameraLook.x - prevSample.cameraPos.x;
      let prevDirY = prevSample.cameraLook.y - prevSample.cameraPos.y;
      let prevDirZ = prevSample.cameraLook.z - prevSample.cameraPos.z;
      const prevLen = Math.hypot(prevDirX, prevDirY, prevDirZ) || 1;
      prevDirX /= prevLen;
      prevDirY /= prevLen;
      prevDirZ /= prevLen;

      let peakAuntieLock = 0;

      for (let i = 1; i <= totalSteps; i++) {
        const t = i * dt;
        if (!fired && t >= LAUNCH_AUDIO_CUE_TIMES.doorBurst) {
          fired = true;
          impulseDoorPhysics(door, 13.8, KITCHEN_DOOR_OPEN_ANGLE_RAD, 58, 6.2, 0.025);
        }
        stepDoorPhysics(door, dt);

        const s = evaluateLaunchTimeline(t, { isNarrow, doorAngleRad: door.angleRad });
        if (s.auntieCameraLockWeight > peakAuntieLock) {
          peakAuntieLock = s.auntieCameraLockWeight;
        }

        // Height, outer-lane traffic corridor, and roll bounds
        assert.ok(
          s.cameraPos.y >= CAMERA_MIN_HEIGHT_M - 1e-4,
          `Launch cam dipped below min height at t=${t.toFixed(3)}s (y=${s.cameraPos.y.toFixed(3)})`,
        );
        assert.ok(
          s.cameraPos.y <= CAMERA_MAX_HEIGHT_M + 1e-4,
          `Launch cam exceeded max height at t=${t.toFixed(3)}s (y=${s.cameraPos.y.toFixed(3)})`,
        );
        assert.ok(
          Math.abs(s.cameraPos.x) <= CAMERA_SAFE_STREET_HALF_WIDTH + 1e-4,
          `Launch cam drifted into outer traffic at t=${t.toFixed(3)}s (x=${s.cameraPos.x.toFixed(3)})`,
        );
        assert.ok(
          Math.abs(s.cameraRollRad) <= MAX_LAUNCH_CAMERA_ROLL_RAD + 1e-6,
          `Launch cam roll exceeded 3° at t=${t.toFixed(3)}s`,
        );

        // Continuity check: no sudden position teleport, FOV pop, or look-direction flip
        const posStep = Math.hypot(
          s.cameraPos.x - prevSample.cameraPos.x,
          s.cameraPos.y - prevSample.cameraPos.y,
          s.cameraPos.z - prevSample.cameraPos.z,
        );
        assert.ok(
          posStep < 0.35,
          `Launch cam position jump (${posStep.toFixed(3)}m in ${(dt * 1000).toFixed(1)}ms) at t=${t.toFixed(3)}s (narrow=${isNarrow})`,
        );
        const fovStep = Math.abs(s.cameraFov - prevSample.cameraFov);
        assert.ok(
          fovStep < 0.55,
          `Launch cam FOV jump (${fovStep.toFixed(3)}°) at t=${t.toFixed(3)}s`,
        );

        let dirX = s.cameraLook.x - s.cameraPos.x;
        let dirY = s.cameraLook.y - s.cameraPos.y;
        let dirZ = s.cameraLook.z - s.cameraPos.z;
        const dirLen = Math.hypot(dirX, dirY, dirZ) || 1;
        dirX /= dirLen;
        dirY /= dirLen;
        dirZ /= dirLen;
        const dot = Math.max(-1, Math.min(1, dirX * prevDirX + dirY * prevDirY + dirZ * prevDirZ));
        const angStepDeg = (Math.acos(dot) * 180) / Math.PI;
        assert.ok(
          angStepDeg < 6.0,
          `Launch cam orientation snap (${angStepDeg.toFixed(2)}° in one step) at t=${t.toFixed(3)}s (narrow=${isNarrow})`,
        );

        // Must stay strictly clear of doorframe jambs and back wall in kitchen-local frame
        const localZ = s.cameraPos.z - s.streetScrollOffset;
        if (localZ > -7.0 && localZ < 6.5) {
          for (const obs of KITCHEN_STATIC_OBSTACLES) {
            if (obs.kind !== 'aabb') continue;
            if (obs.id === 'door_frame_far' || obs.id === 'door_frame_near') {
              const clampedX = Math.max(obs.minX, Math.min(obs.maxX, s.cameraPos.x));
              const clampedZ = Math.max(obs.minZ, Math.min(obs.maxZ, localZ));
              const dist = Math.hypot(s.cameraPos.x - clampedX, localZ - clampedZ);
              assert.ok(
                dist >= 0.25,
                `Launch cam clipped '${obs.id}' at t=${t.toFixed(3)}s (dist=${dist.toFixed(3)}m)`,
              );
            }
          }
        }

        // Behind-auntie over-the-shoulder lock keeps both auntie and fleeing runner ahead of camera view
        if (s.auntieCameraLockWeight > 0.5 && s.auntieVisible) {
          const toAx = s.auntiePos.x - s.cameraPos.x;
          const toAz = s.auntiePos.z - s.cameraPos.z;
          const toRx = s.runnerPos.x - s.cameraPos.x;
          const toRz = s.runnerPos.z - s.cameraPos.z;
          const dotA = toAx * dirX + toAz * dirZ;
          const dotR = toRx * dirX + toRz * dirZ;
          assert.ok(dotA > 0, `Auntie fell behind camera during lock at t=${t.toFixed(3)}s`);
          assert.ok(dotR > 0, `Runner fell behind camera during lock at t=${t.toFixed(3)}s`);
        }

        prevSample = s;
        prevDirX = dirX;
        prevDirY = dirY;
        prevDirZ = dirZ;
      }

      assert.ok(
        peakAuntieLock > 0.5,
        `Expected strong behind-auntie over-the-shoulder lock (narrow=${isNarrow}), got ${peakAuntieLock.toFixed(3)}`,
      );
      const end = evaluateLaunchTimeline(LAUNCH_DURATION_SEC, { isNarrow, doorAngleRad: door.angleRad });
      assert.deepEqual(end.cameraPos, GAMEPLAY_CAMERA_POS);
      assert.deepEqual(end.cameraLook, GAMEPLAY_CAMERA_LOOK);
      assert.equal(end.cameraFov, GAMEPLAY_CAMERA_FOV);
      assert.equal(end.cameraRollRad, 0);
    }
  });

  it('tracks Game Over drag-back smoothly across all 3 lanes with doorway framing, bounds, and wide lobby settle', () => {
    for (const isNarrow of [false, true]) {
      const lobbyCam = getKitchenLobbyCamera(isNarrow);
      for (const crashX of [-2.1, 0, 2.1]) {
        const dragCamSide: -1 | 1 = crashX >= 0 ? -1 : 1;
        let prevPos: { x: number; y: number; z: number } | null = null;

        // Phase 1: Street haul toward the open doorway (12m -> 0m)
        for (let i = 0; i <= 40; i++) {
          const u = i / 40;
          const distRem = (1 - u) * 12;
          const auntieX = crashX * 0.5 + (-2.38 - crashX * 0.5) * u;
          const auntieZ = 0.62 + (-0.4 - 0.62) * u;
          const pose = evaluateGameOverCameraPose({
            auntiePos: { x: auntieX, y: 0, z: auntieZ },
            runnerPos: { x: auntieX, y: 0, z: auntieZ + 1.0 },
            dragCamSide,
            dragElapsed: u * 1.6,
            dragDistRemaining: distRem,
            enteredDoorPhase: false,
            enterT: 0,
            isNarrow,
            streetScrollOffset: distRem,
            doorAngleRad: KITCHEN_DOOR_OPEN_ANGLE_RAD,
          });

          assert.ok(pose.pos.y >= CAMERA_MIN_HEIGHT_M - 1e-4);
          assert.ok(pose.pos.y <= CAMERA_MAX_HEIGHT_M + 1e-4);
          assert.ok(Math.abs(pose.pos.x) <= CAMERA_SAFE_STREET_HALF_WIDTH + 1e-4);
          assert.equal(pose.rollRad, 0);
          assert.equal(pose.settleWeight, 0);

          const horiz = Math.hypot(pose.look.x - pose.pos.x, pose.look.z - pose.pos.z);
          const slope = Math.abs(pose.look.y - pose.pos.y) / Math.max(1e-4, horiz);
          assert.ok(
            slope <= CAMERA_MAX_PITCH_SLOPE + 1e-3,
            `Pitch slope exceeded clamp: ${slope.toFixed(3)}`,
          );

          if (prevPos) {
            const step = Math.hypot(pose.pos.x - prevPos.x, pose.pos.y - prevPos.y, pose.pos.z - prevPos.z);
            assert.ok(step < 0.75, `Street drag cam jumped ${step.toFixed(3)}m (crashX=${crashX})`);
          }
          prevPos = pose.pos;
        }

        // Phase 2: Doorway drag-back framing -> smooth wide kitchen lobby settle (enterT 0..1)
        let lastSettle = 0;
        for (let i = 0; i <= 40; i++) {
          const enterT = i / 40;
          const auntieX = -2.38 + (1.42 - -2.38) * enterT;
          const auntieZ = -0.4 + (0.12 - -0.4) * enterT;
          const pose = evaluateGameOverCameraPose({
            auntiePos: { x: auntieX, y: 0.03, z: auntieZ },
            runnerPos: { x: auntieX - 0.85, y: 0.03, z: auntieZ + 0.35 },
            dragCamSide,
            dragElapsed: 1.6 + enterT * 1.15,
            dragDistRemaining: 0,
            enteredDoorPhase: true,
            enterT,
            isNarrow,
            streetScrollOffset: 0,
            doorAngleRad: KITCHEN_DOOR_OPEN_ANGLE_RAD,
          });

          assert.ok(pose.pos.y >= CAMERA_MIN_HEIGHT_M - 1e-4);
          assert.ok(pose.pos.y <= CAMERA_MAX_HEIGHT_M + 1e-4);
          assert.ok(Math.abs(pose.pos.x) <= CAMERA_SAFE_STREET_HALF_WIDTH + 1e-4);
          assert.ok(pose.settleWeight >= lastSettle - 1e-6);
          lastSettle = pose.settleWeight;

          if (prevPos) {
            const step = Math.hypot(pose.pos.x - prevPos.x, pose.pos.y - prevPos.y, pose.pos.z - prevPos.z);
            assert.ok(step < 0.75, `Doorway/settle cam jumped ${step.toFixed(3)}m (enterT=${enterT.toFixed(2)})`);
          }
          prevPos = pose.pos;
        }

        const finalPose = evaluateGameOverCameraPose({
          auntiePos: { x: 1.42, y: 0.03, z: 0.12 },
          runnerPos: { x: 0.55, y: 0.03, z: 0.4 },
          dragCamSide,
          dragElapsed: 2.75,
          dragDistRemaining: 0,
          enteredDoorPhase: true,
          enterT: 1,
          isNarrow,
          streetScrollOffset: 0,
          doorAngleRad: 0,
        });
        assert.equal(finalPose.settleWeight, 1);
        assert.equal(finalPose.fov, KITCHEN_LOBBY_FOV);
        assert.equal(finalPose.rollRad, 0);
        assert.ok(Math.hypot(finalPose.pos.x - lobbyCam.pos.x, finalPose.pos.y - lobbyCam.pos.y, finalPose.pos.z - lobbyCam.pos.z) < 0.01);
      }
    }
  });
});


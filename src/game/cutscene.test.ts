import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateCameraRollRad,
  evaluateDoorOpenFactor,
  evaluateLaunchTimeline,
  evaluateStreetScrollOffset,
  GAMEPLAY_CAMERA_FOV,
  GAMEPLAY_CAMERA_LOOK,
  GAMEPLAY_CAMERA_POS,
  KITCHEN_DOOR_WALL_X,
  KITCHEN_RUNNER_START_X,
  KITCHEN_RUNNER_START_Z,
  LAUNCH_AUDIO_CUE_TIMES,
  LAUNCH_DURATION_SEC,
  LAUNCH_STEP_MARKS_SEC,
} from './cutscene';

describe('Kitchen-to-Street Launch Cutscene Timeline', () => {
  it('stays finite and valid across the full 0.00s..2.40s timeline', () => {
    for (let i = 0; i <= 120; i++) {
      const t = (i / 120) * LAUNCH_DURATION_SEC;
      const s = evaluateLaunchTimeline(t);
      assert.ok(Number.isFinite(s.lobbyUiOpacity));
      assert.ok(Number.isFinite(s.hudOpacity));
      assert.ok(Number.isFinite(s.doorOpenFactor));
      assert.ok(Number.isFinite(s.doorAngleRad));
      assert.ok(Number.isFinite(s.lightingBlend));
      assert.ok(Number.isFinite(s.runnerPos.x));
      assert.ok(Number.isFinite(s.runnerPos.y));
      assert.ok(Number.isFinite(s.runnerPos.z));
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

  it('fades lobby chrome out between 0.00s and 0.25s and HUD in between 2.05s and 2.40s', () => {
    assert.equal(evaluateLaunchTimeline(0).lobbyUiOpacity, 1);
    assert.ok(evaluateLaunchTimeline(0.12).lobbyUiOpacity < 1);
    assert.ok(evaluateLaunchTimeline(0.12).lobbyUiOpacity > 0);
    assert.equal(evaluateLaunchTimeline(0.25).lobbyUiOpacity, 0);

    assert.equal(evaluateLaunchTimeline(2.0).hudOpacity, 0);
    assert.ok(evaluateLaunchTimeline(2.2).hudOpacity > 0);
    assert.ok(evaluateLaunchTimeline(2.2).hudOpacity < 1);
    assert.equal(evaluateLaunchTimeline(LAUNCH_DURATION_SEC).hudOpacity, 1);
  });

  it('keeps the runner starting right-of-center, turning toward the left door, and centering into lane 0', () => {
    const start = evaluateLaunchTimeline(0);
    assert.equal(start.runnerPos.x, KITCHEN_RUNNER_START_X);
    assert.equal(start.runnerPos.z, KITCHEN_RUNNER_START_Z);
    assert.ok(start.runnerPos.x > 0);

    const doorHit = evaluateLaunchTimeline(0.65);
    assert.ok(doorHit.runnerPos.x > KITCHEN_DOOR_WALL_X);
    assert.ok(doorHit.runnerPos.x < -1.1);
    assert.ok(doorHit.runnerArmPush > 0.8);

    const exited = evaluateLaunchTimeline(1.1);
    assert.ok(exited.runnerPos.x < KITCHEN_DOOR_WALL_X);

    const end = evaluateLaunchTimeline(LAUNCH_DURATION_SEC);
    assert.equal(end.done, true);
    assert.equal(end.runnerPos.x, 0);
    assert.equal(end.runnerPos.y, 0);
    assert.equal(end.runnerPos.z, 0);
    assert.equal(end.runnerYaw, Math.PI);
  });

  it('keeps the hinged left door closed before 0.55s and fully open by 1.10s', () => {
    assert.equal(evaluateDoorOpenFactor(0), 0);
    assert.equal(evaluateDoorOpenFactor(0.54), 0);
    assert.ok(evaluateDoorOpenFactor(0.8) > 0.5);
    assert.equal(evaluateDoorOpenFactor(1.1), 1);
    assert.equal(evaluateDoorOpenFactor(2.4), 1);
  });

  it('cross-fades lighting smoothly from 0.65s (kitchen) to 1.50s (night street)', () => {
    assert.equal(evaluateLaunchTimeline(0).lightingBlend, 0);
    assert.equal(evaluateLaunchTimeline(0.65).lightingBlend, 0);
    const mid = evaluateLaunchTimeline(1.075).lightingBlend;
    assert.ok(mid > 0.4 && mid < 0.6);
    assert.equal(evaluateLaunchTimeline(1.5).lightingBlend, 1);
    assert.equal(evaluateLaunchTimeline(2.4).lightingBlend, 1);
  });

  it('applies a 4°-6° cinematic roll tilt during door burst and damps back to exact 0°', () => {
    assert.equal(evaluateCameraRollRad(0), 0);
    assert.equal(evaluateCameraRollRad(0.6), 0);
    const peakDeg = (Math.abs(evaluateCameraRollRad(1.12)) * 180) / Math.PI;
    assert.ok(peakDeg >= 4 && peakDeg <= 6, `expected peak roll in 4°..6°, got ${peakDeg}`);
    assert.equal(evaluateCameraRollRad(2.28), 0);
    assert.equal(evaluateCameraRollRad(LAUNCH_DURATION_SEC), 0);
  });

  it('lands exactly on gameplay chase camera, look target, and 60° FOV at 2.40s', () => {
    const end = evaluateLaunchTimeline(LAUNCH_DURATION_SEC);
    assert.deepEqual(end.cameraPos, GAMEPLAY_CAMERA_POS);
    assert.deepEqual(end.cameraLook, GAMEPLAY_CAMERA_LOOK);
    assert.equal(end.cameraFov, GAMEPLAY_CAMERA_FOV);
    assert.equal(end.cameraRollRad, 0);
  });

  it('keeps street scroll paused until 1.10s and monotonically increasing afterward', () => {
    assert.equal(evaluateStreetScrollOffset(0, 14.5), 0);
    assert.equal(evaluateStreetScrollOffset(1.1, 14.5), 0);
    const mid = evaluateStreetScrollOffset(1.7, 14.5);
    const end = evaluateStreetScrollOffset(2.4, 14.5);
    assert.ok(mid > 0);
    assert.ok(end > mid);
  });

  it('orders audio beat cues and footstep marks chronologically inside 2.40s', () => {
    assert.ok(LAUNCH_AUDIO_CUE_TIMES.latchCreak < LAUNCH_AUDIO_CUE_TIMES.doorBurst);
    assert.ok(LAUNCH_AUDIO_CUE_TIMES.doorBurst < LAUNCH_AUDIO_CUE_TIMES.cameraWhoosh);
    assert.ok(LAUNCH_AUDIO_CUE_TIMES.cameraWhoosh < LAUNCH_DURATION_SEC);
    for (let i = 1; i < LAUNCH_STEP_MARKS_SEC.length; i++) {
      assert.ok(LAUNCH_STEP_MARKS_SEC[i] > LAUNCH_STEP_MARKS_SEC[i - 1]);
    }
    assert.ok(LAUNCH_STEP_MARKS_SEC[LAUNCH_STEP_MARKS_SEC.length - 1] < LAUNCH_DURATION_SEC);
  });
});

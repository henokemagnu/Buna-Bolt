export const LAUNCH_DURATION_SEC = 2.4;

// Shared spatial anchors between kitchen stage, camera spline, and runner exit path
export const KITCHEN_RUNNER_START_X = 0.68;
export const KITCHEN_RUNNER_START_Y = 0.03;
export const KITCHEN_RUNNER_START_Z = 0.42;
export const KITCHEN_RUNNER_IDLE_YAW = -0.34; // 3/4 toward camera, subtly angled toward left door

export const KITCHEN_DOOR_WALL_X = -1.75;
export const KITCHEN_DOOR_CENTER_Z = -0.4;
export const KITCHEN_DOOR_WIDTH = 1.72;
export const KITCHEN_DOOR_HEIGHT = 2.65;
export const KITCHEN_DOOR_HINGE_Z = KITCHEN_DOOR_CENTER_Z - KITCHEN_DOOR_WIDTH / 2; // -1.26
export const KITCHEN_DOOR_OPEN_ANGLE_RAD = (112 * Math.PI) / 180; // Swings swiftly outward-left

export const GAMEPLAY_CAMERA_POS = { x: 0, y: 3.55, z: 7.15 } as const;
export const GAMEPLAY_CAMERA_LOOK = { x: 0, y: 1.15, z: -14 } as const;
export const GAMEPLAY_CAMERA_FOV = 60;

export const LAUNCH_STEP_MARKS_SEC = [
  0.26, // Pivot foot plant (tile)
  0.43, // Accelerating tile step 2
  0.58, // Threshold push-off (tile)
  0.84, // Threshold crossing
  1.12, // First asphalt strike
  1.42, // Street stride acceleration
  1.72, // Center-lane curve stride
  2.02, // Full sprint cadence
] as const;

export const LAUNCH_AUDIO_CUE_TIMES = {
  latchCreak: 0.48,
  doorBurst: 0.6,
  cameraWhoosh: 0.94,
} as const;

export interface LaunchVec3 {
  x: number;
  y: number;
  z: number;
}

export interface LaunchTimelineSample {
  elapsed: number;
  progress: number;
  done: boolean;
  // UI Chrome fades
  lobbyUiOpacity: number; // 1 -> 0 over 0.00..0.25s
  lobbyUiOffsetY: number; // gentle slide away in px
  hudOpacity: number; // 0 -> 1 over 2.05..2.40s
  hudOffsetY: number; // subtle upward settle in px
  // Door & VFX
  doorOpenFactor: number; // 0 -> 1 (0.55..1.10s)
  doorAngleRad: number; // outward swing on hinge pivot
  dustBurstActive: boolean;
  // Atmosphere cross-fade (0 = warm tungsten kitchen, 1 = cool Addis night street)
  lightingBlend: number; // 0.65..1.50s
  // World scroll speed factor (0 = stationary kitchen, 1 = BASE_SPEED street)
  streetScrollFactor: number;
  streetScrollOffset: number;
  // Runner locomotion
  runnerPos: LaunchVec3;
  runnerYaw: number;
  runnerForwardLean: number;
  runnerArmPush: number; // 0..1 outstretched arm/shoulder door push
  runnerRunBlend: number; // 0 = idle/pivot, 1 = full sprint cycle
  runnerStrideSpeed: number; // rad/s for runCycle progression
  // Camera rig
  cameraPos: LaunchVec3;
  cameraLook: LaunchVec3;
  cameraRollRad: number; // subtle 4°-6° Dutch tilt damping back to exact 0°
  cameraFov: number;
}

export function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export function easeOutCubic(t: number): number {
  const u = 1 - clamp01(t);
  return 1 - u * u * u;
}

export function easeInOutCubic(t: number): number {
  const u = clamp01(t);
  return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
}

export function easeOutQuint(t: number): number {
  const u = 1 - clamp01(t);
  return 1 - u * u * u * u * u;
}

export function easeInCubic(t: number): number {
  const u = clamp01(t);
  return u * u * u;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpAngle(a: number, b: number, t: number): number {
  let diff = b - a;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

function remap(v: number, inMin: number, inMax: number): number {
  return clamp01((v - inMin) / (inMax - inMin));
}

function evalCatmullRomVec3(
  p0: LaunchVec3,
  p1: LaunchVec3,
  p2: LaunchVec3,
  p3: LaunchVec3,
  t: number,
): LaunchVec3 {
  const tt = t * t;
  const ttt = tt * t;
  const blend = (a: number, b: number, c: number, d: number) =>
    0.5 *
    (2 * b +
      (-a + c) * t +
      (2 * a - 5 * b + 4 * c - d) * tt +
      (-a + 3 * b - 3 * c + d) * ttt);
  return {
    x: blend(p0.x, p1.x, p2.x, p3.x),
    y: blend(p0.y, p1.y, p2.y, p3.y),
    z: blend(p0.z, p1.z, p2.z, p3.z),
  };
}

/**
 * Analytic street scroll offset from 1.10s..2.40s assuming baseSpeed (~14.5 m/s).
 * Keeps kitchen stationary while the runner charges & camera crosses the open doorway,
 * then ramps smoothly behind the camera with zero jump.
 */
export function evaluateStreetScrollFactor(elapsed: number): number {
  const t = clamp01(remap(elapsed, 1.1, 2.15));
  return easeInOutCubic(t);
}

export function evaluateStreetScrollOffset(elapsed: number, baseSpeed: number): number {
  const clamped = Math.max(0, Math.min(LAUNCH_DURATION_SEC, elapsed));
  if (clamped <= 1.1) return 0;
  // Trapezoidal integration over tiny deterministic slice for exact match with speed curve
  const steps = 24;
  const dt = (clamped - 1.1) / steps;
  let dist = 0;
  for (let i = 0; i < steps; i++) {
    const tMid = 1.1 + (i + 0.5) * dt;
    dist += evaluateStreetScrollFactor(tMid) * baseSpeed * dt;
  }
  return dist;
}

export function evaluateDoorOpenFactor(elapsed: number): number {
  const raw = remap(elapsed, 0.55, 1.08);
  if (raw <= 0) return 0;
  if (raw >= 1) return 1;
  // Fast forceful push with a tiny damped rebound settle at the stop
  const base = easeOutQuint(raw);
  const overshoot = Math.sin(raw * Math.PI) * (1 - raw) * 0.08;
  return clamp01(base + overshoot);
}

export function evaluateCameraRollRad(elapsed: number): number {
  // Subtle ~5.2° Dutch tilt leaning into the left door burst, damped back to exact 0° by 2.28s
  const maxTiltRad = (5.2 * Math.PI) / 180;
  if (elapsed <= 0.62 || elapsed >= 2.28) return 0;
  if (elapsed < 1.12) {
    return -maxTiltRad * easeInOutCubic(remap(elapsed, 0.62, 1.12));
  }
  return -maxTiltRad * (1 - easeOutCubic(remap(elapsed, 1.12, 2.28)));
}

export function evaluateLaunchTimeline(
  rawElapsed: number,
  options?: {
    isNarrow?: boolean;
    baseSpeed?: number;
  },
): LaunchTimelineSample {
  const elapsed = Math.max(0, Math.min(LAUNCH_DURATION_SEC, Number.isFinite(rawElapsed) ? rawElapsed : 0));
  const isNarrow = options?.isNarrow ?? false;
  const baseSpeed = options?.baseSpeed ?? 14.5;

  // 1. Lobby UI exit (0.00s..0.25s)
  const uiExitT = easeOutCubic(remap(elapsed, 0, 0.25));
  const lobbyUiOpacity = 1 - uiExitT;
  const lobbyUiOffsetY = uiExitT * 14;

  // 2. Active HUD fade-in (2.05s..2.40s)
  const hudInT = easeOutCubic(remap(elapsed, 2.05, LAUNCH_DURATION_SEC));
  const hudOpacity = hudInT;
  const hudOffsetY = (1 - hudInT) * 10;

  // 3. Hinged door burst (0.55s..1.10s)
  const doorOpenFactor = evaluateDoorOpenFactor(elapsed);
  // Positive Y rotation swings a hinge-at-back-edge (-Z) leaf outward toward -X?
  // Leaf local extends along +Z from hinge (0,0,0) to (0,0,+W).
  // In right-handed Y-up: rotating (0,0,1) by +angle around Y moves it to (+sin, 0, +cos).
  // Rotating by -angle moves it to (-sin, 0, +cos) — OUTWARD toward -X!
  const doorAngleRad = -doorOpenFactor * KITCHEN_DOOR_OPEN_ANGLE_RAD;
  const dustBurstActive = elapsed >= 0.56 && elapsed <= 0.68;

  // 4. Lighting & fog cross-fade (0.65s..1.50s)
  const lightingBlend = easeInOutCubic(remap(elapsed, 0.65, 1.5));

  // 5. Street scroll factor & offset (1.10s..2.15s)
  const streetScrollFactor = evaluateStreetScrollFactor(elapsed);
  const streetScrollOffset = evaluateStreetScrollOffset(elapsed, baseSpeed);

  // 6. Runner root position, yaw, lean, arm push & stride cycle
  let rx = KITCHEN_RUNNER_START_X;
  let ry = KITCHEN_RUNNER_START_Y;
  let rz = KITCHEN_RUNNER_START_Z;
  let runnerYaw = KITCHEN_RUNNER_IDLE_YAW;
  let runnerForwardLean = 0;
  let runnerArmPush = 0;
  let runnerRunBlend = 0;
  let runnerStrideSpeed = 0;

  if (elapsed < 0.2) {
    // Brief anticipatory coil on kitchen tile as UI fades
    const coil = easeOutCubic(remap(elapsed, 0, 0.2));
    runnerYaw = lerp(KITCHEN_RUNNER_IDLE_YAW, -0.52, coil);
    runnerForwardLean = coil * 0.08;
    runnerStrideSpeed = coil * 1.2;
  } else if (elapsed < 0.65) {
    // Turn, pivot & accelerate across glossy kitchen tile to the left door handle
    const t = remap(elapsed, 0.2, 0.65);
    const moveT = easeInCubic(t) * 0.55 + easeInOutCubic(t) * 0.45;
    rx = lerp(KITCHEN_RUNNER_START_X, -1.42, moveT);
    rz = lerp(KITCHEN_RUNNER_START_Z, -0.34, moveT);
    ry = KITCHEN_RUNNER_START_Y;
    runnerYaw = lerpAngle(-0.52, -Math.PI * 0.5 - 0.18, easeOutCubic(remap(elapsed, 0.2, 0.42)));
    runnerForwardLean = lerp(0.08, 0.26, easeOutCubic(t));
    runnerRunBlend = easeOutCubic(remap(elapsed, 0.2, 0.36));
    runnerStrideSpeed = lerp(2.0, 9.8, t);
    runnerArmPush = easeInOutCubic(remap(elapsed, 0.48, 0.65));
  } else if (elapsed < 1.1) {
    // Burst through open doorway onto the outer Addis street edge
    const t = remap(elapsed, 0.65, 1.1);
    const moveT = easeOutCubic(t) * 0.35 + t * 0.65;
    rx = lerp(-1.42, -2.55, moveT);
    rz = lerp(-0.34, -1.25, easeInOutCubic(t));
    ry = lerp(KITCHEN_RUNNER_START_Y, 0, easeInOutCubic(remap(elapsed, 0.72, 0.96)));
    runnerYaw = lerpAngle(-Math.PI * 0.5 - 0.18, -Math.PI * 0.78, easeInOutCubic(t));
    runnerForwardLean = lerp(0.26, 0.16, t);
    runnerRunBlend = 1;
    runnerStrideSpeed = lerp(9.8, 10.6, t);
    runnerArmPush = 1 - easeOutCubic(remap(elapsed, 0.68, 0.95));
  } else if (elapsed < 2.15) {
    // Curve smoothly from left exit arc back into center lane (lane = 0, x = 0, z = 0)
    const t = remap(elapsed, 1.1, 2.15);
    const curveT = easeInOutCubic(t);
    rx = lerp(-2.55, 0, curveT);
    // Ease gently back to gameplay runner Z=0 as world scrolling takes over
    rz = lerp(-1.25, 0, easeInOutCubic(remap(elapsed, 1.1, 1.9)));
    ry = 0;
    // Slight bank toward +X while curving into center lane, then exact Math.PI (-Z)
    const curveYawTarget = elapsed < 1.8 ? Math.PI - 0.28 : Math.PI;
    runnerYaw = lerpAngle(-Math.PI * 0.78, curveYawTarget, elapsed < 1.8 ? easeInOutCubic(remap(elapsed, 1.1, 1.55)) : easeOutCubic(remap(elapsed, 1.8, 2.15)));
    runnerForwardLean = lerp(0.16, 0, t);
    runnerRunBlend = 1;
    runnerStrideSpeed = lerp(10.6, (Math.PI * 2) / 0.6, t);
  } else {
    // Locked in exact gameplay center lane running toward -Z
    rx = 0;
    ry = 0;
    rz = 0;
    runnerYaw = Math.PI;
    runnerForwardLean = 0;
    runnerRunBlend = 1;
    runnerStrideSpeed = (Math.PI * 2) / 0.6;
  }

  // 7. Single unbroken damped camera spline from kitchen framing -> open doorway -> chase rig
  const startCam: LaunchVec3 = isNarrow
    ? { x: 0.72, y: 1.76, z: 5.05 }
    : { x: 0.92, y: 1.78, z: 4.35 };
  const startLook: LaunchVec3 = isNarrow
    ? { x: -0.05, y: 1.38, z: -0.35 }
    : { x: 0.08, y: 1.38, z: -0.35 };

  let cameraPos: LaunchVec3;
  let cameraLook: LaunchVec3;

  if (elapsed <= 0.85) {
    // Gentle anticipatory push forward toward the runner & glowing left door
    const t = easeInOutCubic(remap(elapsed, 0, 0.85));
    cameraPos = {
      x: lerp(startCam.x, isNarrow ? 0.36 : 0.42, t),
      y: lerp(startCam.y, 1.74, t),
      z: lerp(startCam.z, isNarrow ? 3.55 : 2.95, t),
    };
    cameraLook = {
      x: lerp(startLook.x, -1.05, t),
      y: lerp(startLook.y, 1.32, t),
      z: lerp(startLook.z, -0.42, t),
    };
  } else if (elapsed <= 1.45) {
    // Sweep cleanly through the center of the open left doorway (x = -1.75, z ≈ -0.05..0.15)
    const t = easeInOutCubic(remap(elapsed, 0.85, 1.45));
    const p0: LaunchVec3 = { x: isNarrow ? 0.72 : 0.92, y: 1.78, z: isNarrow ? 4.8 : 4.1 };
    const p1: LaunchVec3 = { x: isNarrow ? 0.36 : 0.42, y: 1.74, z: isNarrow ? 3.55 : 2.95 };
    const p2: LaunchVec3 = { x: -2.42, y: 2.08, z: 1.45 };
    const p3: LaunchVec3 = { x: -2.18, y: 2.68, z: 4.3 };
    cameraPos = evalCatmullRomVec3(p0, p1, p2, p3, t);

    cameraLook = {
      x: lerp(-1.05, -2.05, t),
      y: lerp(1.32, 1.24, t),
      z: lerp(-0.42, -5.8, t),
    };
  } else {
    // Settle gracefully behind the runner into exact standard 3-lane chase framing
    const t = easeOutCubic(remap(elapsed, 1.45, LAUNCH_DURATION_SEC));
    const p0: LaunchVec3 = { x: -1.45, y: 1.85, z: -0.3 };
    const p1: LaunchVec3 = { x: -2.42, y: 2.08, z: 1.45 };
    const p2: LaunchVec3 = { x: GAMEPLAY_CAMERA_POS.x, y: GAMEPLAY_CAMERA_POS.y, z: GAMEPLAY_CAMERA_POS.z };
    const p3: LaunchVec3 = { x: GAMEPLAY_CAMERA_POS.x, y: GAMEPLAY_CAMERA_POS.y + 0.12, z: GAMEPLAY_CAMERA_POS.z + 1.0 };
    cameraPos = evalCatmullRomVec3(p0, p1, p2, p3, t);

    // Guarantee exact terminal framing at 2.40s
    if (elapsed >= LAUNCH_DURATION_SEC) {
      cameraPos = { ...GAMEPLAY_CAMERA_POS };
      cameraLook = { ...GAMEPLAY_CAMERA_LOOK };
    } else {
      cameraLook = {
        x: lerp(-2.05, GAMEPLAY_CAMERA_LOOK.x, t),
        y: lerp(1.24, GAMEPLAY_CAMERA_LOOK.y, t),
        z: lerp(-5.8, GAMEPLAY_CAMERA_LOOK.z, t),
      };
    }
  }

  // Slight dynamic FOV punch through doorway returning cleanly to exact 60°
  const fovPulse = Math.sin(remap(elapsed, 0.72, 1.95) * Math.PI) * 3.5;
  const cameraFov = elapsed >= LAUNCH_DURATION_SEC ? GAMEPLAY_CAMERA_FOV : GAMEPLAY_CAMERA_FOV + fovPulse;
  const cameraRollRad = evaluateCameraRollRad(elapsed);

  return {
    elapsed,
    progress: elapsed / LAUNCH_DURATION_SEC,
    done: elapsed >= LAUNCH_DURATION_SEC,
    lobbyUiOpacity,
    lobbyUiOffsetY,
    hudOpacity,
    hudOffsetY,
    doorOpenFactor,
    doorAngleRad,
    dustBurstActive,
    lightingBlend,
    streetScrollFactor,
    streetScrollOffset,
    runnerPos: { x: rx, y: ry, z: rz },
    runnerYaw,
    runnerForwardLean,
    runnerArmPush,
    runnerRunBlend,
    runnerStrideSpeed,
    cameraPos,
    cameraLook,
    cameraRollRad,
    cameraFov,
  };
}

export function getKitchenLobbyCamera(isNarrow: boolean): {
  pos: LaunchVec3;
  look: LaunchVec3;
} {
  return isNarrow
    ? {
        pos: { x: 0.72, y: 1.76, z: 5.05 },
        look: { x: -0.05, y: 1.38, z: -0.35 },
      }
    : {
        pos: { x: 0.92, y: 1.78, z: 4.35 },
        look: { x: 0.08, y: 1.38, z: -0.35 },
      };
}

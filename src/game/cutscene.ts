export const LAUNCH_DURATION_SEC = 2.0;

// Strict phase boundaries within the 2.0s budget
export const LAUNCH_UI_EXIT_END_SEC = 0.25;
export const LAUNCH_REACTION_END_SEC = 0.55;
export const LAUNCH_DOOR_BURST_END_SEC = 1.15;
export const LAUNCH_GARDEN_DASH_END_SEC = 1.95;
export const LAUNCH_HUD_FADE_START_SEC = 1.5; // exact 0.50s fade-in -> 2.00s

// Stride calibration (meters per full 2-step cycle) for zero-foot-slide root motion coupling
export const RUNNER_FULL_STRIDE_METERS = 1.56;
export const AUNTIE_FULL_STRIDE_METERS = 1.44;

// Shared spatial anchors between kitchen stage, back-right archway, garden path, camera spline, and runner path
export const KITCHEN_RUNNER_START_X = 0.72;
export const KITCHEN_RUNNER_START_Y = 0.03;
export const KITCHEN_RUNNER_START_Z = 0.45;
export const KITCHEN_RUNNER_IDLE_YAW = 0.72;

export const KITCHEN_HERO_JONYA_POS = { x: 1.38, y: 0.03, z: 0.68 } as const;

export const KITCHEN_ARCHWAY_WALL_X = 3.65;
export const KITCHEN_ARCHWAY_CENTER_Z = -0.6;
export const KITCHEN_ARCHWAY_WIDTH = 1.32;
export const KITCHEN_ARCHWAY_HEIGHT = 2.46;

export const KITCHEN_DOOR_WALL_X = -1.75;
export const KITCHEN_DOOR_CENTER_Z = -0.4;
export const KITCHEN_DOOR_WIDTH = 1.72;
export const KITCHEN_DOOR_HEIGHT = 2.65;
export const KITCHEN_DOOR_HINGE_Z = KITCHEN_DOOR_CENTER_Z - KITCHEN_DOOR_WIDTH / 2; // -1.26
export const KITCHEN_DOOR_OPEN_ANGLE_RAD = (112 * Math.PI) / 180; // Rest stop outward-left
export const KITCHEN_DOOR_MAX_OVERSHOOT_RAD = (119 * Math.PI) / 180; // Frame/bumper hard stop

export const GAMEPLAY_CAMERA_POS = { x: 0, y: 3.55, z: 7.15 } as const;
export const GAMEPLAY_CAMERA_LOOK = { x: 0, y: 1.15, z: -14 } as const;
export const GAMEPLAY_CAMERA_FOV = 60;
export const KITCHEN_LOBBY_FOV = 68;

export const LAUNCH_STEP_MARKS_SEC = [
  0.3, // Staggered panic recovery foot-plant (tile)
  0.46, // Whip-turn push-off (tile)
  0.58, // Door shoulder-impact plant (tile)
  0.74, // Threshold sprint step (tile)
  0.94, // First moonlit garden stone
  1.14, // Garden dash mid-stride
  1.34, // Garden right-turn plant
  1.54, // Asphalt road entry
  1.74, // Lane 0 acceleration
  1.92, // Full sprint lock-in
] as const;

export const LAUNCH_AUNTIE_STEP_MARKS_SEC = [0.14, 0.32, 0.48, 0.72, 0.98] as const;

export const LAUNCH_AUDIO_CUE_TIMES = {
  auntieShout: 0.06,
  latchCreak: 0.54,
  doorBurst: 0.58, // Synced directly to outstretched hand/shoulder door contact frame
  beanSpill: 0.61,
  cameraWhoosh: 1.16,
} as const;

export interface LaunchVec3 {
  x: number;
  y: number;
  z: number;
}

// ============================================================================
// Zero-GC Clamped-dt Spring-Damper Physics Solvers
// ============================================================================

export interface ScalarSpring {
  value: number;
  velocity: number;
}

export function createScalarSpring(initial = 0): ScalarSpring {
  return { value: initial, velocity: 0 };
}

export function resetScalarSpring(s: ScalarSpring, value = 0): void {
  s.value = value;
  s.velocity = 0;
}

/**
 * Steps a second-order spring-damper with clamped deltaTime and fixed substeps (zero explosions on lag spikes).
 * omega = natural angular frequency (rad/s), zeta = damping ratio (1.0 = critically damped, <1 = snappy overshoot).
 */
export function stepScalarSpring(
  s: ScalarSpring,
  target: number,
  omega: number,
  zeta: number,
  dt: number,
): number {
  const clampedDt = Math.max(0, Math.min(0.05, Number.isFinite(dt) ? dt : 0));
  if (clampedDt === 0) return s.value;
  const subSteps = clampedDt > 1 / 90 ? 3 : 2;
  const h = clampedDt / subSteps;
  const k = omega * omega;
  const c = 2 * zeta * omega;
  for (let i = 0; i < subSteps; i++) {
    const force = -k * (s.value - target) - c * s.velocity;
    s.velocity += force * h;
    s.value += s.velocity * h;
  }
  return s.value;
}

export interface Vec3Spring {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
}

export function createVec3Spring(x = 0, y = 0, z = 0): Vec3Spring {
  return { x, y, z, vx: 0, vy: 0, vz: 0 };
}

export function resetVec3Spring(s: Vec3Spring, x = 0, y = 0, z = 0): void {
  s.x = x;
  s.y = y;
  s.z = z;
  s.vx = 0;
  s.vy = 0;
  s.vz = 0;
}

export function stepVec3Spring(
  s: Vec3Spring,
  tx: number,
  ty: number,
  tz: number,
  omega: number,
  zeta: number,
  dt: number,
): void {
  const clampedDt = Math.max(0, Math.min(0.05, Number.isFinite(dt) ? dt : 0));
  if (clampedDt === 0) return;
  const subSteps = clampedDt > 1 / 90 ? 3 : 2;
  const h = clampedDt / subSteps;
  const k = omega * omega;
  const c = 2 * zeta * omega;
  for (let i = 0; i < subSteps; i++) {
    const ax = -k * (s.x - tx) - c * s.vx;
    const ay = -k * (s.y - ty) - c * s.vy;
    const az = -k * (s.z - tz) - c * s.vz;
    s.vx += ax * h;
    s.vy += ay * h;
    s.vz += az * h;
    s.x += s.vx * h;
    s.y += s.vy * h;
    s.z += s.vz * h;
  }
}

// ============================================================================
// Physics-Driven Door Hinge Solver (Latch Resistance Pop + Bumper Rebound)
// ============================================================================

export interface DoorPhysicsState {
  angleRad: number; // 0 = closed, positive = outward-left swing magnitude (visual rotation.y = -angleRad)
  angularVelocity: number; // rad/s
  latched: boolean;
  latchPopDelaySec: number; // brief latch breakaway resistance before full swing acceleration
  queuedImpulse: number;
  targetAngleRad: number;
  springK: number; // rotational stiffness / inertia
  damping: number; // angular viscous damping
}

export function createDoorPhysicsState(): DoorPhysicsState {
  return {
    angleRad: 0,
    angularVelocity: 0,
    latched: true,
    latchPopDelaySec: 0,
    queuedImpulse: 0,
    targetAngleRad: 0,
    springK: 42,
    damping: 7.2,
  };
}

export function resetDoorPhysicsState(state: DoorPhysicsState): void {
  state.angleRad = 0;
  state.angularVelocity = 0;
  state.latched = true;
  state.latchPopDelaySec = 0;
  state.queuedImpulse = 0;
  state.targetAngleRad = 0;
  state.springK = 42;
  state.damping = 7.2;
}

export function impulseDoorPhysics(
  state: DoorPhysicsState,
  angularImpulse: number,
  targetAngleRad: number,
  springK = 52,
  damping = 5.6,
  latchPopDelaySec = 0.035,
): void {
  state.latched = false;
  state.targetAngleRad = Math.max(0, Math.min(KITCHEN_DOOR_OPEN_ANGLE_RAD, targetAngleRad));
  state.springK = springK;
  state.damping = damping;
  if (state.angleRad < 0.04 && latchPopDelaySec > 0) {
    // Brief latch resistance click/deflection (~1.5 deg), followed by full swing release impulse
    state.angleRad = 0.015;
    state.angularVelocity = 0.45;
    state.latchPopDelaySec = latchPopDelaySec;
    state.queuedImpulse = angularImpulse;
  } else {
    state.latchPopDelaySec = 0;
    state.queuedImpulse = 0;
    state.angularVelocity += angularImpulse;
  }
}

export function setDoorCloseTarget(state: DoorPhysicsState, initialPush = -1.8): void {
  state.latched = false;
  state.latchPopDelaySec = 0;
  state.queuedImpulse = 0;
  state.targetAngleRad = 0;
  state.springK = 28;
  state.damping = 6.8;
  if (state.angleRad > 0.05) {
    state.angularVelocity = Math.min(state.angularVelocity, initialPush);
  }
}

export function stepDoorPhysics(state: DoorPhysicsState, dt: number): {
  angleRad: number; // signed Three.js rotation.y (-angleRad opens outward toward -X)
  openFactor: number; // 0..1 normalized opening amount
  hitOuterStop: boolean;
  hitFrameLatch: boolean;
} {
  let hitOuterStop = false;
  let hitFrameLatch = false;
  const clampedDt = Math.max(0, Math.min(0.05, Number.isFinite(dt) ? dt : 0));

  if (!state.latched && clampedDt > 0) {
    if (state.latchPopDelaySec > 0) {
      state.latchPopDelaySec = Math.max(0, state.latchPopDelaySec - clampedDt);
      if (state.latchPopDelaySec === 0 && state.queuedImpulse > 0) {
        state.angularVelocity += state.queuedImpulse;
        state.queuedImpulse = 0;
      }
    }

    const subSteps = 4;
    const h = clampedDt / subSteps;
    for (let i = 0; i < subSteps; i++) {
      if (state.latchPopDelaySec > 0) break;
      const accel =
        -state.springK * (state.angleRad - state.targetAngleRad) -
        state.damping * state.angularVelocity;
      state.angularVelocity += accel * h;
      state.angleRad += state.angularVelocity * h;

      // Outer rubber bumper stop with crisp rebound bounce
      if (state.angleRad > KITCHEN_DOOR_MAX_OVERSHOOT_RAD) {
        state.angleRad = KITCHEN_DOOR_MAX_OVERSHOOT_RAD;
        if (state.angularVelocity > 0) {
          state.angularVelocity = -state.angularVelocity * 0.36;
          hitOuterStop = true;
        }
      }

      // Interior wooden frame stop clamp
      if (state.angleRad <= 0) {
        state.angleRad = 0;
        if (state.targetAngleRad === 0 && Math.abs(state.angularVelocity) < 0.38) {
          state.angularVelocity = 0;
          state.latched = true;
          hitFrameLatch = true;
        } else if (state.angularVelocity < 0) {
          state.angularVelocity = -state.angularVelocity * 0.22;
          if (state.targetAngleRad === 0 && Math.abs(state.angularVelocity) < 0.2) {
            state.angularVelocity = 0;
            state.latched = true;
            hitFrameLatch = true;
          }
        }
      }
    }
  }

  const openFactor = clamp01(state.angleRad / KITCHEN_DOOR_OPEN_ANGLE_RAD);
  return {
    angleRad: -state.angleRad,
    openFactor,
    hitOuterStop,
    hitFrameLatch,
  };
}

export interface LaunchTimelineSample {
  elapsed: number;
  progress: number;
  done: boolean;
  // UI Chrome fades
  lobbyUiOpacity: number; // 1 -> 0 over 0.00..0.25s
  lobbyUiOffsetY: number;
  hudOpacity: number; // 0 -> 1 over 1.50..2.00s (exact 0.50s fade-in)
  hudOffsetY: number;
  // Comic "!" shout pop cue during opening catch
  shoutPopVisible: boolean;
  shoutPopProgress: number; // 0..1 across 0.06..0.52s
  // Door impulse & burst markers
  doorBurstActive: boolean;
  doorOpenFactor: number;
  // Atmosphere cross-fade (0 = warm tungsten kitchen, 1 = cool moonlit street)
  lightingBlend: number;
  // World scroll speed factor & offset
  streetScrollFactor: number;
  streetScrollOffset: number;
  // Runner grounded locomotion, recoil & centrifugal lean
  runnerPos: LaunchVec3;
  runnerYaw: number;
  runnerSpeed: number; // true horizontal ground speed (m/s)
  runnerCentrifugalBank: number; // lateral turn lean-in (rad)
  runnerForwardLean: number;
  runnerRecoilSquash: number; // 0..1 anticipation squash on catch recoil
  runnerShoulderRaise: number; // 0..1 panic shrug
  runnerArmPush: number;
  runnerRunBlend: number;
  runnerFearAmount: number;
  runnerCarryingPouch: boolean;
  // Auntie entrance, lunge overshoot & mamaseya inertia
  auntieVisible: boolean;
  auntiePos: LaunchVec3;
  auntieYaw: number;
  auntieSpeed: number;
  auntieLungeLean: number; // forward lunge overshoot lean
  auntieMamaseyaRaise: number;
  // Camera rig targets
  cameraPos: LaunchVec3;
  cameraLook: LaunchVec3;
  cameraRollRad: number; // smooth ~5° Dutch bank settling cleanly to 0°
  cameraFov: number; // velocity-linked FOV widen settling cleanly to 60°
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

function angleDelta(from: number, to: number): number {
  let diff = to - from;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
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

export function evaluateStreetScrollFactor(elapsed: number): number {
  const t = clamp01(remap(elapsed, 1.28, 1.95));
  return easeInOutCubic(t);
}

export function evaluateStreetScrollOffset(elapsed: number, baseSpeed: number): number {
  const clamped = Math.max(0, Math.min(LAUNCH_DURATION_SEC, elapsed));
  if (clamped <= 1.28) return 0;
  const steps = 24;
  const dt = (clamped - 1.28) / steps;
  let dist = 0;
  for (let i = 0; i < steps; i++) {
    const tMid = 1.28 + (i + 0.5) * dt;
    dist += evaluateStreetScrollFactor(tMid) * baseSpeed * dt;
  }
  return dist;
}

export function evaluateDoorOpenFactor(elapsed: number): number {
  const raw = remap(elapsed, 0.55, 1.02);
  if (raw <= 0) return 0;
  if (raw >= 1) return 1;
  const base = easeOutQuint(raw);
  const overshoot = Math.sin(raw * Math.PI * 1.45) * (1 - raw) * 0.11;
  return clamp01(base + overshoot);
}

/**
 * Smooth ~5° Dutch bank into the left exit and right garden turn, settling to dead-level 0° by 1.90s.
 */
export function evaluateCameraRollRad(elapsed: number): number {
  if (elapsed <= 0.56 || elapsed >= 1.9) return 0;
  const leftPeak = (5.0 * Math.PI) / 180;
  const rightPeak = (3.1 * Math.PI) / 180;
  if (elapsed < 0.94) {
    return -leftPeak * easeInOutCubic(remap(elapsed, 0.56, 0.94));
  }
  if (elapsed < 1.38) {
    return lerp(-leftPeak, rightPeak, easeInOutCubic(remap(elapsed, 0.94, 1.38)));
  }
  return rightPeak * (1 - easeOutCubic(remap(elapsed, 1.38, 1.9)));
}

function sampleRunnerKinematics(elapsed: number): {
  x: number;
  y: number;
  z: number;
  yaw: number;
  forwardLean: number;
  armPush: number;
  runBlend: number;
  fearAmount: number;
  recoilSquash: number;
  shoulderRaise: number;
} {
  if (elapsed < LAUNCH_REACTION_END_SEC) {
    // 0.00..0.55s: Instant anticipation squash/lean-back -> staggered recovery step -> whip pivot left
    const recoilPulse =
      elapsed < 0.18
        ? easeOutQuint(remap(elapsed, 0, 0.12))
        : 1 - easeInOutCubic(remap(elapsed, 0.18, 0.42));
    const stepBack = easeOutCubic(remap(elapsed, 0.06, 0.3));
    const recoverStep = easeInOutCubic(remap(elapsed, 0.32, 0.55));
    const x = lerp(KITCHEN_RUNNER_START_X, 0.52, stepBack) - recoverStep * 0.22;
    const z = lerp(KITCHEN_RUNNER_START_Z, 0.39, stepBack) - recoverStep * 0.08;
    const hop = Math.sin(remap(elapsed, 0.1, 0.32) * Math.PI) * 0.14;

    const snapRight = easeOutQuint(remap(elapsed, 0.03, 0.2));
    const whipLeft = easeInOutCubic(remap(elapsed, 0.35, LAUNCH_REACTION_END_SEC));
    const yaw =
      elapsed < 0.35
        ? lerpAngle(KITCHEN_RUNNER_IDLE_YAW, 1.18, snapRight)
        : lerpAngle(1.18, -Math.PI * 0.52, whipLeft);

    const forwardLean = lerp(-0.22 * recoilPulse, 0.26, whipLeft);
    return {
      x,
      y: KITCHEN_RUNNER_START_Y + hop,
      z,
      yaw,
      forwardLean,
      armPush: 0,
      runBlend: clamp01(remap(elapsed, 0.36, LAUNCH_REACTION_END_SEC) * 0.6),
      fearAmount: clamp01(remap(elapsed, 0.02, 0.08)),
      recoilSquash: clamp01(recoilPulse),
      shoulderRaise: clamp01(remap(elapsed, 0.03, 0.15)) * (1 - whipLeft * 0.65),
    };
  }

  if (elapsed < LAUNCH_DOOR_BURST_END_SEC) {
    // 0.55..1.15s: Door impact synced at 0.58s, burst outward through doorway onto moonlit garden stones
    if (elapsed < 0.8) {
      const chargeT = remap(elapsed, LAUNCH_REACTION_END_SEC, 0.8);
      const ease = easeInCubic(chargeT) * 0.35 + easeInOutCubic(chargeT) * 0.65;
      return {
        x: lerp(0.3, -1.96, ease),
        y: KITCHEN_RUNNER_START_Y,
        z: lerp(0.31, -0.36, easeInOutCubic(chargeT)),
        yaw: lerpAngle(-Math.PI * 0.52, -Math.PI * 0.5 - 0.12, easeOutCubic(chargeT)),
        forwardLean: 0.28,
        // Peaks sharply right on door impact frame (0.58s), then follows through cleanly
        armPush:
          easeOutCubic(remap(elapsed, 0.54, 0.59)) *
          (1 - easeOutCubic(remap(elapsed, 0.64, 0.78))),
        runBlend: 1,
        fearAmount: lerp(1.0, 0.82, chargeT),
        recoilSquash: 0,
        shoulderRaise: 0.25,
      };
    }

    const exitT = remap(elapsed, 0.8, LAUNCH_DOOR_BURST_END_SEC);
    return {
      x: lerp(-1.96, -3.55, easeOutCubic(exitT) * 0.4 + exitT * 0.6),
      y: lerp(KITCHEN_RUNNER_START_Y, 0, easeOutCubic(remap(elapsed, 0.8, 0.94))),
      z: lerp(-0.36, -0.78, easeInOutCubic(exitT)),
      yaw: lerpAngle(-Math.PI * 0.5 - 0.12, -Math.PI * 0.64, exitT),
      forwardLean: lerp(0.26, 0.18, exitT),
      armPush: 0,
      runBlend: 1,
      fearAmount: lerp(0.82, 0.65, exitT),
      recoilSquash: 0,
      shoulderRaise: 0.1,
    };
  }

  if (elapsed < LAUNCH_GARDEN_DASH_END_SEC) {
    // 1.15..1.95s: ~2m garden dash + banked 90° right turn onto 3-lane gameplay road
    if (elapsed < 1.48) {
      const pt = remap(elapsed, LAUNCH_DOOR_BURST_END_SEC, 1.48);
      const ease = easeInOutCubic(pt);
      return {
        x: lerp(-3.55, -2.2, easeInCubic(pt) * 0.45 + ease * 0.55),
        y: 0,
        z: lerp(-0.78, -2.18, ease),
        yaw: lerpAngle(-Math.PI * 0.64, Math.PI - 0.42, ease),
        forwardLean: 0.2,
        armPush: 0,
        runBlend: 1,
        fearAmount: lerp(0.65, 0.4, pt),
        recoilSquash: 0,
        shoulderRaise: 0,
      };
    }

    const rt = remap(elapsed, 1.48, LAUNCH_GARDEN_DASH_END_SEC);
    const easeR = easeInOutCubic(rt);
    return {
      x: lerp(-2.2, 0, easeR),
      y: 0,
      z: lerp(-2.18, 0, easeOutCubic(rt)),
      yaw: lerpAngle(Math.PI - 0.42, Math.PI, easeOutCubic(rt)),
      forwardLean: lerp(0.18, 0, rt),
      armPush: 0,
      runBlend: 1,
      fearAmount: lerp(0.4, 0, rt),
      recoilSquash: 0,
      shoulderRaise: 0,
    };
  }

  return {
    x: 0,
    y: 0,
    z: 0,
    yaw: Math.PI,
    forwardLean: 0,
    armPush: 0,
    runBlend: 1,
    fearAmount: 0,
    recoilSquash: 0,
    shoulderRaise: 0,
  };
}

function sampleAuntieKinematics(elapsed: number): {
  visible: boolean;
  x: number;
  y: number;
  z: number;
  yaw: number;
  lungeLean: number;
  mamaseyaRaise: number;
} {
  const visible = elapsed <= 1.88;
  if (elapsed < LAUNCH_REACTION_END_SEC) {
    // 0.00..0.55s: Heavy charge from back-right archway with slight forward lunge overshoot at x≈1.78
    const at = remap(elapsed, 0, LAUNCH_REACTION_END_SEC);
    const overshootCurve = easeOutCubic(at) + Math.sin(at * Math.PI) * 0.09;
    return {
      visible,
      x: lerp(KITCHEN_ARCHWAY_WALL_X + 0.72, 1.85, overshootCurve),
      y: KITCHEN_RUNNER_START_Y,
      z: lerp(KITCHEN_ARCHWAY_CENTER_Z, 0.02, easeInOutCubic(at)),
      yaw: lerpAngle(-Math.PI * 0.52, -Math.PI * 0.64, at),
      lungeLean: 0.24 + Math.sin(at * Math.PI) * 0.14,
      mamaseyaRaise: 0.85 + Math.sin(elapsed * 22) * 0.15,
    };
  }

  if (elapsed < 1.24) {
    const ct = remap(elapsed, LAUNCH_REACTION_END_SEC, 1.24);
    return {
      visible,
      x: lerp(1.85, -2.55, easeInOutCubic(ct)),
      y: lerp(KITCHEN_RUNNER_START_Y, 0, easeOutCubic(remap(elapsed, 0.92, 1.16))),
      z: lerp(0.02, -0.45, easeInOutCubic(ct)),
      yaw: lerpAngle(-Math.PI * 0.64, -Math.PI * 0.52, ct),
      lungeLean: 0.2,
      mamaseyaRaise: 1.0,
    };
  }

  const pt = remap(elapsed, 1.24, LAUNCH_DURATION_SEC);
  return {
    visible,
    x: lerp(-2.55, 0, easeInOutCubic(pt)),
    y: 0,
    z: lerp(-0.45, 4.9, easeInCubic(pt)),
    yaw: lerpAngle(-Math.PI * 0.52, Math.PI, easeInOutCubic(pt)),
    lungeLean: lerp(0.18, 0.08, pt),
    mamaseyaRaise: lerp(1.0, 0.25, pt),
  };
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

  const uiExitT = easeOutCubic(remap(elapsed, 0, LAUNCH_UI_EXIT_END_SEC));
  const lobbyUiOpacity = 1 - uiExitT;
  const lobbyUiOffsetY = uiExitT * 14;

  const hudInT = easeOutCubic(remap(elapsed, LAUNCH_HUD_FADE_START_SEC, LAUNCH_DURATION_SEC));
  const hudOpacity = hudInT;
  const hudOffsetY = (1 - hudInT) * 10;

  const shoutPopVisible = elapsed >= 0.06 && elapsed <= 0.54;
  const shoutPopProgress = shoutPopVisible ? remap(elapsed, 0.06, 0.54) : 0;

  const doorOpenFactor = evaluateDoorOpenFactor(elapsed);
  const doorBurstActive = elapsed >= 0.56 && elapsed <= 0.68;
  const lightingBlend = easeInOutCubic(remap(elapsed, 0.6, 1.56));
  const streetScrollFactor = evaluateStreetScrollFactor(elapsed);
  const streetScrollOffset = evaluateStreetScrollOffset(elapsed, baseSpeed);

  // Sample Runner & compute finite-difference velocity + yaw-rate centrifugal banking
  const rk = sampleRunnerKinematics(elapsed);
  const h = 0.012;
  const rkPrev = sampleRunnerKinematics(Math.max(0, elapsed - h));
  const rkNext = sampleRunnerKinematics(Math.min(LAUNCH_DURATION_SEC, elapsed + h));
  const span = Math.min(LAUNCH_DURATION_SEC, elapsed + h) - Math.max(0, elapsed - h) || h;
  const vx = (rkNext.x - rkPrev.x) / span;
  const vz = (rkNext.z - rkPrev.z) / span;
  const runnerSpeed = Math.hypot(vx, vz) + streetScrollFactor * baseSpeed;
  const yawRate = angleDelta(rkPrev.yaw, rkNext.yaw) / span;
  // Physical lean-in proportional to turn rate & ground speed (clamped for crisp silhouette)
  const rawBank = elapsed >= 0.65 && elapsed < 1.92 ? -yawRate * 0.075 : 0;
  const runnerCentrifugalBank = Math.max(-0.36, Math.min(0.36, rawBank));

  // Sample Auntie & finite-difference ground speed
  const ak = sampleAuntieKinematics(elapsed);
  const akPrev = sampleAuntieKinematics(Math.max(0, elapsed - h));
  const akNext = sampleAuntieKinematics(Math.min(LAUNCH_DURATION_SEC, elapsed + h));
  const auntieSpeed = Math.hypot(akNext.x - akPrev.x, akNext.z - akPrev.z) / span;

  // Cinematic camera spline targets (tracked cleanly by critically-damped springs in world.ts)
  const lobbyCam = getKitchenLobbyCamera(isNarrow);
  const startCam: LaunchVec3 = lobbyCam.pos;
  const startLook: LaunchVec3 = lobbyCam.look;

  let cameraPos: LaunchVec3;
  let cameraLook: LaunchVec3;

  if (elapsed <= LAUNCH_REACTION_END_SEC) {
    const t = easeOutCubic(remap(elapsed, 0, LAUNCH_REACTION_END_SEC));
    cameraPos = {
      x: lerp(startCam.x, isNarrow ? 0.85 : 0.92, t),
      y: lerp(startCam.y, 1.88, t),
      z: lerp(startCam.z, isNarrow ? 5.6 : 4.85, t),
    };
    cameraLook = {
      x: lerp(startLook.x, 1.02, t),
      y: lerp(startLook.y, 1.24, t),
      z: lerp(startLook.z, 0.08, t),
    };
  } else if (elapsed <= 1.22) {
    const t = easeInOutCubic(remap(elapsed, LAUNCH_REACTION_END_SEC, 1.22));
    const p0: LaunchVec3 = startCam;
    const p1: LaunchVec3 = { x: isNarrow ? 0.85 : 0.92, y: 1.88, z: isNarrow ? 5.6 : 4.85 };
    const p2: LaunchVec3 = { x: -2.05, y: 1.98, z: 1.35 };
    const p3: LaunchVec3 = { x: -4.2, y: 2.32, z: 2.85 };
    cameraPos = evalCatmullRomVec3(p0, p1, p2, p3, t);

    cameraLook = {
      x: lerp(1.02, -2.95, t),
      y: lerp(1.24, 1.08, t),
      z: lerp(0.08, -1.2, t),
    };
  } else if (elapsed < LAUNCH_DURATION_SEC) {
    const t = easeOutCubic(remap(elapsed, 1.22, LAUNCH_DURATION_SEC));
    const p0: LaunchVec3 = { x: -0.75, y: 1.92, z: 2.15 };
    const p1: LaunchVec3 = { x: -2.05, y: 1.98, z: 1.35 };
    const p2: LaunchVec3 = { x: GAMEPLAY_CAMERA_POS.x, y: GAMEPLAY_CAMERA_POS.y, z: GAMEPLAY_CAMERA_POS.z };
    const p3: LaunchVec3 = { x: GAMEPLAY_CAMERA_POS.x, y: GAMEPLAY_CAMERA_POS.y + 0.14, z: GAMEPLAY_CAMERA_POS.z + 1.1 };
    cameraPos = evalCatmullRomVec3(p0, p1, p2, p3, t);

    cameraLook = {
      x: lerp(-2.95, GAMEPLAY_CAMERA_LOOK.x, t),
      y: lerp(1.08, GAMEPLAY_CAMERA_LOOK.y, t),
      z: lerp(-1.2, GAMEPLAY_CAMERA_LOOK.z, t),
    };
  } else {
    cameraPos = { ...GAMEPLAY_CAMERA_POS };
    cameraLook = { ...GAMEPLAY_CAMERA_LOOK };
  }

  // Velocity-linked FOV widen during sprint-out, settling cleanly back to 60°
  let cameraFov: number;
  if (elapsed >= LAUNCH_DURATION_SEC) {
    cameraFov = GAMEPLAY_CAMERA_FOV;
  } else {
    const baseFov = lerp(KITCHEN_LOBBY_FOV, GAMEPLAY_CAMERA_FOV, easeInOutCubic(remap(elapsed, 0.2, 1.92)));
    const velWiden = Math.min(4.6, (runnerSpeed / baseSpeed) * 3.8) * (1 - easeInCubic(remap(elapsed, 1.55, 1.98)));
    cameraFov = baseFov + velWiden;
  }

  const cameraRollRad = evaluateCameraRollRad(elapsed);

  return {
    elapsed,
    progress: elapsed / LAUNCH_DURATION_SEC,
    done: elapsed >= LAUNCH_DURATION_SEC,
    lobbyUiOpacity,
    lobbyUiOffsetY,
    hudOpacity,
    hudOffsetY,
    shoutPopVisible,
    shoutPopProgress,
    doorBurstActive,
    doorOpenFactor,
    lightingBlend,
    streetScrollFactor,
    streetScrollOffset,
    runnerPos: { x: rk.x, y: rk.y, z: rk.z },
    runnerYaw: rk.yaw,
    runnerSpeed,
    runnerCentrifugalBank,
    runnerForwardLean: rk.forwardLean,
    runnerRecoilSquash: rk.recoilSquash,
    runnerShoulderRaise: rk.shoulderRaise,
    runnerArmPush: rk.armPush,
    runnerRunBlend: rk.runBlend,
    runnerFearAmount: rk.fearAmount,
    runnerCarryingPouch: true,
    auntieVisible: ak.visible,
    auntiePos: { x: ak.x, y: ak.y, z: ak.z },
    auntieYaw: ak.yaw,
    auntieSpeed,
    auntieLungeLean: ak.lungeLean,
    auntieMamaseyaRaise: ak.mamaseyaRaise,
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
        pos: { x: 0.95, y: 2.08, z: 7.55 },
        look: { x: 0.58, y: 1.32, z: -0.42 },
      }
    : {
        pos: { x: 0.98, y: 2.05, z: 6.45 },
        look: { x: 0.58, y: 1.32, z: -0.42 },
      };
}

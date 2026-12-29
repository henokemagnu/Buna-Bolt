export const LAUNCH_DURATION_SEC = 2.0;

// Strict phase boundaries within the 2.0s budget
export const LAUNCH_UI_EXIT_END_SEC = 0.25;
export const LAUNCH_REACTION_END_SEC = 0.55;
export const LAUNCH_DOOR_BURST_END_SEC = 1.15;
export const LAUNCH_GARDEN_DASH_END_SEC = 1.95;
export const LAUNCH_HUD_FADE_START_SEC = 1.5; // exact 0.50s fade-in -> 2.00s

// Shared spatial anchors between kitchen stage, back-right archway, garden path, camera spline, and runner path
export const KITCHEN_RUNNER_START_X = 0.72;
export const KITCHEN_RUNNER_START_Y = 0.03;
export const KITCHEN_RUNNER_START_Z = 0.45;
export const KITCHEN_RUNNER_IDLE_YAW = 0.72; // angled toward the hero jonya & camera while sneaking beans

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
  0.58, // Explosive tile push-off
  0.71, // Fast tile stride
  0.84, // Threshold plant
  1.0, // First moonlit garden stone
  1.17, // Garden dash mid-stride
  1.34, // Garden right-turn plant
  1.52, // Asphalt road entry
  1.72, // Lane 0 acceleration
  1.9, // Full sprint lock-in
] as const;

export const LAUNCH_AUDIO_CUE_TIMES = {
  auntieShout: 0.06,
  latchCreak: 0.54,
  doorBurst: 0.57,
  beanSpill: 0.6,
  cameraWhoosh: 1.16,
} as const;

export interface LaunchVec3 {
  x: number;
  y: number;
  z: number;
}

/**
 * Lightweight angular spring/hinge physics solver for the left exterior kitchen door.
 * Simulates rotational mass/inertia, damped spring swing, latch release,
 * frame stop collision at 0 rad, and rubber-bumper rebound at max outward swing.
 */
export interface DoorPhysicsState {
  angleRad: number; // 0 = closed, positive = outward-left swing magnitude (visual rotation.y = -angleRad)
  angularVelocity: number; // rad/s
  latched: boolean;
  targetAngleRad: number;
  springK: number; // rotational stiffness / inertia
  damping: number; // angular viscous damping
}

export function createDoorPhysicsState(): DoorPhysicsState {
  return {
    angleRad: 0,
    angularVelocity: 0,
    latched: true,
    targetAngleRad: 0,
    springK: 42,
    damping: 7.2,
  };
}

export function resetDoorPhysicsState(state: DoorPhysicsState): void {
  state.angleRad = 0;
  state.angularVelocity = 0;
  state.latched = true;
  state.targetAngleRad = 0;
  state.springK = 42;
  state.damping = 7.2;
}

export function impulseDoorPhysics(
  state: DoorPhysicsState,
  angularImpulse: number,
  targetAngleRad: number,
  springK = 48,
  damping = 6.2,
): void {
  state.latched = false;
  state.targetAngleRad = Math.max(0, Math.min(KITCHEN_DOOR_OPEN_ANGLE_RAD, targetAngleRad));
  state.springK = springK;
  state.damping = damping;
  state.angularVelocity += angularImpulse;
}

export function setDoorCloseTarget(state: DoorPhysicsState, initialPush = -1.6): void {
  state.latched = false;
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
    const subSteps = 3;
    const h = clampedDt / subSteps;
    for (let i = 0; i < subSteps; i++) {
      const accel =
        -state.springK * (state.angleRad - state.targetAngleRad) -
        state.damping * state.angularVelocity;
      state.angularVelocity += accel * h;
      state.angleRad += state.angularVelocity * h;

      // Outer bumper collision with subtle realistic overshoot/rebound
      if (state.angleRad > KITCHEN_DOOR_MAX_OVERSHOOT_RAD) {
        state.angleRad = KITCHEN_DOOR_MAX_OVERSHOOT_RAD;
        if (state.angularVelocity > 0) {
          state.angularVelocity = -state.angularVelocity * 0.34;
          hitOuterStop = true;
        }
      }

      // Interior wooden door-frame stop collision (cannot swing inside kitchen)
      if (state.angleRad <= 0) {
        state.angleRad = 0;
        if (state.targetAngleRad === 0 && Math.abs(state.angularVelocity) < 0.35) {
          state.angularVelocity = 0;
          state.latched = true;
          hitFrameLatch = true;
        } else if (state.angularVelocity < 0) {
          state.angularVelocity = -state.angularVelocity * 0.22;
          if (state.targetAngleRad === 0 && Math.abs(state.angularVelocity) < 0.18) {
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
  shoutPopProgress: number; // 0..1 animation progress across 0.06..0.52s
  // Door impulse & dust/bean burst flags
  doorBurstActive: boolean;
  doorOpenFactor: number; // Analytic reference open factor for tests/preview
  // Atmosphere cross-fade (0 = warm tungsten kitchen, 1 = cool moonlit street)
  lightingBlend: number;
  // World scroll speed factor (0 = stationary kitchen/garden, 1 = full road speed)
  streetScrollFactor: number;
  streetScrollOffset: number;
  // Runner locomotion & reaction
  runnerPos: LaunchVec3;
  runnerYaw: number;
  runnerForwardLean: number;
  runnerArmPush: number;
  runnerRunBlend: number;
  runnerStrideSpeed: number;
  runnerFearAmount: number; // 0..1 wide-eyed panic beat
  runnerCarryingPouch: boolean;
  // Auntie entrance & mamaseya chase
  auntieVisible: boolean;
  auntiePos: LaunchVec3;
  auntieYaw: number;
  auntieStrideSpeed: number;
  auntieRunBlend: number;
  auntieMamaseyaRaise: number; // 0..1 raised overhead brandish
  // Camera rig
  cameraPos: LaunchVec3;
  cameraLook: LaunchVec3;
  cameraRollRad: number; // Dutch tilt damping cleanly to exact 0°
  cameraFov: number; // Dynamic FOV kick settling cleanly to 60°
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
 * Analytic street scroll factor starting as the runner turns right out of the garden onto the road.
 */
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

/**
 * Analytic reference curve for door opening (mirrors physics impulse feel for tests/scrubbing).
 */
export function evaluateDoorOpenFactor(elapsed: number): number {
  const raw = remap(elapsed, 0.55, 1.02);
  if (raw <= 0) return 0;
  if (raw >= 1) return 1;
  const base = easeOutQuint(raw);
  const overshoot = Math.sin(raw * Math.PI * 1.45) * (1 - raw) * 0.11;
  return clamp01(base + overshoot);
}

/**
 * Subtle Dutch roll tilt: banks left (~5.4°) on door burst, reverses subtly (~2.2°) during right turn onto road,
 * and damps cleanly to dead-level 0° by 1.92s.
 */
export function evaluateCameraRollRad(elapsed: number): number {
  if (elapsed <= 0.56 || elapsed >= 1.92) return 0;
  const leftPeak = (5.4 * Math.PI) / 180;
  const rightPeak = (2.2 * Math.PI) / 180;
  if (elapsed < 0.92) {
    return -leftPeak * easeInOutCubic(remap(elapsed, 0.56, 0.92));
  }
  if (elapsed < 1.38) {
    return lerp(-leftPeak, rightPeak, easeInOutCubic(remap(elapsed, 0.92, 1.38)));
  }
  return rightPeak * (1 - easeOutCubic(remap(elapsed, 1.38, 1.92)));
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
  const uiExitT = easeOutCubic(remap(elapsed, 0, LAUNCH_UI_EXIT_END_SEC));
  const lobbyUiOpacity = 1 - uiExitT;
  const lobbyUiOffsetY = uiExitT * 14;

  // 2. Active HUD fade-in on road entry (1.50s..2.00s — exact 0.50s window)
  const hudInT = easeOutCubic(remap(elapsed, LAUNCH_HUD_FADE_START_SEC, LAUNCH_DURATION_SEC));
  const hudOpacity = hudInT;
  const hudOffsetY = (1 - hudInT) * 10;

  // 3. Comic exclamation pop cue ("!") over 0.06s..0.52s
  const shoutPopVisible = elapsed >= 0.06 && elapsed <= 0.54;
  const shoutPopProgress = shoutPopVisible ? remap(elapsed, 0.06, 0.54) : 0;

  // 4. Door burst event marker & analytic open factor
  const doorOpenFactor = evaluateDoorOpenFactor(elapsed);
  const doorBurstActive = elapsed >= 0.56 && elapsed <= 0.68;

  // 5. Lighting cross-fade: warm dim kitchen -> moonlit garden (0.58..1.25) -> night street (1.25..1.72)
  const lightingBlend = easeInOutCubic(remap(elapsed, 0.6, 1.56));

  // 6. Street scroll factor & offset
  const streetScrollFactor = evaluateStreetScrollFactor(elapsed);
  const streetScrollOffset = evaluateStreetScrollOffset(elapsed, baseSpeed);

  // 7. Runner locomotion across the 3 dramatic beats
  let rx = KITCHEN_RUNNER_START_X;
  let ry = KITCHEN_RUNNER_START_Y;
  let rz = KITCHEN_RUNNER_START_Z;
  let runnerYaw = KITCHEN_RUNNER_IDLE_YAW;
  let runnerForwardLean = 0;
  let runnerArmPush = 0;
  let runnerRunBlend = 0;
  let runnerStrideSpeed = 0;
  let runnerFearAmount = 0;

  if (elapsed < LAUNCH_REACTION_END_SEC) {
    // 0.00s..0.55s: Caught red-handed! Recoil slightly, snap head to Auntie, wide-eyed panic hop!
    const reactT = remap(elapsed, 0.04, 0.24);
    const hop = Math.sin(remap(elapsed, 0.08, 0.34) * Math.PI) * 0.22;
    rx = lerp(KITCHEN_RUNNER_START_X, 0.56, easeOutCubic(reactT));
    rz = lerp(KITCHEN_RUNNER_START_Z, 0.36, easeOutCubic(reactT));
    ry = KITCHEN_RUNNER_START_Y + hop;
    runnerFearAmount = elapsed < 0.04 ? 0.25 : 1.0;

    if (elapsed < 0.36) {
      // Snap head & shoulders right toward Auntie bursting out of the back-right archway
      runnerYaw = lerpAngle(KITCHEN_RUNNER_IDLE_YAW, 1.18, easeOutQuint(remap(elapsed, 0.05, 0.22)));
      runnerForwardLean = -0.14 * easeOutCubic(reactT);
    } else {
      // Whip hard left toward the exterior door preparing to bolt!
      const whip = easeInOutCubic(remap(elapsed, 0.36, LAUNCH_REACTION_END_SEC));
      runnerYaw = lerpAngle(1.18, -Math.PI * 0.52, whip);
      runnerForwardLean = lerp(-0.14, 0.24, whip);
      runnerRunBlend = whip * 0.45;
      runnerStrideSpeed = whip * 4.5;
    }
  } else if (elapsed < LAUNCH_DOOR_BURST_END_SEC) {
    // 0.55s..1.15s: Bolt left, shoulder-slam the physics door open, burst into the moonlit garden!
    const t = remap(elapsed, LAUNCH_REACTION_END_SEC, LAUNCH_DOOR_BURST_END_SEC);
    if (elapsed < 0.8) {
      const chargeT = remap(elapsed, LAUNCH_REACTION_END_SEC, 0.8);
      rx = lerp(0.56, -1.96, easeInOutCubic(chargeT) * 0.65 + easeInCubic(chargeT) * 0.35);
      rz = lerp(0.36, -0.36, easeInOutCubic(chargeT));
      ry = KITCHEN_RUNNER_START_Y;
      runnerYaw = lerpAngle(-Math.PI * 0.52, -Math.PI * 0.5 - 0.14, easeOutCubic(chargeT));
      runnerForwardLean = 0.28;
      runnerArmPush = easeInOutCubic(remap(elapsed, 0.55, 0.64)) * (1 - easeOutCubic(remap(elapsed, 0.72, 0.8)));
      runnerRunBlend = 1;
      runnerStrideSpeed = lerp(9.5, 11.4, chargeT);
    } else {
      const exitT = remap(elapsed, 0.8, LAUNCH_DOOR_BURST_END_SEC);
      // Cross outer doorway & sprint the first half of the garden path
      rx = lerp(-1.96, -3.55, easeOutCubic(exitT) * 0.45 + exitT * 0.55);
      rz = lerp(-0.36, -0.78, easeInOutCubic(exitT));
      ry = lerp(KITCHEN_RUNNER_START_Y, 0, easeOutCubic(remap(elapsed, 0.8, 0.94)));
      runnerYaw = lerpAngle(-Math.PI * 0.5 - 0.14, -Math.PI * 0.62, exitT);
      runnerForwardLean = lerp(0.26, 0.18, exitT);
      runnerRunBlend = 1;
      runnerStrideSpeed = 11.6;
    }
    runnerFearAmount = lerp(1.0, 0.68, t);
  } else if (elapsed < LAUNCH_GARDEN_DASH_END_SEC) {
    // 1.15s..1.95s: Finish ~2m garden dash, carve a crisp right turn onto the main road, align to lane 0!
    const t = remap(elapsed, LAUNCH_DOOR_BURST_END_SEC, LAUNCH_GARDEN_DASH_END_SEC);
    if (elapsed < 1.48) {
      // Crisp right-hand pivot (~2.0m outside the left door at x ≈ -3.85..-3.10)
      const pt = remap(elapsed, LAUNCH_DOOR_BURST_END_SEC, 1.48);
      rx = lerp(-3.55, -2.25, easeInCubic(pt) * 0.5 + easeInOutCubic(pt) * 0.5);
      rz = lerp(-0.78, -2.15, easeInOutCubic(pt));
      ry = 0;
      runnerYaw = lerpAngle(-Math.PI * 0.62, Math.PI - 0.42, easeInOutCubic(pt));
      runnerForwardLean = 0.2;
      runnerRunBlend = 1;
      runnerStrideSpeed = 11.4;
    } else {
      // Curve sharply onto the 3-lane asphalt road right into lane 0 (x = 0, z = 0, yaw = PI)
      const rt = remap(elapsed, 1.48, LAUNCH_GARDEN_DASH_END_SEC);
      const easeR = easeInOutCubic(rt);
      rx = lerp(-2.25, 0, easeR);
      rz = lerp(-2.15, 0, easeOutCubic(rt));
      ry = 0;
      runnerYaw = lerpAngle(Math.PI - 0.42, Math.PI, easeOutCubic(rt));
      runnerForwardLean = lerp(0.18, 0, rt);
      runnerRunBlend = 1;
      runnerStrideSpeed = lerp(11.4, (Math.PI * 2) / 0.6, rt);
    }
    runnerFearAmount = lerp(0.68, 0.25, t);
  } else {
    // 1.95s..2.00s: Dead-center locked sprint on main road facing -Z
    rx = 0;
    ry = 0;
    rz = 0;
    runnerYaw = Math.PI;
    runnerForwardLean = 0;
    runnerRunBlend = 1;
    runnerStrideSpeed = (Math.PI * 2) / 0.6;
    runnerFearAmount = 0;
  }

  // 8. Auntie bursts in from the back-right archway (x=3.65, z=-0.60) raising wooden mamaseya!
  const auntieVisible = elapsed <= 1.88;
  let ax = KITCHEN_ARCHWAY_WALL_X + 0.72;
  let ay = KITCHEN_RUNNER_START_Y;
  let az = KITCHEN_ARCHWAY_CENTER_Z;
  let auntieYaw = -Math.PI * 0.5;
  let auntieRunBlend = 1;
  let auntieStrideSpeed = 11.2;
  let auntieMamaseyaRaise = 1;

  if (elapsed < LAUNCH_REACTION_END_SEC) {
    // Charge straight through the back-right archway toward the runner & coffee sacks
    const at = remap(elapsed, 0, LAUNCH_REACTION_END_SEC);
    const burst = easeOutCubic(at);
    ax = lerp(KITCHEN_ARCHWAY_WALL_X + 0.72, 1.95, burst);
    az = lerp(KITCHEN_ARCHWAY_CENTER_Z, -0.02, easeInOutCubic(at));
    auntieYaw = lerpAngle(-Math.PI * 0.52, -Math.PI * 0.62, at);
    auntieMamaseyaRaise = 0.85 + Math.sin(elapsed * 22) * 0.15;
    auntieStrideSpeed = 12.2;
  } else if (elapsed < 1.24) {
    // Lunge straight across kitchen and burst out the open left doorway behind runner
    const ct = remap(elapsed, LAUNCH_REACTION_END_SEC, 1.24);
    ax = lerp(1.95, -2.55, easeInOutCubic(ct));
    az = lerp(-0.02, -0.45, easeInOutCubic(ct));
    ay = lerp(KITCHEN_RUNNER_START_Y, 0, easeOutCubic(remap(elapsed, 0.92, 1.16)));
    auntieYaw = lerpAngle(-Math.PI * 0.62, -Math.PI * 0.52, ct);
    auntieMamaseyaRaise = 1;
    auntieStrideSpeed = 12.5;
  } else {
    // Follow around the right turn into standard street pursuit offset behind the camera
    const pt = remap(elapsed, 1.24, LAUNCH_DURATION_SEC);
    ax = lerp(-2.55, 0, easeInOutCubic(pt));
    az = lerp(-0.45, 4.9, easeInCubic(pt));
    ay = 0;
    auntieYaw = lerpAngle(-Math.PI * 0.52, Math.PI, easeInOutCubic(pt));
    auntieMamaseyaRaise = lerp(1, 0.25, pt);
    auntieStrideSpeed = 10.6;
  }

  // 9. Single unbroken cinematic camera spline: wide kitchen -> punch-in catch -> doorway sweep -> garden dash -> road chase
  const lobbyCam = getKitchenLobbyCamera(isNarrow);
  const startCam: LaunchVec3 = lobbyCam.pos;
  const startLook: LaunchVec3 = lobbyCam.look;

  let cameraPos: LaunchVec3;
  let cameraLook: LaunchVec3;

  if (elapsed <= LAUNCH_REACTION_END_SEC) {
    // Snappy slight push-in framing BOTH Auntie bursting from the back-right archway & panicked runner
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
    // Whip smoothly toward & cleanly through the bursting left doorway revealing the moonlit garden!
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
    // Track tightly behind the runner's right turn across the garden path & settle into exact 3-lane chase view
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

  // Dynamic FOV kick during burst/garden dash, settling cleanly to exact 60° gameplay FOV
  let cameraFov: number;
  if (elapsed >= LAUNCH_DURATION_SEC) {
    cameraFov = GAMEPLAY_CAMERA_FOV;
  } else {
    const baseFov = lerp(KITCHEN_LOBBY_FOV, GAMEPLAY_CAMERA_FOV, easeInOutCubic(remap(elapsed, 0.2, 1.92)));
    const speedKick = Math.sin(remap(elapsed, 0.56, 1.8) * Math.PI) * 4.2;
    cameraFov = baseFov + speedKick;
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
    runnerPos: { x: rx, y: ry, z: rz },
    runnerYaw,
    runnerForwardLean,
    runnerArmPush,
    runnerRunBlend,
    runnerStrideSpeed,
    runnerFearAmount,
    runnerCarryingPouch: true,
    auntieVisible,
    auntiePos: { x: ax, y: ay, z: az },
    auntieYaw,
    auntieStrideSpeed,
    auntieRunBlend,
    auntieMamaseyaRaise,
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

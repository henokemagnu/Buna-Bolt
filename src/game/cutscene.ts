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

// Character bounding capsules (world meters) & navigation clearances
export const RUNNER_CAPSULE_RADIUS = 0.27;
export const RUNNER_CAPSULE_HEIGHT = 1.72;
export const AUNTIE_CAPSULE_RADIUS = 0.29;
export const AUNTIE_CAPSULE_HEIGHT = 1.66;
export const MIN_CHARACTER_SEPARATION_M = 0.95;
export const DOOR_SAFE_OPEN_ANGLE_RAD = (95 * Math.PI) / 180; // >= 95° before crossing threshold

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
export const KITCHEN_AUNTIE_START_X = KITCHEN_ARCHWAY_WALL_X + 0.67; // 4.32, centered in alcove
export const KITCHEN_AUNTIE_START_Z = KITCHEN_ARCHWAY_CENTER_Z;

export const KITCHEN_DOOR_WALL_X = -1.75;
export const KITCHEN_DOOR_CENTER_Z = -0.4;
export const KITCHEN_DOOR_WIDTH = 1.72;
export const KITCHEN_DOOR_HEIGHT = 2.65;
export const KITCHEN_DOOR_HINGE_Z = KITCHEN_DOOR_CENTER_Z - KITCHEN_DOOR_WIDTH / 2; // -1.26
export const KITCHEN_DOOR_PIVOT_X = KITCHEN_DOOR_WALL_X - 0.18 * 0.45; // -1.831
export const KITCHEN_DOOR_PIVOT_Z = KITCHEN_DOOR_HINGE_Z; // -1.26
export const KITCHEN_DOOR_LEAF_LENGTH = KITCHEN_DOOR_WIDTH - 0.04; // 1.68
export const KITCHEN_DOOR_HALF_THICK = 0.0425;
export const KITCHEN_DOOR_OPEN_ANGLE_RAD = (100 * Math.PI) / 180; // Rest stop outward-left, clear of garden bend
export const KITCHEN_DOOR_MAX_OVERSHOOT_RAD = (107 * Math.PI) / 180; // Rubber bumper hard stop

export const GAMEPLAY_CAMERA_POS = { x: 0, y: 3.55, z: 7.15 } as const;
export const GAMEPLAY_CAMERA_LOOK = { x: 0, y: 1.15, z: -14 } as const;
export const GAMEPLAY_CAMERA_FOV = 60;
export const KITCHEN_LOBBY_FOV = 68;

export const LAUNCH_STEP_MARKS_SEC = [
  0.24, // Staggered panic recovery foot-plant (tile)
  0.4, // Whip-turn & latch approach (tile)
  0.56, // Doorway acceleration step (tile)
  0.72, // Threshold sprint exit step (tile -> garden)
  0.9, // Moonlit garden stepping stone
  1.1, // Garden dash mid-stride
  1.32, // Garden outer bend plant
  1.54, // Right turn onto boulevard curve
  1.74, // Lane 0 acceleration
  1.92, // Full sprint lock-in
] as const;

export const LAUNCH_AUNTIE_STEP_MARKS_SEC = [0.14, 0.32, 0.5, 0.72, 0.96, 1.18] as const;

export const LAUNCH_AUDIO_CUE_TIMES = {
  auntieShout: 0.06,
  latchCreak: 0.42,
  doorBurst: 0.45, // Latch-side push opens door >= 95 deg before runner chest reaches threshold
  beanSpill: 0.52,
  cameraWhoosh: 1.16,
} as const;

export interface LaunchVec3 {
  x: number;
  y: number;
  z: number;
}

export type KitchenObstacle =
  | {
      kind: 'aabb';
      id: string;
      scope: 'kitchen' | 'garden';
      minX: number;
      maxX: number;
      minZ: number;
      maxZ: number;
    }
  | {
      kind: 'circle';
      id: string;
      scope: 'kitchen' | 'garden';
      x: number;
      z: number;
      radius: number;
    };

/**
 * Exact XZ static footprints matching createAddisKitchenStage() in src/game/kitchen.ts.
 */
export const KITCHEN_STATIC_OBSTACLES: readonly KitchenObstacle[] = [
  // Exterior walls & doorway / archway jambs
  { kind: 'aabb', id: 'back_wall', scope: 'kitchen', minX: -1.93, maxX: 3.81, minZ: -2.36, maxZ: -2.2 },
  { kind: 'aabb', id: 'left_wall_back', scope: 'kitchen', minX: -1.93, maxX: -1.75, minZ: -2.2, maxZ: -1.26 },
  { kind: 'aabb', id: 'left_wall_front', scope: 'kitchen', minX: -1.93, maxX: -1.75, minZ: 0.46, maxZ: 9.0 },
  { kind: 'aabb', id: 'door_frame_far', scope: 'kitchen', minX: -1.97, maxX: -1.71, minZ: -1.355, maxZ: -1.245 },
  { kind: 'aabb', id: 'door_frame_near', scope: 'kitchen', minX: -1.97, maxX: -1.71, minZ: 0.445, maxZ: 0.555 },
  { kind: 'aabb', id: 'right_wall_back', scope: 'kitchen', minX: 3.65, maxX: 3.81, minZ: -2.2, maxZ: -1.26 },
  { kind: 'aabb', id: 'right_wall_front', scope: 'kitchen', minX: 3.65, maxX: 3.81, minZ: 0.06, maxZ: 9.0 },
  { kind: 'aabb', id: 'arch_jamb_back', scope: 'kitchen', minX: 3.61, maxX: 3.85, minZ: -1.335, maxZ: -1.245 },
  { kind: 'aabb', id: 'arch_jamb_front', scope: 'kitchen', minX: 3.61, maxX: 3.85, minZ: 0.045, maxZ: 0.135 },
  // Appliances, counters, and coffee ceremony furniture
  { kind: 'aabb', id: 'stove', scope: 'kitchen', minX: 0.55, maxX: 1.41, minZ: -2.2, maxZ: -1.46 },
  { kind: 'aabb', id: 'lower_counter', scope: 'kitchen', minX: 1.47, maxX: 2.61, minZ: -2.2, maxZ: -1.48 },
  { kind: 'aabb', id: 'fridge', scope: 'kitchen', minX: 2.62, maxX: 3.54, minZ: -2.2, maxZ: -1.34 },
  { kind: 'aabb', id: 'coffee_table', scope: 'kitchen', minX: 2.67, maxX: 3.47, minZ: 0.53, maxZ: 1.95 },
  { kind: 'circle', id: 'mesob_1', scope: 'kitchen', x: 3.13, z: 2.38, radius: 0.35 },
  { kind: 'circle', id: 'mesob_2', scope: 'kitchen', x: 2.69, z: 2.66, radius: 0.25 },
  // Three distinct jonya burlap coffee sacks
  { kind: 'circle', id: 'jonya_1_hero', scope: 'kitchen', x: KITCHEN_HERO_JONYA_POS.x, z: KITCHEN_HERO_JONYA_POS.z, radius: 0.39 },
  { kind: 'circle', id: 'jonya_2_mid', scope: 'kitchen', x: 1.98, z: 1.16, radius: 0.52 },
  { kind: 'circle', id: 'jonya_3_top', scope: 'kitchen', x: 1.92, z: 1.12, radius: 0.47 },
  // Exterior moonlit garden props & bushes
  { kind: 'aabb', id: 'garden_wall', scope: 'garden', minX: -6.37, maxX: -6.13, minZ: -5.5, maxZ: 4.1 },
  { kind: 'circle', id: 'garden_lantern', scope: 'garden', x: -2.36, z: 0.68, radius: 0.14 },
  { kind: 'circle', id: 'garden_shrub_near_1', scope: 'garden', x: -2.65, z: 0.92, radius: 0.44 },
  { kind: 'circle', id: 'garden_shrub_near_2', scope: 'garden', x: -3.28, z: 1.15, radius: 0.48 },
  { kind: 'circle', id: 'garden_shrub_west_1', scope: 'garden', x: -4.65, z: 0.55, radius: 0.52 },
  { kind: 'circle', id: 'garden_shrub_west_2', scope: 'garden', x: -4.95, z: -0.35, radius: 0.58 },
  { kind: 'circle', id: 'garden_shrub_west_3', scope: 'garden', x: -4.98, z: -1.48, radius: 0.54 },
  { kind: 'circle', id: 'garden_shrub_west_4', scope: 'garden', x: -4.68, z: -2.35, radius: 0.48 },
  { kind: 'circle', id: 'garden_shrub_inner', scope: 'garden', x: -2.5, z: -1.7, radius: 0.34 },
  { kind: 'circle', id: 'garden_shrub_north', scope: 'garden', x: -3.65, z: -3.2, radius: 0.54 },
] as const;

export function getDoorLeafSegment(angleRad: number): {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  halfThick: number;
} {
  const clamped = Math.max(0, angleRad);
  // Door visual rotation is rotation.y = -clamped; local door spans z in [0, KITCHEN_DOOR_LEAF_LENGTH + 0.01]
  const tipOffset = KITCHEN_DOOR_LEAF_LENGTH + 0.01;
  return {
    x1: KITCHEN_DOOR_PIVOT_X,
    z1: KITCHEN_DOOR_PIVOT_Z,
    x2: KITCHEN_DOOR_PIVOT_X - tipOffset * Math.sin(clamped),
    z2: KITCHEN_DOOR_PIVOT_Z + tipOffset * Math.cos(clamped),
    halfThick: KITCHEN_DOOR_HALF_THICK,
  };
}

export function distancePointToSegment2D(
  px: number,
  pz: number,
  x1: number,
  z1: number,
  x2: number,
  z2: number,
): { dist: number; cx: number; cz: number } {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const lenSq = dx * dx + dz * dz;
  let t = 0;
  if (lenSq > 1e-8) {
    t = clamp01(((px - x1) * dx + (pz - z1) * dz) / lenSq);
  }
  const cx = x1 + dx * t;
  const cz = z1 + dz * t;
  return { dist: Math.hypot(px - cx, pz - cz), cx, cz };
}

export function distancePointToAABB2D(
  px: number,
  pz: number,
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
): { dist: number; cx: number; cz: number } {
  const cx = px < minX ? minX : px > maxX ? maxX : px;
  const cz = pz < minZ ? minZ : pz > maxZ ? maxZ : pz;
  return { dist: Math.hypot(px - cx, pz - cz), cx, cz };
}

export function checkCapsuleClearance(
  x: number,
  z: number,
  radius: number,
  doorAngleRad: number,
  obstacles: readonly KitchenObstacle[] = KITCHEN_STATIC_OBSTACLES,
): { clear: boolean; minMargin: number; blockerId: string | null } {
  let minMargin = Infinity;
  let blockerId: string | null = null;

  for (let i = 0; i < obstacles.length; i++) {
    const obs = obstacles[i];
    let margin: number;
    if (obs.kind === 'circle') {
      margin = Math.hypot(x - obs.x, z - obs.z) - (radius + obs.radius);
    } else {
      const d = distancePointToAABB2D(x, z, obs.minX, obs.maxX, obs.minZ, obs.maxZ);
      margin = d.dist - radius;
    }
    if (margin < minMargin) {
      minMargin = margin;
      blockerId = obs.id;
    }
  }

  const seg = getDoorLeafSegment(doorAngleRad);
  const doorDist = distancePointToSegment2D(x, z, seg.x1, seg.z1, seg.x2, seg.z2);
  const doorMargin = doorDist.dist - (radius + seg.halfThick);
  if (doorMargin < minMargin) {
    minMargin = doorMargin;
    blockerId = 'door_leaf';
  }

  return {
    clear: minMargin >= 0,
    minMargin,
    blockerId,
  };
}

export function steerCapsuleClear(
  startX: number,
  startZ: number,
  radius: number,
  doorAngleRad: number,
  obstacles: readonly KitchenObstacle[] = KITCHEN_STATIC_OBSTACLES,
  safetyPad = 0.025,
): { x: number; z: number } {
  let x = startX;
  let z = startZ;

  for (let pass = 0; pass < 3; pass++) {
    for (let i = 0; i < obstacles.length; i++) {
      const obs = obstacles[i];
      if (obs.kind === 'circle') {
        const dx = x - obs.x;
        const dz = z - obs.z;
        const dist = Math.hypot(dx, dz);
        const minDist = radius + obs.radius + safetyPad;
        if (dist < minDist) {
          const push = minDist - dist;
          if (dist > 1e-5) {
            x += (dx / dist) * push;
            z += (dz / dist) * push;
          } else {
            x -= push;
          }
        }
      } else {
        const d = distancePointToAABB2D(x, z, obs.minX, obs.maxX, obs.minZ, obs.maxZ);
        const minDist = radius + safetyPad;
        if (d.dist < minDist) {
          if (d.dist > 1e-5) {
            const push = minDist - d.dist;
            x += ((x - d.cx) / d.dist) * push;
            z += ((z - d.cz) / d.dist) * push;
          } else {
            const toMinX = Math.abs(x - obs.minX);
            const toMaxX = Math.abs(obs.maxX - x);
            const toMinZ = Math.abs(z - obs.minZ);
            const toMaxZ = Math.abs(obs.maxZ - z);
            const m = Math.min(toMinX, toMaxX, toMinZ, toMaxZ);
            if (m === toMinX) x = obs.minX - minDist;
            else if (m === toMaxX) x = obs.maxX + minDist;
            else if (m === toMinZ) z = obs.minZ - minDist;
            else z = obs.maxZ + minDist;
          }
        }
      }
    }

    const seg = getDoorLeafSegment(doorAngleRad);
    const doorDist = distancePointToSegment2D(x, z, seg.x1, seg.z1, seg.x2, seg.z2);
    const minDoorDist = radius + seg.halfThick + safetyPad;
    if (doorDist.dist < minDoorDist && doorDist.dist > 1e-5) {
      const push = minDoorDist - doorDist.dist;
      x += ((x - doorDist.cx) / doorDist.dist) * push;
      z += ((z - doorDist.cz) / doorDist.dist) * push;
    }
  }

  return { x, z };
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
  const raw = remap(elapsed, 0.44, 0.92);
  if (raw <= 0) return 0;
  if (raw >= 1) return 1;
  const base = easeOutQuint(raw);
  const overshoot = Math.sin(raw * Math.PI * 1.4) * (1 - raw) * 0.09;
  return clamp01(base + overshoot);
}

/**
 * Smooth ~5° Dutch bank into the left exit and right garden turn, settling to dead-level 0° by 1.90s.
 */
export function evaluateCameraRollRad(elapsed: number): number {
  if (elapsed <= 0.5 || elapsed >= 1.9) return 0;
  const leftPeak = (5.0 * Math.PI) / 180;
  const rightPeak = (3.1 * Math.PI) / 180;
  if (elapsed < 0.92) {
    return -leftPeak * easeInOutCubic(remap(elapsed, 0.5, 0.92));
  }
  if (elapsed < 1.38) {
    return lerp(-leftPeak, rightPeak, easeInOutCubic(remap(elapsed, 0.92, 1.38)));
  }
  return rightPeak * (1 - easeOutCubic(remap(elapsed, 1.38, 1.9)));
}

interface PathWaypoint {
  t: number;
  x: number;
  z: number;
}

const RUNNER_SPRINT_WAYPOINTS: readonly PathWaypoint[] = [
  { t: 0.24, x: 0.24, z: 0.09 }, // Recovery step clear of Hero Jonya
  { t: 0.44, x: -1.06, z: 0.08 }, // Latch-side unlatch reach (clear of closed door -1.75)
  { t: 0.62, x: -1.46, z: -0.22 }, // Doorway funnel approach (waits until door >= 95°)
  { t: 0.74, x: -1.86, z: -0.4 }, // Dead-center through open left doorway
  { t: 0.96, x: -3.02, z: -0.48 }, // Garden stones run-out
  { t: 1.18, x: -3.84, z: -0.92 }, // ~2.1m past doorway around outer garden curve
  { t: 1.38, x: -3.96, z: -1.58 }, // Outer bend clear of door leaf tip & shrubs
  { t: 1.56, x: -3.28, z: -2.32 }, // North garden curve toward boulevard
  { t: 1.74, x: -1.7, z: -1.92 }, // Banked 90° right turn (north of kitchen back wall in local coords)
  { t: 1.95, x: 0.0, z: 0.0 }, // Centered on gameplay lane = 0
];

const AUNTIE_CHASE_WAYPOINTS: readonly PathWaypoint[] = [
  { t: 0.0, x: KITCHEN_AUNTIE_START_X, z: KITCHEN_AUNTIE_START_Z }, // Centered inside back-right archway alcove
  { t: 0.22, x: KITCHEN_ARCHWAY_WALL_X, z: KITCHEN_ARCHWAY_CENTER_Z }, // Dead-center through archway
  { t: 0.46, x: 2.25, z: -0.44 }, // Surge into open central kitchen floor
  { t: 0.72, x: 0.75, z: -0.38 }, // Clear arc between stove/counter and jonya sacks
  { t: 0.96, x: -0.7, z: -0.39 }, // Centered approach toward open left doorway
  { t: 1.16, x: -1.86, z: -0.4 }, // Dead-center across threshold after door cleared
  { t: 1.38, x: -3.28, z: -0.62 }, // Garden stones run-out trailing runner
  { t: 1.56, x: -3.92, z: -1.16 }, // Outer garden bend clear of door leaf tip & west shrubs
  { t: 1.72, x: -2.64, z: -1.12 }, // East of north shrub & west of back wall as stage scrolls
  { t: 1.88, x: -1.18, z: -0.72 }, // Trailing runner cleanly onto boulevard approach
];

function evalSplineXZ(waypoints: readonly PathWaypoint[], t: number): { x: number; z: number } {
  const n = waypoints.length;
  if (t <= waypoints[0].t) return { x: waypoints[0].x, z: waypoints[0].z };
  if (t >= waypoints[n - 1].t) return { x: waypoints[n - 1].x, z: waypoints[n - 1].z };

  let seg = 0;
  for (let i = 0; i < n - 1; i++) {
    if (t >= waypoints[i].t && t <= waypoints[i + 1].t) {
      seg = i;
      break;
    }
  }

  const p1 = waypoints[seg];
  const p2 = waypoints[seg + 1];
  const p0 =
    seg > 0
      ? waypoints[seg - 1]
      : { t: p1.t - (p2.t - p1.t), x: 2 * p1.x - p2.x, z: 2 * p1.z - p2.z };
  const p3 =
    seg + 2 < n
      ? waypoints[seg + 2]
      : { t: p2.t + (p2.t - p1.t), x: 2 * p2.x - p1.x, z: 2 * p2.z - p1.z };

  const u = clamp01((t - p1.t) / Math.max(1e-5, p2.t - p1.t));
  const uu = u * u;
  const uuu = uu * u;
  const blend = (a: number, b: number, c: number, d: number) =>
    0.5 *
    (2 * b +
      (-a + c) * u +
      (2 * a - 5 * b + 4 * c - d) * uu +
      (-a + 3 * b - 3 * c + d) * uuu);

  return {
    x: blend(p0.x, p1.x, p2.x, p3.x),
    z: blend(p0.z, p1.z, p2.z, p3.z),
  };
}

function sampleRunnerPosition(
  elapsed: number,
  doorAngleRad: number,
  scrollOffset: number,
): {
  x: number;
  y: number;
  z: number;
  recoilSquash: number;
  shoulderRaise: number;
  armPush: number;
  runBlend: number;
  fearAmount: number;
  overrideYaw: number | null;
  forwardLean: number;
} {
  let rawX: number;
  let rawZ: number;
  let y = KITCHEN_RUNNER_START_Y;
  let recoilSquash = 0;
  let shoulderRaise = 0;
  let runBlend = 1;
  let fearAmount = 0;
  let overrideYaw: number | null = null;
  let forwardLean = 0.22;

  if (elapsed < 0.24) {
    // 0.00..0.24s: Instant startled squash/lean-back & step cleanly away from Hero Jonya (1.38, 0.68)
    const recoilPulse =
      elapsed < 0.14
        ? easeOutQuint(remap(elapsed, 0, 0.11))
        : 1 - easeInOutCubic(remap(elapsed, 0.14, 0.24));
    const t = easeOutCubic(remap(elapsed, 0, 0.24));
    rawX = lerp(KITCHEN_RUNNER_START_X, 0.24, t);
    rawZ = lerp(KITCHEN_RUNNER_START_Z, 0.09, t);
    y = KITCHEN_RUNNER_START_Y + Math.sin(remap(elapsed, 0.06, 0.24) * Math.PI) * 0.11;
    recoilSquash = clamp01(recoilPulse);
    shoulderRaise = clamp01(remap(elapsed, 0.03, 0.14)) * (1 - remap(elapsed, 0.18, 0.24) * 0.45);
    runBlend = clamp01(remap(elapsed, 0.14, 0.24) * 0.72);
    fearAmount = clamp01(remap(elapsed, 0.02, 0.08));
    const snapRight = easeOutQuint(remap(elapsed, 0.02, 0.14));
    const whipLeft = easeInOutCubic(remap(elapsed, 0.14, 0.24));
    overrideYaw =
      elapsed < 0.14
        ? lerpAngle(KITCHEN_RUNNER_IDLE_YAW, 1.15, snapRight)
        : lerpAngle(1.15, -1.68, whipLeft);
    forwardLean = lerp(-0.22 * recoilPulse, 0.22, whipLeft);
  } else if (elapsed < LAUNCH_GARDEN_DASH_END_SEC) {
    const pt = evalSplineXZ(RUNNER_SPRINT_WAYPOINTS, elapsed);
    rawX = pt.x;
    rawZ = pt.z;

    // Smooth step down across exterior doorway threshold onto garden ground (y=0)
    y = lerp(KITCHEN_RUNNER_START_Y, 0, easeOutCubic(remap(elapsed, 0.7, 0.92)));
    runBlend = 1;
    fearAmount = elapsed < 0.74 ? 1.0 : lerp(1.0, 0.0, remap(elapsed, 0.74, LAUNCH_GARDEN_DASH_END_SEC));
    shoulderRaise = elapsed < 0.68 ? lerp(0.55, 0.12, remap(elapsed, 0.24, 0.68)) : 0;
    forwardLean = elapsed < 1.5 ? lerp(0.24, 0.28, remap(elapsed, 0.24, 0.8)) : lerp(0.24, 0.0, remap(elapsed, 1.5, LAUNCH_GARDEN_DASH_END_SEC));
  } else {
    return {
      x: 0,
      y: 0,
      z: 0,
      recoilSquash: 0,
      shoulderRaise: 0,
      armPush: 0,
      runBlend: 1,
      fearAmount: 0,
      overrideYaw: Math.PI,
      forwardLean: 0,
    };
  }

  // Door-clearance gate: runner never crosses interior doorway threshold plane before door reaches >= 95°
  if (
    elapsed < 1.4 &&
    doorAngleRad < DOOR_SAFE_OPEN_ANGLE_RAD &&
    rawX < KITCHEN_DOOR_WALL_X + RUNNER_CAPSULE_RADIUS + 0.12
  ) {
    rawX = KITCHEN_DOOR_WALL_X + RUNNER_CAPSULE_RADIUS + 0.12;
  }

  // Kitchen-local steering avoidance against static kitchen/garden geometry (compensates for house scroll offset)
  const localZ = rawZ - scrollOffset;
  const cleared = steerCapsuleClear(
    rawX,
    localZ,
    RUNNER_CAPSULE_RADIUS,
    doorAngleRad,
    KITCHEN_STATIC_OBSTACLES,
    0.02,
  );
  // Keep final snap exact at (0, 0) as cutscene hands off to playing
  const lockBlend = easeInCubic(remap(elapsed, 1.88, LAUNCH_GARDEN_DASH_END_SEC));
  const finalX = lerp(cleared.x, 0, lockBlend);
  const finalZ = lerp(cleared.z + scrollOffset, 0, lockBlend);

  // Latch-side arm reach peaks cleanly as door handle pops (0.42..0.52s)
  const armPush =
    elapsed >= 0.36 && elapsed <= 0.62
      ? easeOutCubic(remap(elapsed, 0.38, 0.45)) * (1 - easeOutCubic(remap(elapsed, 0.48, 0.61)))
      : 0;

  return {
    x: finalX,
    y,
    z: finalZ,
    recoilSquash,
    shoulderRaise,
    armPush,
    runBlend,
    fearAmount,
    overrideYaw,
    forwardLean,
  };
}

function sampleAuntiePosition(
  elapsed: number,
  doorAngleRad: number,
  scrollOffset: number,
  runnerX: number,
  runnerZ: number,
): {
  visible: boolean;
  x: number;
  y: number;
  z: number;
  lungeLean: number;
  mamaseyaRaise: number;
} {
  const visible = elapsed <= 1.88;
  const pt = evalSplineXZ(AUNTIE_CHASE_WAYPOINTS, Math.min(1.88, elapsed));
  let rawX = pt.x;
  let rawZ = pt.z;

  // Forward lunge overshoot on kitchen floor arrival (0.22..0.55s)
  let lungeLean = 0.2;
  if (elapsed < LAUNCH_REACTION_END_SEC) {
    const at = remap(elapsed, 0, LAUNCH_REACTION_END_SEC);
    lungeLean = 0.24 + Math.sin(at * Math.PI) * 0.14;
  } else if (elapsed > 1.24) {
    lungeLean = lerp(0.2, 0.1, remap(elapsed, 1.24, 1.88));
  }

  // Door-clearance gate: Auntie checks door >= 95° and never crosses threshold against an un-opened/rebounding leaf
  if (
    doorAngleRad < DOOR_SAFE_OPEN_ANGLE_RAD &&
    rawX < KITCHEN_DOOR_WALL_X + AUNTIE_CAPSULE_RADIUS + 0.14 &&
    rawX > -2.5
  ) {
    rawX = KITCHEN_DOOR_WALL_X + AUNTIE_CAPSULE_RADIUS + 0.14;
  }

  // Keep minimum separation buffer behind the runner so meshes never overlap or pass through
  const dxFromRunner = rawX - runnerX;
  const dzFromRunner = rawZ - runnerZ;
  const sep = Math.hypot(dxFromRunner, dzFromRunner);
  if (sep < MIN_CHARACTER_SEPARATION_M) {
    if (sep > 1e-4) {
      const push = MIN_CHARACTER_SEPARATION_M - sep;
      rawX += (dxFromRunner / sep) * push;
      rawZ += (dzFromRunner / sep) * push;
    } else {
      rawX = runnerX + MIN_CHARACTER_SEPARATION_M;
    }
  }

  // Kitchen-local steering avoidance against static kitchen/garden geometry
  const localZ = rawZ - scrollOffset;
  const cleared = steerCapsuleClear(
    rawX,
    localZ,
    AUNTIE_CAPSULE_RADIUS,
    doorAngleRad,
    KITCHEN_STATIC_OBSTACLES,
    0.02,
  );

  const y = lerp(KITCHEN_RUNNER_START_Y, 0, easeOutCubic(remap(elapsed, 1.12, 1.32)));
  const mamaseyaRaise =
    elapsed < LAUNCH_REACTION_END_SEC
      ? 0.85 + Math.sin(elapsed * 22) * 0.15
      : elapsed < 1.28
        ? 1.0
        : lerp(1.0, 0.35, remap(elapsed, 1.28, 1.88));

  return {
    visible,
    x: cleared.x,
    y,
    z: cleared.z + scrollOffset,
    lungeLean,
    mamaseyaRaise,
  };
}

export function evaluateLaunchTimeline(
  rawElapsed: number,
  options?: {
    isNarrow?: boolean;
    baseSpeed?: number;
    doorAngleRad?: number;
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
  const effectiveDoorAngleRad =
    options?.doorAngleRad !== undefined
      ? Math.max(0, options.doorAngleRad)
      : doorOpenFactor * KITCHEN_DOOR_OPEN_ANGLE_RAD;
  const doorBurstActive = elapsed >= 0.45 && elapsed <= 0.58;
  const lightingBlend = easeInOutCubic(remap(elapsed, 0.58, 1.56));
  const streetScrollFactor = evaluateStreetScrollFactor(elapsed);
  const streetScrollOffset = evaluateStreetScrollOffset(elapsed, baseSpeed);

  const h = 0.012;
  const tPrev = Math.max(0, elapsed - h);
  const tNext = Math.min(LAUNCH_DURATION_SEC, elapsed + h);
  const span = tNext - tPrev || h;

  const doorPrev =
    options?.doorAngleRad !== undefined
      ? effectiveDoorAngleRad
      : evaluateDoorOpenFactor(tPrev) * KITCHEN_DOOR_OPEN_ANGLE_RAD;
  const doorNext =
    options?.doorAngleRad !== undefined
      ? effectiveDoorAngleRad
      : evaluateDoorOpenFactor(tNext) * KITCHEN_DOOR_OPEN_ANGLE_RAD;

  const scrollPrev = evaluateStreetScrollOffset(tPrev, baseSpeed);
  const scrollNext = evaluateStreetScrollOffset(tNext, baseSpeed);

  // Sample Runner & compute ground-relative velocity + yaw + centrifugal banking
  const rk = sampleRunnerPosition(elapsed, effectiveDoorAngleRad, streetScrollOffset);
  const rkPrev = sampleRunnerPosition(tPrev, doorPrev, scrollPrev);
  const rkNext = sampleRunnerPosition(tNext, doorNext, scrollNext);

  // Ground-relative velocity includes world scroll toward +Z (runner advancing -Z along road)
  const vxGround = (rkNext.x - rkPrev.x) / span;
  const vzGround = (rkNext.z - scrollNext - (rkPrev.z - scrollPrev)) / span;
  const runnerSpeed = elapsed >= LAUNCH_GARDEN_DASH_END_SEC
    ? baseSpeed
    : Math.hypot(vxGround, vzGround);

  const computeYawAt = (
    sample: ReturnType<typeof sampleRunnerPosition>,
    tSample: number,
    dAngle: number,
    sOff: number,
  ): number => {
    if (sample.overrideYaw !== null) return sample.overrideYaw;
    const tA = Math.max(0, tSample - h);
    const tB = Math.min(LAUNCH_DURATION_SEC, tSample + h);
    const pA = sampleRunnerPosition(tA, dAngle, evaluateStreetScrollOffset(tA, baseSpeed));
    const pB = sampleRunnerPosition(tB, dAngle, evaluateStreetScrollOffset(tB, baseSpeed));
    const gvx = pB.x - pA.x;
    const gvz =
      pB.z -
      evaluateStreetScrollOffset(tB, baseSpeed) -
      (pA.z - evaluateStreetScrollOffset(tA, baseSpeed));
    if (Math.hypot(gvx, gvz) < 1e-4) return Math.PI;
    const tangentYaw = Math.atan2(gvx, gvz);
    if (tSample < 0.34) {
      return lerpAngle(-1.68, tangentYaw, easeInOutCubic(remap(tSample, 0.24, 0.34)));
    }
    if (tSample > 1.82) {
      return lerpAngle(tangentYaw, Math.PI, easeInOutCubic(remap(tSample, 1.82, LAUNCH_GARDEN_DASH_END_SEC)));
    }
    // Keep yaw smooth near final lane lock-in
    void sOff;
    return tangentYaw;
  };

  const runnerYaw = computeYawAt(rk, elapsed, effectiveDoorAngleRad, streetScrollOffset);
  const yawPrev = computeYawAt(rkPrev, tPrev, doorPrev, scrollPrev);
  const yawNext = computeYawAt(rkNext, tNext, doorNext, scrollNext);
  const yawRate = angleDelta(yawPrev, yawNext) / span;
  const rawBank = elapsed >= 0.62 && elapsed < 1.92 ? -yawRate * 0.068 : 0;
  const runnerCentrifugalBank = Math.max(-0.34, Math.min(0.34, rawBank));

  // Sample Auntie & ground-relative velocity + yaw
  const ak = sampleAuntiePosition(elapsed, effectiveDoorAngleRad, streetScrollOffset, rk.x, rk.z);
  const akPrev = sampleAuntiePosition(tPrev, doorPrev, scrollPrev, rkPrev.x, rkPrev.z);
  const akNext = sampleAuntiePosition(tNext, doorNext, scrollNext, rkNext.x, rkNext.z);
  const aVx = (akNext.x - akPrev.x) / span;
  const aVz = (akNext.z - scrollNext - (akPrev.z - scrollPrev)) / span;
  const auntieSpeed = Math.hypot(aVx, aVz);
  let auntieYaw = Math.hypot(aVx, aVz) > 1e-3 ? Math.atan2(aVx, aVz) : -Math.PI * 0.5;
  if (elapsed < 0.16) {
    auntieYaw = lerpAngle(-Math.PI * 0.5, auntieYaw, remap(elapsed, 0, 0.16));
  }

  // Cinematic camera spline targets (tracked cleanly by critically-damped springs in world.ts)
  const lobbyCam = getKitchenLobbyCamera(isNarrow);
  const startCam: LaunchVec3 = lobbyCam.pos;
  const startLook: LaunchVec3 = lobbyCam.look;

  let cameraPos: LaunchVec3;
  let cameraLook: LaunchVec3;

  if (elapsed <= LAUNCH_REACTION_END_SEC) {
    const t = easeOutCubic(remap(elapsed, 0, LAUNCH_REACTION_END_SEC));
    cameraPos = {
      x: lerp(startCam.x, isNarrow ? 0.65 : 0.72, t),
      y: lerp(startCam.y, 1.88, t),
      z: lerp(startCam.z, isNarrow ? 5.55 : 4.8, t),
    };
    cameraLook = {
      x: lerp(startLook.x, 0.68, t),
      y: lerp(startLook.y, 1.22, t),
      z: lerp(startLook.z, 0.02, t),
    };
  } else if (elapsed <= 1.22) {
    const t = easeInOutCubic(remap(elapsed, LAUNCH_REACTION_END_SEC, 1.22));
    const p0: LaunchVec3 = startCam;
    const p1: LaunchVec3 = { x: isNarrow ? 0.65 : 0.72, y: 1.88, z: isNarrow ? 5.55 : 4.8 };
    const p2: LaunchVec3 = { x: -2.15, y: 2.02, z: 1.45 };
    const p3: LaunchVec3 = { x: -4.25, y: 2.34, z: 2.9 };
    cameraPos = evalCatmullRomVec3(p0, p1, p2, p3, t);

    cameraLook = {
      x: lerp(0.68, -3.05, t),
      y: lerp(1.22, 1.06, t),
      z: lerp(0.02, -1.25, t),
    };
  } else if (elapsed < LAUNCH_DURATION_SEC) {
    const t = easeOutCubic(remap(elapsed, 1.22, LAUNCH_DURATION_SEC));
    const p0: LaunchVec3 = { x: -0.75, y: 1.92, z: 2.15 };
    const p1: LaunchVec3 = { x: -2.15, y: 2.02, z: 1.45 };
    const p2: LaunchVec3 = { x: GAMEPLAY_CAMERA_POS.x, y: GAMEPLAY_CAMERA_POS.y, z: GAMEPLAY_CAMERA_POS.z };
    const p3: LaunchVec3 = { x: GAMEPLAY_CAMERA_POS.x, y: GAMEPLAY_CAMERA_POS.y + 0.14, z: GAMEPLAY_CAMERA_POS.z + 1.1 };
    cameraPos = evalCatmullRomVec3(p0, p1, p2, p3, t);

    cameraLook = {
      x: lerp(-3.05, GAMEPLAY_CAMERA_LOOK.x, t),
      y: lerp(1.06, GAMEPLAY_CAMERA_LOOK.y, t),
      z: lerp(-1.25, GAMEPLAY_CAMERA_LOOK.z, t),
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
    runnerYaw,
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
    auntieYaw,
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

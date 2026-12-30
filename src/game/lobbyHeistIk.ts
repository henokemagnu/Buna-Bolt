import * as THREE from 'three';
import {
  createScalarSpring,
  KITCHEN_RUNNER_IDLE_YAW,
  resetScalarSpring,
  stepScalarSpring,
} from './cutscene';
import { animateArticulatedHand, type RunnerRig } from './models';

export const LOBBY_HEIST_CYCLE_DURATION = 1.4;
export const LOBBY_HEIST_APPROACH_END = 0.35;
export const LOBBY_HEIST_SCOOP_END = 0.7;
export const LOBBY_HEIST_TRANSFER_END = 1.15;

export const LOBBY_SMIRK_INTERVAL_CYCLES = 5;
export const LOBBY_SMIRK_DURATION = 2.0;

export const LOBBY_MAX_DT = 0.05;

// Exact RunnerRig segment lengths (models.ts)
export const ARM_UPPER_LEN = 0.23;
export const ARM_FOREARM_LEN = 0.23;
export const LEG_THIGH_LEN = 0.4;
export const LEG_SHIN_LEN = 0.37;
export const HIPS_REST_Y = 0.938;
export const LEG_OFFSET_X = 0.13;
export const LEG_OFFSET_Y = -0.05;
export const ANKLE_REST_Y = HIPS_REST_Y + LEG_OFFSET_Y - LEG_THIGH_LEN - LEG_SHIN_LEN; // 0.118m

export type LobbyHeistPhase =
  | 'approach_tear'
  | 'scoop_capture'
  | 'transfer_arc'
  | 'pocket_seat'
  | 'smirking';

export interface LobbyHeistEvents {
  phase: LobbyHeistPhase;
  phaseTime: number;
  tearFlapOpen: number;
  tugFired: boolean;
  depositFired: boolean;
  palmBeansVisible: boolean;
  palmBeansScale: number;
  pocketBulgeValue: number;
  smirkAmount: number;
  cycleCompleted: boolean;
}

export interface LobbyHeistControllerState {
  mode: 'stealing' | 'smirking';
  completedCycles: number;
  cycleElapsed: number;
  smirkElapsed: number;
  beansDepositedCount: number;
  tugFiredInCycle: boolean;
  depositFiredInCycle: boolean;
  pocketBulgeSpring: ReturnType<typeof createScalarSpring>;
  // Smoothly blended previous pose state for zero snaps
  lastPalmBeansVisible: boolean;
}

// Pre-allocated zero-GC math scratchpads
const _vTarget = new THREE.Vector3();
const _vDir = new THREE.Vector3();
const _vPole = new THREE.Vector3();
const _vBendNormal = new THREE.Vector3();
const _vU1 = new THREE.Vector3();
const _vU2 = new THREE.Vector3();
const _vX = new THREE.Vector3();
const _vY = new THREE.Vector3();
const _vZ = new THREE.Vector3();
const _vElbowLocal = new THREE.Vector3();
const _vWristLocal = new THREE.Vector3();
const _mBasis = new THREE.Matrix4();
const _mInvClav = new THREE.Matrix4();
const _qTarget = new THREE.Quaternion();
const _vTearWorld = new THREE.Vector3();
const _vPocketWorld = new THREE.Vector3();
const _vTearClear = new THREE.Vector3();
const _vArcCtrl1 = new THREE.Vector3();
const _vArcCtrl2 = new THREE.Vector3();
const _vHandTarget = new THREE.Vector3();
const _vPocketClear = new THREE.Vector3();
const _vRestLocal = new THREE.Vector3(0.32, 0.72, 0.14);
const _vRestWorld = new THREE.Vector3();
const _vLegTarget = new THREE.Vector3();
const _vHipOffset = new THREE.Vector3();

export function clampHeistDt(dt: number): number {
  if (!Number.isFinite(dt) || dt <= 0) return 0;
  return dt > LOBBY_MAX_DT ? LOBBY_MAX_DT : dt;
}

function smoothstep01(t: number): number {
  const u = Math.max(0, Math.min(1, t));
  return u * u * (3 - 2 * u);
}

function evalCubicBezier(
  out: THREE.Vector3,
  p0: THREE.Vector3,
  p1: THREE.Vector3,
  p2: THREE.Vector3,
  p3: THREE.Vector3,
  t: number,
): THREE.Vector3 {
  const u = 1 - t;
  const tt = t * t;
  const uu = u * u;
  const uuu = uu * u;
  const ttt = tt * t;
  out.x = uuu * p0.x + 3 * uu * t * p1.x + 3 * u * tt * p2.x + ttt * p3.x;
  out.y = uuu * p0.y + 3 * uu * t * p1.y + 3 * u * tt * p2.y + ttt * p3.y;
  out.z = uuu * p0.z + 3 * uu * t * p1.z + 3 * u * tt * p2.z + ttt * p3.z;
  return out;
}

export function createLobbyHeistState(): LobbyHeistControllerState {
  return {
    mode: 'stealing',
    completedCycles: 0,
    cycleElapsed: 0,
    smirkElapsed: 0,
    beansDepositedCount: 0,
    tugFiredInCycle: false,
    depositFiredInCycle: false,
    pocketBulgeSpring: createScalarSpring(0),
    lastPalmBeansVisible: false,
  };
}

export function resetLobbyHeistState(state: LobbyHeistControllerState): void {
  state.mode = 'stealing';
  state.completedCycles = 0;
  state.cycleElapsed = 0;
  state.smirkElapsed = 0;
  state.beansDepositedCount = 0;
  state.tugFiredInCycle = false;
  state.depositFiredInCycle = false;
  state.lastPalmBeansVisible = false;
  resetScalarSpring(state.pocketBulgeSpring, 0);
}

/**
 * Pure analytical 2-bone IK solver for an arm whose upper/forearm segments rest along -Y
 * and whose elbow bends toward +Z under positive elbow flexion (-elbow.rotation.x).
 * Mutates arm.quaternion and elbow.rotation in place with zero GC allocations.
 */
export function solveTwoBoneArmIk(
  clavicle: THREE.Group,
  arm: THREE.Group,
  elbow: THREE.Group,
  targetWorld: THREE.Vector3,
  poleLocalDir: THREE.Vector3,
  upperLen = ARM_UPPER_LEN,
  forearmLen = ARM_FOREARM_LEN,
): { clampedReach: number; targetDist: number; elbowFlexRad: number } {
  clavicle.updateWorldMatrix(true, false);
  _mInvClav.copy(clavicle.matrixWorld).invert();
  _vTarget.copy(targetWorld).applyMatrix4(_mInvClav).sub(arm.position);

  const rawDist = _vTarget.length();
  const minReach = Math.abs(upperLen - forearmLen) + 0.025;
  const maxReach = upperLen + forearmLen - 0.008;
  const d = Math.max(minReach, Math.min(maxReach, rawDist));

  if (rawDist > 1e-5) {
    _vDir.copy(_vTarget).divideScalar(rawDist);
  } else {
    _vDir.set(0, -1, 0);
  }

  // Law of cosines for shoulder angle alpha & elbow interior angle
  const cosAlpha = Math.max(
    -1,
    Math.min(1, (upperLen * upperLen + d * d - forearmLen * forearmLen) / (2 * upperLen * d)),
  );
  const cosBeta = Math.max(
    -1,
    Math.min(
      1,
      (upperLen * upperLen + forearmLen * forearmLen - d * d) / (2 * upperLen * forearmLen),
    ),
  );
  const alpha = Math.acos(cosAlpha);
  const elbowFlexRad = Math.PI - Math.acos(cosBeta);

  // Project pole vector perpendicular to target direction
  const poleDot = _vPole.copy(poleLocalDir).dot(_vDir);
  _vBendNormal.copy(poleLocalDir).addScaledVector(_vDir, -poleDot);
  if (_vBendNormal.lengthSq() < 1e-6) {
    // Stable fallback perpendicular if collinear
    if (Math.abs(_vDir.z) < 0.9) _vBendNormal.set(0, 0, 1);
    else _vBendNormal.set(1, 0, 0);
    const fd = _vBendNormal.dot(_vDir);
    _vBendNormal.addScaledVector(_vDir, -fd);
  }
  _vBendNormal.normalize();

  // Upper-arm direction u1 bends opposite the target's bend plane (+bendNormal pushes elbow out)
  _vU1
    .copy(_vDir)
    .multiplyScalar(Math.cos(alpha))
    .addScaledVector(_vBendNormal, Math.sin(alpha))
    .normalize();

  _vElbowLocal.copy(_vU1).multiplyScalar(upperLen);
  _vWristLocal.copy(_vDir).multiplyScalar(d);
  _vU2.copy(_vWristLocal).sub(_vElbowLocal);
  if (_vU2.lengthSq() < 1e-8) {
    _vU2.copy(_vDir);
  } else {
    _vU2.normalize();
  }

  // Build orthonormal basis for arm:
  //   -Y = u1 (so Y = -u1)
  //   +Z = component of u2 perpendicular to u1 (since Rx(-elbowFlex) maps (0,-1,0) -> (0,-cos, +sin))
  //   +X = Y x Z
  _vY.copy(_vU1).negate();
  const u2DotU1 = _vU2.dot(_vU1);
  _vZ.copy(_vU2).addScaledVector(_vU1, -u2DotU1);
  if (_vZ.lengthSq() < 1e-7) {
    _vZ.copy(_vBendNormal).negate();
  } else {
    _vZ.normalize();
  }
  _vX.crossVectors(_vY, _vZ).normalize();
  _vZ.crossVectors(_vX, _vY).normalize();

  _mBasis.makeBasis(_vX, _vY, _vZ);
  _qTarget.setFromRotationMatrix(_mBasis);

  arm.quaternion.copy(_qTarget);
  elbow.rotation.set(-elbowFlexRad, 0, 0);

  return {
    clampedReach: d,
    targetDist: rawDist,
    elbowFlexRad,
  };
}

/**
 * Keeps both sneakers planted flush on the kitchen tile (y = ANKLE_REST_Y in root space)
 * as the hips crouch and shift horizontally toward the hero coffee sack.
 */
export function solvePlantedLegCrouch(
  rig: RunnerRig,
  hipsX: number,
  hipsY: number,
  hipsZ: number,
  hipsRotZ: number,
  footSpreadX = 0.018,
  leftFootZ = -0.04,
  rightFootZ = 0.06,
): void {
  rig.hips.position.set(hipsX, hipsY, hipsZ);
  rig.hips.rotation.set(0, 0, hipsRotZ);

  const solveLeg = (
    side: -1 | 1,
    leg: THREE.Group,
    knee: THREE.Group,
    ankle: THREE.Group,
    footZ: number,
  ) => {
    const hipLocalX = side * LEG_OFFSET_X;
    const hipLocalY = LEG_OFFSET_Y;
    // Account for pelvis Z-roll offset in root space
    const cR = Math.cos(hipsRotZ);
    const sR = Math.sin(hipsRotZ);
    const hipWorldX = hipsX + hipLocalX * cR - hipLocalY * sR;
    const hipWorldY = hipsY + hipLocalX * sR + hipLocalY * cR;
    const hipWorldZ = hipsZ;

    const footX = side * (LEG_OFFSET_X + footSpreadX);
    const footY = ANKLE_REST_Y;

    _vLegTarget.set(footX - hipWorldX, footY - hipWorldY, footZ - hipWorldZ);
    const dx = _vLegTarget.x;
    const dy = _vLegTarget.y;
    const dz = _vLegTarget.z;
    const horizDist = Math.hypot(dx, dz);
    const dVert = -dy;
    const rawLen = Math.hypot(horizDist, dVert);
    const maxLen = LEG_THIGH_LEN + LEG_SHIN_LEN - 0.006;
    const minLen = 0.25;
    const d = Math.max(minLen, Math.min(maxLen, rawLen));

    const cosThigh = Math.max(
      -1,
      Math.min(
        1,
        (LEG_THIGH_LEN * LEG_THIGH_LEN + d * d - LEG_SHIN_LEN * LEG_SHIN_LEN) /
          (2 * LEG_THIGH_LEN * d),
      ),
    );
    const cosKnee = Math.max(
      -1,
      Math.min(
        1,
        (LEG_THIGH_LEN * LEG_THIGH_LEN + LEG_SHIN_LEN * LEG_SHIN_LEN - d * d) /
          (2 * LEG_THIGH_LEN * LEG_SHIN_LEN),
      ),
    );

    const pitchToFoot = Math.atan2(dz, Math.max(0.05, dVert));
    const thighFwd = Math.acos(cosThigh) + pitchToFoot;
    const kneeFlex = Math.PI - Math.acos(cosKnee);

    // Sideways abduction compensates hipsX shift so sneakers never slide on tile
    const abductZ = Math.atan2(dx, Math.max(0.1, dVert));

    leg.rotation.set(-thighFwd, 0, abductZ - hipsRotZ);
    knee.rotation.set(kneeFlex, 0, 0);
    // Counter-rotate ankle so sole remains level on FLOOR_Y
    ankle.rotation.set(thighFwd - kneeFlex, 0, -abductZ);

    // Keep ground contact shadows directly below planted feet
    _vHipOffset.set(footX, 0.022, footZ);
    if (side === -1) {
      rig.leftFootShadow.position.copy(_vHipOffset);
    } else {
      rig.rightFootShadow.position.copy(_vHipOffset);
    }
  };

  solveLeg(-1, rig.leftLeg, rig.leftKnee, rig.leftAnkle, leftFootZ);
  solveLeg(1, rig.rightLeg, rig.rightKnee, rig.rightAnkle, rightFootZ);
}

/**
 * Pure state-machine advance for the 1.40s contact-locked coffee stealing loop
 * and the 5-cycle 2.0s camera-facing evil smirk pause.
 */
export function advanceLobbyHeistState(
  state: LobbyHeistControllerState,
  rawDt: number,
): LobbyHeistEvents {
  const dt = clampHeistDt(rawDt);
  let tugFired = false;
  let depositFired = false;
  let cycleCompleted = false;

  if (state.mode === 'smirking') {
    state.smirkElapsed += dt;
    const p = Math.min(1, state.smirkElapsed / LOBBY_SMIRK_DURATION);
    const smirkAmount = Math.min(1, Math.sin(p * Math.PI) * 1.35);
    const pocketBounce = Math.max(
      0,
      stepScalarSpring(state.pocketBulgeSpring, 0, 18, 0.58, dt),
    );
    const baseBulge = Math.min(1.0, 0.42 + Math.min(8, state.beansDepositedCount) * 0.075);

    if (state.smirkElapsed >= LOBBY_SMIRK_DURATION) {
      state.mode = 'stealing';
      state.cycleElapsed = 0;
      state.tugFiredInCycle = false;
      state.depositFiredInCycle = false;
    }

    state.lastPalmBeansVisible = false;
    return {
      phase: 'smirking',
      phaseTime: p,
      tearFlapOpen: 0,
      tugFired: false,
      depositFired: false,
      palmBeansVisible: false,
      palmBeansScale: 0,
      pocketBulgeValue: baseBulge + pocketBounce * 0.65,
      smirkAmount,
      cycleCompleted: false,
    };
  }

  state.cycleElapsed += dt;
  const t = Math.min(LOBBY_HEIST_CYCLE_DURATION, state.cycleElapsed);

  let phase: LobbyHeistPhase = 'approach_tear';
  let phaseTime = 0;
  let tearFlapOpen = 0;
  let palmBeansVisible = false;
  let palmBeansScale = 0;

  if (t < LOBBY_HEIST_APPROACH_END) {
    phase = 'approach_tear';
    phaseTime = t / LOBBY_HEIST_APPROACH_END;
    // Fingers part & gently tug burlap flaps wide right before entry
    tearFlapOpen = smoothstep01((phaseTime - 0.52) / 0.48) * 0.9;
    if (phaseTime >= 0.72 && !state.tugFiredInCycle) {
      state.tugFiredInCycle = true;
      tugFired = true;
    }
  } else if (t < LOBBY_HEIST_SCOOP_END) {
    phase = 'scoop_capture';
    phaseTime = (t - LOBBY_HEIST_APPROACH_END) / (LOBBY_HEIST_SCOOP_END - LOBBY_HEIST_APPROACH_END);
    tearFlapOpen = 0.9 + Math.sin(phaseTime * Math.PI) * 0.25;
    if (!state.tugFiredInCycle) {
      state.tugFiredInCycle = true;
      tugFired = true;
    }
    // Palm bean cluster spawns snugly inside the cupped grab once hand plunges in
    palmBeansVisible = phaseTime >= 0.42;
    palmBeansScale = palmBeansVisible ? smoothstep01((phaseTime - 0.42) / 0.32) : 0;
  } else if (t < LOBBY_HEIST_TRANSFER_END) {
    phase = 'transfer_arc';
    phaseTime =
      (t - LOBBY_HEIST_SCOOP_END) / (LOBBY_HEIST_TRANSFER_END - LOBBY_HEIST_SCOOP_END);
    tearFlapOpen = Math.max(0, 0.9 * (1 - smoothstep01(phaseTime / 0.35)));
    palmBeansVisible = true;
    palmBeansScale = 1.0;
  } else {
    phase = 'pocket_seat';
    phaseTime =
      (t - LOBBY_HEIST_TRANSFER_END) / (LOBBY_HEIST_CYCLE_DURATION - LOBBY_HEIST_TRANSFER_END);
    tearFlapOpen = 0;
    // Hide/consume palm bean cluster cleanly right as fingers clear the pocket rim
    palmBeansVisible = phaseTime < 0.34;
    palmBeansScale = palmBeansVisible ? Math.max(0.15, 1 - smoothstep01(phaseTime / 0.34)) : 0;
    if (phaseTime >= 0.3 && !state.depositFiredInCycle) {
      state.depositFiredInCycle = true;
      depositFired = true;
      state.beansDepositedCount += 1;
      state.pocketBulgeSpring.velocity += 3.8;
    }
  }

  const pocketBounce = Math.max(0, stepScalarSpring(state.pocketBulgeSpring, 0, 18, 0.56, dt));
  const baseBulge = Math.min(1.0, 0.42 + Math.min(8, state.beansDepositedCount) * 0.075);

  if (state.cycleElapsed >= LOBBY_HEIST_CYCLE_DURATION) {
    state.cycleElapsed = 0;
    state.tugFiredInCycle = false;
    state.depositFiredInCycle = false;
    state.completedCycles += 1;
    cycleCompleted = true;
    if (state.completedCycles % LOBBY_SMIRK_INTERVAL_CYCLES === 0) {
      state.mode = 'smirking';
      state.smirkElapsed = 0;
    }
  }

  state.lastPalmBeansVisible = palmBeansVisible;

  return {
    phase,
    phaseTime,
    tearFlapOpen,
    tugFired,
    depositFired,
    palmBeansVisible,
    palmBeansScale,
    pocketBulgeValue: baseBulge + pocketBounce * 0.65,
    smirkAmount: 0,
    cycleCompleted,
  };
}

/**
 * Updates the full runner pose (planted feet, crouched hips, leaned torso, head glance,
 * right-arm 2-bone IK locked to Tear Anchor / Transfer Arc / Pocket Anchor, hand curls,
 * palm bean cluster visibility, and pocket bulge deformation).
 */
export function applyLobbyHeistPose(
  rig: RunnerRig,
  state: LobbyHeistControllerState,
  events: LobbyHeistEvents,
  tearAnchorWorld: THREE.Vector3,
  elapsedTime: number,
): void {
  const breath = Math.sin(elapsedTime * 3.1);

  // Drive right-hip pocket bulge & pocket slit visibility
  const bv = Math.max(0.01, events.pocketBulgeValue);
  rig.pocketBulge.scale.set(bv * 1.0, bv * 1.25, bv * 1.08);
  rig.pocketSlitMesh.visible = true;

  // Strictly control palm bean cluster attachment visibility
  rig.palmBeanCluster.visible = events.palmBeansVisible;
  if (events.palmBeansVisible) {
    const s = Math.max(0.01, events.palmBeansScale);
    rig.palmBeanCluster.scale.set(s, s, s);
  }

  if (events.phase === 'smirking') {
    const smEase = Math.sin(events.phaseTime * Math.PI);
    rig.root.rotation.y = THREE.MathUtils.lerp(KITCHEN_RUNNER_IDLE_YAW, 0.16, smEase);

    // Grounded, planted feet with subtle confident weight shift matching pocket_seat end
    solvePlantedLegCrouch(
      rig,
      THREE.MathUtils.lerp(0.02, 0.032, smEase),
      THREE.MathUtils.lerp(HIPS_REST_Y - 0.02, HIPS_REST_Y, smEase) + breath * 0.005,
      0.0,
      0.0,
      THREE.MathUtils.lerp(0.028, 0.022, smEase),
      -0.04,
      THREE.MathUtils.lerp(0.06, 0.05, smEase),
    );

    rig.torso.rotation.x = THREE.MathUtils.lerp(0.12, 0.05, smEase) + breath * 0.012;
    rig.torso.rotation.y = THREE.MathUtils.lerp(-0.04, 0.04, smEase);
    rig.torso.rotation.z = 0;
    rig.leftClavicle.position.y = 0.29;
    rig.rightClavicle.position.y = 0.29;

    // Right hand casually hovering over the bulging pocket using exact IK
    rig.root.updateWorldMatrix(true, true);
    rig.pocketAnchor.getWorldPosition(_vPocketWorld);
    _vPocketClear.set(_vPocketWorld.x + 0.05, _vPocketWorld.y + 0.045, _vPocketWorld.z + 0.05);
    _vPole.set(0.85, -0.1, -0.52).normalize();
    solveTwoBoneArmIk(rig.rightClavicle, rig.rightArm, rig.rightElbow, _vPocketClear, _vPole);
    rig.rightWrist.rotation.set(0.06, 0, 0.06);
    animateArticulatedHand(rig.rightHand, 0.42, 0.95);

    // Left arm relaxed at side
    rig.leftArm.rotation.set(-0.16, 0, -0.14);
    rig.leftElbow.rotation.set(-0.32, 0, 0);
    rig.leftWrist.rotation.set(0.05, 0, 0);
    animateArticulatedHand(rig.leftHand, 0.35, 1.0);

    // Turn head straight to camera lens with conspiratorial smirk
    rig.head.rotation.y = THREE.MathUtils.lerp(0.18, -0.16, smEase);
    rig.head.rotation.x = THREE.MathUtils.lerp(0.12, -0.1, smEase);
    rig.head.rotation.z = 0;
    return;
  }

  // Compute body posture weights across the 4 exact IK stealing phases
  const p = events.phaseTime;
  let reachWeight = 0; // 1 = crouched/leaning toward sack, 0 = upright near pocket
  let pocketWeight = 0; // 1 = focused over pocket
  let handCurl = 0.35;
  let fingerSpread = 1.0;
  let headYaw = 0;
  let headPitch = 0;

  if (events.phase === 'approach_tear') {
    const e = smoothstep01(p);
    reachWeight = e;
    pocketWeight = 0;
    // Fingers part slightly to tug & widen the burlap tear lip
    handCurl = 0.14 + Math.sin(p * Math.PI) * 0.18;
    fingerSpread = 1.24 - e * 0.08;
    headYaw = THREE.MathUtils.lerp(0.18, 0.36, e);
    headPitch = THREE.MathUtils.lerp(0.12, 0.22, e);
  } else if (events.phase === 'scoop_capture') {
    reachWeight = 1;
    pocketWeight = 0;
    // Hand plunges into sack and curls into a firm cupped grab
    const grip = smoothstep01((p - 0.18) / 0.52);
    handCurl = THREE.MathUtils.lerp(0.16, 1.05, grip);
    fingerSpread = THREE.MathUtils.lerp(1.2, 0.72, grip);
    headYaw = 0.36;
    headPitch = 0.22;
  } else if (events.phase === 'transfer_arc') {
    const e = smoothstep01(p);
    reachWeight = 1 - e;
    pocketWeight = e;
    // Tightly cupped palm carries the visible dark-roasted bean cluster along the arc
    handCurl = 1.06;
    fingerSpread = 0.72;
    // Quick look from sack toward hip pocket
    headYaw = THREE.MathUtils.lerp(0.36, 0.18, e);
    headPitch = THREE.MathUtils.lerp(0.22, 0.14, e);
  } else {
    // pocket_seat (1.15 - 1.40s)
    const e = smoothstep01(p);
    reachWeight = 0;
    pocketWeight = 1 - smoothstep01(Math.max(0, (p - 0.45) / 0.55));
    // Open fingers inside pocket rim to release beans, then relax out
    handCurl = p < 0.42 ? THREE.MathUtils.lerp(1.02, 0.26, p / 0.42) : THREE.MathUtils.lerp(0.26, 0.34, (p - 0.42) / 0.58);
    fingerSpread = 0.96;
    // Quick nervous glance toward the kitchen doorway (-X side)
    const glance = Math.sin(e * Math.PI);
    headYaw = THREE.MathUtils.lerp(0.18, -0.34, glance);
    headPitch = THREE.MathUtils.lerp(0.12, -0.05, glance);
  }

  // Grounded weight shift, forward lean & torso twist bringing shoulder cleanly inside 0.46m reach
  const rootYaw = THREE.MathUtils.lerp(KITCHEN_RUNNER_IDLE_YAW, 0.54, reachWeight);
  const hipsX = THREE.MathUtils.lerp(0.02, 0.09, reachWeight);
  const hipsY = THREE.MathUtils.lerp(HIPS_REST_Y - 0.02, HIPS_REST_Y - 0.225, reachWeight) + breath * 0.005;
  const hipsZ = THREE.MathUtils.lerp(0.0, 0.14, reachWeight);
  const hipsRotZ = -reachWeight * 0.04;

  rig.root.rotation.y = rootYaw;
  solvePlantedLegCrouch(
    rig,
    hipsX,
    hipsY,
    hipsZ,
    hipsRotZ,
    0.028,
    THREE.MathUtils.lerp(-0.04, -0.14, reachWeight),
    THREE.MathUtils.lerp(0.06, 0.14, reachWeight),
  );

  rig.torso.rotation.x = THREE.MathUtils.lerp(0.12, 0.88, reachWeight) + pocketWeight * 0.22 + breath * 0.012;
  rig.torso.rotation.y = THREE.MathUtils.lerp(-0.04, -0.05, reachWeight);
  rig.torso.rotation.z = -pocketWeight * 0.26;
  rig.rightClavicle.position.y = 0.29 - reachWeight * 0.01 - pocketWeight * 0.045;
  rig.leftClavicle.position.y = 0.29;

  // Update world matrices AFTER crouch/lean/twist so anchors are frame-accurate!
  rig.root.updateWorldMatrix(true, true);
  rig.pocketAnchor.getWorldPosition(_vPocketWorld);
  _vTearWorld.copy(tearAnchorWorld);

  // Subtle clearance points outside sack tear & outside trouser pocket rim
  _vTearClear.set(_vTearWorld.x - 0.12, _vTearWorld.y + 0.055, _vTearWorld.z + 0.06);
  _vPocketClear.set(_vPocketWorld.x + 0.075, _vPocketWorld.y + 0.075, _vPocketWorld.z + 0.07);
  _vRestWorld.copy(_vRestLocal).applyMatrix4(rig.root.matrixWorld);

  if (events.phase === 'approach_tear') {
    const e = smoothstep01(p);
    // Curved glide from rest -> outside tear -> tug lip
    _vArcCtrl1.copy(_vRestWorld).lerp(_vTearClear, 0.55);
    _vArcCtrl1.y += 0.05;
    evalCubicBezier(_vHandTarget, _vRestWorld, _vArcCtrl1, _vTearClear, _vTearWorld, e);
    // Pull back slightly on approach peak to visually tug burlap lip
    if (p > 0.78) {
      const tug = Math.sin(((p - 0.78) / 0.22) * Math.PI) * 0.025;
      _vHandTarget.x -= tug;
    }
    _vPole.set(0.65, 0.12, -0.75).normalize();
  } else if (events.phase === 'scoop_capture') {
    // Plunge cleanly inside the tear cavity and perform subtle scooping swirl
    const swirl = Math.sin(p * Math.PI * 2) * 0.018;
    const depth = Math.sin(p * Math.PI) * 0.032;
    _vHandTarget.set(
      _vTearWorld.x + depth,
      _vTearWorld.y - Math.sin(p * Math.PI) * 0.022,
      _vTearWorld.z + swirl,
    );
    _vPole.set(0.65, 0.12, -0.75).normalize();
  } else if (events.phase === 'transfer_arc') {
    const e = smoothstep01(p);
    // Clear outward Bezier arc away from burlap lip, visibly displaying palm bean cluster
    _vArcCtrl1.set(_vTearWorld.x - 0.16, _vTearWorld.y + 0.18, _vTearWorld.z + 0.16);
    _vArcCtrl2.set(_vPocketWorld.x + 0.16, _vPocketWorld.y + 0.22, _vPocketWorld.z + 0.18);
    evalCubicBezier(_vHandTarget, _vTearWorld, _vArcCtrl1, _vArcCtrl2, _vPocketClear, e);
    _vPole.set(0.82, 0.08, -0.56).normalize();
  } else {
    // pocket_seat: push inside pocket rim, pause briefly for deposit, then ease out cleanly
    if (p < 0.36) {
      const push = smoothstep01(p / 0.36);
      _vHandTarget.copy(_vPocketClear).lerp(_vPocketWorld, push);
    } else if (p < 0.56) {
      _vHandTarget.copy(_vPocketWorld);
    } else {
      const withdraw = smoothstep01((p - 0.56) / 0.44);
      _vHandTarget.copy(_vPocketWorld).lerp(_vRestWorld, withdraw);
    }
    _vPole.set(0.86, -0.12, -0.49).normalize();
  }

  solveTwoBoneArmIk(rig.rightClavicle, rig.rightArm, rig.rightElbow, _vHandTarget, _vPole);

  // Subtle natural wrist tilt keeping palm cupped upward during transfer arc
  if (events.phase === 'transfer_arc') {
    rig.rightWrist.rotation.set(0.28, -0.22, -0.35);
  } else if (events.phase === 'scoop_capture') {
    rig.rightWrist.rotation.set(0.22, 0.0, -0.18);
  } else {
    rig.rightWrist.rotation.set(0.08 * pocketWeight, 0, -0.08 * reachWeight);
  }
  animateArticulatedHand(rig.rightHand, handCurl, fingerSpread);

  // Counter-balance left arm naturally away from body during crouch
  rig.leftArm.rotation.set(-0.22 - reachWeight * 0.28, 0, -0.16 - reachWeight * 0.16);
  rig.leftElbow.rotation.set(-0.42 - reachWeight * 0.3, 0, 0);
  rig.leftWrist.rotation.set(0.06, 0, 0);
  animateArticulatedHand(rig.leftHand, 0.48 + reachWeight * 0.2, 0.95);

  rig.head.rotation.y = headYaw;
  rig.head.rotation.x = headPitch;
  rig.head.rotation.z = 0;
}

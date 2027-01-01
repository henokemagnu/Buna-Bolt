import type { LaneIndex, ObstacleKind, RunnerOutfitId } from './types.ts';

export type JumpVariant = 'stride_vault' | 'hurdle_tuck' | 'gap_bound' | 'nitro_surge';

export type GroundManeuverVariant =
  | 'low_slide'
  | 'shoulder_roll'
  | 'asphalt_skid'
  | 'fast_fall_slam';

export type LaneSwitchVariant =
  | 'crossover_cut'
  | 'high_speed_swerve'
  | 'feint_snap'
  | 'aerial_drift';

export type LocomotionDustEvent = 'none' | 'skid' | 'crossover' | 'landing' | 'slam';

export const LOCOMOTION_MAX_DT_SEC = 0.05;
export const LOCOMOTION_INPUT_BUFFER_SEC = 0.14;
export const LOCOMOTION_FAST_FALL_BUFFER_SEC = 0.28;
export const LOCOMOTION_ROLL_CHAIN_WINDOW_SEC = 0.9;
export const LOCOMOTION_MAX_CAMERA_BANK_RAD = (3.5 * Math.PI) / 180;
export const LOCOMOTION_STANDING_HEIGHT = 1.78;
export const LOCOMOTION_SLIDE_HEIGHT = 0.84;
export const LOCOMOTION_ROLL_HEIGHT = 0.92;
export const LOCOMOTION_SKID_HEIGHT = 0.88;
export const LOCOMOTION_FAST_FALL_HEIGHT = 1.08;
export const LOCOMOTION_TUCK_BOTTOM_BONUS = 0.16;

export interface LocomotionContextProbe {
  nearestObstacleKind: ObstacleKind | null;
  nearestObstacleZ: number;
  speedNorm: number;
  hasNitro: boolean;
  isAirborne: boolean;
  airborneHeight: number;
}

export interface LocomotionColliderProfile {
  bottomY: number;
  height: number;
  centerY: number;
  halfWidth: number;
  canClearLowBarrier: boolean;
  canClearOverheadArch: boolean;
}

export interface OutfitClothSafetyLimits {
  clothPitchMin: number;
  clothPitchMax: number;
  clothRollMax: number;
  hairPitchMax: number;
  hairRollMax: number;
  skirtDampFactor: number;
}

export interface LocomotionSecondaryTargets {
  clothLagX: number;
  clothLagZ: number;
  hairLagX: number;
  hairLagZ: number;
}

export interface LocomotionState {
  jumpVariant: JumpVariant;
  groundVariant: GroundManeuverVariant;
  laneVariant: LaneSwitchVariant;
  activeMode: 'run' | 'jump' | 'slide';
  blendWeight: number;
  variantTime: number;
  downChainCount: number;
  downChainCooldown: number;
  feintSnapActive: boolean;
  wasFastFalling: boolean;
  dustAccumSec: number;
  cameraBankTargetRad: number;
  previousLane: LaneIndex;
  previousDodgeDir: -1 | 0 | 1;
  collider: LocomotionColliderProfile;
  secondaryTargets: LocomotionSecondaryTargets;
}

export function clampLocomotionDt(dt: number): number {
  if (!Number.isFinite(dt) || dt <= 0) return 0;
  return Math.min(LOCOMOTION_MAX_DT_SEC, dt);
}

export function expBlendFactor(rate: number, dt: number): number {
  const safeDt = clampLocomotionDt(dt);
  if (safeDt <= 0 || rate <= 0) return 0;
  return 1 - Math.exp(-rate * safeDt);
}

export function createStandingCollider(runnerY = 0): LocomotionColliderProfile {
  const bottomY = Math.max(0, runnerY);
  const height = LOCOMOTION_STANDING_HEIGHT;
  return {
    bottomY,
    height,
    centerY: bottomY + height * 0.5,
    halfWidth: 0.42,
    canClearLowBarrier: bottomY >= 0.95,
    canClearOverheadArch: false,
  };
}

export function createInitialLocomotionState(): LocomotionState {
  return {
    jumpVariant: 'stride_vault',
    groundVariant: 'low_slide',
    laneVariant: 'crossover_cut',
    activeMode: 'run',
    blendWeight: 1,
    variantTime: 0,
    downChainCount: 0,
    downChainCooldown: 0,
    feintSnapActive: false,
    wasFastFalling: false,
    dustAccumSec: 0,
    cameraBankTargetRad: 0,
    previousLane: 1,
    previousDodgeDir: 0,
    collider: createStandingCollider(0),
    secondaryTargets: {
      clothLagX: 0,
      clothLagZ: 0,
      hairLagX: 0,
      hairLagZ: 0,
    },
  };
}

export function resetLocomotionState(
  state: LocomotionState,
  lane: LaneIndex = 1,
): void {
  state.jumpVariant = 'stride_vault';
  state.groundVariant = 'low_slide';
  state.laneVariant = 'crossover_cut';
  state.activeMode = 'run';
  state.blendWeight = 1;
  state.variantTime = 0;
  state.downChainCount = 0;
  state.downChainCooldown = 0;
  state.feintSnapActive = false;
  state.wasFastFalling = false;
  state.dustAccumSec = 0;
  state.cameraBankTargetRad = 0;
  state.previousLane = lane;
  state.previousDodgeDir = 0;
  state.collider.bottomY = 0;
  state.collider.height = LOCOMOTION_STANDING_HEIGHT;
  state.collider.centerY = LOCOMOTION_STANDING_HEIGHT * 0.5;
  state.collider.halfWidth = 0.42;
  state.collider.canClearLowBarrier = false;
  state.collider.canClearOverheadArch = false;
  state.secondaryTargets.clothLagX = 0;
  state.secondaryTargets.clothLagZ = 0;
  state.secondaryTargets.hairLagX = 0;
  state.secondaryTargets.hairLagZ = 0;
}

export function selectJumpVariant(ctx: LocomotionContextProbe): JumpVariant {
  if (ctx.hasNitro) {
    return 'nitro_surge';
  }
  const hasObstacleInHorizon =
    ctx.nearestObstacleKind !== null &&
    ctx.nearestObstacleZ >= -11.5 &&
    ctx.nearestObstacleZ <= 1.1;
  if (
    hasObstacleInHorizon &&
    (ctx.nearestObstacleKind === 'stacked_burlap' ||
      ctx.nearestObstacleKind === 'bajaj_parked' ||
      (ctx.nearestObstacleKind === 'market_cart' && ctx.nearestObstacleZ >= -8.0))
  ) {
    return 'hurdle_tuck';
  }
  if (
    ctx.speedNorm >= 0.5 ||
    ctx.nearestObstacleKind === null ||
    ctx.nearestObstacleZ < -14.0
  ) {
    return 'gap_bound';
  }
  return 'stride_vault';
}

export function selectGroundManeuverVariant(
  ctx: LocomotionContextProbe,
  chainCount: number,
  fromFastFall: boolean,
): GroundManeuverVariant {
  if (ctx.isAirborne && ctx.airborneHeight > 0.05) {
    return 'fast_fall_slam';
  }
  const hasLowArchAhead =
    ctx.nearestObstacleKind === 'woven_arch' &&
    ctx.nearestObstacleZ >= -11.5 &&
    ctx.nearestObstacleZ <= 1.3;
  if (hasLowArchAhead) {
    return 'low_slide';
  }
  if (fromFastFall || chainCount >= 2) {
    return 'shoulder_roll';
  }
  if (ctx.speedNorm >= 0.55 || ctx.hasNitro) {
    return 'asphalt_skid';
  }
  return 'low_slide';
}

export function selectLaneSwitchVariant(
  isAirborne: boolean,
  reversingPriorCut: boolean,
  speedNorm: number,
  hasNitro: boolean,
): LaneSwitchVariant {
  if (isAirborne) {
    return 'aerial_drift';
  }
  if (reversingPriorCut) {
    return 'feint_snap';
  }
  if (speedNorm >= 0.45 || hasNitro) {
    return 'high_speed_swerve';
  }
  return 'crossover_cut';
}

export function getOutfitClothSafetyLimits(
  outfitId: RunnerOutfitId,
): OutfitClothSafetyLimits {
  if (outfitId === 'outfit_2') {
    // Tibeb Streetwear hoodie hem: crisp, tighter bounds prevent thigh/pocket pass-through
    return {
      clothPitchMin: -0.14,
      clothPitchMax: 0.42,
      clothRollMax: 0.24,
      hairPitchMax: 0.24,
      hairRollMax: 0.16,
      skirtDampFactor: 0.58,
    };
  }
  if (outfitId === 'outfit_3') {
    // Royal-plum tibeb set with woven scarf/stole: balanced drape with strict thigh/torso clamp
    return {
      clothPitchMin: -0.16,
      clothPitchMax: 0.52,
      clothRollMax: 0.3,
      hairPitchMax: 0.28,
      hairRollMax: 0.18,
      skirtDampFactor: 0.72,
    };
  }
  // Default Royal Shemma: expressive netela tail & tunic skirt while protecting inner leg clearance
  return {
    clothPitchMin: -0.18,
    clothPitchMax: 0.58,
    clothRollMax: 0.34,
    hairPitchMax: 0.3,
    hairRollMax: 0.2,
    skirtDampFactor: 0.8,
  };
}

export function clampNumber(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

export function computeLocomotionCollider(
  out: LocomotionColliderProfile,
  params: {
    mode: 'run' | 'jump' | 'slide';
    runnerY: number;
    jumpVariant: JumpVariant;
    groundVariant: GroundManeuverVariant;
    laneVariant: LaneSwitchVariant;
    fastDropping: boolean;
    slideProgress: number;
    jumpProgress: number;
  },
): LocomotionColliderProfile {
  const baseY = Math.max(0, params.runnerY);
  if (params.mode === 'slide') {
    const p = clampNumber(params.slideProgress, 0, 1);
    const exitBlend = p > 0.82 ? (p - 0.82) / 0.18 : 0;
    const baseHeight =
      params.groundVariant === 'shoulder_roll'
        ? LOCOMOTION_ROLL_HEIGHT
        : params.groundVariant === 'asphalt_skid'
          ? LOCOMOTION_SKID_HEIGHT
          : LOCOMOTION_SLIDE_HEIGHT;
    const height = baseHeight + (LOCOMOTION_STANDING_HEIGHT - baseHeight) * exitBlend * exitBlend;
    out.bottomY = baseY;
    out.height = height;
    out.centerY = baseY + height * 0.5;
    out.halfWidth = params.laneVariant === 'feint_snap' ? 0.38 : 0.41;
    out.canClearLowBarrier = baseY >= 0.95;
    out.canClearOverheadArch = baseY < 0.3 && p < 0.92;
    return out;
  }

  if (params.mode === 'jump') {
    if (params.fastDropping && baseY > 0.05) {
      out.bottomY = baseY;
      out.height = LOCOMOTION_FAST_FALL_HEIGHT;
      out.centerY = baseY + out.height * 0.5;
      out.halfWidth = 0.38;
      out.canClearLowBarrier = baseY >= 0.9;
      out.canClearOverheadArch = false;
      return out;
    }
    const tuckPhase = Math.sin(clampNumber(params.jumpProgress, 0, 1) * Math.PI);
    const tuckBonus =
      params.jumpVariant === 'hurdle_tuck'
        ? LOCOMOTION_TUCK_BOTTOM_BONUS * tuckPhase
        : params.jumpVariant === 'nitro_surge'
          ? 0.08 * tuckPhase
          : params.jumpVariant === 'gap_bound'
            ? 0.06 * tuckPhase
            : 0.03 * tuckPhase;
    out.bottomY = baseY + tuckBonus;
    out.height = Math.max(1.15, LOCOMOTION_STANDING_HEIGHT - tuckBonus * 1.4);
    out.centerY = out.bottomY + out.height * 0.5;
    out.halfWidth = params.laneVariant === 'aerial_drift' ? 0.39 : 0.41;
    out.canClearLowBarrier = out.bottomY >= 0.95;
    out.canClearOverheadArch = false;
    return out;
  }

  out.bottomY = baseY;
  out.height = LOCOMOTION_STANDING_HEIGHT;
  out.centerY = baseY + LOCOMOTION_STANDING_HEIGHT * 0.5;
  out.halfWidth = params.laneVariant === 'feint_snap' ? 0.39 : 0.42;
  out.canClearLowBarrier = baseY >= 0.95;
  out.canClearOverheadArch = false;
  return out;
}

export function stepLocomotionController(
  state: LocomotionState,
  params: {
    dt: number;
    mode: 'run' | 'jump' | 'slide';
    runnerY: number;
    lane: LaneIndex;
    dodgeDir: -1 | 0 | 1;
    dodgeProgress: number;
    laneVelocity: number;
    speedNorm: number;
    hasNitro: boolean;
    fastDropping: boolean;
    slideProgress: number;
    jumpProgress: number;
    landed: boolean;
    jumpedFromBuffer: boolean;
    slidFromBuffer: boolean;
    crossedLaneTriggered: boolean;
    reversingPriorCut: boolean;
    outfitId: RunnerOutfitId;
    contextProbe: LocomotionContextProbe;
  },
): LocomotionDustEvent {
  const dt = clampLocomotionDt(params.dt);
  let dustEvent: LocomotionDustEvent = 'none';

  if (state.downChainCooldown > 0) {
    state.downChainCooldown = Math.max(0, state.downChainCooldown - dt);
    if (state.downChainCooldown === 0) {
      state.downChainCount = 0;
    }
  }

  const wasAirborneFastFall = state.wasFastFalling || params.fastDropping;
  const modeChanged = params.mode !== state.activeMode;
  if (modeChanged) {
    state.activeMode = params.mode;
    state.variantTime = 0;
    state.blendWeight = 0;
    if (params.mode === 'jump') {
      state.jumpVariant = selectJumpVariant(params.contextProbe);
    } else if (params.mode === 'slide') {
      state.groundVariant = selectGroundManeuverVariant(
        params.contextProbe,
        state.downChainCount,
        wasAirborneFastFall || params.slidFromBuffer,
      );
      if (!params.landed) {
        state.wasFastFalling = false;
      }
      state.dustAccumSec = 0;
    } else if (params.mode === 'run') {
      state.feintSnapActive = false;
    }
  } else {
    state.variantTime += dt;
  }

  if (params.jumpedFromBuffer) {
    state.jumpVariant = selectJumpVariant(params.contextProbe);
    state.blendWeight = 0;
    state.variantTime = 0;
    state.wasFastFalling = false;
  }

  if (params.fastDropping && params.mode === 'jump') {
    state.wasFastFalling = true;
    state.groundVariant = 'fast_fall_slam';
  }

  if (params.landed) {
    dustEvent = wasAirborneFastFall ? 'slam' : 'landing';
    if (params.slidFromBuffer && !modeChanged) {
      state.groundVariant = selectGroundManeuverVariant(
        params.contextProbe,
        state.downChainCount,
        wasAirborneFastFall,
      );
      state.variantTime = 0;
      state.blendWeight = 0;
    }
    state.wasFastFalling = false;
  }

  // Smooth exponential transition weight so cancels never snap abruptly
  state.blendWeight = Math.min(1, state.blendWeight + (1 - state.blendWeight) * expBlendFactor(18, dt));

  if (params.crossedLaneTriggered || params.lane !== state.previousLane) {
    state.laneVariant = selectLaneSwitchVariant(
      params.mode === 'jump',
      params.reversingPriorCut,
      params.speedNorm,
      params.hasNitro,
    );
    state.feintSnapActive = state.laneVariant === 'feint_snap';
    state.previousLane = params.lane;
    if (params.mode === 'run' && dustEvent === 'none') {
      dustEvent = 'crossover';
    }
  } else if (params.mode === 'jump' && params.dodgeDir !== 0) {
    state.laneVariant = 'aerial_drift';
  } else if (params.dodgeDir === 0) {
    state.feintSnapActive = false;
  }
  state.previousDodgeDir = params.dodgeDir;

  // Periodic subtle dust emission during extended asphalt slides / shoulder rolls
  if (params.mode === 'slide' && params.runnerY <= 0.06 && params.slideProgress < 0.78) {
    const interval =
      state.groundVariant === 'asphalt_skid'
        ? 0.08
        : state.groundVariant === 'low_slide'
          ? 0.11
          : 0.16;
    state.dustAccumSec += dt;
    if (state.dustAccumSec >= interval && dustEvent === 'none') {
      state.dustAccumSec = 0;
      dustEvent = 'skid';
    }
  } else {
    state.dustAccumSec = 0;
  }

  // Compute subtle critically-damped camera bank target strictly capped at 3.5 deg
  let rawBank = 0;
  if (params.dodgeDir !== 0 && params.dodgeProgress > 0 && params.dodgeProgress < 1) {
    const envelope = Math.sin(clampNumber(params.dodgeProgress, 0, 1) * Math.PI);
    const scale =
      state.laneVariant === 'high_speed_swerve'
        ? 1.0
        : state.laneVariant === 'feint_snap'
          ? 0.85
          : state.laneVariant === 'aerial_drift'
            ? 0.45
            : 0.62;
    rawBank = -params.dodgeDir * LOCOMOTION_MAX_CAMERA_BANK_RAD * scale * envelope;
  } else if (Math.abs(params.laneVelocity) > 0.35) {
    rawBank = -clampNumber(params.laneVelocity * 0.0042, -1, 1) * LOCOMOTION_MAX_CAMERA_BANK_RAD * 0.7;
  }
  state.cameraBankTargetRad = clampNumber(
    rawBank,
    -LOCOMOTION_MAX_CAMERA_BANK_RAD,
    LOCOMOTION_MAX_CAMERA_BANK_RAD,
  );

  // Sync dynamic collider silhouette to active variant
  computeLocomotionCollider(state.collider, {
    mode: params.mode,
    runnerY: params.runnerY,
    jumpVariant: state.jumpVariant,
    groundVariant: state.groundVariant,
    laneVariant: state.laneVariant,
    fastDropping: params.fastDropping,
    slideProgress: params.slideProgress,
    jumpProgress: params.jumpProgress,
  });

  // Compute outfit-safe secondary cloth/hair targets clamped to prevent leg/torso clipping
  const limits = getOutfitClothSafetyLimits(params.outfitId);
  let targetClothX = 0.16 + params.speedNorm * 0.24 + (params.hasNitro ? 0.12 : 0);
  let targetClothZ = -clampNumber(params.laneVelocity * 0.025, -0.35, 0.35);
  let targetHairX = 0.08 + params.speedNorm * 0.14 + (params.hasNitro ? 0.08 : 0);
  let targetHairZ = targetClothZ * 0.52;

  if (params.mode === 'slide') {
    if (state.groundVariant === 'shoulder_roll') {
      targetClothX = 0.28;
      targetClothZ *= 0.4;
      targetHairX = 0.12;
    } else if (state.groundVariant === 'asphalt_skid') {
      targetClothX = 0.46;
      targetHairX = 0.2;
    } else {
      targetClothX = 0.34;
      targetHairX = 0.16;
    }
  } else if (params.mode === 'jump') {
    if (params.fastDropping) {
      targetClothX = 0.18;
      targetHairX = -0.06;
    } else if (state.jumpVariant === 'hurdle_tuck') {
      targetClothX = 0.32;
    } else if (state.jumpVariant === 'nitro_surge') {
      targetClothX = 0.56;
      targetHairX = 0.26;
    }
  }

  state.secondaryTargets.clothLagX = clampNumber(
    targetClothX * limits.skirtDampFactor,
    limits.clothPitchMin,
    limits.clothPitchMax,
  );
  state.secondaryTargets.clothLagZ = clampNumber(
    targetClothZ * limits.skirtDampFactor,
    -limits.clothRollMax,
    limits.clothRollMax,
  );
  state.secondaryTargets.hairLagX = clampNumber(
    targetHairX,
    -limits.hairPitchMax * 0.5,
    limits.hairPitchMax,
  );
  state.secondaryTargets.hairLagZ = clampNumber(
    targetHairZ,
    -limits.hairRollMax,
    limits.hairRollMax,
  );

  return dustEvent;
}

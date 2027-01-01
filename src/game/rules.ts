import type {
  ActivePowerUpSlot,
  ActivePowerUpState,
  CollectibleKind,
  IdleEmoteId,
  LaneIndex,
  ObstacleKind,
  PlayerUpgrades,
  PowerUpStackState,
  PowerUpType,
  SiniMultiplierValue,
  SurpriseBoxReward,
} from './types.ts';
import {
  clampLocomotionDt,
  LOCOMOTION_FAST_FALL_BUFFER_SEC,
  LOCOMOTION_INPUT_BUFFER_SEC,
  type LocomotionColliderProfile,
} from './locomotion.ts';

export const LANE_POSITIONS: readonly [number, number, number] = [-2.55, 0, 2.55];
export const BASE_SPEED = 14.0;
export const SPEED_STEP_PER_MINUTE = 1.1;
export const DIFFICULTY_STEP_INTERVAL_SEC = 120;
export const DISTANCE_MILESTONE_METERS = 1000;
export const MILESTONE_SPEED_STEP_MULTIPLIER = 1.05; // +5% compound base speed per 1000m milestone
export const MILESTONE_OBSTACLE_DENSITY_STEP = 0.01; // +1% obstacle appearance rate per 1000m milestone
export const JEBENA_NITRO_SPEED_MULTIPLIER = 2.0;
export const SINI_ROW_SPACING = 1.85;
export const SINI_BRIDGE_MIN_SPACING = 1.0;
export const SINI_BRIDGE_MAX_SPACING = 3.0;
export const SINI_MIN_STREAK = 3;
export const SINI_MAX_STREAK = 5;
export const SINI_PRIMARY_SPAWN_CHANCE = 0.363; // +10% over 0.33
export const SINI_BRIDGE_SPAWN_CHANCE = 0.363; // +10% over 0.33
export const SINI_ABUNDANCE_STEP_METERS = 1000;
export const SINI_ABUNDANCE_STEP_MULTIPLIER = 1.02; // +2% per 1000m run
export const JUMP_VELOCITY = 12.6;
export const GRAVITY = 34.0;
export const SLIDE_DURATION = 0.68;
export const DODGE_DURATION = 0.14; // ~8 frames at 60fps for crisp 6-10 frame lane snap
export const DODGE_SETTLE_DURATION = 0.08; // ~5 frames overshoot bank snap-back wobble
export const JUMP_ANTICIPATION_DURATION = 0.045; // ~2 frames takeoff compression snap
export const LAND_RECOVERY_DURATION = 0.09; // ~5 frames deep touchdown squash recovery
export const STUMBLE_DURATION = 0.36; // full impact + scramble + 8-12 frame upright recovery
export const STUMBLE_JITTER_DURATION = 0.045; // ~2-3 frames runner-local hit-stop jitter
export const IDLE_EMOTE_THRESHOLD_SEC = 10.0;
export const REKEBOT_AIR_Y = 2.55;
export const POWERUP_AIR_Y = 2.55;
export const POWERUP_GROUND_Y = 0.95;
export const REKEBOT_BASE_INTERVAL_METERS = 1000;
export const REKEBOT_INTERVAL_STEP_METERS = 50;
export const REKEBOT_MIN_INTERVAL_METERS = 200;

export function getPowerUpSpawnY(_type: PowerUpType): number {
  return POWERUP_AIR_Y;
}

export function getRekebotSpawnIntervalMeters(multiplierLevel: number): number {
  const mult = Math.max(1, Math.floor(multiplierLevel));
  return Math.max(
    REKEBOT_MIN_INTERVAL_METERS,
    REKEBOT_BASE_INTERVAL_METERS - (mult - 1) * REKEBOT_INTERVAL_STEP_METERS,
  );
}

export const POWERUP_DURATIONS: Record<PowerUpType, number> = {
  buna_magnet: 8.0,
  jebena_boost: 5.0,
  teff_shield: 10.0,
};

export const POWERUP_MAX_LEVEL = 5;

export const POWERUP_UPGRADE_COSTS: readonly number[] = [
  250,  // Level 0 -> 1
  500,  // Level 1 -> 2
  1000, // Level 2 -> 3
  2000, // Level 3 -> 4
  4000, // Level 4 -> 5
];

export const POWERUP_STEP_BONUS: Record<PowerUpType, number> = {
  buna_magnet: 5,
  jebena_boost: 5,
  teff_shield: 5,
};

export function getPowerUpDuration(type: PowerUpType, level = 0): number {
  const base = POWERUP_DURATIONS[type];
  const safeLevel = Math.max(0, Math.min(POWERUP_MAX_LEVEL, Math.floor(level)));
  return base + safeLevel * POWERUP_STEP_BONUS[type];
}

export function getPowerUpUpgradeCost(currentLevel: number): number | null {
  const safeLevel = Math.max(0, Math.floor(currentLevel));
  if (safeLevel >= POWERUP_MAX_LEVEL) return null;
  return POWERUP_UPGRADE_COSTS[safeLevel] ?? null;
}

export const SURPRISE_BOX_COST_SINI = 300;
export const SURPRISE_BOX_AIR_Y = 2.55;

export const UPGRADE_MAX_TIER = 5;

export const UPGRADE_COSTS: readonly number[] = [
  250,  // Tier 0 -> 1
  500,  // Tier 1 -> 2
  1000, // Tier 2 -> 3
  2000, // Tier 3 -> 4
  4000, // Tier 4 -> 5
];

export const DEFAULT_PLAYER_UPGRADES: PlayerUpgrades = {
  multiplierSiniTier: 0,
  surpriseBoxCadenceTier: 0,
  powerUpAbundanceTier: 0,
};

export function clampUpgradeTier(tier: unknown): number {
  const num = Number(tier);
  if (!Number.isFinite(num)) return 0;
  return Math.max(0, Math.min(UPGRADE_MAX_TIER, Math.floor(num)));
}

export function getUpgradeCost(currentTier: number): number | null {
  const safeTier = Math.max(0, Math.floor(currentTier));
  if (safeTier >= UPGRADE_MAX_TIER) return null;
  return UPGRADE_COSTS[safeTier] ?? null;
}

export const MULTIPLIER_SINI_WAVE_PROBABILITY = 0.4;

export interface MultiplierSiniTierSpec {
  tier: number;
  maxMultiplier: SiniMultiplierValue;
  primaryThresholdMeters: number | null;
  redThresholdMeters: number | null;
  blueThresholdMeters: number | null;
}

export const MULTIPLIER_SINI_TIERS: readonly MultiplierSiniTierSpec[] = [
  { tier: 0, maxMultiplier: 1, primaryThresholdMeters: null, redThresholdMeters: null, blueThresholdMeters: null },
  { tier: 1, maxMultiplier: 2, primaryThresholdMeters: 2500, redThresholdMeters: 2500, blueThresholdMeters: null },
  { tier: 2, maxMultiplier: 2, primaryThresholdMeters: 2000, redThresholdMeters: 2000, blueThresholdMeters: null },
  { tier: 3, maxMultiplier: 3, primaryThresholdMeters: 3000, redThresholdMeters: 2000, blueThresholdMeters: 3000 },
  { tier: 4, maxMultiplier: 3, primaryThresholdMeters: 2500, redThresholdMeters: 2000, blueThresholdMeters: 2500 },
  { tier: 5, maxMultiplier: 3, primaryThresholdMeters: 2000, redThresholdMeters: 2000, blueThresholdMeters: 2000 },
];

export function getMultiplierSiniRule(tier: number): MultiplierSiniTierSpec {
  const safeTier = clampUpgradeTier(tier);
  return MULTIPLIER_SINI_TIERS[safeTier] ?? MULTIPLIER_SINI_TIERS[0];
}

export function resolveActiveSiniMultiplierForDistance(
  tier: number,
  distanceMeters: number,
): SiniMultiplierValue {
  const rule = getMultiplierSiniRule(tier);
  const dist = Math.max(0, distanceMeters);
  if (rule.blueThresholdMeters !== null && dist >= rule.blueThresholdMeters) {
    return 3;
  }
  if (rule.redThresholdMeters !== null && dist >= rule.redThresholdMeters) {
    return 2;
  }
  return 1;
}

export function pickSiniCollectibleMultiplier(
  tier: number,
  distanceMeters: number,
  rng: () => number = Math.random,
): SiniMultiplierValue {
  const rule = getMultiplierSiniRule(tier);
  const dist = Math.max(0, distanceMeters);
  const hasRed = rule.redThresholdMeters !== null && dist >= rule.redThresholdMeters;
  const hasBlue = rule.blueThresholdMeters !== null && dist >= rule.blueThresholdMeters;

  if (!hasRed && !hasBlue) {
    return 1;
  }

  const roll = rng();
  // Standard 40% probability for a cup to be boosted, 60% standard 1x Yellow
  if (roll >= MULTIPLIER_SINI_WAVE_PROBABILITY) {
    return 1;
  }

  // If both 2x Red and 3x Blue are unlocked, mix all (1x, 2x, 3x) in rows.
  // Weighted so 2x Red is more common (60% of boosted cups = 24% of all cups)
  // and 3x Blue is rarer (40% of boosted cups = 16% of all cups).
  if (hasRed && hasBlue) {
    return roll < 0.24 ? 2 : 3;
  }

  // If only 2x Red is unlocked
  if (hasRed) {
    return 2;
  }

  // If only 3x Blue is unlocked
  return 3;
}

export const SURPRISE_BOX_INTERVALS_METERS: readonly number[] = [
  5000, // Tier 0 (Baseline)
  4000, // Tier 1
  3000, // Tier 2
  2000, // Tier 3
  1500, // Tier 4
  1000, // Tier 5 (Max)
];

export function getSurpriseBoxIntervalMeters(tier: number): number {
  const safeTier = clampUpgradeTier(tier);
  return SURPRISE_BOX_INTERVALS_METERS[safeTier] ?? SURPRISE_BOX_INTERVALS_METERS[0];
}

export const POWERUP_BASE_SPAWN_CHANCE = 0.14;
export const POWERUP_ABUNDANCE_STEP = 0.05;

/**
 * Relative spawn weights when a power-up slot rolls.
 * Sefed (teff_shield) is reduced by 50% compared to the original
 * 1/3 equal share (1/3 -> 1/6 = 2/12), while total power-up drop cadence
 * remains unchanged (buna_magnet 5/12, jebena_boost 5/12, teff_shield 2/12).
 */
export const POWERUP_SPAWN_WEIGHTS: Readonly<Record<PowerUpType, number>> = {
  buna_magnet: 5,
  jebena_boost: 5,
  teff_shield: 2,
};

export const POWERUP_ALL_TYPES: readonly PowerUpType[] = [
  'buna_magnet',
  'jebena_boost',
  'teff_shield',
];

export function pickPowerUpType(
  rng: () => number = Math.random,
  activePowerUpTypes: readonly PowerUpType[] = [],
): PowerUpType | null {
  const activeSet = new Set(activePowerUpTypes);
  const eligible = POWERUP_ALL_TYPES.filter((type) => !activeSet.has(type));
  if (eligible.length === 0) {
    return null;
  }
  if (eligible.length === 1) {
    return eligible[0];
  }
  const totalWeight = eligible.reduce((sum, type) => sum + POWERUP_SPAWN_WEIGHTS[type], 0);
  let roll = rng() * totalWeight;
  for (const type of eligible) {
    const weight = POWERUP_SPAWN_WEIGHTS[type];
    if (roll < weight) {
      return type;
    }
    roll -= weight;
  }
  return eligible[eligible.length - 1];
}

export function getPowerUpSpawnChance(tier: number): number {
  const safeTier = clampUpgradeTier(tier);
  return Math.min(1, Number((POWERUP_BASE_SPAWN_CHANCE + safeTier * POWERUP_ABUNDANCE_STEP).toFixed(4)));
}

export interface SurpriseBoxLootEntry {
  weight: number;
  reward: SurpriseBoxReward;
}

export const SURPRISE_BOX_LOOT_TABLE: readonly SurpriseBoxLootEntry[] = [
  { weight: 26, reward: { type: 'sini', amount: 300, rarity: 'common', label: '300 Sini' } },
  { weight: 20, reward: { type: 'sini', amount: 400, rarity: 'uncommon', label: '400 Sini' } },
  { weight: 15, reward: { type: 'sini', amount: 500, rarity: 'uncommon', label: '500 Sini' } },
  { weight: 11, reward: { type: 'sini', amount: 600, rarity: 'rare', label: '600 Sini' } },
  { weight: 7, reward: { type: 'sini', amount: 700, rarity: 'rare', label: '700 Sini' } },
  { weight: 5, reward: { type: 'sini', amount: 800, rarity: 'epic', label: '800 Sini' } },
  { weight: 3, reward: { type: 'sini', amount: 900, rarity: 'epic', label: '900 Sini' } },
  { weight: 1.5, reward: { type: 'sini', amount: 1000, rarity: 'legendary', label: '1,000 Sini' } },
  { weight: 7, reward: { type: 'rekebot', amount: 1, rarity: 'uncommon', label: '1 Rekebot' } },
  { weight: 3.5, reward: { type: 'rekebot', amount: 2, rarity: 'rare', label: '2 Rekebots' } },
  { weight: 1.0, reward: { type: 'rekebot', amount: 3, rarity: 'legendary', label: '3 Rekebots' } },
];

export function rollSurpriseBoxReward(rng: () => number = Math.random): SurpriseBoxReward {
  const totalWeight = SURPRISE_BOX_LOOT_TABLE.reduce((sum, item) => sum + item.weight, 0);
  const roll = rng() * totalWeight;
  let running = 0;
  for (const entry of SURPRISE_BOX_LOOT_TABLE) {
    running += entry.weight;
    if (roll <= running) {
      return { ...entry.reward };
    }
  }
  return { ...SURPRISE_BOX_LOOT_TABLE[0].reward };
}

export const POWERUP_LABELS: Record<PowerUpType, { title: string; subtitle: string }> = {
  buna_magnet: {
    title: 'Magnet Tena Adam',
    subtitle: 'Draws nearby ሲኒ & Rekebots',
  },
  jebena_boost: {
    title: 'Jebena Nitro',
    subtitle: 'Blazing sprint + phase through obstacles',
  },
  teff_shield: {
    title: 'Sefed (ሰፌድ)',
    subtitle: 'Absorbs one collision impact',
  },
};

export const SEFED_SHRINK_WINDOW_SECONDS = 1.0;

/**
 * Computes the uniform scale factor for the orbiting Sefed shield aura.
 * - Full breathing pulse when > 1.0s remains (or remaining is unspecified).
 * - Smooth cubic ease-in-out shrink from 1.0 down to 0.0 over the final 1.0s.
 * - Returns 0 when inactive or expired.
 */
export function computeSefedAuraScale(
  hasShield: boolean,
  shieldRemaining: number | undefined,
  time: number,
): number {
  if (!hasShield) return 0;
  const pulse = 1 + Math.sin(time * 5) * 0.035;
  if (shieldRemaining === undefined || !Number.isFinite(shieldRemaining)) {
    return pulse;
  }
  if (shieldRemaining <= 0) return 0;
  if (shieldRemaining >= SEFED_SHRINK_WINDOW_SECONDS) {
    return pulse;
  }
  const t = Math.max(0, Math.min(1, shieldRemaining / SEFED_SHRINK_WINDOW_SECONDS));
  const eased = t * t * (3 - 2 * t);
  return eased * pulse;
}

export const IDLE_EMOTES: readonly IdleEmoteId[] = [
  'eskista_shimmy',
  'buna_sip',
  'cheeky_wave',
  'balance_wobble',
  'shoulder_pop',
];

export const FLIRTY_EMOTES: readonly IdleEmoteId[] = [
  'flirty_wink',
  'flirty_shy',
  'flirty_heart',
];

export const FUNNY_TEASE_QUIPS: readonly string[] = [
  'Auntie says: "You call that running? Finish your buna!"',
  'Mind the Bajaj! Even parked, it refuses to move!',
  'Careful—drop a ሲኒ and Grandma knows immediately.',
  'Eskista shoulders: 10/10. Obstacle dodging: debatable!',
  'More spice, faster feet! Berbere turbo engaged.',
];

export const SCORE_PER_SINI = 1;
export const SCORE_PER_REKEBOT = 3;
export const SCORE_PER_POWERUP_SECOND = 5;

/**
 * Buna Bolt scoring formula:
 * Final Score = (Distance × Multiplier Level)
 *             + (Sini Collected × 1)
 *             + (Rekebots Collected × 3)
 *             + (Active Power-Up Seconds × 5)
 */
export function calculateFinalScore(
  distanceMeters: number,
  multiplierLevel: number,
  coinsCollected: number,
  rekebotsCollected = 0,
  powerUpBonusScore = 0,
): number {
  const dist = Math.max(0, Math.floor(distanceMeters));
  const mult = Math.max(1, Math.floor(multiplierLevel));
  const coins = Math.max(0, Math.floor(coinsCollected));
  const rekebots = Math.max(0, Math.floor(rekebotsCollected));
  const powerUpBonus = Math.max(0, Math.floor(powerUpBonusScore + 1e-6));
  return (
    dist * mult +
    coins * SCORE_PER_SINI +
    rekebots * SCORE_PER_REKEBOT +
    powerUpBonus
  );
}

/**
 * Smooth +10% speed progression per minute of active running with no upper limit.
 */
export function getSpeedForRunTime(runSeconds: number): number {
  const t = Math.max(0, runSeconds);
  return BASE_SPEED * Math.pow(SPEED_STEP_PER_MINUTE, t / 60);
}

/**
 * Discrete 1000m distance milestone tier:
 * 0 for 0–999m, 1 for 1000–1999m, 2 for 2000–2999m, etc.
 */
export function getDistanceMilestoneTier(distanceMeters: number): number {
  const safeDist = Number.isFinite(distanceMeters) ? Math.max(0, distanceMeters) : 0;
  return Math.floor(safeDist / DISTANCE_MILESTONE_METERS);
}

export interface MilestoneCrossingResult {
  nextLastShownMilestone: number;
  crossedMilestone: {
    tier: number;
    distanceMeters: number;
  } | null;
}

/**
 * Evaluates monotonic 1000m milestone crossings.
 * If Jebena Nitro or a frame drop crosses multiple 1000m thresholds in one tick,
 * collapses cleanly to the single highest reached milestone without duplicate popups.
 */
export function evaluateDistanceMilestoneCrossing(
  distanceMeters: number,
  lastShownMilestone: number,
): MilestoneCrossingResult {
  const currentTier = getDistanceMilestoneTier(distanceMeters);
  const safeLast = Number.isFinite(lastShownMilestone)
    ? Math.max(0, Math.floor(lastShownMilestone))
    : 0;
  if (currentTier > safeLast) {
    return {
      nextLastShownMilestone: currentTier,
      crossedMilestone: {
        tier: currentTier,
        distanceMeters: currentTier * DISTANCE_MILESTONE_METERS,
      },
    };
  }
  return {
    nextLastShownMilestone: safeLast,
    crossedMilestone: null,
  };
}

/**
 * Distance-based base running speed (excluding Jebena Nitro):
 * Compound +5% per 1000m milestone -> initialBaseSpeed * Math.pow(1.05, milestoneTier).
 */
export function getBaseSpeedForDistance(
  distanceMeters: number,
  initialBaseSpeed = BASE_SPEED,
): number {
  const safeBase =
    Number.isFinite(initialBaseSpeed) && initialBaseSpeed > 0 ? initialBaseSpeed : BASE_SPEED;
  const milestoneTier = getDistanceMilestoneTier(distanceMeters);
  return safeBase * Math.pow(MILESTONE_SPEED_STEP_MULTIPLIER, milestoneTier);
}

/**
 * Obstacle appearance rate multiplier per 1000m milestone:
 * 1 + 0.01 * milestoneTier (+1% per 1000m).
 */
export function getObstacleDensityMultiplier(distanceMeters: number): number {
  const milestoneTier = getDistanceMilestoneTier(distanceMeters);
  return 1 + MILESTONE_OBSTACLE_DENSITY_STEP * milestoneTier;
}

export interface EffectiveRunSpeed {
  milestoneTier: number;
  baseSpeed: number;
  nitroMultiplier: number;
  effectiveSpeed: number;
}

/**
 * Computes effective running speed with Jebena Nitro cleanly isolated on top of baseSpeed,
 * guaranteeing that expiring nitro returns cleanly to current milestone baseSpeed without drift.
 */
export function resolveEffectiveRunSpeed(
  distanceMeters: number,
  hasNitro: boolean,
  initialBaseSpeed = BASE_SPEED,
): EffectiveRunSpeed {
  const milestoneTier = getDistanceMilestoneTier(distanceMeters);
  const baseSpeed = getBaseSpeedForDistance(distanceMeters, initialBaseSpeed);
  const nitroMultiplier = hasNitro ? JEBENA_NITRO_SPEED_MULTIPLIER : 1.0;
  return {
    milestoneTier,
    baseSpeed,
    nitroMultiplier,
    effectiveSpeed: baseSpeed * nitroMultiplier,
  };
}

export function getDifficultyTierForRunTime(runSeconds: number): number {
  return Math.max(0, Math.floor(Math.max(0, runSeconds) / DIFFICULTY_STEP_INTERVAL_SEC));
}

/**
 * Obstacle spacing scales with active speed, distance, 1000m density progression,
 * and 2-minute difficulty tiers while always preserving >= 1.05s reaction time.
 */
export function getObstacleSpacingForSpeed(
  speed: number,
  distanceMeters = 0,
  runSeconds = 0,
): number {
  const safeSpeed = Math.max(BASE_SPEED, speed);
  const d = Math.max(0, distanceMeters);
  const tier = getDifficultyTierForRunTime(runSeconds);
  const densityMult = Math.min(1.5, getObstacleDensityMultiplier(d));
  const minDensity = Math.max(0.4, (0.62 - tier * 0.05) / densityMult);
  const densityFactor = Math.max(
    minDensity,
    (1 - Math.min(0.38, d / 2400) - tier * 0.06) / densityMult,
  );
  return Math.max(safeSpeed * 1.05, 22 * densityFactor + safeSpeed * 0.45);
}

export function clampLane(lane: number): LaneIndex {
  if (lane <= 0) return 0;
  if (lane >= 2) return 2;
  return 1;
}

export function pickNextIdleEmote(
  lastEmote: IdleEmoteId | null,
  rng: () => number = Math.random,
): IdleEmoteId {
  const candidates = lastEmote
    ? IDLE_EMOTES.filter((e) => e !== lastEmote)
    : [...IDLE_EMOTES];
  const idx = Math.min(candidates.length - 1, Math.floor(rng() * candidates.length));
  return candidates[idx];
}

export function pickNextFlirtyEmote(
  lastEmote: IdleEmoteId | null,
  rng: () => number = Math.random,
): IdleEmoteId {
  const candidates = lastEmote && FLIRTY_EMOTES.includes(lastEmote)
    ? FLIRTY_EMOTES.filter((e) => e !== lastEmote)
    : [...FLIRTY_EMOTES];
  const idx = Math.min(candidates.length - 1, Math.floor(rng() * candidates.length));
  return candidates[idx];
}

export const AUNTIE_CLOSE_Z = 2.05;
export const AUNTIE_SURGE_Z = 1.75;
export const AUNTIE_OUTPACED_Z = 9.0;
export const AUNTIE_CLOSE_THRESHOLD_Z = 3.6;
export const AUNTIE_INITIAL_CHASE_SEC = 2.0;
export const AUNTIE_SURGE_DURATION_SEC = 5.5;
export const AUNTIE_DRIFT_BACK_SPEED = 2.15;

export const AUNTIE_MIRROR_DELAY_SEC = 0.22;
export const AUNTIE_SLIDE_DURATION = 0.56;
export const AUNTIE_DODGE_DURATION = 0.16;
export const AUNTIE_DODGE_SETTLE_DURATION = 0.08;
export const AUNTIE_JUMP_VELOCITY = 11.8;
export const AUNTIE_GRAVITY = 34.0;
export const AUNTIE_FAST_DROP_VY = -26.0;
export const AUNTIE_LAND_RECOVERY_DURATION = 0.085;

export type AuntieActionType = 'lane_left' | 'lane_right' | 'jump' | 'slide';
export type AuntieMood = 'chase' | 'surge' | 'jump' | 'slide' | 'dodge' | 'scold';

export interface AuntieObstacleSnapshot {
  lane: LaneIndex;
  x: number;
  z: number;
  kind: ObstacleKind;
}

export interface AuntieQueuedAction {
  action: AuntieActionType;
  triggerAt: number;
}

export interface AuntiePursuitState {
  z: number;
  x: number;
  y: number;
  vy: number;
  lane: LaneIndex;
  targetX: number;
  dodgeStartX: number;
  dodgeElapsed: number;
  dodgeDir: -1 | 0 | 1;
  dodgeSettleTimer: number;
  laneVelocity: number;
  isJumping: boolean;
  jumpElapsed: number;
  jumpAirDuration: number;
  fastDropping: boolean;
  landRecoveryTimer: number;
  isSliding: boolean;
  slideTimer: number;
  mood: AuntieMood;
  queuedActions: AuntieQueuedAction[];
  phaseElapsed: number;
  surgeTimer: number;
}

export function createInitialAuntiePursuit(runnerX = 0): AuntiePursuitState {
  const startX = Math.max(-2.75, Math.min(2.75, runnerX + 0.62));
  return {
    z: AUNTIE_CLOSE_Z,
    x: startX,
    y: 0,
    vy: 0,
    lane: findNearestLaneIndex(startX),
    targetX: startX,
    dodgeStartX: startX,
    dodgeElapsed: 0,
    dodgeDir: 0,
    dodgeSettleTimer: 0,
    laneVelocity: 0,
    isJumping: false,
    jumpElapsed: 0,
    jumpAirDuration: (2 * AUNTIE_JUMP_VELOCITY) / AUNTIE_GRAVITY,
    fastDropping: false,
    landRecoveryTimer: 0,
    isSliding: false,
    slideTimer: 0,
    mood: 'chase',
    queuedActions: [],
    phaseElapsed: 0,
    surgeTimer: AUNTIE_INITIAL_CHASE_SEC,
  };
}

function findNearestLaneIndex(x: number): LaneIndex {
  let best: LaneIndex = 1;
  let bestDist = Infinity;
  for (let i = 0; i < 3; i++) {
    const d = Math.abs(LANE_POSITIONS[i] - x);
    if (d < bestDist) {
      bestDist = d;
      best = i as LaneIndex;
    }
  }
  return best;
}

function isLaneTallBlocked(
  obstacles: readonly AuntieObstacleSnapshot[],
  laneX: number,
  minZ: number,
  maxZ: number,
): boolean {
  for (const obs of obstacles) {
    if (obs.kind !== 'bajaj_parked' && obs.kind !== 'stacked_burlap') continue;
    const halfWidth = obs.kind === 'bajaj_parked' ? 1.25 : 1.05;
    const halfDepth = obs.kind === 'bajaj_parked' ? 2.1 : 1.05;
    if (Math.abs(obs.x - laneX) < halfWidth && obs.z + halfDepth >= minZ && obs.z - halfDepth <= maxZ) {
      return true;
    }
  }
  return false;
}

function findApproachingThreat(
  obstacles: readonly AuntieObstacleSnapshot[],
  laneX: number,
  auntieZ: number,
  lookAhead: number,
): AuntieObstacleSnapshot | null {
  let closest: AuntieObstacleSnapshot | null = null;
  let closestDist = Infinity;
  for (const obs of obstacles) {
    const halfWidth = obs.kind === 'bajaj_parked' ? 1.2 : 1.0;
    const obsFront = obs.z + (obs.kind === 'bajaj_parked' ? 2.0 : 0.9);
    const obsBack = obs.z - (obs.kind === 'bajaj_parked' ? 2.0 : 0.9);
    const extraLook = obs.kind === 'bajaj_parked' ? 1.6 : 0;
    if (Math.abs(obs.x - laneX) >= halfWidth) continue;
    if (obsFront < auntieZ - lookAhead - extraLook || obsBack > auntieZ + 0.55) continue;
    const dist = Math.abs(auntieZ - obs.z);
    if (dist < closestDist) {
      closestDist = dist;
      closest = obs;
    }
  }
  return closest;
}

function startAuntieLaneDodge(state: AuntiePursuitState, nextX: number, nextLane: LaneIndex): void {
  const clampedX = Math.max(-2.75, Math.min(2.75, nextX));
  if (Math.abs(clampedX - state.x) < 0.12 && state.dodgeDir === 0) {
    state.lane = nextLane;
    state.targetX = clampedX;
    return;
  }
  state.dodgeStartX = state.x;
  state.targetX = clampedX;
  state.lane = nextLane;
  state.dodgeElapsed = 0;
  state.dodgeSettleTimer = 0;
  state.dodgeDir = clampedX > state.x ? 1 : -1;
}

function startAuntieJump(state: AuntiePursuitState): void {
  if (state.isJumping) return;
  state.isSliding = false;
  state.slideTimer = 0;
  state.isJumping = true;
  state.fastDropping = false;
  state.jumpElapsed = 0;
  state.landRecoveryTimer = 0;
  state.vy = AUNTIE_JUMP_VELOCITY;
  state.jumpAirDuration = (2 * AUNTIE_JUMP_VELOCITY) / AUNTIE_GRAVITY;
}

function startAuntieSlide(state: AuntiePursuitState): void {
  if (state.isJumping) {
    state.fastDropping = true;
    state.vy = Math.min(state.vy, AUNTIE_FAST_DROP_VY);
    return;
  }
  state.isSliding = true;
  state.slideTimer = AUNTIE_SLIDE_DURATION;
  state.landRecoveryTimer = 0;
}

export function queueAuntieMirroredAction(
  state: AuntiePursuitState,
  action: AuntieActionType,
  elapsedTime: number,
  delaySec = AUNTIE_MIRROR_DELAY_SEC,
): void {
  // Cap queue length to stay ultra-responsive under rapid inputs
  if (state.queuedActions.length >= 6) {
    state.queuedActions.shift();
  }
  state.queuedActions.push({
    action,
    triggerAt: elapsedTime + Math.max(0, delaySec),
  });
}

export function stepAuntiePursuit(
  state: AuntiePursuitState,
  runnerX: number,
  elapsedTime: number,
  dt: number,
  obstacles: readonly AuntieObstacleSnapshot[] = [],
  speed = BASE_SPEED,
): void {
  const safeDt = Math.max(0, dt);
  const prevX = state.x;
  const lookAhead = Math.max(4.8, speed * 0.42);
  const actionAhead = Math.max(4.2, speed * 0.34);

  // 1. Update Auntie's pursuit Z depth (unchanged pacing)
  if (state.surgeTimer > 0) {
    state.surgeTimer = Math.max(0, state.surgeTimer - safeDt);
    const targetZ = AUNTIE_SURGE_Z + Math.sin(elapsedTime * 1.5) * 0.16;
    state.z += (targetZ - state.z) * (1 - Math.exp(-4.8 * safeDt));
  } else {
    state.phaseElapsed += safeDt;
    if (state.phaseElapsed < 0.7) {
      const hoverZ = AUNTIE_CLOSE_Z + Math.sin(elapsedTime * 1.4) * 0.15;
      state.z += (hoverZ - state.z) * (1 - Math.exp(-3.5 * safeDt));
    } else {
      // Slowly gets outpaced by the sprinting runner until she drops behind the camera frame
      state.z = Math.min(AUNTIE_OUTPACED_Z, state.z + AUNTIE_DRIFT_BACK_SPEED * safeDt);
    }
  }

  // 2. Obstacle-first AI: always clear every obstacle cleanly (zero stumbles!)
  let obstacleOverride = false;
  if (obstacles.length > 0) {
    const activeLaneX = state.dodgeDir !== 0 ? state.targetX : state.x;
    const threat = findApproachingThreat(obstacles, activeLaneX, state.z, lookAhead);

    if (threat) {
      if (threat.kind === 'bajaj_parked' || threat.kind === 'stacked_burlap') {
        // Choose closest safe lane not blocked by another tall hazard
        obstacleOverride = true;
        const currLane = findNearestLaneIndex(activeLaneX);
        const candidates: LaneIndex[] = ([0, 1, 2] as LaneIndex[]).sort((a, b) => {
          const distA = Math.abs(a - currLane);
          const distB = Math.abs(b - currLane);
          if (distA !== distB) return distA - distB;
          return Math.abs(LANE_POSITIONS[a] - runnerX) - Math.abs(LANE_POSITIONS[b] - runnerX);
        });
        const minTallZ = state.z - lookAhead - 1.6;
        const maxTallZ = state.z + 1.8;
        let chosenLane: LaneIndex | null = null;
        for (const laneIdx of candidates) {
          if (laneIdx === currLane && Math.abs(LANE_POSITIONS[laneIdx] - threat.x) < 1.2) continue;
          if (!isLaneTallBlocked(obstacles, LANE_POSITIONS[laneIdx], minTallZ, maxTallZ)) {
            chosenLane = laneIdx;
            break;
          }
        }
        if (chosenLane !== null) {
          startAuntieLaneDodge(state, LANE_POSITIONS[chosenLane], chosenLane);
        }
      } else if (threat.kind === 'market_cart') {
        if (threat.z >= state.z - actionAhead && threat.z <= state.z + 0.35) {
          obstacleOverride = true;
          startAuntieJump(state);
        }
      } else if (threat.kind === 'woven_arch') {
        if (threat.z >= state.z - actionAhead && threat.z <= state.z + 0.35) {
          obstacleOverride = true;
          startAuntieSlide(state);
        }
      }
    }
  }

  // 3. Delayed safe player mirroring (only when obstacle AI allows it!)
  while (state.queuedActions.length > 0 && state.queuedActions[0].triggerAt <= elapsedTime) {
    const item = state.queuedActions.shift()!;
    if (obstacleOverride) continue;

    if (item.action === 'lane_left' || item.action === 'lane_right') {
      const dir = item.action === 'lane_left' ? -1 : 1;
      const nextLane = Math.max(0, Math.min(2, state.lane + dir)) as LaneIndex;
      const nextX = LANE_POSITIONS[nextLane];
      if (
        nextLane !== state.lane &&
        !isLaneTallBlocked(obstacles, nextX, state.z - lookAhead - 1.2, state.z + 1.5)
      ) {
        startAuntieLaneDodge(state, nextX, nextLane);
      }
    } else if (item.action === 'jump') {
      const archThreat = findApproachingThreat(obstacles, state.x, state.z, actionAhead);
      if (!archThreat || archThreat.kind !== 'woven_arch') {
        startAuntieJump(state);
      }
    } else if (item.action === 'slide') {
      const cartThreat = findApproachingThreat(obstacles, state.x, state.z, actionAhead);
      if (!cartThreat || cartThreat.kind !== 'market_cart') {
        startAuntieSlide(state);
      }
    }
  }

  // 4. Advance lateral lane bank (ease-out snap + overshoot wobble) or gentle open-road tracking
  if (state.dodgeDir !== 0 && state.dodgeSettleTimer <= 0) {
    state.dodgeElapsed += safeDt;
    const p = Math.min(1, state.dodgeElapsed / AUNTIE_DODGE_DURATION);
    const eased = 1 - Math.pow(1 - p, 3);
    state.x = state.dodgeStartX + (state.targetX - state.dodgeStartX) * eased;
    if (p >= 1) {
      state.x = state.targetX;
      state.dodgeSettleTimer = AUNTIE_DODGE_SETTLE_DURATION;
    }
  } else {
    if (state.dodgeSettleTimer > 0) {
      state.dodgeSettleTimer = Math.max(0, state.dodgeSettleTimer - safeDt);
      if (state.dodgeSettleTimer === 0) {
        state.dodgeDir = 0;
      }
    }
    const sideBias = runnerX > 0.2 ? -0.58 : runnerX < -0.2 ? 0.58 : 0.62;
    const idealX = Math.max(-2.75, Math.min(2.75, runnerX + sideBias + Math.sin(elapsedTime * 2.1) * 0.18));
    if (
      obstacles.length === 0 ||
      !isLaneTallBlocked(obstacles, idealX, state.z - lookAhead - 1.2, state.z + 1.4)
    ) {
      state.x += (idealX - state.x) * (1 - Math.exp(-5.5 * safeDt));
      state.lane = findNearestLaneIndex(state.x);
      state.targetX = state.x;
    }
  }
  state.laneVelocity = safeDt > 1e-4 ? (state.x - prevX) / safeDt : 0;

  // 5. Advance jump physics & agile low slide timers
  if (state.landRecoveryTimer > 0) {
    state.landRecoveryTimer = Math.max(0, state.landRecoveryTimer - safeDt);
  }

  if (state.isJumping) {
    state.jumpElapsed += safeDt;
    state.vy -= AUNTIE_GRAVITY * safeDt;
    state.y += state.vy * safeDt;
    if (state.y <= 0) {
      state.y = 0;
      state.vy = 0;
      state.isJumping = false;
      state.jumpElapsed = 0;
      if (state.fastDropping) {
        state.fastDropping = false;
        state.isSliding = true;
        state.slideTimer = AUNTIE_SLIDE_DURATION;
      } else {
        state.landRecoveryTimer = AUNTIE_LAND_RECOVERY_DURATION;
      }
    }
  } else if (state.isSliding) {
    state.slideTimer -= safeDt;
    if (state.slideTimer <= 0) {
      state.slideTimer = 0;
      state.isSliding = false;
    }
  }

  // 6. Classify current visual & facial expression mood
  if (state.isSliding || state.fastDropping) {
    state.mood = 'slide';
  } else if (state.isJumping) {
    state.mood = 'jump';
  } else if (state.dodgeDir !== 0 && state.dodgeSettleTimer <= 0) {
    state.mood = 'dodge';
  } else if (state.surgeTimer > 0) {
    state.mood = 'surge';
  } else {
    state.mood = 'chase';
  }
}

export function resolveUnshieldedObstacleHit(state: AuntiePursuitState): 'surge' | 'gameover' {
  if (state.surgeTimer > 0 || state.z <= AUNTIE_CLOSE_THRESHOLD_Z) {
    return 'gameover';
  }
  state.surgeTimer = AUNTIE_SURGE_DURATION_SEC;
  state.phaseElapsed = 0;
  // Pull her right back from behind the camera so she visibly charges into frame!
  state.z = Math.min(state.z, 6.1);
  return 'surge';
}

export const MAX_ACTIVE_POWERUPS = 3;
export const POWERUP_URGENCY_RATIO = 0.2;

export function createInitialPowerUpStack(): PowerUpStackState {
  return {
    slots: [],
    nextSequence: 1,
  };
}

function sortPowerUpSlots(slots: ActivePowerUpSlot[]): ActivePowerUpSlot[] {
  return slots.sort((a, b) => {
    const diff = a.remaining - b.remaining;
    if (Math.abs(diff) > 1e-6) return diff;
    return a.sequence - b.sequence;
  });
}

export function activatePowerUpInStack(
  stack: PowerUpStackState,
  type: PowerUpType,
  durationOverride?: number,
  maxSlots = MAX_ACTIVE_POWERUPS,
): PowerUpStackState {
  const duration = Math.max(0.01, durationOverride ?? POWERUP_DURATIONS[type] ?? 6.0);
  const cap = Math.max(1, Math.floor(maxSlots));
  const nextSeq = stack.nextSequence;
  const existingIdx = stack.slots.findIndex((slot) => slot.type === type);

  let nextSlots = stack.slots.map((slot) => ({ ...slot }));
  if (existingIdx >= 0) {
    // Refresh matching active slot back to full upgraded duration without consuming an extra slot
    nextSlots[existingIdx] = {
      type,
      remaining: duration,
      duration,
      sequence: nextSeq,
    };
  } else {
    if (nextSlots.length >= cap) {
      // Deterministic eviction: remove the soonest-expiring slot (lowest remaining, tie-broken by oldest sequence)
      let evictIdx = 0;
      for (let i = 1; i < nextSlots.length; i++) {
        const cur = nextSlots[i];
        const best = nextSlots[evictIdx];
        if (
          cur.remaining < best.remaining - 1e-6 ||
          (Math.abs(cur.remaining - best.remaining) <= 1e-6 && cur.sequence < best.sequence)
        ) {
          evictIdx = i;
        }
      }
      nextSlots.splice(evictIdx, 1);
    }
    nextSlots.push({
      type,
      remaining: duration,
      duration,
      sequence: nextSeq,
    });
  }

  return {
    slots: sortPowerUpSlots(nextSlots).slice(0, cap),
    nextSequence: nextSeq + 1,
  };
}

export function consumePowerUpInStack(
  stack: PowerUpStackState,
  type: PowerUpType,
): PowerUpStackState {
  return {
    slots: stack.slots.filter((slot) => slot.type !== type).map((slot) => ({ ...slot })),
    nextSequence: stack.nextSequence,
  };
}

export function getActivePowerUpTypes(stack: PowerUpStackState): PowerUpType[] {
  return stack.slots.filter((slot) => slot.remaining > 0).map((slot) => slot.type);
}

export type PowerUpReplacementDecision =
  | { action: 'keep' }
  | { action: 'swap'; nextType: PowerUpType }
  | { action: 'clear' };

export function resolvePowerUpReplacement(
  currentType: PowerUpType,
  activePowerUpTypes: readonly PowerUpType[],
  rng: () => number = Math.random,
): PowerUpReplacementDecision {
  if (!activePowerUpTypes.includes(currentType)) {
    return { action: 'keep' };
  }
  const nextType = pickPowerUpType(rng, activePowerUpTypes);
  if (nextType === null) {
    return { action: 'clear' };
  }
  return { action: 'swap', nextType };
}

export function tickPowerUpStack(
  stack: PowerUpStackState,
  dt: number,
): {
  next: PowerUpStackState;
  expiredTypes: PowerUpType[];
  activeSeconds: number;
} {
  const step = Math.max(0, dt);
  const expiredTypes: PowerUpType[] = [];
  const nextSlots: ActivePowerUpSlot[] = [];
  let activeSeconds = 0;

  for (const slot of stack.slots) {
    if (slot.remaining <= 0) {
      expiredTypes.push(slot.type);
      continue;
    }
    activeSeconds += Math.min(slot.remaining, step);
    const nextRemaining = slot.remaining - step;
    if (nextRemaining <= 0) {
      expiredTypes.push(slot.type);
    } else {
      nextSlots.push({
        type: slot.type,
        duration: slot.duration,
        remaining: nextRemaining,
        sequence: slot.sequence,
      });
    }
  }

  return {
    next: {
      slots: sortPowerUpSlots(nextSlots),
      nextSequence: stack.nextSequence,
    },
    expiredTypes,
    activeSeconds,
  };
}

export function hasActivePowerUp(
  stack: PowerUpStackState,
  type: PowerUpType,
): boolean {
  return stack.slots.some((slot) => slot.type === type && slot.remaining > 0);
}

export function getPrimaryActivePowerUp(stack: PowerUpStackState): ActivePowerUpState {
  if (stack.slots.length > 0) {
    const soonest = stack.slots[0];
    return {
      type: soonest.type,
      remaining: soonest.remaining,
      duration: soonest.duration,
    };
  }
  return { type: null, remaining: 0, duration: 0 };
}

export function computePowerUpProgress(remaining: number, duration: number): number {
  if (duration <= 0 || remaining <= 0) return 0;
  return Math.max(0, Math.min(1, remaining / duration));
}

export function getDrainBarColorChannels(progress: number): { r: number; g: number; b: number } {
  const p = Math.max(0, Math.min(1, progress));
  // Smooth Green (1.0: #22c55e) -> Amber/Yellow (0.5: #eab308) -> Red (0.0: #ef4444)
  if (p >= 0.5) {
    const t = (p - 0.5) * 2;
    return {
      r: Math.round(234 + (34 - 234) * t),
      g: Math.round(179 + (197 - 179) * t),
      b: Math.round(8 + (94 - 8) * t),
    };
  }
  const t = p * 2;
  return {
    r: Math.round(239 + (234 - 239) * t),
    g: Math.round(68 + (179 - 68) * t),
    b: Math.round(68 + (8 - 68) * t),
  };
}

export function interpolateDrainBarColor(progress: number): string {
  const { r, g, b } = getDrainBarColorChannels(progress);
  return `rgb(${r}, ${g}, ${b})`;
}

export interface HudDrainBarModel {
  type: PowerUpType;
  remaining: number;
  duration: number;
  progress: number;
  barColor: string;
  isUrgent: boolean;
  sequence: number;
}

export function buildHudDrainBars(
  slots: readonly ActivePowerUpSlot[],
  maxVisible = MAX_ACTIVE_POWERUPS,
): HudDrainBarModel[] {
  const active = slots
    .filter((slot) => slot.remaining > 0 && slot.duration > 0)
    .map((slot) => ({ ...slot }));
  sortPowerUpSlots(active);

  const safeCap = Math.max(1, Math.floor(maxVisible));
  return active.slice(0, safeCap).map((slot) => {
    const progress = computePowerUpProgress(slot.remaining, slot.duration);
    return {
      type: slot.type,
      remaining: slot.remaining,
      duration: slot.duration,
      progress,
      barColor: interpolateDrainBarColor(progress),
      isUrgent: progress <= POWERUP_URGENCY_RATIO,
      sequence: slot.sequence,
    };
  });
}

export function activatePowerUp(
  type: PowerUpType,
  durationOverride?: number,
): ActivePowerUpState {
  const duration = durationOverride ?? POWERUP_DURATIONS[type];
  return {
    type,
    duration,
    remaining: duration,
  };
}

export function tickPowerUp(state: ActivePowerUpState, dt: number): ActivePowerUpState {
  if (!state.type || state.remaining <= 0) {
    return { type: null, duration: 0, remaining: 0 };
  }
  const nextRemaining = state.remaining - Math.max(0, dt);
  if (nextRemaining <= 0) {
    return { type: null, duration: 0, remaining: 0 };
  }
  return {
    type: state.type,
    duration: state.duration,
    remaining: nextRemaining,
  };
}

export interface RunnerPhysicsState {
  lane: LaneIndex;
  x: number;
  y: number;
  vy: number;
  isJumping: boolean;
  isSliding: boolean;
  slideTimer: number;
  jumpBufferTimer: number;
  slideBufferTimer: number;
  // Six-state locomotion transition timers & directional metadata
  dodgeStartX: number;
  dodgeTargetX: number;
  dodgeDir: -1 | 0 | 1;
  dodgeElapsed: number;
  dodgeSettleTimer: number;
  reversingPriorCut: boolean;
  jumpElapsed: number;
  jumpAirDuration: number;
  landRecoveryTimer: number;
  fastDropping: boolean;
  stumbleTimer: number;
  stumbleSide: -1 | 1;
}

export function createInitialRunnerPhysics(): RunnerPhysicsState {
  return {
    lane: 1,
    x: LANE_POSITIONS[1],
    y: 0,
    vy: 0,
    isJumping: false,
    isSliding: false,
    slideTimer: 0,
    jumpBufferTimer: 0,
    slideBufferTimer: 0,
    dodgeStartX: LANE_POSITIONS[1],
    dodgeTargetX: LANE_POSITIONS[1],
    dodgeDir: 0,
    dodgeElapsed: DODGE_DURATION,
    dodgeSettleTimer: 0,
    reversingPriorCut: false,
    jumpElapsed: 0,
    jumpAirDuration: (2 * JUMP_VELOCITY) / GRAVITY,
    landRecoveryTimer: 0,
    fastDropping: false,
    stumbleTimer: 0,
    stumbleSide: 1,
  };
}

export function shiftLane(state: RunnerPhysicsState, delta: -1 | 1): boolean {
  const next = clampLane(state.lane + delta);
  if (next === state.lane) return false;
  state.reversingPriorCut =
    state.dodgeDir !== 0 &&
    state.dodgeDir !== delta &&
    state.dodgeElapsed < DODGE_DURATION;
  state.lane = next;
  state.dodgeStartX = state.x;
  state.dodgeTargetX = LANE_POSITIONS[next];
  state.dodgeDir = delta;
  state.dodgeElapsed = 0;
  state.dodgeSettleTimer = 0;
  return true;
}

export function triggerJump(state: RunnerPhysicsState): boolean {
  if (!state.isJumping && state.y <= 0.02) {
    state.isJumping = true;
    state.isSliding = false;
    state.slideTimer = 0;
    state.vy = JUMP_VELOCITY;
    state.jumpBufferTimer = 0;
    state.slideBufferTimer = 0;
    state.jumpElapsed = 0;
    state.jumpAirDuration = (2 * JUMP_VELOCITY) / GRAVITY;
    state.landRecoveryTimer = 0;
    state.fastDropping = false;
    return true;
  }
  state.jumpBufferTimer = LOCOMOTION_INPUT_BUFFER_SEC;
  return false;
}

export function triggerSlide(state: RunnerPhysicsState): boolean {
  if (state.isJumping && state.y > 0.05) {
    // Immediate airborne cancel: aggressive downward slam & inward limb tuck
    state.vy = Math.min(state.vy, -24);
    state.fastDropping = true;
    state.slideBufferTimer = LOCOMOTION_FAST_FALL_BUFFER_SEC;
    state.jumpBufferTimer = 0;
    return false;
  }
  if (!state.isSliding) {
    state.isSliding = true;
    state.slideTimer = SLIDE_DURATION;
    state.slideBufferTimer = 0;
    state.landRecoveryTimer = 0;
    state.fastDropping = false;
    return true;
  }
  // Allow crisp rhythmic chaining by buffering / refreshing remaining ground window
  state.slideTimer = Math.max(state.slideTimer, SLIDE_DURATION * 0.78);
  state.slideBufferTimer = LOCOMOTION_INPUT_BUFFER_SEC;
  return false;
}

export function triggerStumble(state: RunnerPhysicsState, side: -1 | 1): void {
  state.stumbleTimer = STUMBLE_DURATION;
  state.stumbleSide = side;
}

export function stepRunnerPhysics(
  state: RunnerPhysicsState,
  rawDt: number,
): { landed: boolean; jumpedFromBuffer: boolean; slidFromBuffer: boolean; rollEnded: boolean } {
  let remaining = Number.isFinite(rawDt) && rawDt > 0 ? rawDt : 0;
  let landed = false;
  let jumpedFromBuffer = false;
  let slidFromBuffer = false;
  let rollEnded = false;

  if (remaining === 0) {
    return { landed, jumpedFromBuffer, slidFromBuffer, rollEnded };
  }

  let substeps = 0;
  const maxSubsteps = 64;
  while (remaining > 1e-9 && substeps < maxSubsteps) {
    const dt = clampLocomotionDt(remaining);
    remaining -= dt;
    substeps += 1;
    const step = stepRunnerPhysicsOnce(state, dt);
    landed = landed || step.landed;
    jumpedFromBuffer = jumpedFromBuffer || step.jumpedFromBuffer;
    slidFromBuffer = slidFromBuffer || step.slidFromBuffer;
    rollEnded = rollEnded || step.rollEnded;
  }

  return { landed, jumpedFromBuffer, slidFromBuffer, rollEnded };
}

function stepRunnerPhysicsOnce(
  state: RunnerPhysicsState,
  dt: number,
): { landed: boolean; jumpedFromBuffer: boolean; slidFromBuffer: boolean; rollEnded: boolean } {
  let landed = false;
  let jumpedFromBuffer = false;
  let slidFromBuffer = false;
  let rollEnded = false;

  // Deterministic 6-10 frame ease-out lateral lane dodge with landing overshoot settle
  if (state.dodgeDir !== 0 && state.dodgeElapsed < DODGE_DURATION) {
    const activeDodgeDuration = state.reversingPriorCut
      ? DODGE_DURATION * 0.88
      : state.isJumping
        ? DODGE_DURATION * 1.12
        : DODGE_DURATION;
    state.dodgeElapsed = Math.min(activeDodgeDuration, state.dodgeElapsed + dt);
    const t = state.dodgeElapsed / activeDodgeDuration;
    const easeOut = 1 - Math.pow(1 - t, 3);
    state.x = state.dodgeStartX + (state.dodgeTargetX - state.dodgeStartX) * easeOut;
    if (state.dodgeElapsed >= activeDodgeDuration) {
      state.x = state.dodgeTargetX;
      state.dodgeElapsed = DODGE_DURATION;
      state.dodgeSettleTimer = DODGE_SETTLE_DURATION;
      state.reversingPriorCut = false;
    }
  } else {
    state.x = LANE_POSITIONS[state.lane];
    if (state.dodgeSettleTimer > 0) {
      state.dodgeSettleTimer = Math.max(0, state.dodgeSettleTimer - dt);
      if (state.dodgeSettleTimer === 0) {
        state.dodgeDir = 0;
        state.reversingPriorCut = false;
      }
    }
  }

  if (state.jumpBufferTimer > 0) state.jumpBufferTimer = Math.max(0, state.jumpBufferTimer - dt);
  if (state.slideBufferTimer > 0) state.slideBufferTimer = Math.max(0, state.slideBufferTimer - dt);
  if (state.landRecoveryTimer > 0) {
    state.landRecoveryTimer = Math.max(0, state.landRecoveryTimer - dt);
  }
  if (state.stumbleTimer > 0) {
    state.stumbleTimer = Math.max(0, state.stumbleTimer - dt);
  }

  if (state.isJumping) {
    state.jumpElapsed += dt;
    state.y += state.vy * dt;
    state.vy -= GRAVITY * dt;
    if (state.y <= 0) {
      state.y = 0;
      state.vy = 0;
      state.isJumping = false;
      state.fastDropping = false;
      state.jumpElapsed = 0;
      landed = true;
      if (state.slideBufferTimer > 0) {
        state.isSliding = true;
        state.slideTimer = SLIDE_DURATION;
        state.slideBufferTimer = 0;
        slidFromBuffer = true;
      } else if (state.jumpBufferTimer > 0) {
        state.isJumping = true;
        state.vy = JUMP_VELOCITY;
        state.jumpBufferTimer = 0;
        state.jumpElapsed = 0;
        state.jumpAirDuration = (2 * JUMP_VELOCITY) / GRAVITY;
        jumpedFromBuffer = true;
      } else {
        state.landRecoveryTimer = LAND_RECOVERY_DURATION;
      }
    }
  }

  if (state.isSliding) {
    state.slideTimer -= dt;
    if (state.slideTimer <= 0) {
      state.isSliding = false;
      state.slideTimer = 0;
      rollEnded = true;
    }
  }

  return { landed, jumpedFromBuffer, slidFromBuffer, rollEnded };
}

export interface SpawnedObstacleSpec {
  lane: LaneIndex;
  kind: ObstacleKind;
  zOffset: number;
}

export interface SpawnedCollectibleSpec {
  lane: LaneIndex;
  x?: number;
  kind: CollectibleKind;
  powerUpType?: PowerUpType;
  siniMultiplier?: SiniMultiplierValue;
  y: number;
  zOffset: number;
}

export interface TrackGenerationOptions {
  multiplierSiniTier?: number;
  surpriseBoxCadenceTier?: number;
  powerUpAbundanceTier?: number;
  spawnSurpriseBox?: boolean;
  activePowerUpTypes?: readonly PowerUpType[];
}

export interface TrackRowPattern {
  obstacles: SpawnedObstacleSpec[];
  collectibles: SpawnedCollectibleSpec[];
}

export function nearestLaneForX(x: number): LaneIndex {
  if (x <= -1.275) return 0;
  if (x >= 1.275) return 2;
  return 1;
}

/**
 * Checks whether an obstacle row guarantees at least one valid survival option
 * (either an unobstructed lane, a jumpable low obstacle, or a slideable overhead arch).
 */
export function isPatternPassable(obstacles: SpawnedObstacleSpec[]): boolean {
  const blockedLanes = new Set<LaneIndex>();
  for (const obs of obstacles) {
    if (obs.kind === 'bajaj_parked' || obs.kind === 'stacked_burlap') {
      blockedLanes.add(obs.lane);
    }
  }
  // At least one lane must not be solidly tall-blocked
  return blockedLanes.size < 3;
}

export function getSiniAbundanceMultiplier(distanceMeters: number): number {
  const steps = Math.max(
    0,
    Math.floor(Math.max(0, distanceMeters) / SINI_ABUNDANCE_STEP_METERS),
  );
  return Math.pow(SINI_ABUNDANCE_STEP_MULTIPLIER, steps);
}

export function getSiniSpawnChance(baseChance: number, distanceMeters: number): number {
  return Math.min(1, baseChance * getSiniAbundanceMultiplier(distanceMeters));
}

export function computeBridgeSiniSpacing(
  obstacles: SpawnedObstacleSpec[],
  availableRunway: number,
  bridgeCount: number,
  rng: () => number = Math.random,
): number {
  const maxFitStep = Math.min(
    SINI_BRIDGE_MAX_SPACING,
    availableRunway / Math.max(1, bridgeCount - 1),
  );
  if (maxFitStep <= SINI_BRIDGE_MIN_SPACING) {
    return SINI_BRIDGE_MIN_SPACING;
  }

  const hasTallOrDouble =
    obstacles.length >= 2 ||
    obstacles.some((o) => o.kind === 'bajaj_parked' || o.kind === 'stacked_burlap');
  const hasJumpOrSlide = obstacles.some(
    (o) => o.kind === 'market_cart' || o.kind === 'woven_arch',
  );

  let prefLow = SINI_BRIDGE_MIN_SPACING;
  let prefHigh = SINI_BRIDGE_MAX_SPACING;
  if (hasTallOrDouble) {
    prefLow = 1.75;
    prefHigh = 3.0;
  } else if (hasJumpOrSlide) {
    prefLow = 1.2;
    prefHigh = 2.45;
  }

  const low = Math.min(maxFitStep, Math.max(SINI_BRIDGE_MIN_SPACING, prefLow));
  const high = Math.max(low, Math.min(maxFitStep, prefHigh));
  return low + rng() * (high - low);
}

/**
 * Generates a fair, varied obstacle & collectible pattern for a track segment.
 * Difficulty steps up every 2 minutes of active running (tighter gaps, more double/triple-lane
 * mixed hazards, and more tall blocks while staying 100% passable). Sini appear in 3-5 cup rows
 * and 1m-3m obstacle-aware gap bridges (+10% increased spawn rate: 33% primary / 33% bridge).
 */
export function generateTrackPattern(
  distanceMeters: number,
  rng: () => number = Math.random,
  spawnRekebot = false,
  currentBaseSpeed = BASE_SPEED,
  runSeconds = 0,
  options?: TrackGenerationOptions,
): TrackRowPattern {
  const obstacles: SpawnedObstacleSpec[] = [];
  const collectibles: SpawnedCollectibleSpec[] = [];

  const tier = getDifficultyTierForRunTime(runSeconds);
  const milestoneTier = getDistanceMilestoneTier(distanceMeters);
  const obstacleDensityMultiplier = getObstacleDensityMultiplier(distanceMeters);
  const spacing = getObstacleSpacingForSpeed(currentBaseSpeed, distanceMeters, runSeconds);
  const tallKinds: ObstacleKind[] = ['bajaj_parked', 'stacked_burlap'];
  const passableKinds: ObstacleKind[] = ['market_cart', 'woven_arch'];
  const allKinds: ObstacleKind[] = ['market_cart', 'woven_arch', 'stacked_burlap', 'bajaj_parked'];

  const lanes: LaneIndex[] = [0, 1, 2];
  for (let i = lanes.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = lanes[i];
    lanes[i] = lanes[j];
    lanes[j] = tmp;
  }

  const difficulty = Math.min(1, Math.max(0, distanceMeters / 1600));
  const baseDoubleChance = Math.min(0.92, 0.35 + difficulty * 0.45 + tier * 0.12);
  const baseTripleChance = Math.max(
    tier >= 1 ? Math.min(0.42, tier * 0.14) : 0,
    milestoneTier >= 1 ? Math.min(0.32, milestoneTier * 0.025) : 0,
  );
  const doubleChance = Math.min(0.96, baseDoubleChance * obstacleDensityMultiplier);
  const tripleChance = Math.min(0.48, baseTripleChance * obstacleDensityMultiplier);
  const rollCount = rng();
  const obstacleCount = rollCount < tripleChance ? 3 : rollCount < tripleChance + doubleChance * (1 - tripleChance) ? 2 : 1;
  const tallChance = Math.min(0.78, (0.48 + tier * 0.08) * Math.min(1.25, obstacleDensityMultiplier));

  for (let i = 0; i < obstacleCount; i++) {
    const lane = lanes[i];
    let kind: ObstacleKind;
    if (i === 2 && obstacles.every((o) => o.kind === 'bajaj_parked' || o.kind === 'stacked_burlap')) {
      // Ensure 3-lane chunks always keep at least one jump/slide survival lane
      kind = passableKinds[Math.floor(rng() * passableKinds.length)];
    } else if (
      i === 1 &&
      obstacles[0] &&
      (obstacles[0].kind === 'bajaj_parked' || obstacles[0].kind === 'stacked_burlap')
    ) {
      kind = allKinds[Math.floor(rng() * allKinds.length)];
    } else {
      kind = rng() < tallChance
        ? tallKinds[Math.floor(rng() * tallKinds.length)]
        : passableKinds[Math.floor(rng() * passableKinds.length)];
    }
    obstacles.push({ lane, kind, zOffset: 0 });
  }

  if (!isPatternPassable(obstacles)) {
    obstacles.pop();
  }

  const cartObs = obstacles.find((o) => o.kind === 'market_cart');
  const archObs = obstacles.find((o) => o.kind === 'woven_arch');
  const openLane = lanes[obstacles.length];
  const safeExtraLane: LaneIndex = openLane ?? cartObs?.lane ?? archObs?.lane ?? lanes[2];
  let lastStreakLane: LaneIndex = safeExtraLane;

  const multiplierSiniTier = clampUpgradeTier(options?.multiplierSiniTier ?? 0);
  const primarySiniChance = getSiniSpawnChance(SINI_PRIMARY_SPAWN_CHANCE, distanceMeters);
  const bridgeSiniChance = getSiniSpawnChance(SINI_BRIDGE_SPAWN_CHANCE, distanceMeters);

  // Base ~36.3% primary streak rate, growing +2% for every 1000m run
  if (rng() < primarySiniChance) {
    if (cartObs && (openLane === undefined || (obstacles[0]?.kind === 'market_cart' && rng() < 0.45))) {
      const arcCount = SINI_MIN_STREAK + Math.floor(rng() * (SINI_MAX_STREAK - SINI_MIN_STREAK + 1));
      const half = (arcCount - 1) / 2;
      for (let idx = 0; idx < arcCount; idx++) {
        const k = idx - half;
        const u = half > 0 ? k / half : 0;
        collectibles.push({
          lane: cartObs.lane,
          kind: 'sini',
          siniMultiplier: pickSiniCollectibleMultiplier(multiplierSiniTier, distanceMeters, rng),
          y: 0.85 + 1.32 * (1 - u * u),
          zOffset: k * SINI_ROW_SPACING,
        });
      }
      lastStreakLane = cartObs.lane;
    } else if (archObs && (openLane === undefined || rng() < 0.35)) {
      const slideCount = SINI_MIN_STREAK + Math.floor(rng() * (SINI_MAX_STREAK - SINI_MIN_STREAK + 1));
      const zStart = 2.4;
      for (let i = 0; i < slideCount; i++) {
        collectibles.push({
          lane: archObs.lane,
          kind: 'sini',
          siniMultiplier: pickSiniCollectibleMultiplier(multiplierSiniTier, distanceMeters, rng),
          y: 0.62,
          zOffset: zStart - i * SINI_ROW_SPACING,
        });
      }
      lastStreakLane = archObs.lane;
    } else if (openLane !== undefined) {
      const rowCount = SINI_MIN_STREAK + Math.floor(rng() * (SINI_MAX_STREAK - SINI_MIN_STREAK + 1));
      const zStart = 2.4;
      for (let i = 0; i < rowCount; i++) {
        collectibles.push({
          lane: openLane,
          kind: 'sini',
          siniMultiplier: pickSiniCollectibleMultiplier(multiplierSiniTier, distanceMeters, rng),
          y: 0.72,
          zOffset: zStart - i * SINI_ROW_SPACING,
        });
      }
      lastStreakLane = openLane;
    }
  }

  // Gap-bridge Sini streak: 36.3% chance (+10% over 33%), 3-5 Sini in a straight lane spaced 1m-3m based on obstacles in front
  const minObsZ = obstacles.reduce((min, o) => Math.min(min, o.zOffset), 0);
  const lastPrimaryZ = collectibles.reduce((min, c) => Math.min(min, c.zOffset), 0);
  const gapStartZ = Math.min(-9.2, lastPrimaryZ - 3.6, minObsZ - 2.6);
  const gapEndZ = -spacing + 3.6;
  const availableRunway = gapStartZ - gapEndZ;

  if (rng() < bridgeSiniChance && availableRunway >= (SINI_MIN_STREAK - 1) * SINI_BRIDGE_MIN_SPACING) {
    const maxFit = Math.floor(availableRunway / SINI_BRIDGE_MIN_SPACING) + 1;
    const bridgeCap = Math.min(SINI_MAX_STREAK, Math.max(SINI_MIN_STREAK, maxFit));
    const bridgeCount = Math.min(
      bridgeCap,
      SINI_MIN_STREAK + Math.floor(rng() * (bridgeCap - SINI_MIN_STREAK + 1)),
    );
    const stepZ = computeBridgeSiniSpacing(obstacles, availableRunway, bridgeCount, rng);
    const span = stepZ * (bridgeCount - 1);
    const bridgeStartZ = gapStartZ - Math.max(0, (availableRunway - span) * 0.5);

    const otherLanes: LaneIndex[] = [0, 1, 2].filter((l) => l !== lastStreakLane) as LaneIndex[];
    const bridgeLane = rng() < 0.5
      ? lastStreakLane
      : otherLanes[Math.floor(rng() * otherLanes.length)] ?? lastStreakLane;

    for (let i = 0; i < bridgeCount; i++) {
      collectibles.push({
        lane: bridgeLane,
        kind: 'sini',
        siniMultiplier: pickSiniCollectibleMultiplier(multiplierSiniTier, distanceMeters, rng),
        y: 0.72,
        zOffset: bridgeStartZ - i * stepZ,
      });
    }
  }

  // Distance-scheduled in-run Surprise Box pickup when lane clearance allows
  if (options?.spawnSurpriseBox && openLane !== undefined) {
    const hasPrimaryOnOpen = collectibles.some((c) => c.lane === openLane && c.zOffset <= 2.5);
    const zPos = hasPrimaryOnOpen ? gapStartZ + 1.6 : 0;
    collectibles.push({
      lane: openLane,
      kind: 'surprise_box',
      y: SURPRISE_BOX_AIR_Y,
      zOffset: zPos,
    });
  }

  // Rare distance-scheduled Rekebot or occasional Power-up clear of Sini ground chain
  const powerUpSpawnChance = getPowerUpSpawnChance(options?.powerUpAbundanceTier ?? 0);
  if (spawnRekebot) {
    collectibles.push({
      lane: safeExtraLane,
      kind: 'rekebot',
      y: REKEBOT_AIR_Y,
      zOffset: 5.0,
    });
  } else if (rng() < powerUpSpawnChance) {
    const powerUpType = pickPowerUpType(rng, options?.activePowerUpTypes);
    if (powerUpType !== null) {
      collectibles.push({
        lane: safeExtraLane,
        kind: 'powerup',
        powerUpType,
        y: getPowerUpSpawnY(powerUpType),
        zOffset: 5.2,
      });
    }
  }

  return { obstacles, collectibles };
}

export function canCollectItem(
  kind: CollectibleKind,
  runnerY: number,
  isJumping: boolean,
  itemY: number,
  dx: number,
  dz: number,
  powerUpType?: PowerUpType,
): boolean {
  const maxDx = kind === 'sini' ? 1.26 : 1.05;
  const maxDz = kind === 'sini' ? 1.35 : 1.15;
  const maxDy = kind === 'sini' ? 1.28 : 1.15;
  if (dx >= maxDx || dz >= maxDz) return false;
  const requiresJump =
    kind === 'rekebot' || kind === 'powerup' || kind === 'surprise_box' || itemY >= 2.0;
  if (requiresJump && !isJumping && runnerY < 0.3) {
    return false;
  }
  const dy = Math.abs(itemY - (runnerY + 0.85));
  return dy < maxDy;
}

export function doesRunnerCollideWithObstacle(
  runnerX: number,
  runnerY: number,
  isSliding: boolean,
  obstacleLane: LaneIndex,
  obstacleKind: ObstacleKind,
  dz: number,
  collider?: LocomotionColliderProfile,
): boolean {
  const laneX = LANE_POSITIONS[obstacleLane];
  const dx = Math.abs(runnerX - laneX);

  const halfDepth = obstacleKind === 'bajaj_parked' ? 1.85 : 0.72;
  const widthAdjust = collider ? collider.halfWidth - 0.42 : 0;
  const halfWidth = Math.max(0.68, (obstacleKind === 'bajaj_parked' ? 1.05 : 0.85) + widthAdjust);

  if (Math.abs(dz) > halfDepth || dx > halfWidth) {
    return false;
  }

  const effectiveBottomY = collider ? collider.bottomY : runnerY;

  if (obstacleKind === 'market_cart') {
    // Low obstacle: jumping >= 0.95m (or tucked hurdle feet >= 0.95m) clears it cleanly
    return effectiveBottomY < 0.95;
  }

  if (obstacleKind === 'woven_arch') {
    // Overhead banner: active slide/roll/skid silhouette clears underneath; standing/jumping hits
    if (collider) {
      return !collider.canClearOverheadArch;
    }
    if (isSliding && runnerY < 0.3) return false;
    return true;
  }

  if (obstacleKind === 'bajaj_parked') {
    // Tall full-size Bajaj: cannot be jumped over
    return effectiveBottomY < 2.9;
  }

  // Tall obstacle (stacked_burlap): cannot jump over normally
  return effectiveBottomY < 2.5;
}

export type BajajCrashScenario = 'frontal' | 'side' | 'airborne' | 'slide';

export type BajajHitOutcome = 'phase_through' | 'shield_block' | 'instant_gameover';

export function resolveBajajHitOutcome(hasNitro: boolean, hasShield: boolean): BajajHitOutcome {
  // Translucent Jebena Nitro phases cleanly through Bajajs without smashing or crashing.
  if (hasNitro) return 'phase_through';
  // Gasha / Teff Shield still blocks one Bajaj crash.
  if (hasShield) return 'shield_block';
  // Unshielded Bajaj contact is always an instant Game Over (never a surge/stumble).
  return 'instant_gameover';
}

export function classifyBajajCrashScenario(params: {
  runnerX: number;
  runnerY: number;
  bajajX: number;
  isJumping: boolean;
  isSliding: boolean;
  fastDropping: boolean;
  dodgeDir: -1 | 0 | 1;
  laneVelocity: number;
}): { scenario: BajajCrashScenario; side: -1 | 1 } {
  const { runnerX, runnerY, bajajX, isJumping, isSliding, fastDropping, dodgeDir, laneVelocity } = params;
  // Knock direction pushes runner away from the Bajaj body center
  const side: -1 | 1 =
    Math.abs(runnerX - bajajX) > 0.08
      ? runnerX >= bajajX
        ? 1
        : -1
      : dodgeDir !== 0
        ? (dodgeDir > 0 ? -1 : 1)
        : 1;

  if (isSliding || fastDropping) {
    return { scenario: 'slide', side };
  }
  if (runnerY > 0.35 || isJumping) {
    return { scenario: 'airborne', side };
  }
  if (dodgeDir !== 0 || Math.abs(laneVelocity) > 2.2) {
    return { scenario: 'side', side };
  }
  return { scenario: 'frontal', side };
}

// --- Sini Collectible Pipeline Constants & Helpers ---

export const SINI_SPIN_SPEED_RAD = Math.PI * 1.25; // 225 deg/s steady rotation (within 180-270 deg/s)
export const SINI_BOB_AMPLITUDE = 0.085;
export const SINI_BOB_FREQUENCY = 3.6;
export const SINI_POP_DURATION = 0.055; // ~3-4 frames @ 60fps
export const SINI_POP_MAX_SCALE = 1.25;
export const SINI_MAGNET_RADIUS = 11.5;
export const SINI_MAGNET_UNLATCH_DURATION = 0.075;
export const SINI_MAGNET_PULL_DURATION = 0.24;
export const SINI_FLIGHT_DURATION = 0.36;

export interface SiniIdlePose {
  y: number;
  bobOffset: number;
  spinDelta: number;
  shadowScale: number;
  shadowOpacity: number;
}

export function computeSiniIdlePose(
  baseY: number,
  elapsedTime: number,
  phaseOffset: number,
  dt: number,
): SiniIdlePose {
  const bobOffset = Math.sin(elapsedTime * SINI_BOB_FREQUENCY + phaseOffset) * SINI_BOB_AMPLITUDE;
  const y = baseY + bobOffset;
  const heightAboveLow = Math.max(0, y - 0.65);
  const shadowScale = Math.max(0.42, Math.min(1.06, 1.04 - heightAboveLow * 0.26));
  const shadowOpacity = Math.max(0.16, Math.min(0.44, 0.42 - heightAboveLow * 0.11));
  return {
    y,
    bobOffset,
    spinDelta: SINI_SPIN_SPEED_RAD * Math.max(0, dt),
    shadowScale,
    shadowOpacity,
  };
}

export function evaluateSiniPopScale(progress01: number): number {
  const t = Math.max(0, Math.min(1, progress01));
  if (t < 0.55) {
    const u = t / 0.55;
    // Fast punch up to 1.25x
    return 1 + (SINI_POP_MAX_SCALE - 1) * (1 - Math.pow(1 - u, 2));
  }
  const u = (t - 0.55) / 0.45;
  return SINI_POP_MAX_SCALE - (SINI_POP_MAX_SCALE - 0.92) * (u * u);
}

export interface SiniMagnetStepResult {
  x: number;
  y: number;
  z: number;
  tiltX: number;
  tiltZ: number;
  spinSpeedMultiplier: number;
  arrived: boolean;
}

export function stepSiniMagnetMotion(params: {
  x: number;
  y: number;
  z: number;
  unlatchDirX: number;
  unlatchDirY: number;
  unlatchDirZ: number;
  magnetElapsed: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  dt: number;
}): SiniMagnetStepResult {
  const {
    x,
    y,
    z,
    unlatchDirX,
    unlatchDirY,
    unlatchDirZ,
    magnetElapsed,
    targetX,
    targetY,
    targetZ,
    dt,
  } = params;
  const safeDt = Math.max(0, dt);

  if (magnetElapsed < SINI_MAGNET_UNLATCH_DURATION) {
    // Brief outward/upward unlatch anticipation kick before vacuum whip-in
    const unlatchRatio = 1 - magnetElapsed / SINI_MAGNET_UNLATCH_DURATION;
    const kickSpeed = 2.6 * unlatchRatio;
    const nextX = x + unlatchDirX * kickSpeed * safeDt;
    const nextY = y + (0.95 + unlatchDirY * 0.65) * kickSpeed * 0.5 * safeDt;
    const nextZ = z + unlatchDirZ * kickSpeed * 0.4 * safeDt;
    return {
      x: nextX,
      y: nextY,
      z: nextZ,
      tiltX: -0.18 * unlatchRatio,
      tiltZ: -unlatchDirX * 0.25 * unlatchRatio,
      spinSpeedMultiplier: 2.2,
      arrived: false,
    };
  }

  const pullTime = magnetElapsed - SINI_MAGNET_UNLATCH_DURATION;
  const pullProgress = Math.max(0, Math.min(1, pullTime / SINI_MAGNET_PULL_DURATION));
  const dx = targetX - x;
  const dy = targetY - y;
  const dz = targetZ - z;
  const dist = Math.hypot(dx, dy, dz);

  // Aggressive ease-in vacuum speed curve that guarantees snap capture by end of curve
  const speed = 12 + Math.pow(pullProgress, 2) * 58;
  const stepDist = speed * safeDt;

  if (dist <= 0.42 || stepDist >= dist || pullProgress >= 1) {
    return {
      x: targetX,
      y: targetY,
      z: targetZ,
      tiltX: Math.max(-0.55, Math.min(0.55, -dy * 0.35)),
      tiltZ: Math.max(-0.55, Math.min(0.55, -dx * 0.35)),
      spinSpeedMultiplier: 4.4,
      arrived: true,
    };
  }

  const invDist = 1 / Math.max(0.0001, dist);
  const nx = dx * invDist;
  const ny = dy * invDist;
  const nz = dz * invDist;

  // Blend vector displacement with progressive attraction factor to hug moving lane changes seamlessly
  const trackBlend = Math.min(1, stepDist * invDist + Math.pow(pullProgress, 3) * 0.35);
  const nextX = x + dx * trackBlend;
  const nextY = y + dy * trackBlend;
  const nextZ = z + dz * trackBlend;

  return {
    x: nextX,
    y: nextY,
    z: nextZ,
    tiltX: Math.max(-0.55, Math.min(0.55, (nz - ny * 0.45) * 0.55)),
    tiltZ: Math.max(-0.62, Math.min(0.62, -nx * 0.62)),
    spinSpeedMultiplier: 2.6 + pullProgress * 2.4,
    arrived: false,
  };
}

export interface SiniFlightPoint {
  x: number;
  y: number;
  scale: number;
  tiltZ: number;
}

export function evaluateSiniFlightBezier(
  p0x: number,
  p0y: number,
  p2x: number,
  p2y: number,
  progress01: number,
  startScale = 1,
  viewportWidth = 400,
  viewportHeight = 800,
): SiniFlightPoint {
  const t = Math.max(0, Math.min(1, progress01));
  // Ease slightly in-out so launch snaps cleanly and tucks fast into the top-left HUD counter
  const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  const inv = 1 - e;

  // Control point bows outward to the right and gently downward first before sweeping up-left into HUD counter
  const bowOutX = Math.max(viewportWidth * 0.14, 52);
  const bowDownY = Math.max(viewportHeight * 0.09, 64);
  const ctrlX = Math.min(viewportWidth - 28, Math.max(p0x, p2x) + bowOutX);
  const ctrlY = Math.min(viewportHeight - 28, p0y + bowDownY);

  const x = inv * inv * p0x + 2 * inv * e * ctrlX + e * e * p2x;
  const y = inv * inv * p0y + 2 * inv * e * ctrlY + e * e * p2y;

  // Smoothly scale down into the counter silhouette as flight nears arrival
  const scale = startScale + (0.34 - startScale) * Math.pow(e, 1.35);

  // Tangent derivative for subtle banking tilt along curve
  const tanX = 2 * inv * (ctrlX - p0x) + 2 * e * (p2x - ctrlX);
  const tanY = 2 * inv * (ctrlY - p0y) + 2 * e * (p2y - ctrlY);
  const tiltZ = Math.max(-0.42, Math.min(0.42, (-tanX / Math.max(120, Math.hypot(tanX, tanY))) * 0.35));

  return { x, y, scale, tiltZ };
}

// =============================================================================
// "Save Me!" Rekebot Revive Mechanic Rules
// =============================================================================

export const MAX_REVIVES_PER_RUN = 5;
export const SAVE_ME_FLOG_DELAY_SECONDS = 1.0;
export const SAVE_ME_COUNTDOWN_SECONDS = 5;
export const RESUME_COUNTDOWN_SECONDS = 3;
export const REVIVE_INVULNERABILITY_SECONDS = 1.8;
export const REVIVE_CLEAR_BEHIND_Z = 4.0;
export const REVIVE_CLEAR_AHEAD_Z = -46.0;

export function shouldFreezeSimulationForState(state: string): boolean {
  return state === 'paused' || state === 'saveme' || state === 'resuming';
}

export function shouldAnimateReviveEffectsForState(state: string): boolean {
  return state === 'resuming' || !shouldFreezeSimulationForState(state);
}

export function resolvePostCountdownInvulnerability(pendingReviveGrace: boolean): {
  invulnerabilityTimer: number;
  pendingReviveGrace: boolean;
} {
  if (pendingReviveGrace) {
    return {
      invulnerabilityTimer: REVIVE_INVULNERABILITY_SECONDS,
      pendingReviveGrace: false,
    };
  }
  return {
    invulnerabilityTimer: 0,
    pendingReviveGrace: false,
  };
}

export function canOfferRevive(revivesUsed: number): boolean {
  const safeUsed = Number.isFinite(revivesUsed) ? Math.max(0, Math.floor(revivesUsed)) : 0;
  return safeUsed < MAX_REVIVES_PER_RUN;
}

export function getReviveCost(revivesUsed: number): number | null {
  const safeUsed = Number.isFinite(revivesUsed) ? Math.max(0, Math.floor(revivesUsed)) : 0;
  if (safeUsed >= MAX_REVIVES_PER_RUN) return null;
  return 2 ** safeUsed; // 1, 2, 4, 8, 16
}

export function getAvailableRekebotsForRevive(
  bankedRekebots: number,
  runRekebotsCollected: number,
  runRekebotsSpent = 0,
): number {
  const safeBanked = Number.isFinite(bankedRekebots) ? Math.max(0, Math.floor(bankedRekebots)) : 0;
  const safeCollected = Number.isFinite(runRekebotsCollected)
    ? Math.max(0, Math.floor(runRekebotsCollected))
    : 0;
  const safeSpent = Number.isFinite(runRekebotsSpent)
    ? Math.max(0, Math.floor(runRekebotsSpent))
    : 0;
  return safeBanked + Math.max(0, safeCollected - safeSpent);
}

export interface ReviveSpendResult {
  canAfford: boolean;
  cost: number;
  deductFromBanked: number;
  deductFromRun: number;
  nextBanked: number;
  nextRunSpent: number;
  available: number;
}

export function computeReviveSpend(
  bankedRekebots: number,
  runRekebotsCollected: number,
  runRekebotsSpent: number,
  revivesUsed: number,
): ReviveSpendResult {
  const safeBanked = Number.isFinite(bankedRekebots) ? Math.max(0, Math.floor(bankedRekebots)) : 0;
  const safeCollected = Number.isFinite(runRekebotsCollected)
    ? Math.max(0, Math.floor(runRekebotsCollected))
    : 0;
  const safeSpent = Number.isFinite(runRekebotsSpent)
    ? Math.max(0, Math.floor(runRekebotsSpent))
    : 0;
  const cost = getReviveCost(revivesUsed);
  const available = getAvailableRekebotsForRevive(safeBanked, safeCollected, safeSpent);

  if (cost === null || available < cost) {
    return {
      canAfford: false,
      cost: cost ?? 0,
      deductFromBanked: 0,
      deductFromRun: 0,
      nextBanked: safeBanked,
      nextRunSpent: safeSpent,
      available,
    };
  }

  const deductFromBanked = Math.min(safeBanked, cost);
  const deductFromRun = cost - deductFromBanked;
  return {
    canAfford: true,
    cost,
    deductFromBanked,
    deductFromRun,
    nextBanked: safeBanked - deductFromBanked,
    nextRunSpent: safeSpent + deductFromRun,
    available,
  };
}

export function shouldIgnoreObstacleCollision(invulnerabilityTimer: number): boolean {
  return Number.isFinite(invulnerabilityTimer) && invulnerabilityTimer > 0;
}

export function isObstacleInReviveClearZone(z: number): boolean {
  return Number.isFinite(z) && z <= REVIVE_CLEAR_BEHIND_Z && z >= REVIVE_CLEAR_AHEAD_Z;
}

export function resetAuntieAfterRevive(state: AuntiePursuitState, runnerX = 0): void {
  const safeX = Math.max(-2.75, Math.min(2.75, runnerX + 0.62));
  state.z = AUNTIE_OUTPACED_Z;
  state.x = safeX;
  state.y = 0;
  state.vy = 0;
  state.lane = findNearestLaneIndex(safeX);
  state.targetX = safeX;
  state.dodgeStartX = safeX;
  state.dodgeElapsed = 0;
  state.dodgeDir = 0;
  state.dodgeSettleTimer = 0;
  state.laneVelocity = 0;
  state.isJumping = false;
  state.jumpElapsed = 0;
  state.fastDropping = false;
  state.landRecoveryTimer = 0;
  state.isSliding = false;
  state.slideTimer = 0;
  state.mood = 'chase';
  state.queuedActions.length = 0;
  state.phaseElapsed = 1.0;
  state.surgeTimer = 0;
}

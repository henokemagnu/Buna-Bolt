export type GameState =
  | 'title'
  | 'launching'
  | 'playing'
  | 'paused'
  | 'resuming'
  | 'collision'
  | 'saveme'
  | 'gameover';

export type LaneIndex = 0 | 1 | 2;

export type RunnerId = 'abebe' | 'selam' | 'dawit';

export type RunnerOutfitId = 'default' | 'outfit_2' | 'outfit_3';

export type OutfitAccessoryKind =
  | 'shawl_collar'
  | 'tinted_shades'
  | 'gold_aviators'
  | 'braided_crown'
  | 'anklet_bangles'
  | 'gala_tiara'
  | 'backwards_cap'
  | 'wristguards'
  | 'sport_visor'
  | 'tibeb_streetwear'
  | 'royal_plum_stole';

export type OutfitThumbnailVariant =
  | 'shemma_tunic'
  | 'tibeb_hoodie_cargo'
  | 'royal_plum_henley'
  | 'mercato_tibeb'
  | 'addis_indigo_crown'
  | 'sunrise_gala_tiara'
  | 'bole_emerald_sport'
  | 'midnight_roast_cap'
  | 'yirgacheffe_pro_visor';

export interface RunnerOutfitDefinition {
  id: RunnerOutfitId;
  name: string;
  costRekebots: number;
  shirtColor: number;
  pantsColor: number;
  accentColor: number;
  hatColor: number;
  accessoryColor: number;
  accessories: readonly OutfitAccessoryKind[];
  thumbnailVariant: OutfitThumbnailVariant;
  thumbnailBackdrop: 'dark_roast' | 'warm_cream';
}

export interface RunnerCharacter {
  id: RunnerId;
  name: string;
  amharicTag: string;
  tagline: string;
  costSini: number;
  shirtColor: number;
  accentColor: number;
  pantsColor: number;
  skinColor: number;
  hatColor: number;
}

export const RUNNER_CHARACTERS: RunnerCharacter[] = [
  {
    id: 'abebe',
    name: 'Abebe',
    amharicTag: 'አበበ',
    tagline: 'Piazza sprinter in royal Habesha shemma.',
    costSini: 0,
    shirtColor: 0xfaf6ec,
    accentColor: 0xd97706,
    pantsColor: 0xf4efe2,
    skinColor: 0x5c341d,
    hatColor: 0x14532d,
  },
  {
    id: 'selam',
    name: 'Selam',
    amharicTag: 'ሰላም',
    tagline: 'Mercato sprint champion with tibeb style.',
    costSini: 2000,
    shirtColor: 0xf4f0e6,
    accentColor: 0xd93829,
    pantsColor: 0x1e4d3b,
    skinColor: 0x8a5233,
    hatColor: 0xeab308,
  },
  {
    id: 'dawit',
    name: 'Dawit',
    amharicTag: 'ዳዊት',
    tagline: 'Bole skateboarder fueled by roasted Yirgacheffe.',
    costSini: 4500,
    shirtColor: 0x16803c,
    accentColor: 0xfacc15,
    pantsColor: 0x292524,
    skinColor: 0x6f4024,
    hatColor: 0x1f2937,
  },
];

export type PowerUpType = 'buna_magnet' | 'jebena_boost' | 'teff_shield';

export interface ActivePowerUpState {
  type: PowerUpType | null;
  remaining: number;
  duration: number;
}

export interface ActivePowerUpSlot {
  type: PowerUpType;
  remaining: number;
  duration: number;
  sequence: number;
}

export interface PowerUpStackState {
  slots: ActivePowerUpSlot[];
  nextSequence: number;
}

export type ObstacleKind =
  | 'market_cart' // Low barrier: jump over
  | 'woven_arch' // Overhead festival banner: slide under
  | 'stacked_burlap' // Tall sack stack: switch lane
  | 'bajaj_parked'; // Stationary parked blue Bajaj: switch lane

export type CollectibleKind = 'sini' | 'rekebot' | 'powerup' | 'surprise_box';

export type SiniMultiplierValue = 1 | 2 | 3;

export interface PlayerUpgrades {
  multiplierSiniTier: number;
  surpriseBoxCadenceTier: number;
  powerUpAbundanceTier: number;
}

export type IdleEmoteId =
  | 'eskista_shimmy'
  | 'buna_sip'
  | 'cheeky_wave'
  | 'balance_wobble'
  | 'shoulder_pop'
  | 'flirty_wink'
  | 'flirty_shy'
  | 'flirty_heart';

export interface RunStats {
  distance: number; // integer meters
  multiplierLevel: number; // integer >= 1
  coinsCollected: number; // ሲኒ collected in current run
  rekebotsCollected: number; // Rekebots collected in current run
  powerupsCollected: number; // Power-ups collected in current run
  surpriseBoxesCollected?: number; // Free Surprise Boxes collected in current run
  powerUpScoreBonus?: number; // Bonus score accrued from active power-ups (+5/s per active power-up)
  score: number; // (distance * multiplierLevel) + (coinsCollected * 1) + (rekebotsCollected * 3) + powerUpScoreBonus (+5/s per active power-up)
  jumpsCount: number;
  slidesCount: number;
  laneChangesCount?: number;
  closeDodgesCount?: number;
  acrobaticCombosCount?: number;
  jebenaBoostsCollected?: number;
  noReviveDistance?: number;
  cleanNoHitSiniStreak?: number;
  cleanNoHitDistance?: number;
  speed: number;
  activePowerUp: ActivePowerUpState;
  activePowerUps?: ActivePowerUpSlot[];
  hasShield: boolean;
  funnyQuip: string | null;
  revivesUsed?: number;
  rekebotsSpentInRun?: number;
  milestoneTier?: number;
}

export interface DistanceMilestoneEvent {
  tier: number;
  distanceMeters: number;
  baseSpeed: number;
  speedMultiplier: number;
  obstacleDensityMultiplier: number;
}

export interface MissionStats {
  totalDistance: number;
  totalSini: number;
  totalRekebots: number;
  totalPowerups: number;
  totalSlides: number;
  totalJumps: number;
  bestRunScore: number;
  totalLaneChanges?: number;
  totalCloseDodges?: number;
  totalAcrobaticCombos?: number;
  totalAgelgels?: number;
  totalJebenaBoosts?: number;
  totalMilestonesCleared?: number;
  bestRunDistance?: number;
  bestRunSini?: number;
  bestRunRekebots?: number;
  bestRunJebenaBoosts?: number;
  bestRunAgelgels?: number;
  bestRunCloseDodges?: number;
  bestRunAcrobaticCombos?: number;
  bestNoReviveDistance?: number;
  bestCleanSiniStreak?: number;
  bestCleanDistance?: number;
}

export type MissionScope = 'cumulative' | 'single_run';

export interface MissionDefinition {
  id: string;
  title: string;
  description: string;
  statKey: keyof MissionStats;
  target: number;
  scope: MissionScope;
  setNumber?: number;
  setThemeKey?: string;
  titleKey?: string;
  descriptionKey?: string;
  descriptionParams?: Record<string, string | number>;
}

export type SurpriseBoxRarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';

export interface SurpriseBoxReward {
  type: 'sini' | 'rekebot';
  amount: number;
  rarity: SurpriseBoxRarity;
  label: string;
}

export interface PlayerProfile {
  uid: string;
  displayName: string;
  totalSini: number;
  totalRekebots: number;
  bestScore: number;
  bestDistance: number;
  runsCompleted: number;
  selectedRunner: RunnerId;
  unlockedRunners: RunnerId[];
  unlockedOutfits?: Record<RunnerId, RunnerOutfitId[]>;
  equippedOutfits?: Record<RunnerId, RunnerOutfitId>;
  completedMissionIds: string[];
  missionStats: MissionStats;
  powerUpLevels: Record<PowerUpType, number>;
  upgrades?: PlayerUpgrades;
  freeSurpriseBoxes?: number;
  language?: string;
  revision?: number;
  updatedAtMs?: number;
  resetAtMs?: number;
}

export type ProfileImageMode = 'preset' | 'custom';

export interface LeaderboardEntry {
  userId: string;
  tg_user_id?: string;
  runnerName: string;
  username?: string | null;
  profileImageMode?: ProfileImageMode;
  avatarId?: string | null;
  customAvatarUrl?: string | null;
  avatarUpdatedAt?: number;
  photoUrl?: string | null;
  country?: string | null;
  countryCode?: string | null;
  score: number;
  bestScore?: number;
  distance: number;
  multiplier: number;
  sini: number;
  powerups: number;
  rekebots: number;
  characterId: RunnerId;
  updatedAtMs?: number;
  updatedAt?: number;
  achievedAtMs?: number;
  achievedAt?: number;
}

export interface WardrobeHeadProjection {
  x: number;
  y: number;
  visible: boolean;
}


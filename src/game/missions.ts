import type {
  MissionDefinition,
  MissionStats,
  RunStats,
} from './types.ts';

export const MISSION_BATCH_SIZE = 3;
export const BASE_SET_COUNT = 6;
export const SET_COMPLETION_REKEBOT_REWARD = 3;
export const MAX_SET_REKEBOT_REWARD = 8;

export interface SetCompletionReward {
  rekebots: number;
  agelgels: number;
}

export function getSetCompletionReward(setNumber: number): SetCompletionReward {
  const safeSet = Math.max(1, Math.floor(setNumber));
  return {
    rekebots: Math.min(MAX_SET_REKEBOT_REWARD, 2 + safeSet),
    agelgels: safeSet % 2 === 0 ? 1 : 0,
  };
}

export const SET_THEME_KEYS: readonly string[] = [
  'missionThemePiazza',
  'missionThemeBole',
  'missionThemeMercato',
  'missionThemeRushHour',
  'missionThemeEntoto',
  'missionThemeGrandPrix',
] as const;

export const PRESTIGE_DISTRICT_NAMES = [
  'Yirgacheffe',
  'Sidama',
  'Kazanchis',
  'Kaffa',
  'Unity Park',
  'Harar',
  'Lalibela',
  'Gondar',
  'Awash',
  'Jimma',
  'Bishoftu',
  'Hawassa',
] as const;

export const MISSIONS: MissionDefinition[] = [
  // SET 1 — Piazza Morning Run
  {
    id: 'm_s1_0',
    title: 'Piazza Warm-Up',
    description: 'Run a total of 1,200m through Addis streets.',
    statKey: 'totalDistance',
    target: 1200,
    scope: 'cumulative',
    setNumber: 1,
    setThemeKey: 'missionThemePiazza',
    titleKey: 'mTitlePiazzaWarmUp',
    descriptionKey: 'mDescTotalDistance',
    descriptionParams: { target: 1200 },
  },
  {
    id: 'm_s1_1',
    title: 'First Buna Round',
    description: 'Collect 100 ሲኒ coffee cups.',
    statKey: 'totalSini',
    target: 100,
    scope: 'cumulative',
    setNumber: 1,
    setThemeKey: 'missionThemePiazza',
    titleKey: 'mTitleFirstBunaRound',
    descriptionKey: 'mDescTotalSini',
    descriptionParams: { target: 100 },
  },
  {
    id: 'm_s1_2',
    title: 'Market Cart Leap',
    description: 'Jump over 15 obstacles.',
    statKey: 'totalJumps',
    target: 15,
    scope: 'cumulative',
    setNumber: 1,
    setThemeKey: 'missionThemePiazza',
    titleKey: 'mTitleMarketCartLeap',
    descriptionKey: 'mDescTotalJumps',
    descriptionParams: { target: 15 },
  },

  // SET 2 — Bole Boulevard Tempo
  {
    id: 'm_s2_0',
    title: 'Tibeb Arch Slide',
    description: 'Slide underneath 20 street arches.',
    statKey: 'totalSlides',
    target: 20,
    scope: 'cumulative',
    setNumber: 2,
    setThemeKey: 'missionThemeBole',
    titleKey: 'mTitleTibebArchSlide',
    descriptionKey: 'mDescTotalSlides',
    descriptionParams: { target: 20 },
  },
  {
    id: 'm_s2_1',
    title: 'Avenue Weave',
    description: 'Switch lanes 45 times across traffic.',
    statKey: 'totalLaneChanges',
    target: 45,
    scope: 'cumulative',
    setNumber: 2,
    setThemeKey: 'missionThemeBole',
    titleKey: 'mTitleAvenueWeave',
    descriptionKey: 'mDescTotalLaneChanges',
    descriptionParams: { target: 45 },
  },
  {
    id: 'm_s2_2',
    title: 'Jebena Alchemist',
    description: 'Activate 4 Buna power-ups.',
    statKey: 'totalPowerups',
    target: 4,
    scope: 'cumulative',
    setNumber: 2,
    setThemeKey: 'missionThemeBole',
    titleKey: 'mTitleJebenaAlchemist',
    descriptionKey: 'mDescTotalPowerups',
    descriptionParams: { target: 4 },
  },

  // SET 3 — Mercato Hustle
  {
    id: 'm_s3_0',
    title: 'Mercato Sprint',
    description: 'Reach 550m in a single run.',
    statKey: 'bestRunDistance',
    target: 550,
    scope: 'single_run',
    setNumber: 3,
    setThemeKey: 'missionThemeMercato',
    titleKey: 'mTitleMercatoSprint',
    descriptionKey: 'mDescRunDistance',
    descriptionParams: { target: 550 },
  },
  {
    id: 'm_s3_1',
    title: 'Ceremony Host',
    description: 'Gather 2 traditional Rekebots.',
    statKey: 'totalRekebots',
    target: 2,
    scope: 'cumulative',
    setNumber: 3,
    setThemeKey: 'missionThemeMercato',
    titleKey: 'mTitleCeremonyHost',
    descriptionKey: 'mDescTotalRekebots',
    descriptionParams: { target: 2 },
  },
  {
    id: 'm_s3_2',
    title: 'Clean Footwork',
    description: 'Dodge 24 obstacles cleanly.',
    statKey: 'totalCloseDodges',
    target: 24,
    scope: 'cumulative',
    setNumber: 3,
    setThemeKey: 'missionThemeMercato',
    titleKey: 'mTitleCleanFootwork',
    descriptionKey: 'mDescTotalDodges',
    descriptionParams: { target: 24 },
  },

  // SET 4 — Addis Rush Hour
  {
    id: 'm_s4_0',
    title: 'Single-Run Roasting',
    description: 'Collect 140 ሲኒ cups in a single run.',
    statKey: 'bestRunSini',
    target: 140,
    scope: 'single_run',
    setNumber: 4,
    setThemeKey: 'missionThemeRushHour',
    titleKey: 'mTitleSingleRunRoasting',
    descriptionKey: 'mDescRunSini',
    descriptionParams: { target: 140 },
  },
  {
    id: 'm_s4_1',
    title: 'Double Roast Surge',
    description: 'Trigger 2 Jebena boosts in a single run.',
    statKey: 'bestRunJebenaBoosts',
    target: 2,
    scope: 'single_run',
    setNumber: 4,
    setThemeKey: 'missionThemeRushHour',
    titleKey: 'mTitleDoubleRoastSurge',
    descriptionKey: 'mDescRunJebena',
    descriptionParams: { target: 2 },
  },
  {
    id: 'm_s4_2',
    title: 'Eskista Rhythm',
    description: 'Chain 12 jump-slide rhythm combos.',
    statKey: 'totalAcrobaticCombos',
    target: 12,
    scope: 'cumulative',
    setNumber: 4,
    setThemeKey: 'missionThemeRushHour',
    titleKey: 'mTitleEskistaRhythm',
    descriptionKey: 'mDescTotalCombos',
    descriptionParams: { target: 12 },
  },

  // SET 5 — Entoto Highland Ascent
  {
    id: 'm_s5_0',
    title: 'No-Revive Ascent',
    description: 'Reach 1,000m in one run without Save Me!.',
    statKey: 'bestNoReviveDistance',
    target: 1000,
    scope: 'single_run',
    setNumber: 5,
    setThemeKey: 'missionThemeEntoto',
    titleKey: 'mTitleNoReviveAscent',
    descriptionKey: 'mDescNoReviveDistance',
    descriptionParams: { target: 1000 },
  },
  {
    id: 'm_s5_1',
    title: "Courier's Bundle",
    description: 'Collect 2 Agelgel vessels on the road.',
    statKey: 'totalAgelgels',
    target: 2,
    scope: 'cumulative',
    setNumber: 5,
    setThemeKey: 'missionThemeEntoto',
    titleKey: 'mTitleCouriersBundle',
    descriptionKey: 'mDescTotalAgelgels',
    descriptionParams: { target: 2 },
  },
  {
    id: 'm_s5_2',
    title: 'Unbroken Pour',
    description: 'Collect 75 ሲኒ cups in one streak without stumbling.',
    statKey: 'bestCleanSiniStreak',
    target: 75,
    scope: 'single_run',
    setNumber: 5,
    setThemeKey: 'missionThemeEntoto',
    titleKey: 'mTitleUnbrokenPour',
    descriptionKey: 'mDescCleanSiniStreak',
    descriptionParams: { target: 75 },
  },

  // SET 6 — Ceremonial Grand Prix
  {
    id: 'm_s6_0',
    title: 'Grand Prix Marathon',
    description: 'Reach 1,800m in a single run.',
    statKey: 'bestRunDistance',
    target: 1800,
    scope: 'single_run',
    setNumber: 6,
    setThemeKey: 'missionThemeGrandPrix',
    titleKey: 'mTitleGrandPrixMarathon',
    descriptionKey: 'mDescRunDistance',
    descriptionParams: { target: 1800 },
  },
  {
    id: 'm_s6_1',
    title: 'Highland Legend',
    description: 'Score 4,500 points in a single run.',
    statKey: 'bestRunScore',
    target: 4500,
    scope: 'single_run',
    setNumber: 6,
    setThemeKey: 'missionThemeGrandPrix',
    titleKey: 'mTitleHighlandLegend',
    descriptionKey: 'mDescRunScore',
    descriptionParams: { target: 4500 },
  },
  {
    id: 'm_s6_2',
    title: 'Precision Weaver',
    description: 'Dodge 30 obstacles cleanly in a single run.',
    statKey: 'bestRunCloseDodges',
    target: 30,
    scope: 'single_run',
    setNumber: 6,
    setThemeKey: 'missionThemeGrandPrix',
    titleKey: 'mTitlePrecisionWeaver',
    descriptionKey: 'mDescRunDodges',
    descriptionParams: { target: 30 },
  },
];

const LEGACY_MISSION_ID_MAP: Readonly<Record<string, string>> = {
  m_dist_300: 'm_s1_0',
  m_sini_40: 'm_s1_1',
  m_rekebot_4: 'm_s1_2',
  m_jump_15: 'm_s2_0',
  m_slide_10: 'm_s2_1',
  m_powerup_3: 'm_s2_2',
  m_dist_1500: 'm_s3_0',
  m_sini_200: 'm_s3_1',
  m_rekebot_15: 'm_s3_2',
};

const SET_MISSION_ID_RE = /^m_s([1-9]\d*)_(0|1|2)$/;

export function normalizeMissionId(id: string): string | null {
  if (typeof id !== 'string') return null;
  if (SET_MISSION_ID_RE.test(id)) return id;
  return LEGACY_MISSION_ID_MAP[id] ?? null;
}

export function sanitizeMissionIds(ids: unknown): string[] {
  if (!Array.isArray(ids)) return [];
  const unique = new Set<string>();
  for (const raw of ids) {
    if (typeof raw !== 'string') continue;
    const mapped = normalizeMissionId(raw);
    if (mapped) unique.add(mapped);
  }
  return Array.from(unique);
}

export function isValidMissionId(id: string): boolean {
  return normalizeMissionId(id) !== null;
}

export const MISSION_STAT_KEYS: readonly (keyof MissionStats)[] = [
  'totalDistance',
  'totalSini',
  'totalRekebots',
  'totalPowerups',
  'totalSlides',
  'totalJumps',
  'bestRunScore',
  'totalLaneChanges',
  'totalCloseDodges',
  'totalAcrobaticCombos',
  'totalAgelgels',
  'totalJebenaBoosts',
  'totalMilestonesCleared',
  'bestRunDistance',
  'bestRunSini',
  'bestRunRekebots',
  'bestRunJebenaBoosts',
  'bestRunAgelgels',
  'bestRunCloseDodges',
  'bestRunAcrobaticCombos',
  'bestNoReviveDistance',
  'bestCleanSiniStreak',
  'bestCleanDistance',
] as const;

export function createEmptyMissionStats(): MissionStats {
  return {
    totalDistance: 0,
    totalSini: 0,
    totalRekebots: 0,
    totalPowerups: 0,
    totalSlides: 0,
    totalJumps: 0,
    bestRunScore: 0,
    totalLaneChanges: 0,
    totalCloseDodges: 0,
    totalAcrobaticCombos: 0,
    totalAgelgels: 0,
    totalJebenaBoosts: 0,
    totalMilestonesCleared: 0,
    bestRunDistance: 0,
    bestRunSini: 0,
    bestRunRekebots: 0,
    bestRunJebenaBoosts: 0,
    bestRunAgelgels: 0,
    bestRunCloseDodges: 0,
    bestRunAcrobaticCombos: 0,
    bestNoReviveDistance: 0,
    bestCleanSiniStreak: 0,
    bestCleanDistance: 0,
  };
}

export function sanitizeMissionStats(raw?: Partial<MissionStats> | null): MissionStats {
  const out = createEmptyMissionStats();
  if (!raw || typeof raw !== 'object') return out;
  for (const key of MISSION_STAT_KEYS) {
    const val = raw[key];
    out[key] = typeof val === 'number' && Number.isFinite(val) ? Math.max(0, Math.floor(val)) : 0;
  }
  return out;
}

export function mergeMissionStats(
  ...sources: Array<Partial<MissionStats> | null | undefined>
): MissionStats {
  const out = createEmptyMissionStats();
  for (const source of sources) {
    if (!source || typeof source !== 'object') continue;
    for (const key of MISSION_STAT_KEYS) {
      const val = source[key];
      const cleanVal =
        typeof val === 'number' && Number.isFinite(val) ? Math.max(0, Math.floor(val)) : 0;
      if (cleanVal > (out[key] ?? 0)) {
        out[key] = cleanVal;
      }
    }
  }
  return out;
}

export function getMissionStatValue(stats: MissionStats | undefined | null, key: keyof MissionStats): number {
  if (!stats) return 0;
  const val = stats[key];
  if (typeof val !== 'number' || !Number.isFinite(val)) return 0;
  return Math.max(0, Math.floor(val));
}

function roundToStep(value: number, step: number): number {
  return Math.max(step, Math.round(value / step) * step);
}

export function getSetThemeInfo(setNumber: number): {
  themeKey: string;
  district?: string;
} {
  const safeSet = Math.max(1, Math.floor(setNumber));
  if (safeSet <= BASE_SET_COUNT) {
    return { themeKey: SET_THEME_KEYS[safeSet - 1] ?? SET_THEME_KEYS[0] };
  }
  const district =
    PRESTIGE_DISTRICT_NAMES[(safeSet - BASE_SET_COUNT - 1) % PRESTIGE_DISTRICT_NAMES.length];
  return {
    themeKey: 'missionThemePrestige',
    district,
  };
}

export function getMissionsForSet(setNumber: number): MissionDefinition[] {
  const safeSet = Math.max(1, Math.floor(setNumber));
  if (safeSet <= BASE_SET_COUNT) {
    const start = (safeSet - 1) * MISSION_BATCH_SIZE;
    return MISSIONS.slice(start, start + MISSION_BATCH_SIZE);
  }

  // Endless Prestige Circuit (Set 7+): Steady +25% ramp per step across 4 rotating arcade archetypes
  const k = safeSet - BASE_SET_COUNT;
  const district =
    PRESTIGE_DISTRICT_NAMES[(k - 1) % PRESTIGE_DISTRICT_NAMES.length];
  const ramp = Math.pow(1.25, Math.min(k - 1, 14));
  const cycle = (k - 1) % 4;

  if (cycle === 0) {
    const runDist = roundToStep(2200 * ramp, 50);
    const runScore = roundToStep(5600 * ramp, 100);
    const milestones = Math.min(20, 2 + Math.floor(k * 0.75));
    return [
      {
        id: `m_s${safeSet}_0`,
        title: `${district} Endurance`,
        description: `Reach ${runDist}m in a single run.`,
        statKey: 'bestRunDistance',
        target: runDist,
        scope: 'single_run',
        setNumber: safeSet,
        setThemeKey: 'missionThemePrestige',
        titleKey: 'mTitlePrestigeEndurance',
        descriptionKey: 'mDescRunDistance',
        descriptionParams: { district, target: runDist },
      },
      {
        id: `m_s${safeSet}_1`,
        title: `${district} Glory`,
        description: `Score ${runScore} points in a single run.`,
        statKey: 'bestRunScore',
        target: runScore,
        scope: 'single_run',
        setNumber: safeSet,
        setThemeKey: 'missionThemePrestige',
        titleKey: 'mTitlePrestigeGlory',
        descriptionKey: 'mDescRunScore',
        descriptionParams: { district, target: runScore },
      },
      {
        id: `m_s${safeSet}_2`,
        title: `${district} Signpost`,
        description: `Cross ${milestones} distance milestones (1,000m each).`,
        statKey: 'totalMilestonesCleared',
        target: milestones,
        scope: 'cumulative',
        setNumber: safeSet,
        setThemeKey: 'missionThemePrestige',
        titleKey: 'mTitlePrestigeMilestones',
        descriptionKey: 'mDescTotalMilestones',
        descriptionParams: { district, target: milestones },
      },
    ];
  }

  if (cycle === 1) {
    const noReviveDist = roundToStep(1250 * ramp, 50);
    const siniStreak = roundToStep(95 * ramp, 5);
    const cleanDist = roundToStep(750 * ramp, 50);
    return [
      {
        id: `m_s${safeSet}_0`,
        title: `${district} Iron Run`,
        description: `Reach ${noReviveDist}m in one run without Save Me!.`,
        statKey: 'bestNoReviveDistance',
        target: noReviveDist,
        scope: 'single_run',
        setNumber: safeSet,
        setThemeKey: 'missionThemePrestige',
        titleKey: 'mTitlePrestigeNoRevive',
        descriptionKey: 'mDescNoReviveDistance',
        descriptionParams: { district, target: noReviveDist },
      },
      {
        id: `m_s${safeSet}_1`,
        title: `${district} Pure Pour`,
        description: `Collect ${siniStreak} ሲኒ cups in one streak without stumbling.`,
        statKey: 'bestCleanSiniStreak',
        target: siniStreak,
        scope: 'single_run',
        setNumber: safeSet,
        setThemeKey: 'missionThemePrestige',
        titleKey: 'mTitlePrestigeSiniStreak',
        descriptionKey: 'mDescCleanSiniStreak',
        descriptionParams: { district, target: siniStreak },
      },
      {
        id: `m_s${safeSet}_2`,
        title: `${district} Clean Escape`,
        description: `Cover ${cleanDist}m in a single run without stumbling.`,
        statKey: 'bestCleanDistance',
        target: cleanDist,
        scope: 'single_run',
        setNumber: safeSet,
        setThemeKey: 'missionThemePrestige',
        titleKey: 'mTitlePrestigeCleanStretch',
        descriptionKey: 'mDescCleanDistance',
        descriptionParams: { district, target: cleanDist },
      },
    ];
  }

  if (cycle === 2) {
    const runDodges = Math.round(35 * Math.pow(1.2, Math.min(k - 1, 12)));
    const runCombos = Math.min(24, 6 + Math.floor(k * 1.5));
    const laneWeaves = roundToStep(95 * ramp, 5);
    return [
      {
        id: `m_s${safeSet}_0`,
        title: `${district} Phantom Dodge`,
        description: `Dodge ${runDodges} obstacles cleanly in a single run.`,
        statKey: 'bestRunCloseDodges',
        target: runDodges,
        scope: 'single_run',
        setNumber: safeSet,
        setThemeKey: 'missionThemePrestige',
        titleKey: 'mTitlePrestigeDodges',
        descriptionKey: 'mDescRunDodges',
        descriptionParams: { district, target: runDodges },
      },
      {
        id: `m_s${safeSet}_1`,
        title: `${district} Eskista Flow`,
        description: `Chain ${runCombos} jump-slide combos in a single run.`,
        statKey: 'bestRunAcrobaticCombos',
        target: runCombos,
        scope: 'single_run',
        setNumber: safeSet,
        setThemeKey: 'missionThemePrestige',
        titleKey: 'mTitlePrestigeCombos',
        descriptionKey: 'mDescRunCombos',
        descriptionParams: { district, target: runCombos },
      },
      {
        id: `m_s${safeSet}_2`,
        title: `${district} Traffic Weave`,
        description: `Switch lanes ${laneWeaves} times across runs.`,
        statKey: 'totalLaneChanges',
        target: laneWeaves,
        scope: 'cumulative',
        setNumber: safeSet,
        setThemeKey: 'missionThemePrestige',
        titleKey: 'mTitlePrestigeLanes',
        descriptionKey: 'mDescTotalLaneChanges',
        descriptionParams: { district, target: laneWeaves },
      },
    ];
  }

  const runSini = roundToStep(185 * ramp, 10);
  const runJebena = Math.min(6, 2 + Math.floor(k / 3));
  const totalRekebots = Math.min(18, 3 + Math.floor(k * 0.75));
  return [
    {
      id: `m_s${safeSet}_0`,
      title: `${district} Harvest`,
      description: `Collect ${runSini} ሲኒ cups in a single run.`,
      statKey: 'bestRunSini',
      target: runSini,
      scope: 'single_run',
      setNumber: safeSet,
      setThemeKey: 'missionThemePrestige',
      titleKey: 'mTitlePrestigeSiniRush',
      descriptionKey: 'mDescRunSini',
      descriptionParams: { district, target: runSini },
    },
    {
      id: `m_s${safeSet}_1`,
      title: `${district} Nitro Boil`,
      description: `Trigger ${runJebena} Jebena boosts in a single run.`,
      statKey: 'bestRunJebenaBoosts',
      target: runJebena,
      scope: 'single_run',
      setNumber: safeSet,
      setThemeKey: 'missionThemePrestige',
      titleKey: 'mTitlePrestigeJebena',
      descriptionKey: 'mDescRunJebena',
      descriptionParams: { district, target: runJebena },
    },
    {
      id: `m_s${safeSet}_2`,
      title: `${district} Grand Host`,
      description: `Gather ${totalRekebots} traditional Rekebots.`,
      statKey: 'totalRekebots',
      target: totalRekebots,
      scope: 'cumulative',
      setNumber: safeSet,
      setThemeKey: 'missionThemePrestige',
      titleKey: 'mTitlePrestigeRekebots',
      descriptionKey: 'mDescTotalRekebots',
      descriptionParams: { district, target: totalRekebots },
    },
  ];
}

export function computeNextMissionStats(
  baseline: MissionStats,
  run: RunStats,
  activeStatKeys?: Set<keyof MissionStats>,
): MissionStats {
  const has = (k: keyof MissionStats) => !activeStatKeys || activeStatKeys.has(k);
  const b = (k: keyof MissionStats) => getMissionStatValue(baseline, k);

  const dist = Math.max(0, Math.floor(run.distance));
  const sini = Math.max(0, Math.floor(run.coinsCollected));
  const rekebots = Math.max(0, Math.floor(run.rekebotsCollected));
  const powerups = Math.max(0, Math.floor(run.powerupsCollected));
  const slides = Math.max(0, Math.floor(run.slidesCount));
  const jumps = Math.max(0, Math.floor(run.jumpsCount));
  const score = Math.max(0, Math.floor(run.score));
  const lanes = Math.max(0, Math.floor(run.laneChangesCount ?? 0));
  const dodges = Math.max(0, Math.floor(run.closeDodgesCount ?? 0));
  const combos = Math.max(0, Math.floor(run.acrobaticCombosCount ?? 0));
  const agelgels = Math.max(0, Math.floor(run.surpriseBoxesCollected ?? 0));
  const jebenas = Math.max(0, Math.floor(run.jebenaBoostsCollected ?? 0));
  const milestones = Math.max(0, Math.floor(run.milestoneTier ?? Math.floor(dist / 1000)));
  const noRevive = Math.max(
    0,
    Math.floor(run.noReviveDistance ?? ((run.revivesUsed ?? 0) === 0 ? dist : 0)),
  );
  const siniStreak = Math.max(0, Math.floor(run.cleanNoHitSiniStreak ?? 0));
  const cleanDist = Math.max(0, Math.floor(run.cleanNoHitDistance ?? 0));

  return {
    totalDistance: b('totalDistance') + (has('totalDistance') ? dist : 0),
    totalSini: b('totalSini') + (has('totalSini') ? sini : 0),
    totalRekebots: b('totalRekebots') + (has('totalRekebots') ? rekebots : 0),
    totalPowerups: b('totalPowerups') + (has('totalPowerups') ? powerups : 0),
    totalSlides: b('totalSlides') + (has('totalSlides') ? slides : 0),
    totalJumps: b('totalJumps') + (has('totalJumps') ? jumps : 0),
    bestRunScore: has('bestRunScore') ? Math.max(b('bestRunScore'), score) : b('bestRunScore'),
    totalLaneChanges: b('totalLaneChanges') + (has('totalLaneChanges') ? lanes : 0),
    totalCloseDodges: b('totalCloseDodges') + (has('totalCloseDodges') ? dodges : 0),
    totalAcrobaticCombos: b('totalAcrobaticCombos') + (has('totalAcrobaticCombos') ? combos : 0),
    totalAgelgels: b('totalAgelgels') + (has('totalAgelgels') ? agelgels : 0),
    totalJebenaBoosts: b('totalJebenaBoosts') + (has('totalJebenaBoosts') ? jebenas : 0),
    totalMilestonesCleared:
      b('totalMilestonesCleared') + (has('totalMilestonesCleared') ? milestones : 0),
    bestRunDistance: has('bestRunDistance')
      ? Math.max(b('bestRunDistance'), dist)
      : b('bestRunDistance'),
    bestRunSini: has('bestRunSini') ? Math.max(b('bestRunSini'), sini) : b('bestRunSini'),
    bestRunRekebots: has('bestRunRekebots')
      ? Math.max(b('bestRunRekebots'), rekebots)
      : b('bestRunRekebots'),
    bestRunJebenaBoosts: has('bestRunJebenaBoosts')
      ? Math.max(b('bestRunJebenaBoosts'), jebenas)
      : b('bestRunJebenaBoosts'),
    bestRunAgelgels: has('bestRunAgelgels')
      ? Math.max(b('bestRunAgelgels'), agelgels)
      : b('bestRunAgelgels'),
    bestRunCloseDodges: has('bestRunCloseDodges')
      ? Math.max(b('bestRunCloseDodges'), dodges)
      : b('bestRunCloseDodges'),
    bestRunAcrobaticCombos: has('bestRunAcrobaticCombos')
      ? Math.max(b('bestRunAcrobaticCombos'), combos)
      : b('bestRunAcrobaticCombos'),
    bestNoReviveDistance: has('bestNoReviveDistance')
      ? Math.max(b('bestNoReviveDistance'), noRevive)
      : b('bestNoReviveDistance'),
    bestCleanSiniStreak: has('bestCleanSiniStreak')
      ? Math.max(b('bestCleanSiniStreak'), siniStreak)
      : b('bestCleanSiniStreak'),
    bestCleanDistance: has('bestCleanDistance')
      ? Math.max(b('bestCleanDistance'), cleanDist)
      : b('bestCleanDistance'),
  };
}

export interface ActiveMissionSet {
  setIndex: number;
  setNumber: number;
  isPrestige: boolean;
  themeKey: string;
  district?: string;
  reward: SetCompletionReward;
  missions: MissionDefinition[];
  setCompletedCount: number;
}

export function getActiveMissionSet(completedMissionIds: string[]): ActiveMissionSet {
  const completedSet = new Set(sanitizeMissionIds(completedMissionIds));
  const maxProbe = completedSet.size + BASE_SET_COUNT + 4;

  for (let setNumber = 1; setNumber <= maxProbe; setNumber++) {
    const batch = getMissionsForSet(setNumber);
    const completedInBatch = batch.filter((m) => completedSet.has(m.id)).length;
    if (completedInBatch < batch.length) {
      const theme = getSetThemeInfo(setNumber);
      return {
        setIndex: setNumber - 1,
        setNumber,
        isPrestige: setNumber > BASE_SET_COUNT,
        themeKey: theme.themeKey,
        district: theme.district,
        reward: getSetCompletionReward(setNumber),
        missions: batch,
        setCompletedCount: completedInBatch,
      };
    }
  }

  const fallbackSet = BASE_SET_COUNT + 1;
  const theme = getSetThemeInfo(fallbackSet);
  return {
    setIndex: fallbackSet - 1,
    setNumber: fallbackSet,
    isPrestige: true,
    themeKey: theme.themeKey,
    district: theme.district,
    reward: getSetCompletionReward(fallbackSet),
    missions: getMissionsForSet(fallbackSet),
    setCompletedCount: 0,
  };
}

export function getMultiplierForCompletedMissions(completedMissionIds: string[]): number {
  return 1 + Math.floor(sanitizeMissionIds(completedMissionIds).length / MISSION_BATCH_SIZE);
}

export interface CompletedSetGroup {
  setNumber: number;
  isPrestige: boolean;
  themeKey: string;
  district?: string;
  reward: SetCompletionReward;
  isFullyCompleted: boolean;
  completedCount: number;
  totalCount: number;
  missions: MissionDefinition[];
}

export function getCompletedMissionsGrouped(completedMissionIds: string[]): CompletedSetGroup[] {
  const normalized = sanitizeMissionIds(completedMissionIds);
  if (normalized.length === 0) {
    return [];
  }
  const completedSet = new Set(normalized);
  const activeSet = getActiveMissionSet(normalized);
  let maxSetNumber = Math.max(1, activeSet.setNumber);

  for (const id of normalized) {
    const match = id.match(/^m_s(\d+)_\d+$/);
    if (match) {
      const num = parseInt(match[1], 10);
      if (Number.isFinite(num) && num > maxSetNumber) {
        maxSetNumber = num;
      }
    }
  }

  const groups: CompletedSetGroup[] = [];
  for (let s = 1; s <= maxSetNumber; s++) {
    const batch = getMissionsForSet(s);
    const completedMissions = batch.filter((m) => completedSet.has(m.id));
    if (completedMissions.length > 0) {
      const theme = getSetThemeInfo(s);
      groups.push({
        setNumber: s,
        isPrestige: s > BASE_SET_COUNT,
        themeKey: theme.themeKey,
        district: theme.district,
        reward: getSetCompletionReward(s),
        isFullyCompleted: completedMissions.length === batch.length,
        completedCount: completedMissions.length,
        totalCount: batch.length,
        missions: completedMissions,
      });
    }
  }

  return groups;
}

export interface MissionEvaluationResult {
  newlyCompleted: MissionDefinition[];
  allCompletedIds: string[];
  bonusRekebots: number;
  bonusAgelgels: number;
  setCompleted: boolean;
  completedSetNumber: number | null;
  resetMissionStatsForNextSet: boolean;
}

export function evaluateMissions(
  stats: MissionStats,
  existingCompletedIds: string[],
  lockedSetNumber?: number,
): MissionEvaluationResult {
  const normalizedExisting = sanitizeMissionIds(existingCompletedIds);
  const alreadyCompletedSet = new Set(normalizedExisting);
  const completedSet = new Set(normalizedExisting);
  const resolvedSetNumber =
    lockedSetNumber !== undefined
      ? Math.max(1, Math.floor(lockedSetNumber))
      : getActiveMissionSet(normalizedExisting).setNumber;
  const activeMissions = getMissionsForSet(resolvedSetNumber);
  const allAlreadyDone = activeMissions.every((m) => alreadyCompletedSet.has(m.id));
  const newlyCompleted: MissionDefinition[] = [];

  if (!allAlreadyDone) {
    for (const mission of activeMissions) {
      if (
        !completedSet.has(mission.id) &&
        getMissionStatValue(stats, mission.statKey) >= mission.target
      ) {
        completedSet.add(mission.id);
        newlyCompleted.push(mission);
      }
    }
  }

  const nextCompletedIds = Array.from(completedSet);
  const completedInActiveAfter = activeMissions.filter((m) => completedSet.has(m.id)).length;
  const activeSetFinishedNow = !allAlreadyDone && completedInActiveAfter === activeMissions.length;
  const reward = activeSetFinishedNow
    ? getSetCompletionReward(resolvedSetNumber)
    : { rekebots: 0, agelgels: 0 };

  return {
    newlyCompleted,
    allCompletedIds: nextCompletedIds,
    bonusRekebots: reward.rekebots,
    bonusAgelgels: reward.agelgels,
    setCompleted: activeSetFinishedNow,
    completedSetNumber: activeSetFinishedNow ? resolvedSetNumber : null,
    resetMissionStatsForNextSet: activeSetFinishedNow,
  };
}

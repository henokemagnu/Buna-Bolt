import type { MissionDefinition, MissionStats } from './types';

export const SET_COMPLETION_REKEBOT_REWARD = 3;

export const MISSIONS: MissionDefinition[] = [
  {
    id: 'm_dist_300',
    title: 'Piazza Warm-Up',
    description: 'Run a total of 2000m through Addis streets.',
    statKey: 'totalDistance',
    target: 2000,
  },
  {
    id: 'm_sini_40',
    title: 'First Buna Round',
    description: 'Collect 100 sini coffee cups.',
    statKey: 'totalSini',
    target: 100,
  },
  {
    id: 'm_rekebot_4',
    title: 'Ceremony Host',
    description: 'Gather 1 traditional Rekebot.',
    statKey: 'totalRekebots',
    target: 1,
  },
  {
    id: 'm_jump_15',
    title: 'Highland Leap',
    description: 'Perform 15 jumps over market carts.',
    statKey: 'totalJumps',
    target: 15,
  },
  {
    id: 'm_slide_10',
    title: 'Tibeb Limbo',
    description: 'Slide underneath 10 street arches.',
    statKey: 'totalSlides',
    target: 10,
  },
  {
    id: 'm_powerup_3',
    title: 'Jebena Alchemist',
    description: 'Activate 3 Buna power-ups.',
    statKey: 'totalPowerups',
    target: 3,
  },
  {
    id: 'm_dist_1500',
    title: 'Bole Marathon',
    description: 'Reach 1,500m total distance.',
    statKey: 'totalDistance',
    target: 1500,
  },
  {
    id: 'm_sini_200',
    title: 'Coffee Merchant',
    description: 'Collect 200 ሲኒ across your runs.',
    statKey: 'totalSini',
    target: 200,
  },
  {
    id: 'm_rekebot_15',
    title: 'Master Rekebot',
    description: 'Gather 2 traditional Rekebots across runs.',
    statKey: 'totalRekebots',
    target: 2,
  },
];

export const MISSION_BATCH_SIZE = 3;
const STATIC_MISSION_IDS = new Set(MISSIONS.map((m) => m.id));
const BASE_SET_COUNT = Math.ceil(MISSIONS.length / MISSION_BATCH_SIZE);
const DYNAMIC_MISSION_ID_RE = /^m_s([4-9]|[1-9]\d+)_(0|1|2)$/;

const INFINITE_THEMES = [
  'Mercato',
  'Entoto',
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
] as const;

export function isValidMissionId(id: string): boolean {
  return STATIC_MISSION_IDS.has(id) || DYNAMIC_MISSION_ID_RE.test(id);
}

export function createEmptyMissionStats(): MissionStats {
  return {
    totalDistance: 0,
    totalSini: 0,
    totalRekebots: 0,
    totalPowerups: 0,
    totalSlides: 0,
    totalJumps: 0,
    bestRunScore: 0,
  };
}

export function getMissionsForSet(setNumber: number): MissionDefinition[] {
  const safeSet = Math.max(1, Math.floor(setNumber));
  if (safeSet <= BASE_SET_COUNT) {
    const start = (safeSet - 1) * MISSION_BATCH_SIZE;
    return MISSIONS.slice(start, start + MISSION_BATCH_SIZE);
  }

  const k = safeSet - BASE_SET_COUNT;
  const theme = INFINITE_THEMES[(safeSet - 1) % INFINITE_THEMES.length];

  if (safeSet % 2 === 0) {
    const distTarget = Math.round((2250 + (k - 1) * 450) / 50) * 50;
    const siniTarget = Math.round((220 + (k - 1) * 60) / 10) * 10;
    const rekebotTarget = 2 + Math.floor((k - 1) / 2);
    return [
      {
        id: `m_s${safeSet}_0`,
        title: `${theme} Express`,
        description: `Run a total of ${distTarget}m through Addis streets.`,
        statKey: 'totalDistance',
        target: distTarget,
      },
      {
        id: `m_s${safeSet}_1`,
        title: `${theme} Roaster`,
        description: `Collect ${siniTarget} ሲኒ coffee cups.`,
        statKey: 'totalSini',
        target: siniTarget,
      },
      {
        id: `m_s${safeSet}_2`,
        title: `${theme} Gathering`,
        description: `Gather ${rekebotTarget} traditional Rekebot${rekebotTarget === 1 ? '' : 's'}.`,
        statKey: 'totalRekebots',
        target: rekebotTarget,
      },
    ];
  }

  const jumpTarget = 20 + (k - 1) * 5;
  const slideTarget = 14 + (k - 1) * 4;
  const powerupTarget = 4 + Math.floor(k * 1.5);
  return [
    {
      id: `m_s${safeSet}_0`,
      title: `${theme} Vault`,
      description: `Perform ${jumpTarget} jumps over market carts.`,
      statKey: 'totalJumps',
      target: jumpTarget,
    },
    {
      id: `m_s${safeSet}_1`,
      title: `${theme} Dash`,
      description: `Slide underneath ${slideTarget} street arches.`,
      statKey: 'totalSlides',
      target: slideTarget,
    },
    {
      id: `m_s${safeSet}_2`,
      title: `${theme} Surge`,
      description: `Activate ${powerupTarget} Buna power-ups.`,
      statKey: 'totalPowerups',
      target: powerupTarget,
    },
  ];
}

export interface ActiveMissionSet {
  setIndex: number;
  setNumber: number;
  missions: MissionDefinition[];
  setCompletedCount: number;
}

export function getActiveMissionSet(completedMissionIds: string[]): ActiveMissionSet {
  const completedSet = new Set(completedMissionIds);
  const maxProbe = completedSet.size + BASE_SET_COUNT + 4;

  for (let setNumber = 1; setNumber <= maxProbe; setNumber++) {
    const batch = getMissionsForSet(setNumber);
    const completedInBatch = batch.filter((m) => completedSet.has(m.id)).length;
    if (completedInBatch < batch.length) {
      return {
        setIndex: setNumber - 1,
        setNumber,
        missions: batch,
        setCompletedCount: completedInBatch,
      };
    }
  }

  const fallbackSet = BASE_SET_COUNT + 1;
  return {
    setIndex: fallbackSet - 1,
    setNumber: fallbackSet,
    missions: getMissionsForSet(fallbackSet),
    setCompletedCount: 0,
  };
}

export function getMultiplierForCompletedMissions(completedMissionIds: string[]): number {
  return 1 + Math.floor(completedMissionIds.length / MISSION_BATCH_SIZE);
}

export interface CompletedSetGroup {
  setNumber: number;
  isFullyCompleted: boolean;
  completedCount: number;
  totalCount: number;
  missions: MissionDefinition[];
}

export function getCompletedMissionsGrouped(completedMissionIds: string[]): CompletedSetGroup[] {
  if (!Array.isArray(completedMissionIds) || completedMissionIds.length === 0) {
    return [];
  }
  const completedSet = new Set(completedMissionIds);
  const activeSet = getActiveMissionSet(completedMissionIds);
  let maxSetNumber = Math.max(1, activeSet.setNumber);

  for (const id of completedMissionIds) {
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
      groups.push({
        setNumber: s,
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
  setCompleted: boolean;
  resetMissionStatsForNextSet: boolean;
}

export function evaluateMissions(
  stats: MissionStats,
  existingCompletedIds: string[],
  lockedSetNumber?: number,
): MissionEvaluationResult {
  const alreadyCompletedSet = new Set(existingCompletedIds);
  const completedSet = new Set(existingCompletedIds);
  const activeMissions =
    lockedSetNumber !== undefined
      ? getMissionsForSet(lockedSetNumber)
      : getActiveMissionSet(existingCompletedIds).missions;
  const allAlreadyDone = activeMissions.every((m) => alreadyCompletedSet.has(m.id));
  const newlyCompleted: MissionDefinition[] = [];

  if (!allAlreadyDone) {
    for (const mission of activeMissions) {
      if (!completedSet.has(mission.id) && stats[mission.statKey] >= mission.target) {
        completedSet.add(mission.id);
        newlyCompleted.push(mission);
      }
    }
  }

  const nextCompletedIds = Array.from(completedSet);
  const completedInActiveAfter = activeMissions.filter((m) => completedSet.has(m.id)).length;
  const activeSetFinishedNow = !allAlreadyDone && completedInActiveAfter === activeMissions.length;

  return {
    newlyCompleted,
    allCompletedIds: nextCompletedIds,
    bonusRekebots: activeSetFinishedNow ? SET_COMPLETION_REKEBOT_REWARD : 0,
    setCompleted: activeSetFinishedNow,
    resetMissionStatsForNextSet: activeSetFinishedNow,
  };
}



import type {
  PlayerProfile,
  RunnerId,
  RunnerOutfitDefinition,
  RunnerOutfitId,
} from './types.ts';

export const VALID_RUNNER_IDS: readonly RunnerId[] = ['abebe', 'selam', 'dawit'];
export const VALID_OUTFIT_IDS: readonly RunnerOutfitId[] = ['default', 'outfit_2', 'outfit_3'];

export const OUTFIT_2_COST_REKEBOTS = 30;
export const OUTFIT_3_COST_REKEBOTS = 80;

export const RUNNER_OUTFITS: Record<RunnerId, readonly RunnerOutfitDefinition[]> = {
  abebe: [
    {
      id: 'default',
      name: 'Royal Shemma',
      costRekebots: 0,
      shirtColor: 0xfaf6ec,
      pantsColor: 0xf4efe2,
      accentColor: 0xd97706,
      hatColor: 0x14532d,
      accessoryColor: 0xe0b248,
      accessories: [],
      thumbnailVariant: 'shemma_tunic',
      thumbnailBackdrop: 'dark_roast',
    },
    {
      id: 'outfit_2',
      name: 'Tibeb Streetwear',
      costRekebots: OUTFIT_2_COST_REKEBOTS,
      shirtColor: 0x1a191d,
      pantsColor: 0x18171a,
      accentColor: 0xd4ad54,
      hatColor: 0x1a191d,
      accessoryColor: 0x8c1d23,
      accessories: ['tibeb_streetwear'],
      thumbnailVariant: 'tibeb_hoodie_cargo',
      thumbnailBackdrop: 'warm_cream',
    },
    {
      id: 'outfit_3',
      name: 'Royal Plum',
      costRekebots: OUTFIT_3_COST_REKEBOTS,
      shirtColor: 0x4b2458,
      pantsColor: 0x421f4d,
      accentColor: 0xd2a657,
      hatColor: 0x4b2458,
      accessoryColor: 0x9c3370,
      accessories: ['royal_plum_stole'],
      thumbnailVariant: 'royal_plum_henley',
      thumbnailBackdrop: 'warm_cream',
    },
  ],
  selam: [
    {
      id: 'default',
      name: 'Mercato Tibeb',
      costRekebots: 0,
      shirtColor: 0xf4f0e6,
      pantsColor: 0x1e4d3b,
      accentColor: 0xd93829,
      hatColor: 0xeab308,
      accessoryColor: 0xf59e0b,
      accessories: [],
      thumbnailVariant: 'mercato_tibeb',
      thumbnailBackdrop: 'dark_roast',
    },
    {
      id: 'outfit_2',
      name: 'Addis Indigo',
      costRekebots: OUTFIT_2_COST_REKEBOTS,
      shirtColor: 0x1e3a8a,
      pantsColor: 0xfaf5e8,
      accentColor: 0xe11d48,
      hatColor: 0x38bdf8,
      accessoryColor: 0xfbbf24,
      accessories: ['braided_crown', 'anklet_bangles'],
      thumbnailVariant: 'addis_indigo_crown',
      thumbnailBackdrop: 'warm_cream',
    },
    {
      id: 'outfit_3',
      name: 'Sunrise Gala',
      costRekebots: OUTFIT_3_COST_REKEBOTS,
      shirtColor: 0x065f46,
      pantsColor: 0x1f2937,
      accentColor: 0xf59e0b,
      hatColor: 0xfacc15,
      accessoryColor: 0xfde047,
      accessories: ['gala_tiara', 'anklet_bangles', 'wristguards'],
      thumbnailVariant: 'sunrise_gala_tiara',
      thumbnailBackdrop: 'warm_cream',
    },
  ],
  dawit: [
    {
      id: 'default',
      name: 'Bole Emerald',
      costRekebots: 0,
      shirtColor: 0x16803c,
      pantsColor: 0x292524,
      accentColor: 0xfacc15,
      hatColor: 0x1f2937,
      accessoryColor: 0xfacc15,
      accessories: [],
      thumbnailVariant: 'bole_emerald_sport',
      thumbnailBackdrop: 'warm_cream',
    },
    {
      id: 'outfit_2',
      name: 'Midnight Roast',
      costRekebots: OUTFIT_2_COST_REKEBOTS,
      shirtColor: 0x29221f,
      pantsColor: 0x78350f,
      accentColor: 0xfbbf24,
      hatColor: 0xb91c1c,
      accessoryColor: 0xef4444,
      accessories: ['backwards_cap', 'wristguards'],
      thumbnailVariant: 'midnight_roast_cap',
      thumbnailBackdrop: 'warm_cream',
    },
    {
      id: 'outfit_3',
      name: 'Yirgacheffe Pro',
      costRekebots: OUTFIT_3_COST_REKEBOTS,
      shirtColor: 0xd97706,
      pantsColor: 0x111827,
      accentColor: 0x10b981,
      hatColor: 0x0284c7,
      accessoryColor: 0x38bdf8,
      accessories: ['backwards_cap', 'sport_visor', 'wristguards'],
      thumbnailVariant: 'yirgacheffe_pro_visor',
      thumbnailBackdrop: 'dark_roast',
    },
  ],
};

export function isValidOutfitId(value: unknown): value is RunnerOutfitId {
  return typeof value === 'string' && (VALID_OUTFIT_IDS as readonly string[]).includes(value);
}

export function getRunnerOutfits(runnerId: RunnerId): readonly RunnerOutfitDefinition[] {
  return RUNNER_OUTFITS[runnerId] ?? RUNNER_OUTFITS.abebe;
}

export function getOutfitDefinition(
  runnerId: RunnerId,
  outfitId?: RunnerOutfitId | string | null,
): RunnerOutfitDefinition {
  const list = getRunnerOutfits(runnerId);
  if (isValidOutfitId(outfitId)) {
    const found = list.find((o) => o.id === outfitId);
    if (found) return found;
  }
  return list[0];
}

export function createDefaultUnlockedOutfits(): Record<RunnerId, RunnerOutfitId[]> {
  return {
    abebe: ['default'],
    selam: ['default'],
    dawit: ['default'],
  };
}

export function createDefaultEquippedOutfits(): Record<RunnerId, RunnerOutfitId> {
  return {
    abebe: 'default',
    selam: 'default',
    dawit: 'default',
  };
}

export function sanitizeUnlockedOutfits(
  raw?: Partial<Record<RunnerId, unknown>> | null,
): Record<RunnerId, RunnerOutfitId[]> {
  const result = createDefaultUnlockedOutfits();
  if (!raw || typeof raw !== 'object') return result;

  for (const runnerId of VALID_RUNNER_IDS) {
    const entries = raw[runnerId];
    if (!Array.isArray(entries)) continue;
    const validSet = new Set<RunnerOutfitId>(['default']);
    for (const item of entries) {
      if (isValidOutfitId(item)) {
        validSet.add(item);
      }
    }
    result[runnerId] = VALID_OUTFIT_IDS.filter((id) => validSet.has(id));
  }
  return result;
}

export function sanitizeEquippedOutfits(
  raw?: Partial<Record<RunnerId, unknown>> | null,
  unlockedOutfits?: Record<RunnerId, RunnerOutfitId[]>,
): Record<RunnerId, RunnerOutfitId> {
  const result = createDefaultEquippedOutfits();
  const owned = unlockedOutfits ?? createDefaultUnlockedOutfits();
  if (!raw || typeof raw !== 'object') return result;

  for (const runnerId of VALID_RUNNER_IDS) {
    const candidate = raw[runnerId];
    if (isValidOutfitId(candidate) && owned[runnerId].includes(candidate)) {
      result[runnerId] = candidate;
    } else {
      result[runnerId] = 'default';
    }
  }
  return result;
}

export function getEquippedOutfitId(
  profile: Pick<PlayerProfile, 'equippedOutfits' | 'unlockedOutfits'> | null | undefined,
  runnerId: RunnerId,
): RunnerOutfitId {
  if (!profile) return 'default';
  const unlocked = sanitizeUnlockedOutfits(profile.unlockedOutfits);
  const equipped = sanitizeEquippedOutfits(profile.equippedOutfits, unlocked);
  return equipped[runnerId] ?? 'default';
}

export function isOutfitUnlocked(
  profile: Pick<PlayerProfile, 'unlockedOutfits'> | null | undefined,
  runnerId: RunnerId,
  outfitId: RunnerOutfitId,
): boolean {
  if (outfitId === 'default') return true;
  if (!profile?.unlockedOutfits) return false;
  const unlocked = sanitizeUnlockedOutfits(profile.unlockedOutfits);
  return unlocked[runnerId].includes(outfitId);
}

export function hasAlternateOutfitsUnlocked(
  profile: Pick<PlayerProfile, 'unlockedOutfits'> | null | undefined,
): boolean {
  if (!profile?.unlockedOutfits) return false;
  const unlocked = sanitizeUnlockedOutfits(profile.unlockedOutfits);
  return VALID_RUNNER_IDS.some((runnerId) =>
    unlocked[runnerId].some((outfitId) => outfitId !== 'default'),
  );
}

export interface FloatingLabelStageBounds {
  stageLeft: number;
  stageTop: number;
  stageWidth: number;
  stageHeight: number;
  labelWidth: number;
  labelHeight: number;
}

export function clampWardrobeHeadLabelPosition(
  projX: number,
  projY: number,
  bounds: FloatingLabelStageBounds,
): { x: number; y: number } {
  const halfW = Math.max(0, bounds.labelWidth) * 0.5;
  const rightPad = bounds.stageWidth >= bounds.labelWidth + 92 ? 64 : 8;
  const minX = Math.min(bounds.stageWidth * 0.5, halfW + 8);
  const maxX = Math.max(minX, bounds.stageWidth - halfW - rightPad);
  const minY = Math.max(20, bounds.labelHeight + 6);
  const maxY = Math.max(minY, bounds.stageHeight - 16);

  const rawX = Number.isFinite(projX) ? projX - bounds.stageLeft : bounds.stageWidth * 0.5;
  const rawY = Number.isFinite(projY) ? projY - bounds.stageTop : minY + 12;

  return {
    x: Math.max(minX, Math.min(maxX, rawX)),
    y: Math.max(minY, Math.min(maxY, rawY)),
  };
}


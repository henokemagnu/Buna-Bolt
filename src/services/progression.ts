import {
  computeNextMissionStats,
  createEmptyMissionStats,
  evaluateMissions,
  getActiveMissionSet,
  getMissionsForSet,
  mergeMissionStats,
  MISSION_STAT_KEYS,
  sanitizeMissionIds,
  sanitizeMissionStats,
} from '../game/missions';
import {
  clampUpgradeTier,
  DEFAULT_PLAYER_UPGRADES,
  getPowerUpUpgradeCost,
  getUpgradeCost,
  POWERUP_MAX_LEVEL,
  rollSurpriseBoxReward,
  SURPRISE_BOX_COST_SINI,
  UPGRADE_MAX_TIER,
} from '../game/rules';
import {
  createDefaultEquippedOutfits,
  createDefaultUnlockedOutfits,
  getOutfitDefinition,
  hasAlternateOutfitsUnlocked,
  isOutfitUnlocked,
  sanitizeEquippedOutfits,
  sanitizeUnlockedOutfits,
} from '../game/outfits';
import type {
  LeaderboardEntry,
  MissionDefinition,
  PlayerProfile,
  PlayerUpgrades,
  PowerUpType,
  ProfileImageMode,
  RunnerId,
  RunnerOutfitId,
  RunStats,
  SurpriseBoxReward,
} from '../game/types';
import {
  fetchWithTimeout,
  getActiveAuthToken,
  setActiveAuthToken,
} from './network';
import {
  attemptSilentTelegramReauth,
  ensureActiveAuthSession,
} from './telegramAuth';
import {
  LEADERBOARD_TOP_LIMIT,
  resolveInGameAvatar,
  sanitizeAvatarUpdatedAt,
} from './profileHelpers';

const LOCAL_PROFILE_KEY = 'buna_bolt_profile_v1';
const PENDING_PROFILE_SYNC_KEY = 'buna_bolt_pending_profile_v1';
const PENDING_RUNS_SYNC_KEY = 'buna_bolt_pending_runs_v1';
const LEADERBOARD_CACHE_KEY = 'buna_bolt_leaderboard_cache_v1';
const MAX_QUEUED_RUNS = 25;
const VALID_RUNNERS: RunnerId[] = ['abebe', 'selam', 'dawit'];

export function extractCleanTelegramId(uidOrTgId?: string | null): string | null {
  if (!uidOrTgId) return null;
  const str = String(uidOrTgId).trim();
  if (str.startsWith('tg_')) return str.slice(3);
  if (/^\d+$/.test(str)) return str;
  return str;
}

export function getPerUserCacheKey(tgUserId?: string | null): string {
  const clean = extractCleanTelegramId(tgUserId);
  return clean ? `bunabolt_cache_${clean}` : 'bunabolt_cache_guest';
}

export function getPerUserPendingProfileKey(tgUserId?: string | null): string {
  const clean = extractCleanTelegramId(tgUserId);
  return clean ? `bunabolt_pending_profile_${clean}` : 'bunabolt_pending_profile_guest';
}

export function getPerUserPendingRunsKey(tgUserId?: string | null): string {
  const clean = extractCleanTelegramId(tgUserId);
  return clean ? `bunabolt_pending_runs_${clean}` : 'bunabolt_pending_runs_guest';
}

export interface PendingLeaderboardRun {
  runId?: string;
  uid: string;
  runnerName: string;
  distance: number;
  multiplier: number;
  sini: number;
  powerups: number;
  rekebots: number;
  powerUpScoreBonus?: number;
  characterId: RunnerId;
  queuedAt: number;
}

export function isStrictlyNewPersonalBest(runScore: number, currentPersonalBest: number): boolean {
  const safeRun = Number.isFinite(runScore) ? Math.max(0, Math.floor(runScore)) : 0;
  const safeBest = Number.isFinite(currentPersonalBest) ? Math.max(0, Math.floor(currentPersonalBest)) : 0;
  return safeRun > safeBest && safeRun > 0;
}

export interface HighScoreCelebrationEvaluation {
  isNewHighScore: boolean;
  highScoreDelta: number;
  finalScore: number;
  previousBestScore: number;
}

export function evaluateHighScoreCelebration(
  finalScore: number,
  previousBestScore: number,
): HighScoreCelebrationEvaluation {
  const safeFinal = Number.isFinite(finalScore) ? Math.max(0, Math.floor(finalScore)) : 0;
  const safePrevious = Number.isFinite(previousBestScore) ? Math.max(0, Math.floor(previousBestScore)) : 0;
  const isNewHighScore = safeFinal > safePrevious && safeFinal > 0;
  const highScoreDelta = isNewHighScore ? safeFinal - safePrevious : 0;
  return {
    isNewHighScore,
    highScoreDelta,
    finalScore: safeFinal,
    previousBestScore: safePrevious,
  };
}

export function generateRunId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `run_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;
  }
  return `run_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

function getStorage(): Storage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

function safeReadJson<T>(key: string): T | null {
  const store = getStorage();
  if (!store) return null;
  try {
    const raw = store.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function safeWriteJson(key: string, value: unknown): void {
  const store = getStorage();
  if (!store) return;
  try {
    store.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

function safeRemoveKey(key: string): void {
  const store = getStorage();
  if (!store) return;
  try {
    store.removeItem(key);
  } catch {
    // Ignore storage errors
  }
}

function isBrowserOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

export function createDefaultProfile(uid = 'local_runner', displayName = 'Addis Runner'): PlayerProfile {
  return {
    uid,
    displayName: sanitizeDisplayName(displayName, 40),
    totalSini: 0,
    totalRekebots: 0,
    bestScore: 0,
    bestDistance: 0,
    runsCompleted: 0,
    selectedRunner: 'abebe',
    unlockedRunners: ['abebe'],
    unlockedOutfits: createDefaultUnlockedOutfits(),
    equippedOutfits: createDefaultEquippedOutfits(),
    completedMissionIds: [],
    missionStats: createEmptyMissionStats(),
    powerUpLevels: {
      buna_magnet: 0,
      jebena_boost: 0,
      teff_shield: 0,
    },
    upgrades: { ...DEFAULT_PLAYER_UPGRADES },
    freeSurpriseBoxes: 0,
  };
}

export function sanitizeDisplayName(raw: string | null | undefined, maxLen: number): string {
  const cleaned = (raw || 'Addis Runner').trim().replace(/\s+/g, ' ');
  return (cleaned.length > 0 ? cleaned : 'Addis Runner').slice(0, maxLen);
}

export function sanitizeProfilePayload(profile: PlayerProfile): PlayerProfile {
  const runners = Array.from(
    new Set(profile.unlockedRunners.filter((r): r is RunnerId => VALID_RUNNERS.includes(r))),
  );
  if (!runners.includes('abebe')) runners.unshift('abebe');

  const selectedRunner = runners.includes(profile.selectedRunner)
    ? profile.selectedRunner
    : 'abebe';

  const completedMissionIds = sanitizeMissionIds(profile.completedMissionIds);

  const rawLevels = profile.powerUpLevels || ({} as Record<PowerUpType, number>);
  const powerUpLevels: Record<PowerUpType, number> = {
    buna_magnet: Math.max(0, Math.min(POWERUP_MAX_LEVEL, Math.floor(rawLevels.buna_magnet ?? 0))),
    jebena_boost: Math.max(0, Math.min(POWERUP_MAX_LEVEL, Math.floor(rawLevels.jebena_boost ?? 0))),
    teff_shield: Math.max(0, Math.min(POWERUP_MAX_LEVEL, Math.floor(rawLevels.teff_shield ?? 0))),
  };

  const rawUpgrades = profile.upgrades || DEFAULT_PLAYER_UPGRADES;
  const upgrades: PlayerUpgrades = {
    multiplierSiniTier: clampUpgradeTier(rawUpgrades.multiplierSiniTier),
    surpriseBoxCadenceTier: clampUpgradeTier(rawUpgrades.surpriseBoxCadenceTier),
    powerUpAbundanceTier: clampUpgradeTier(rawUpgrades.powerUpAbundanceTier),
  };

  const unlockedOutfits = sanitizeUnlockedOutfits(profile.unlockedOutfits);
  const equippedOutfits = sanitizeEquippedOutfits(profile.equippedOutfits, unlockedOutfits);

  return {
    ...profile,
    displayName: sanitizeDisplayName(profile.displayName, 40),
    totalSini: Math.max(0, Math.floor(profile.totalSini)),
    totalRekebots: Math.max(0, Math.floor(profile.totalRekebots)),
    bestScore: Math.max(0, Math.floor(profile.bestScore)),
    bestDistance: Math.max(0, Math.floor(profile.bestDistance)),
    runsCompleted: Math.max(0, Math.floor(profile.runsCompleted)),
    selectedRunner,
    unlockedRunners: runners.slice(0, 10),
    unlockedOutfits,
    equippedOutfits,
    completedMissionIds,
    missionStats: sanitizeMissionStats(profile.missionStats),
    powerUpLevels,
    upgrades,
    freeSurpriseBoxes: Math.max(0, Math.floor(profile.freeSurpriseBoxes ?? 0)),
    language:
      typeof profile.language === 'string' && profile.language.trim()
        ? profile.language.trim().toLowerCase()
        : undefined,
    revision:
      typeof profile.revision === 'number' && Number.isFinite(profile.revision)
        ? Math.max(0, Math.floor(profile.revision))
        : undefined,
    updatedAtMs:
      typeof profile.updatedAtMs === 'number' && Number.isFinite(profile.updatedAtMs)
        ? Math.max(0, Math.floor(profile.updatedAtMs))
        : undefined,
    resetAtMs:
      typeof profile.resetAtMs === 'number' && Number.isFinite(profile.resetAtMs)
        ? Math.max(0, Math.floor(profile.resetAtMs))
        : undefined,
  };
}

export function loadLocalProfile(tgUserId?: string | null): PlayerProfile {
  const cleanTargetId = extractCleanTelegramId(tgUserId);
  const key = getPerUserCacheKey(tgUserId);
  let raw = safeReadJson<Partial<PlayerProfile>>(key);

  // Backwards compatibility migration: only migrate legacy global key if it belongs to the same user or guest
  if (!raw) {
    const legacy = safeReadJson<Partial<PlayerProfile>>(LOCAL_PROFILE_KEY);
    if (legacy) {
      const legacyCleanId = extractCleanTelegramId(legacy.uid);
      const matchesTarget =
        !cleanTargetId ||
        !legacy.uid ||
        legacy.uid === 'local_runner' ||
        (legacyCleanId !== null && legacyCleanId === cleanTargetId);
      if (matchesTarget) {
        raw = legacy;
        if (cleanTargetId) {
          safeWriteJson(key, legacy);
        }
      }
    }
  }

  const defaultUid = cleanTargetId ? `tg_${cleanTargetId}` : 'local_runner';
  if (!raw) return createDefaultProfile(defaultUid);
  const defaults = createDefaultProfile(defaultUid);
  return sanitizeProfilePayload({
    ...defaults,
    ...raw,
    missionStats: sanitizeMissionStats(raw.missionStats),
    upgrades: {
      ...DEFAULT_PLAYER_UPGRADES,
      ...(raw.upgrades || {}),
    },
  });
}

export function saveLocalProfile(profile: PlayerProfile, tgUserId?: string | null): PlayerProfile {
  const clean = sanitizeProfilePayload(profile);
  const targetId = tgUserId || (clean.uid && clean.uid.startsWith('tg_') ? clean.uid : null);
  const key = getPerUserCacheKey(targetId);
  safeWriteJson(key, clean);
  // Only mirror guest/local profile to legacy key so signed-in account caches never bleed across users
  if (!targetId) {
    safeWriteJson(LOCAL_PROFILE_KEY, clean);
  }
  return clean;
}

export function getPendingProfileSync(tgUserId?: string | null): PlayerProfile | null {
  if (tgUserId) {
    const key = getPerUserPendingProfileKey(tgUserId);
    let raw = safeReadJson<PlayerProfile>(key);
    if (!raw) {
      const legacy = safeReadJson<PlayerProfile>(PENDING_PROFILE_SYNC_KEY);
      if (legacy && extractCleanTelegramId(legacy.uid) === extractCleanTelegramId(tgUserId)) {
        raw = legacy;
      }
    }
    if (!raw || !raw.uid || !raw.uid.startsWith('tg_')) return null;
    return sanitizeProfilePayload(raw);
  }

  let raw = safeReadJson<PlayerProfile>(PENDING_PROFILE_SYNC_KEY);
  if (!raw) {
    const store = getStorage();
    if (store) {
      for (let i = 0; i < store.length; i += 1) {
        const k = store.key(i);
        if (k && k.startsWith('bunabolt_pending_profile_')) {
          const candidate = safeReadJson<PlayerProfile>(k);
          if (candidate && candidate.uid && candidate.uid.startsWith('tg_')) {
            raw = candidate;
            break;
          }
        }
      }
    }
  }
  if (!raw || !raw.uid || !raw.uid.startsWith('tg_')) return null;
  return sanitizeProfilePayload(raw);
}

export function queuePendingProfileSync(profile: PlayerProfile): void {
  const clean = sanitizeProfilePayload(profile);
  if (!clean.uid.startsWith('tg_')) return;
  const key = getPerUserPendingProfileKey(clean.uid);
  safeWriteJson(key, clean);
}

export function clearPendingProfileSync(tgUserId?: string | null): void {
  const key = getPerUserPendingProfileKey(tgUserId);
  safeRemoveKey(key);
  if (!tgUserId) {
    safeRemoveKey(PENDING_PROFILE_SYNC_KEY);
  }
}

export function getQueuedPendingRuns(tgUserId?: string | null): PendingLeaderboardRun[] {
  if (tgUserId) {
    const key = getPerUserPendingRunsKey(tgUserId);
    const raw = safeReadJson<PendingLeaderboardRun[]>(key);
    if (Array.isArray(raw)) return raw;
    const legacy = safeReadJson<PendingLeaderboardRun[]>(PENDING_RUNS_SYNC_KEY);
    if (Array.isArray(legacy)) {
      const targetClean = extractCleanTelegramId(tgUserId);
      return legacy.filter((entry) => extractCleanTelegramId(entry.uid) === targetClean);
    }
    return [];
  }

  const legacy = safeReadJson<PendingLeaderboardRun[]>(PENDING_RUNS_SYNC_KEY);
  if (Array.isArray(legacy) && legacy.length > 0) return legacy;

  const store = getStorage();
  if (!store) return [];
  const all: PendingLeaderboardRun[] = [];
  for (let i = 0; i < store.length; i += 1) {
    const k = store.key(i);
    if (k && k.startsWith('bunabolt_pending_runs_')) {
      const items = safeReadJson<PendingLeaderboardRun[]>(k);
      if (Array.isArray(items)) {
        all.push(...items);
      }
    }
  }
  return all;
}

export function queuePendingRunSubmission(item: PendingLeaderboardRun): void {
  if (!item.uid.startsWith('tg_')) return;
  const key = getPerUserPendingRunsKey(item.uid);
  const current = getQueuedPendingRuns(item.uid);
  if (item.runId && current.some((entry) => entry.uid === item.uid && entry.runId === item.runId)) {
    return;
  }
  current.push(item);
  const trimmed = current.length > MAX_QUEUED_RUNS ? current.slice(-MAX_QUEUED_RUNS) : current;
  safeWriteJson(key, trimmed);
}

export function clearQueuedPendingRuns(tgUserId?: string | null): void {
  const key = getPerUserPendingRunsKey(tgUserId);
  safeRemoveKey(key);
  if (!tgUserId) {
    safeRemoveKey(PENDING_RUNS_SYNC_KEY);
  }
}

export function hasPendingSyncForUser(tgUserId?: string | null): boolean {
  if (!tgUserId) return false;
  const profilePending = getPendingProfileSync(tgUserId);
  const runsPending = getQueuedPendingRuns(tgUserId);
  return Boolean(profilePending || runsPending.length > 0);
}

interface CachedLeaderboardPayload {
  version: 2;
  entries: LeaderboardEntry[];
}

const CLIENT_SYNTHETIC_FIXTURE_ID_RE = /^(?:tg_sync_|tg_unit_test_|tg_pb_dedupe_|tg_test_)/i;
const CLIENT_SYNTHETIC_FIXTURE_NAMES = new Set([
  'multidevice runner',
  'reset tester',
  'unit runner',
  'pb runner',
]);

function isValidProductionLeaderboardEntry(entry: unknown): entry is LeaderboardEntry {
  if (!entry || typeof entry !== 'object') return false;
  const candidate = entry as Partial<LeaderboardEntry>;
  const uid =
    (typeof candidate.userId === 'string' && candidate.userId.trim()) ||
    (typeof candidate.tg_user_id === 'string' && candidate.tg_user_id.trim()) ||
    '';
  const score = candidate.bestScore ?? candidate.score;
  const name = typeof candidate.runnerName === 'string' ? candidate.runnerName.trim() : '';
  if (!uid || !Number.isFinite(score) || (score ?? 0) <= 0) {
    return false;
  }
  if (CLIENT_SYNTHETIC_FIXTURE_ID_RE.test(uid)) {
    return false;
  }
  if (name && CLIENT_SYNTHETIC_FIXTURE_NAMES.has(name.toLowerCase())) {
    return false;
  }
  return true;
}

export interface LeaderboardSyncMeta {
  source: 'server';
  seq?: number;
  authoritativeCount: number;
  mirrorDegraded: boolean;
  mirrorErrorCode?: string;
  fetchedAtMs: number;
}

export interface LeaderboardBestReconcileCandidate {
  bestScore?: number;
  bestDistance?: number;
  updatedAtMs?: number;
  resetAtMs?: number;
}

export class LeaderboardRequestError extends Error {
  status?: number;
  code?: string;

  constructor(message: string, status?: number, code?: string) {
    super(message);
    this.name = 'LeaderboardRequestError';
    this.status = status;
    this.code = code;
  }
}

function getClientEntryTieBreakMs(entry: LeaderboardEntry): number {
  const achieved = entry.achievedAtMs ?? entry.achievedAt;
  if (typeof achieved === 'number' && Number.isFinite(achieved) && achieved > 0) {
    return achieved;
  }
  const updated = entry.updatedAtMs ?? entry.updatedAt;
  if (typeof updated === 'number' && Number.isFinite(updated) && updated > 0) {
    return updated;
  }
  return Number.MAX_SAFE_INTEGER;
}

export function compareLeaderboardEntriesClient(
  a: LeaderboardEntry,
  b: LeaderboardEntry,
): number {
  const aScore = Math.max(0, Math.floor(a.bestScore ?? a.score ?? 0));
  const bScore = Math.max(0, Math.floor(b.bestScore ?? b.score ?? 0));
  if (bScore !== aScore) {
    return bScore - aScore;
  }
  const aTs = getClientEntryTieBreakMs(a);
  const bTs = getClientEntryTieBreakMs(b);
  if (aTs !== bTs) {
    return aTs - bTs;
  }
  return String(a.userId).localeCompare(String(b.userId));
}

function normalizeClientLeaderboardEntry(entry: LeaderboardEntry): LeaderboardEntry {
  const userId = String(entry.userId || entry.tg_user_id || '').trim();
  const bestScore = Math.max(0, Math.floor(entry.bestScore ?? entry.score ?? 0));
  const updatedAtMs = entry.updatedAtMs ?? entry.updatedAt;
  const achievedAtMs = entry.achievedAtMs ?? entry.achievedAt ?? updatedAtMs;
  const resolvedAvatar = resolveInGameAvatar({
    profileImageMode: entry.profileImageMode,
    avatarId: entry.avatarId,
    customAvatarUrl: entry.customAvatarUrl,
    photoUrl: entry.photoUrl,
  });
  const avatarUpdatedAt = sanitizeAvatarUpdatedAt(entry.avatarUpdatedAt);
  return {
    ...entry,
    userId,
    tg_user_id: userId,
    profileImageMode: resolvedAvatar.profileImageMode,
    avatarId: resolvedAvatar.avatarId,
    customAvatarUrl: resolvedAvatar.customAvatarUrl,
    ...(avatarUpdatedAt ? { avatarUpdatedAt } : {}),
    photoUrl: resolvedAvatar.displayUrl,
    score: bestScore,
    bestScore,
    ...(typeof updatedAtMs === 'number' ? { updatedAtMs, updatedAt: updatedAtMs } : {}),
    ...(typeof achievedAtMs === 'number' ? { achievedAtMs, achievedAt: achievedAtMs } : {}),
  };
}

function sanitizePublicLeaderboardEntries(entries: unknown): LeaderboardEntry[] {
  if (!Array.isArray(entries)) return [];
  return entries
    .filter(isValidProductionLeaderboardEntry)
    .map(normalizeClientLeaderboardEntry)
    .sort(compareLeaderboardEntriesClient)
    .slice(0, LEADERBOARD_TOP_LIMIT);
}

/**
 * Seeds the initial in-memory/UI leaderboard snapshot using cached server entries plus
 * the currently signed-in player's real reconciled bestScore (> 0), never fake/seed rows.
 */
export function buildReconciledLeaderboardSnapshot(
  cachedEntries: LeaderboardEntry[],
  playerProfile:
    | (Pick<
        PlayerProfile,
        'uid' | 'displayName' | 'bestScore' | 'bestDistance' | 'selectedRunner' | 'updatedAtMs'
      > & { runsCompleted?: number })
    | null
    | undefined,
  playerMeta?: {
    username?: string | null;
    profileImageMode?: ProfileImageMode;
    avatarId?: string | null;
    customAvatarUrl?: string | null;
    avatarUpdatedAt?: number;
    photoUrl?: string | null;
    country?: string | null;
  } | null,
  liveBestScoreOverride?: number,
): LeaderboardEntry[] {
  const byUser = new Map<string, LeaderboardEntry>();
  for (const entry of sanitizePublicLeaderboardEntries(cachedEntries)) {
    byUser.set(entry.userId, entry);
  }
  const uid = playerProfile?.uid?.trim() ?? '';
  const hasCompletedRun = (playerProfile?.runsCompleted ?? 0) >= 1;
  const candidateBest = Math.max(
    0,
    Math.floor(playerProfile?.bestScore ?? 0),
    Math.floor(liveBestScoreOverride ?? 0),
  );
  if (uid && uid.startsWith('tg_') && hasCompletedRun && candidateBest > 0) {
    const existing = byUser.get(uid);
    const existingScore = Math.max(0, Math.floor(existing?.bestScore ?? existing?.score ?? 0));
    const playerAvatar = resolveInGameAvatar(
      playerMeta
        ? {
            profileImageMode: playerMeta.profileImageMode,
            avatarId: playerMeta.avatarId,
            customAvatarUrl: playerMeta.customAvatarUrl,
            photoUrl: playerMeta.photoUrl,
          }
        : existing ?? null,
    );
    const playerAvatarTs = sanitizeAvatarUpdatedAt(playerMeta?.avatarUpdatedAt);
    const existingAvatarTs = sanitizeAvatarUpdatedAt(existing?.avatarUpdatedAt);
    const usePlayerAvatar =
      Boolean(playerMeta) &&
      (!existing || !existingAvatarTs || !playerAvatarTs || playerAvatarTs >= existingAvatarTs);
    if (!existing || candidateBest > existingScore) {
      const ts =
        typeof playerProfile?.updatedAtMs === 'number' &&
        Number.isFinite(playerProfile.updatedAtMs) &&
        playerProfile.updatedAtMs > 0
          ? Math.floor(playerProfile.updatedAtMs)
          : existing?.achievedAtMs ?? existing?.updatedAtMs ?? Date.now();
      const chosenAvatar = usePlayerAvatar
        ? playerAvatar
        : resolveInGameAvatar(existing ?? null);
      const chosenAvatarTs = usePlayerAvatar
        ? playerAvatarTs ?? existingAvatarTs
        : existingAvatarTs;
      byUser.set(uid, {
        userId: uid,
        tg_user_id: uid,
        runnerName: sanitizeDisplayName(playerProfile?.displayName || existing?.runnerName || 'Runner', 32),
        username: playerMeta?.username ?? existing?.username ?? null,
        profileImageMode: chosenAvatar.profileImageMode,
        avatarId: chosenAvatar.avatarId,
        customAvatarUrl: chosenAvatar.customAvatarUrl,
        ...(chosenAvatarTs ? { avatarUpdatedAt: chosenAvatarTs } : {}),
        photoUrl: chosenAvatar.displayUrl,
        country: playerMeta?.country ?? existing?.country ?? null,
        countryCode: existing?.countryCode ?? null,
        score: candidateBest,
        bestScore: candidateBest,
        distance: Math.max(existing?.distance ?? 0, Math.floor(playerProfile?.bestDistance ?? 0)),
        multiplier: existing?.multiplier ?? 1,
        sini: existing?.sini ?? 0,
        powerups: existing?.powerups ?? 0,
        rekebots: existing?.rekebots ?? 0,
        characterId: playerProfile?.selectedRunner ?? existing?.characterId ?? 'abebe',
        updatedAtMs: ts,
        updatedAt: ts,
        achievedAtMs: ts,
        achievedAt: ts,
      });
    } else if (existing && usePlayerAvatar) {
      byUser.set(uid, {
        ...existing,
        profileImageMode: playerAvatar.profileImageMode,
        avatarId: playerAvatar.avatarId,
        customAvatarUrl: playerAvatar.customAvatarUrl,
        ...(playerAvatarTs ? { avatarUpdatedAt: playerAvatarTs } : {}),
        photoUrl: playerAvatar.displayUrl,
      });
    }
  }
  return Array.from(byUser.values())
    .sort(compareLeaderboardEntriesClient)
    .slice(0, LEADERBOARD_TOP_LIMIT);
}

export function loadCachedLeaderboard(_nowMs: number = Date.now()): LeaderboardEntry[] {
  const raw = safeReadJson<CachedLeaderboardPayload | { weekStartMs?: number; entries?: LeaderboardEntry[] } | LeaderboardEntry[]>(
    LEADERBOARD_CACHE_KEY,
  );
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return sanitizePublicLeaderboardEntries(raw);
  }
  if (!Array.isArray(raw.entries)) {
    return [];
  }
  return sanitizePublicLeaderboardEntries(raw.entries);
}

export function saveCachedLeaderboard(
  entries: LeaderboardEntry[],
  _nowMs: number = Date.now(),
): void {
  if (!Array.isArray(entries)) return;
  const payload: CachedLeaderboardPayload = {
    version: 2,
    entries: sanitizePublicLeaderboardEntries(entries),
  };
  safeWriteJson(LEADERBOARD_CACHE_KEY, payload);
}

export function reconcileCloudAndLocalProfiles(
  serverProfile: PlayerProfile,
  localProfile: PlayerProfile,
  pendingLocalSync?: PlayerProfile | null,
): {
  merged: PlayerProfile;
  hasLocalLead: boolean;
} {
  const serverResetAt = serverProfile.resetAtMs ?? 0;
  const serverRevision = serverProfile.revision ?? 0;
  const localUpdated = localProfile.updatedAtMs ?? 0;
  const localResetAt = localProfile.resetAtMs ?? 0;
  const localRevision = localProfile.revision ?? 0;

  // Server Reset Guard: If server was reset after local profile was last updated,
  // the server reset WINS completely — discard stale local progress & pending sync.
  if (
    serverResetAt > 0 &&
    localResetAt < serverResetAt &&
    (localUpdated <= serverResetAt || (serverRevision > 0 && localRevision < serverRevision))
  ) {
    return {
      merged: sanitizeProfilePayload({
        ...serverProfile,
        revision: Math.max(serverRevision, localRevision) || undefined,
        updatedAtMs: Math.max(serverResetAt, Date.now()),
      }),
      hasLocalLead: false,
    };
  }

  // Collect candidate sources for monotonic resolution, strictly excluding any foreign account's local state
  const serverCleanId = extractCleanTelegramId(serverProfile.uid);
  const localCleanId = extractCleanTelegramId(localProfile.uid);
  const isMatchingLocal =
    !localProfile.uid ||
    localProfile.uid === 'local_runner' ||
    (serverCleanId !== null && localCleanId === serverCleanId);

  const sources: PlayerProfile[] = [serverProfile];
  if (isMatchingLocal) {
    sources.push(localProfile);
  }
  if (pendingLocalSync && pendingLocalSync.uid === serverProfile.uid) {
    sources.push(pendingLocalSync);
  }

  const bestScore = Math.max(...sources.map((s) => s.bestScore ?? 0));
  const bestDistance = Math.max(...sources.map((s) => s.bestDistance ?? 0));
  const runsCompleted = Math.max(...sources.map((s) => s.runsCompleted ?? 0));
  const totalSini = Math.max(...sources.map((s) => s.totalSini ?? 0));
  const totalRekebots = Math.max(...sources.map((s) => s.totalRekebots ?? 0));
  const freeSurpriseBoxes = Math.max(...sources.map((s) => s.freeSurpriseBoxes ?? 0));

  // Runners union
  const allRunners = Array.from(
    new Set(sources.flatMap((s) => s.unlockedRunners ?? [])),
  ).filter((r): r is RunnerId => VALID_RUNNERS.includes(r));
  if (!allRunners.includes('abebe')) allRunners.unshift('abebe');

  // Outfits union
  const mergedUnlockedOutfits = sanitizeUnlockedOutfits({
    abebe: Array.from(new Set(sources.flatMap((s) => s.unlockedOutfits?.abebe ?? ['default']))),
    selam: Array.from(new Set(sources.flatMap((s) => s.unlockedOutfits?.selam ?? ['default']))),
    dawit: Array.from(new Set(sources.flatMap((s) => s.unlockedOutfits?.dawit ?? ['default']))),
  });

  // Equipped outfits: pick from the source with highest updatedAtMs, or server if equal
  const latestSource = sources.reduce((prev, curr) =>
    (curr.updatedAtMs ?? 0) > (prev.updatedAtMs ?? 0) ? curr : prev,
  );
  const equippedOutfits = sanitizeEquippedOutfits(
    latestSource.equippedOutfits ?? serverProfile.equippedOutfits,
    mergedUnlockedOutfits,
  );

  const selectedRunner = allRunners.includes(latestSource.selectedRunner)
    ? latestSource.selectedRunner
    : serverProfile.selectedRunner;

  // Missions union
  const completedMissionIds = sanitizeMissionIds(sources.flatMap((s) => s.completedMissionIds ?? []));

  // Upgrades monotonic max
  const upgrades: PlayerUpgrades = {
    multiplierSiniTier: clampUpgradeTier(
      Math.max(...sources.map((s) => s.upgrades?.multiplierSiniTier ?? 0)),
    ),
    surpriseBoxCadenceTier: clampUpgradeTier(
      Math.max(...sources.map((s) => s.upgrades?.surpriseBoxCadenceTier ?? 0)),
    ),
    powerUpAbundanceTier: clampUpgradeTier(
      Math.max(...sources.map((s) => s.upgrades?.powerUpAbundanceTier ?? 0)),
    ),
  };

  // Power-up levels monotonic max
  const powerUpLevels: Record<PowerUpType, number> = {
    buna_magnet: Math.max(...sources.map((s) => s.powerUpLevels?.buna_magnet ?? 0)),
    jebena_boost: Math.max(...sources.map((s) => s.powerUpLevels?.jebena_boost ?? 0)),
    teff_shield: Math.max(...sources.map((s) => s.powerUpLevels?.teff_shield ?? 0)),
  };

  // Mission stats monotonic max across all cumulative & single-run telemetry fields
  const missionStats = mergeMissionStats(...sources.map((s) => s.missionStats));

  const updatedAtMs = Math.max(
    ...sources.map((s) => s.updatedAtMs ?? 0),
    Date.now(),
  );

  const serverOutfitCount =
    (serverProfile.unlockedOutfits?.abebe?.length ?? 0) +
    (serverProfile.unlockedOutfits?.selam?.length ?? 0) +
    (serverProfile.unlockedOutfits?.dawit?.length ?? 0);
  const mergedOutfitCount =
    mergedUnlockedOutfits.abebe.length +
    mergedUnlockedOutfits.selam.length +
    mergedUnlockedOutfits.dawit.length;

  const hasMissionStatsLead = MISSION_STAT_KEYS.some(
    (key) => (missionStats[key] ?? 0) > (serverProfile.missionStats?.[key] ?? 0),
  );

  const hasLocalLead =
    bestScore > (serverProfile.bestScore ?? 0) ||
    bestDistance > (serverProfile.bestDistance ?? 0) ||
    runsCompleted > (serverProfile.runsCompleted ?? 0) ||
    totalSini > (serverProfile.totalSini ?? 0) ||
    totalRekebots > (serverProfile.totalRekebots ?? 0) ||
    allRunners.length > (serverProfile.unlockedRunners?.length ?? 0) ||
    mergedOutfitCount > serverOutfitCount ||
    completedMissionIds.length > (serverProfile.completedMissionIds?.length ?? 0) ||
    hasMissionStatsLead ||
    upgrades.multiplierSiniTier > (serverProfile.upgrades?.multiplierSiniTier ?? 0) ||
    upgrades.surpriseBoxCadenceTier > (serverProfile.upgrades?.surpriseBoxCadenceTier ?? 0) ||
    upgrades.powerUpAbundanceTier > (serverProfile.upgrades?.powerUpAbundanceTier ?? 0) ||
    powerUpLevels.buna_magnet > (serverProfile.powerUpLevels?.buna_magnet ?? 0) ||
    powerUpLevels.jebena_boost > (serverProfile.powerUpLevels?.jebena_boost ?? 0) ||
    powerUpLevels.teff_shield > (serverProfile.powerUpLevels?.teff_shield ?? 0) ||
    freeSurpriseBoxes > (serverProfile.freeSurpriseBoxes ?? 0) ||
    Boolean(pendingLocalSync && pendingLocalSync.uid === serverProfile.uid);

  const merged = sanitizeProfilePayload({
    ...serverProfile,
    displayName: sanitizeDisplayName(serverProfile.displayName || localProfile.displayName, 40),
    bestScore,
    bestDistance,
    runsCompleted,
    totalSini,
    totalRekebots,
    freeSurpriseBoxes,
    selectedRunner,
    unlockedRunners: allRunners,
    unlockedOutfits: mergedUnlockedOutfits,
    equippedOutfits,
    completedMissionIds,
    upgrades,
    powerUpLevels,
    missionStats,
    language: latestSource.language ?? serverProfile.language ?? localProfile.language,
    revision: Math.max(...sources.map((s) => s.revision ?? 0)) || undefined,
    updatedAtMs,
    resetAtMs: Math.max(serverResetAt, localResetAt) || undefined,
  });

  return { merged, hasLocalLead };
}

export async function loadOrCreateCloudProfile(
  uid: string,
  displayName: string,
  localFallback: PlayerProfile,
): Promise<PlayerProfile> {
  if (!uid.startsWith('tg_')) {
    return sanitizeProfilePayload({
      ...localFallback,
      uid,
      displayName: sanitizeDisplayName(displayName, 40),
    });
  }

  // Load per-user cached profile if available to reconcile (never adopt another user's local state)
  const targetCleanId = extractCleanTelegramId(uid);
  const fallbackCleanId = extractCleanTelegramId(localFallback.uid);
  const fallbackMatchesUser =
    !localFallback.uid ||
    localFallback.uid === 'local_runner' ||
    (targetCleanId !== null && fallbackCleanId === targetCleanId);
  const safeFallback = fallbackMatchesUser ? localFallback : createDefaultProfile(uid, displayName);
  const cachedForUser = loadLocalProfile(uid);
  const localCandidate =
    cachedForUser.runsCompleted > safeFallback.runsCompleted ||
    cachedForUser.bestScore > safeFallback.bestScore ||
    cachedForUser.totalSini > safeFallback.totalSini ||
    (cachedForUser.updatedAtMs ?? 0) > (safeFallback.updatedAtMs ?? 0)
      ? cachedForUser
      : safeFallback;

  const resp = await fetchWithTimeout('/api/profile', { credentials: 'include' }, 4500);
  if (!resp.ok) {
    throw new Error('Unable to load Telegram cloud profile');
  }
  const { profile: serverProfile } = (await resp.json()) as { profile: PlayerProfile };

  const pendingProfile = getPendingProfileSync(uid);
  const { merged, hasLocalLead } = reconcileCloudAndLocalProfiles(
    serverProfile,
    localCandidate,
    pendingProfile,
  );

  // If server was reset after local update, clear stale pending queues
  if ((serverProfile.resetAtMs ?? 0) > (localCandidate.updatedAtMs ?? 0)) {
    clearPendingProfileSync(uid);
    clearQueuedPendingRuns(uid);
  }

  // Update per-user local cache mirror
  saveLocalProfile(merged, uid);

  // If local had lead or pending sync existed, push merged result to server
  if (hasLocalLead || pendingProfile) {
    const pushRes = await saveCloudProfileWithQueue(merged);
    if (pushRes.status === 'synced') {
      clearPendingProfileSync(uid);
    }
    return pushRes.profile;
  }

  return merged;
}

export async function saveCloudProfile(
  profile: PlayerProfile,
): Promise<{ profile: PlayerProfile; entries?: LeaderboardEntry[] }> {
  const stamped: PlayerProfile = {
    ...profile,
    updatedAtMs: Math.max(profile.updatedAtMs ?? 0, Date.now()),
  };
  const clean = sanitizeProfilePayload(stamped);
  if (!clean.uid.startsWith('tg_')) {
    saveLocalProfile(clean);
    return { profile: clean };
  }

  const resp = await fetchWithTimeout(
    '/api/profile',
    {
      method: 'PUT',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(clean),
    },
    4500,
  );
  if (!resp.ok) {
    throw new Error('Failed to save Telegram cloud profile');
  }
  const data = (await resp.json().catch(() => null)) as {
    profile?: PlayerProfile;
    entries?: LeaderboardEntry[];
  } | null;

  if (data && Array.isArray(data.entries)) {
    saveCachedLeaderboard(data.entries.slice(0, LEADERBOARD_TOP_LIMIT));
  }

  const savedProfile = data?.profile ? sanitizeProfilePayload(data.profile) : clean;
  saveLocalProfile(savedProfile, clean.uid);
  return { profile: savedProfile, entries: data?.entries };
}

const PROFILE_RETRY_BACKOFF_MS = [250, 600] as const;

export async function saveCloudProfileWithQueue(
  profile: PlayerProfile,
): Promise<{ status: 'synced' | 'queued' | 'local'; profile: PlayerProfile }> {
  const stamped: PlayerProfile = {
    ...profile,
    updatedAtMs: Math.max(profile.updatedAtMs ?? 0, Date.now()),
  };
  const clean = sanitizeProfilePayload(stamped);
  if (!clean.uid.startsWith('tg_')) {
    saveLocalProfile(clean);
    return { status: 'local', profile: clean };
  }
  if (isBrowserOffline()) {
    queuePendingProfileSync(clean);
    saveLocalProfile(clean, clean.uid);
    return { status: 'queued', profile: clean };
  }
  for (let attempt = 0; attempt <= PROFILE_RETRY_BACKOFF_MS.length; attempt++) {
    try {
      const res = await saveCloudProfile(clean);
      clearPendingProfileSync(clean.uid);
      return { status: 'synced', profile: res.profile };
    } catch {
      if (attempt === PROFILE_RETRY_BACKOFF_MS.length || isBrowserOffline()) {
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, PROFILE_RETRY_BACKOFF_MS[attempt]));
    }
  }
  queuePendingProfileSync(clean);
  saveLocalProfile(clean, clean.uid);
  return { status: 'queued', profile: clean };
}

export class ResetProgressError extends Error {
  readonly status?: number;
  readonly code?: string;

  constructor(message: string, status?: number, code?: string) {
    super(message);
    this.name = 'ResetProgressError';
    this.status = status;
    this.code = code;
  }
}

export async function resetProgressProfile(
  uid?: string,
  displayName?: string,
): Promise<PlayerProfile> {
  const resolvedUid = uid || 'local_runner';
  const resolvedName = displayName || 'Addis Runner';
  let authoritativeProfile = createDefaultProfile(resolvedUid, resolvedName);

  if (uid && uid.startsWith('tg_')) {
    const executeResetRequest = async (): Promise<Response> => {
      try {
        return await fetchWithTimeout(
          '/api/profile/reset',
          {
            method: 'POST',
            credentials: 'include',
            headers: {
              'Content-Type': 'application/json',
              'X-Requested-With': 'BunaBolt',
            },
            body: JSON.stringify({}),
          },
          6000,
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Network error during reset';
        console.error('[reset-progress] Request failed:', msg);
        throw new ResetProgressError(msg, undefined, 'NETWORK_ERROR');
      }
    };

    const parseResetPayload = async (resp: Response) =>
      (await resp.json().catch(() => null)) as {
        ok?: unknown;
        profile?: unknown;
        entries?: unknown;
        sessionToken?: unknown;
        code?: unknown;
        error?: unknown;
        message?: unknown;
      } | null;

    if (!getActiveAuthToken()) {
      await ensureActiveAuthSession();
    }

    let resp = await executeResetRequest();
    let payload = await parseResetPayload(resp);

    // If the session cookie/token expired or dropped, try silent re-auth via verified Telegram initData once.
    if (
      resp.status === 401 &&
      (payload?.code === 'NOT_SIGNED_IN' || payload?.code === undefined)
    ) {
      const reauthed = await attemptSilentTelegramReauth();
      if (reauthed) {
        resp = await executeResetRequest();
        payload = await parseResetPayload(resp);
      }
    }

    if (!resp.ok) {
      const code = typeof payload?.code === 'string'
        ? payload.code
        : typeof payload?.error === 'string'
          ? payload.error
          : undefined;
      const msg =
        (typeof payload?.message === 'string' && payload.message.trim()) ||
        (typeof payload?.error === 'string' && payload.error.trim()) ||
        `HTTP ${resp.status}`;
      console.error('[reset-progress] Server rejected reset:', {
        status: resp.status,
        code,
        error: msg,
      });
      throw new ResetProgressError(msg, resp.status, code);
    }

    if (!payload || payload.ok !== true || !payload.profile || typeof payload.profile !== 'object') {
      console.error('[reset-progress] Unexpected server reset response:', {
        status: resp.status,
        payload,
      });
      throw new ResetProgressError(
        'Unexpected response from server while resetting progress.',
        resp.status,
        'INVALID_RESPONSE',
      );
    }

    if (typeof payload.sessionToken === 'string' && payload.sessionToken.trim()) {
      setActiveAuthToken(payload.sessionToken);
    }

    const nowMs = Date.now();
    authoritativeProfile = sanitizeProfilePayload({
      ...createDefaultProfile(resolvedUid, resolvedName),
      ...(payload.profile as Partial<PlayerProfile>),
      uid: resolvedUid,
      displayName: sanitizeDisplayName(
        (payload.profile as Partial<PlayerProfile>).displayName || resolvedName,
        40,
      ),
      resetAtMs:
        typeof (payload.profile as Partial<PlayerProfile>).resetAtMs === 'number'
          ? (payload.profile as Partial<PlayerProfile>).resetAtMs
          : nowMs,
      updatedAtMs:
        typeof (payload.profile as Partial<PlayerProfile>).updatedAtMs === 'number'
          ? (payload.profile as Partial<PlayerProfile>).updatedAtMs
          : nowMs,
    });
    if (Array.isArray(payload.entries)) {
      const cleanEntries = sanitizePublicLeaderboardEntries(payload.entries);
      saveCachedLeaderboard(cleanEntries);
    } else {
      safeRemoveKey(LEADERBOARD_CACHE_KEY);
    }
  } else {
    const nowMs = Date.now();
    authoritativeProfile.resetAtMs = nowMs;
    authoritativeProfile.updatedAtMs = nowMs;
    safeRemoveKey(LEADERBOARD_CACHE_KEY);
  }

  // Clear cached progress specifically for this user's cache and queues
  saveLocalProfile(authoritativeProfile, resolvedUid);
  clearPendingProfileSync(resolvedUid);
  clearQueuedPendingRuns(resolvedUid);

  // Also wipe matching legacy global keys so a stale single-key cache can never resurrect reset progress.
  const legacyProfile = safeReadJson<Partial<PlayerProfile>>(LOCAL_PROFILE_KEY);
  if (legacyProfile && legacyProfile.uid === resolvedUid) {
    safeWriteJson(LOCAL_PROFILE_KEY, authoritativeProfile);
  }
  const legacyPending = safeReadJson<Partial<PlayerProfile>>(PENDING_PROFILE_SYNC_KEY);
  if (legacyPending && legacyPending.uid === resolvedUid) {
    safeRemoveKey(PENDING_PROFILE_SYNC_KEY);
  }
  const legacyRuns = safeReadJson<Array<{ uid?: string }>>(PENDING_RUNS_SYNC_KEY);
  if (Array.isArray(legacyRuns)) {
    const remaining = legacyRuns.filter((r) => r?.uid && r.uid !== resolvedUid);
    if (remaining.length === 0) {
      safeRemoveKey(PENDING_RUNS_SYNC_KEY);
    } else if (remaining.length !== legacyRuns.length) {
      safeWriteJson(PENDING_RUNS_SYNC_KEY, remaining);
    }
  }

  return authoritativeProfile;
}

export function clearAllLocalProgressAndCaches(tgUserId?: string): PlayerProfile {
  const fresh = createDefaultProfile('local_runner', 'Addis Runner');
  const nowMs = Date.now();
  fresh.resetAtMs = nowMs;
  fresh.updatedAtMs = nowMs;
  safeRemoveKey(LOCAL_PROFILE_KEY);
  if (tgUserId) {
    safeRemoveKey(getPerUserCacheKey(tgUserId));
    clearPendingProfileSync(tgUserId);
    clearQueuedPendingRuns(tgUserId);
  }
  saveLocalProfile(fresh);
  clearPendingProfileSync();
  clearQueuedPendingRuns();
  safeRemoveKey(LEADERBOARD_CACHE_KEY);
  return fresh;
}

export function clearTransientClientCachesPreservingAccount(tgUserId?: string | null): void {
  safeRemoveKey(LEADERBOARD_CACHE_KEY);
  safeRemoveKey(PENDING_PROFILE_SYNC_KEY);
  safeRemoveKey(PENDING_RUNS_SYNC_KEY);
  if (tgUserId) {
    clearPendingProfileSync(tgUserId);
    clearQueuedPendingRuns(tgUserId);
  }
  const store = getStorage();
  if (store) {
    const keysToRemove: string[] = [];
    for (let i = 0; i < store.length; i += 1) {
      const k = store.key(i);
      if (
        k &&
        (k.startsWith('bunabolt_pending_profile_') || k.startsWith('bunabolt_pending_runs_'))
      ) {
        keysToRemove.push(k);
      }
    }
    for (const k of keysToRemove) {
      safeRemoveKey(k);
    }
  }
  clearSubmittedRunIdsCache();
}

export async function fetchGlobalLeaderboardDetailed(): Promise<{
  entries: LeaderboardEntry[];
  syncMeta?: LeaderboardSyncMeta;
}> {
  const resp = await fetchWithTimeout(
    '/api/leaderboard',
    {
      credentials: 'include',
      cache: 'no-store',
    },
    4500,
  );
  if (!resp.ok) {
    const errPayload = (await resp.json().catch(() => null)) as {
      code?: string;
      error?: string;
      message?: string;
    } | null;
    const code =
      typeof errPayload?.code === 'string' && errPayload.code.trim()
        ? errPayload.code.trim()
        : `HTTP_${resp.status}`;
    const message =
      (typeof errPayload?.error === 'string' && errPayload.error.trim()) ||
      (typeof errPayload?.message === 'string' && errPayload.message.trim()) ||
      `Unable to load global leaderboard (HTTP ${resp.status}).`;
    console.warn('[leaderboard] Fetch failed:', { status: resp.status, code, message });
    throw new LeaderboardRequestError(message, resp.status, code);
  }
  const data = (await resp.json()) as {
    entries?: LeaderboardEntry[];
    syncMeta?: LeaderboardSyncMeta;
  };
  if (data.syncMeta?.mirrorDegraded) {
    console.warn('[leaderboard] Mirror degraded:', data.syncMeta);
  }
  const entries = sanitizePublicLeaderboardEntries(data.entries);
  saveCachedLeaderboard(entries);
  return { entries, syncMeta: data.syncMeta };
}

export async function fetchGlobalLeaderboard(): Promise<LeaderboardEntry[]> {
  const { entries } = await fetchGlobalLeaderboardDetailed();
  return entries;
}

export async function syncBestScoreToLeaderboard(
  uid?: string,
  candidate?: LeaderboardBestReconcileCandidate,
  options?: { keepalive?: boolean },
): Promise<{
  synced: boolean;
  profileBestScore?: number;
  entries?: LeaderboardEntry[];
  syncMeta?: LeaderboardSyncMeta;
}> {
  if (!uid || !uid.startsWith('tg_') || isBrowserOffline()) {
    return { synced: false };
  }
  const bodyPayload: LeaderboardBestReconcileCandidate = {};
  if (candidate) {
    if (
      typeof candidate.bestScore === 'number' &&
      Number.isFinite(candidate.bestScore) &&
      candidate.bestScore >= 0
    ) {
      bodyPayload.bestScore = Math.floor(candidate.bestScore);
    }
    if (
      typeof candidate.bestDistance === 'number' &&
      Number.isFinite(candidate.bestDistance) &&
      candidate.bestDistance >= 0
    ) {
      bodyPayload.bestDistance = Math.floor(candidate.bestDistance);
    }
    if (
      typeof candidate.updatedAtMs === 'number' &&
      Number.isFinite(candidate.updatedAtMs) &&
      candidate.updatedAtMs > 0
    ) {
      bodyPayload.updatedAtMs = Math.floor(candidate.updatedAtMs);
    }
    if (
      typeof candidate.resetAtMs === 'number' &&
      Number.isFinite(candidate.resetAtMs) &&
      candidate.resetAtMs > 0
    ) {
      bodyPayload.resetAtMs = Math.floor(candidate.resetAtMs);
    }
  }
  const resp = await fetchWithTimeout(
    '/api/leaderboard/submit',
    {
      method: 'POST',
      credentials: 'include',
      cache: 'no-store',
      ...(options?.keepalive ? { keepalive: true } : {}),
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'BunaBolt',
      },
      body: JSON.stringify(bodyPayload),
    },
    4500,
  );
  if (!resp.ok) {
    const errPayload = (await resp.json().catch(() => null)) as {
      code?: string;
      error?: string;
    } | null;
    const code =
      typeof errPayload?.code === 'string' && errPayload.code.trim()
        ? errPayload.code.trim()
        : `HTTP_${resp.status}`;
    const message =
      (typeof errPayload?.error === 'string' && errPayload.error.trim()) ||
      `Unable to sync best score to leaderboard (HTTP ${resp.status}).`;
    console.warn('[leaderboard] sync-best failed:', { status: resp.status, code, message });
    throw new LeaderboardRequestError(message, resp.status, code);
  }
  const data = (await resp.json()) as {
    synced?: boolean;
    profileBestScore?: number;
    entries?: LeaderboardEntry[];
    syncMeta?: LeaderboardSyncMeta;
  };
  if (data.syncMeta?.mirrorDegraded) {
    console.warn('[leaderboard] sync-best mirror degraded:', data.syncMeta);
  }
  const entries = Array.isArray(data.entries)
    ? sanitizePublicLeaderboardEntries(data.entries)
    : undefined;
  if (entries) {
    saveCachedLeaderboard(entries);
  }
  return {
    synced: Boolean(data.synced),
    profileBestScore:
      typeof data.profileBestScore === 'number' && Number.isFinite(data.profileBestScore)
        ? data.profileBestScore
        : undefined,
    entries,
    syncMeta: data.syncMeta,
  };
}

function buildPendingRunPayload(
  uid: string,
  runnerName: string,
  characterId: RunnerId,
  runStats: RunStats,
  runId?: string,
): PendingLeaderboardRun {
  return {
    ...(runId ? { runId } : {}),
    uid,
    runnerName: sanitizeDisplayName(runnerName, 32),
    distance: Math.max(0, Math.floor(runStats.distance)),
    multiplier: Math.max(1, Math.min(100, Math.floor(runStats.multiplierLevel))),
    sini: Math.max(0, Math.floor(runStats.coinsCollected)),
    powerups: Math.max(0, Math.floor(runStats.powerupsCollected)),
    rekebots: Math.max(0, Math.floor(runStats.rekebotsCollected)),
    powerUpScoreBonus: Math.max(0, Math.floor((runStats.powerUpScoreBonus ?? 0) + 1e-6)),
    characterId,
    queuedAt: Date.now(),
  };
}

const submittedRunIdsMemory = new Set<string>();
const MAX_SUBMITTED_RUN_IDS = 100;

function rememberSubmittedRunId(runId: string): void {
  submittedRunIdsMemory.add(runId);
  while (submittedRunIdsMemory.size > MAX_SUBMITTED_RUN_IDS) {
    const oldest = submittedRunIdsMemory.values().next().value;
    if (!oldest) break;
    submittedRunIdsMemory.delete(oldest);
  }
}

export function clearSubmittedRunIdsCache(): void {
  submittedRunIdsMemory.clear();
}

async function postLeaderboardPayload(
  payload: PendingLeaderboardRun,
): Promise<{
  submitted: boolean;
  isNewBest: boolean;
  duplicate?: boolean;
  entries?: LeaderboardEntry[];
  syncMeta?: LeaderboardSyncMeta;
}> {
  const resp = await fetchWithTimeout(
    '/api/leaderboard',
    {
      method: 'POST',
      credentials: 'include',
      cache: 'no-store',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'BunaBolt',
      },
      body: JSON.stringify({
        ...(payload.runId ? { runId: payload.runId } : {}),
        runnerName: payload.runnerName,
        distance: payload.distance,
        multiplier: payload.multiplier,
        sini: payload.sini,
        powerups: payload.powerups,
        rekebots: payload.rekebots,
        powerUpScoreBonus: Math.max(0, Math.floor(payload.powerUpScoreBonus ?? 0)),
        characterId: payload.characterId,
      }),
    },
    4500,
  );
  if (!resp.ok) {
    const errPayload = (await resp.json().catch(() => null)) as {
      code?: string;
      error?: string;
    } | null;
    const code =
      typeof errPayload?.code === 'string' && errPayload.code.trim()
        ? errPayload.code.trim()
        : `HTTP_${resp.status}`;
    const message =
      (typeof errPayload?.error === 'string' && errPayload.error.trim()) ||
      `Failed to post run to Telegram leaderboard (HTTP ${resp.status})`;
    throw new LeaderboardRequestError(message, resp.status, code);
  }
  const data = (await resp.json()) as {
    submitted: boolean;
    isNewBest: boolean;
    duplicate?: boolean;
    entries?: LeaderboardEntry[];
    syncMeta?: LeaderboardSyncMeta;
  };
  if (Array.isArray(data.entries)) {
    const cleanEntries = sanitizePublicLeaderboardEntries(data.entries);
    saveCachedLeaderboard(cleanEntries);
    return { ...data, entries: cleanEntries };
  }
  return data;
}

export async function submitLeaderboardRun(
  uid: string,
  runnerName: string,
  characterId: RunnerId,
  runStats: RunStats,
  runId?: string,
): Promise<{
  submitted: boolean;
  isNewBest: boolean;
  duplicate?: boolean;
  entries?: LeaderboardEntry[];
  syncMeta?: LeaderboardSyncMeta;
}> {
  const payload = buildPendingRunPayload(uid, runnerName, characterId, runStats, runId);
  if (!uid.startsWith('tg_')) {
    return { submitted: false, isNewBest: false };
  }
  return postLeaderboardPayload(payload);
}

const LEADERBOARD_RETRY_BACKOFF_MS = [250, 600] as const;

function isNonRetryableLeaderboardError(err: unknown): boolean {
  if (err instanceof LeaderboardRequestError && typeof err.status === 'number') {
    return err.status >= 400 && err.status < 500;
  }
  return false;
}

export async function submitLeaderboardRunWithQueue(
  uid: string,
  runnerName: string,
  characterId: RunnerId,
  runStats: RunStats,
  runId?: string,
): Promise<{
  submitted: boolean;
  isNewBest: boolean;
  queued: boolean;
  duplicate?: boolean;
  entries?: LeaderboardEntry[];
  syncMeta?: LeaderboardSyncMeta;
}> {
  if (!uid.startsWith('tg_')) {
    return { submitted: false, isNewBest: false, queued: false };
  }
  if (runId && submittedRunIdsMemory.has(`${uid}:${runId}`)) {
    return { submitted: false, isNewBest: false, queued: false, duplicate: true };
  }
  const payload = buildPendingRunPayload(uid, runnerName, characterId, runStats, runId);
  if (isBrowserOffline()) {
    queuePendingRunSubmission(payload);
    return { submitted: false, isNewBest: false, queued: true };
  }
  let lastErr: unknown;
  for (let attempt = 0; attempt <= LEADERBOARD_RETRY_BACKOFF_MS.length; attempt++) {
    try {
      const res = await postLeaderboardPayload(payload);
      if (runId) {
        rememberSubmittedRunId(`${uid}:${runId}`);
      }
      return { ...res, queued: false };
    } catch (err) {
      lastErr = err;
      if (isNonRetryableLeaderboardError(err) || attempt === LEADERBOARD_RETRY_BACKOFF_MS.length) {
        break;
      }
      if (isBrowserOffline()) {
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, LEADERBOARD_RETRY_BACKOFF_MS[attempt]));
    }
  }
  console.warn('[leaderboard] Queued run after retry failure:', {
    uid,
    runId,
    error: lastErr instanceof Error ? lastErr.message : String(lastErr),
  });
  queuePendingRunSubmission(payload);
  return { submitted: false, isNewBest: false, queued: true };
}

export async function syncRunScore(params: {
  runId: string;
  uid: string;
  runnerName: string;
  characterId: RunnerId;
  runStats: RunStats;
  updatedProfile: PlayerProfile;
}): Promise<{
  profileRes: 'synced' | 'queued' | 'local';
  scoreRes: {
    submitted: boolean;
    isNewBest: boolean;
    queued: boolean;
    duplicate?: boolean;
    entries?: LeaderboardEntry[];
    syncMeta?: LeaderboardSyncMeta;
  };
  updatedProfile: PlayerProfile;
}> {
  const profileWithTimestamp: PlayerProfile = {
    ...params.updatedProfile,
    updatedAtMs: Math.max(params.updatedProfile.updatedAtMs ?? 0, Date.now()),
  };

  // Commit the validated run first so server-enforced hasCompletedRun/runsCount flags
  // are updated before profile sync broadcasts leaderboard updates.
  const initialScoreRes = await submitLeaderboardRunWithQueue(
    params.uid,
    params.runnerName,
    params.characterId,
    params.runStats,
    params.runId,
  );
  const profileSaveResult = await saveCloudProfileWithQueue(profileWithTimestamp);

  let scoreRes = initialScoreRes;
  const authoritativeProfile = profileSaveResult.profile;
  if (
    params.uid.startsWith('tg_') &&
    !isBrowserOffline() &&
    profileSaveResult.status === 'synced' &&
    authoritativeProfile.runsCompleted >= 1 &&
    authoritativeProfile.bestScore > 0 &&
    Array.isArray(scoreRes.entries)
  ) {
    const myRow = scoreRes.entries.find((e) => e.userId === params.uid);
    const lowestTop =
      scoreRes.entries.length >= LEADERBOARD_TOP_LIMIT
        ? scoreRes.entries[scoreRes.entries.length - 1]?.score ?? 0
        : 0;
    const missingOrBehind = !myRow
      ? scoreRes.entries.length < LEADERBOARD_TOP_LIMIT ||
        authoritativeProfile.bestScore > lowestTop
      : myRow.score < authoritativeProfile.bestScore;
    if (missingOrBehind) {
      try {
        const reconciled = await syncBestScoreToLeaderboard(params.uid, {
          bestScore: authoritativeProfile.bestScore,
          bestDistance: authoritativeProfile.bestDistance,
          updatedAtMs: authoritativeProfile.updatedAtMs,
          resetAtMs: authoritativeProfile.resetAtMs,
        });
        if (Array.isArray(reconciled.entries)) {
          scoreRes = {
            ...scoreRes,
            entries: reconciled.entries,
            syncMeta: reconciled.syncMeta ?? scoreRes.syncMeta,
          };
        }
      } catch (err) {
        console.warn('[leaderboard] Post-run best-score reconciliation failed:', {
          uid: params.uid,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }
  }

  return {
    profileRes: profileSaveResult.status,
    scoreRes,
    updatedProfile: authoritativeProfile,
  };
}

let inFlightFlush: Promise<{ syncedProfile: boolean; syncedRuns: number }> | null = null;

export async function flushPendingCloudSync(
  currentUid?: string,
): Promise<{ syncedProfile: boolean; syncedRuns: number }> {
  if (isBrowserOffline()) {
    return { syncedProfile: false, syncedRuns: 0 };
  }
  if (inFlightFlush) {
    return inFlightFlush;
  }

  inFlightFlush = (async () => {
    let syncedProfile = false;
    let syncedRuns = 0;

    const pendingProfile = getPendingProfileSync(currentUid);
    if (pendingProfile && (!currentUid || pendingProfile.uid === currentUid)) {
      try {
        await saveCloudProfile(pendingProfile);
        clearPendingProfileSync(pendingProfile.uid);
        syncedProfile = true;
      } catch {
        // Keep pending profile queued for the next online retry
      }
    }

    const pendingRuns = getQueuedPendingRuns(currentUid);
    if (pendingRuns.length > 0) {
      const remaining: PendingLeaderboardRun[] = [];
      let stopFlushingRuns = false;
      for (let i = 0; i < pendingRuns.length; i++) {
        const item = pendingRuns[i];
        if (stopFlushingRuns || (currentUid && item.uid !== currentUid)) {
          remaining.push(item);
          continue;
        }
        try {
          await postLeaderboardPayload(item);
          syncedRuns += 1;
        } catch {
          remaining.push(item);
          stopFlushingRuns = true;
        }
      }
      if (remaining.length === 0) {
        clearQueuedPendingRuns(currentUid);
      } else {
        const key = getPerUserPendingRunsKey(currentUid);
        safeWriteJson(key, remaining);
      }
    }

    return { syncedProfile, syncedRuns };
  })();

  try {
    return await inFlightFlush;
  } finally {
    inFlightFlush = null;
  }
}

export function applyRunToProfile(
  profile: PlayerProfile,
  run: RunStats,
  lockedSetNumber?: number,
): {
  updatedProfile: PlayerProfile;
  newlyCompletedMissions: MissionDefinition[];
  setCompleted: boolean;
  bonusRekebots: number;
  bonusAgelgels: number;
} {
  const activeMissions =
    lockedSetNumber !== undefined
      ? getMissionsForSet(lockedSetNumber)
      : getActiveMissionSet(profile.completedMissionIds).missions;
  const completedSet = new Set(profile.completedMissionIds);
  const allActiveAlreadyDone = activeMissions.every((m) => completedSet.has(m.id));
  const activeKeys = new Set(activeMissions.map((m) => m.statKey));
  const nextStats = allActiveAlreadyDone
    ? sanitizeMissionStats(profile.missionStats)
    : computeNextMissionStats(profile.missionStats, run, activeKeys);

  const evalRes = evaluateMissions(nextStats, profile.completedMissionIds, lockedSetNumber);
  const finalMissionStats = evalRes.resetMissionStatsForNextSet
    ? createEmptyMissionStats()
    : nextStats;

  const netRunRekebots = Math.max(
    0,
    Math.floor(run.rekebotsCollected) - Math.max(0, Math.floor(run.rekebotsSpentInRun ?? 0)),
  );
  const updatedProfile = sanitizeProfilePayload({
    ...profile,
    totalSini: profile.totalSini + Math.floor(run.coinsCollected),
    totalRekebots: profile.totalRekebots + netRunRekebots + evalRes.bonusRekebots,
    bestScore: Math.max(profile.bestScore, Math.floor(run.score)),
    bestDistance: Math.max(profile.bestDistance, Math.floor(run.distance)),
    runsCompleted: profile.runsCompleted + 1,
    completedMissionIds: evalRes.allCompletedIds,
    missionStats: finalMissionStats,
    freeSurpriseBoxes:
      Math.max(0, Math.floor(profile.freeSurpriseBoxes ?? 0)) +
      evalRes.bonusAgelgels,
  });

  return {
    updatedProfile,
    newlyCompletedMissions: evalRes.newlyCompleted,
    setCompleted: evalRes.setCompleted,
    bonusRekebots: evalRes.bonusRekebots,
    bonusAgelgels: evalRes.bonusAgelgels,
  };
}

export function upgradePowerUp(
  profile: PlayerProfile,
  type: PowerUpType,
): {
  success: boolean;
  updatedProfile: PlayerProfile;
  cost: number;
  error?: string;
} {
  const currentLevel = profile.powerUpLevels?.[type] ?? 0;
  if (currentLevel >= POWERUP_MAX_LEVEL) {
    return {
      success: false,
      updatedProfile: profile,
      cost: 0,
      error: 'Max level reached',
    };
  }

  const cost = getPowerUpUpgradeCost(currentLevel);
  if (cost === null || profile.totalSini < cost) {
    return {
      success: false,
      updatedProfile: profile,
      cost: cost ?? 0,
      error: 'Not enough Sini',
    };
  }

  const nextLevels = {
    ...profile.powerUpLevels,
    [type]: currentLevel + 1,
  };

  const updatedProfile = sanitizeProfilePayload({
    ...profile,
    totalSini: profile.totalSini - cost,
    powerUpLevels: nextLevels,
  });

  saveLocalProfile(updatedProfile);
  if (updatedProfile.uid.startsWith('tg_')) {
    void saveCloudProfileWithQueue(updatedProfile);
  }

  return {
    success: true,
    updatedProfile,
    cost,
  };
}

export function purchaseSurpriseBox(
  profile: PlayerProfile,
  rng: () => number = Math.random,
): {
  success: boolean;
  updatedProfile: PlayerProfile;
  reward?: SurpriseBoxReward;
  error?: string;
} {
  if (profile.totalSini < SURPRISE_BOX_COST_SINI) {
    return {
      success: false,
      updatedProfile: profile,
      error: 'Not enough Sini to open Surprise Box',
    };
  }

  const reward = rollSurpriseBoxReward(rng);
  const nextSini =
    profile.totalSini -
    SURPRISE_BOX_COST_SINI +
    (reward.type === 'sini' ? reward.amount : 0);
  const nextRekebots =
    profile.totalRekebots + (reward.type === 'rekebot' ? reward.amount : 0);

  const updatedProfile = sanitizeProfilePayload({
    ...profile,
    totalSini: nextSini,
    totalRekebots: nextRekebots,
  });

  saveLocalProfile(updatedProfile);
  if (updatedProfile.uid.startsWith('tg_')) {
    void saveCloudProfileWithQueue(updatedProfile);
  }

  return {
    success: true,
    updatedProfile,
    reward,
  };
}

export type UpgradeTrackKey = keyof PlayerUpgrades;

export function purchaseProfileUpgrade(
  profile: PlayerProfile,
  key: UpgradeTrackKey,
): {
  success: boolean;
  updatedProfile: PlayerProfile;
  cost: number;
  error?: string;
} {
  const currentTier = clampUpgradeTier(profile.upgrades?.[key] ?? 0);
  if (currentTier >= UPGRADE_MAX_TIER) {
    return {
      success: false,
      updatedProfile: profile,
      cost: 0,
      error: 'Max tier reached',
    };
  }

  const cost = getUpgradeCost(currentTier);
  if (cost === null || profile.totalSini < cost) {
    return {
      success: false,
      updatedProfile: profile,
      cost: cost ?? 0,
      error: 'Not enough Sini',
    };
  }

  const nextUpgrades: PlayerUpgrades = {
    multiplierSiniTier: clampUpgradeTier(profile.upgrades?.multiplierSiniTier ?? 0),
    surpriseBoxCadenceTier: clampUpgradeTier(profile.upgrades?.surpriseBoxCadenceTier ?? 0),
    powerUpAbundanceTier: clampUpgradeTier(profile.upgrades?.powerUpAbundanceTier ?? 0),
    [key]: currentTier + 1,
  };

  const updatedProfile = sanitizeProfilePayload({
    ...profile,
    totalSini: profile.totalSini - cost,
    upgrades: nextUpgrades,
  });

  saveLocalProfile(updatedProfile);
  if (updatedProfile.uid.startsWith('tg_')) {
    void saveCloudProfileWithQueue(updatedProfile);
  }

  return {
    success: true,
    updatedProfile,
    cost,
  };
}

export function openFreeSurpriseBox(
  profile: PlayerProfile,
  rng: () => number = Math.random,
): {
  success: boolean;
  updatedProfile: PlayerProfile;
  reward?: SurpriseBoxReward;
  error?: string;
} {
  const available = Math.max(0, Math.floor(profile.freeSurpriseBoxes ?? 0));
  if (available <= 0) {
    return {
      success: false,
      updatedProfile: profile,
      error: 'No free Surprise Box available',
    };
  }

  const reward = rollSurpriseBoxReward(rng);
  const nextSini = profile.totalSini + (reward.type === 'sini' ? reward.amount : 0);
  const nextRekebots =
    profile.totalRekebots + (reward.type === 'rekebot' ? reward.amount : 0);

  const updatedProfile = sanitizeProfilePayload({
    ...profile,
    totalSini: nextSini,
    totalRekebots: nextRekebots,
    freeSurpriseBoxes: available - 1,
  });

  saveLocalProfile(updatedProfile);
  if (updatedProfile.uid.startsWith('tg_')) {
    void saveCloudProfileWithQueue(updatedProfile);
  }

  return {
    success: true,
    updatedProfile,
    reward,
  };
}

export function initRunUnopenedAgelgels(
  runStats: Pick<RunStats, 'surpriseBoxesCollected'> | null | undefined,
): number {
  const raw = runStats?.surpriseBoxesCollected ?? 0;
  return Number.isFinite(raw) ? Math.max(0, Math.floor(raw)) : 0;
}

export function discardRunUnopenedAgelgels(): number {
  return 0;
}

export function openRunUnopenedAgelgel(
  profile: PlayerProfile,
  runUnopenedAgelgels: number,
  rng: () => number = Math.random,
): {
  success: boolean;
  updatedProfile: PlayerProfile;
  remainingAgelgels: number;
  reward?: SurpriseBoxReward;
  error?: string;
} {
  const available = Number.isFinite(runUnopenedAgelgels)
    ? Math.max(0, Math.floor(runUnopenedAgelgels))
    : 0;
  if (available <= 0) {
    return {
      success: false,
      updatedProfile: profile,
      remainingAgelgels: 0,
      error: 'No unopened run Agelgels remaining',
    };
  }

  const reward = rollSurpriseBoxReward(rng);
  const nextSini = profile.totalSini + (reward.type === 'sini' ? reward.amount : 0);
  const nextRekebots =
    profile.totalRekebots + (reward.type === 'rekebot' ? reward.amount : 0);

  const updatedProfile = sanitizeProfilePayload({
    ...profile,
    totalSini: nextSini,
    totalRekebots: nextRekebots,
  });

  saveLocalProfile(updatedProfile);
  if (updatedProfile.uid.startsWith('tg_')) {
    void saveCloudProfileWithQueue(updatedProfile);
  }

  return {
    success: true,
    updatedProfile,
    remainingAgelgels: available - 1,
    reward,
  };
}

export function deductBankedRekebots(
  profile: PlayerProfile,
  amount: number,
): {
  success: boolean;
  updatedProfile: PlayerProfile;
  deducted: number;
} {
  const safeAmount = Number.isFinite(amount) ? Math.max(0, Math.floor(amount)) : 0;
  if (safeAmount === 0) {
    return {
      success: true,
      updatedProfile: profile,
      deducted: 0,
    };
  }
  if (profile.totalRekebots < safeAmount) {
    return {
      success: false,
      updatedProfile: profile,
      deducted: 0,
    };
  }
  const updatedProfile = sanitizeProfilePayload({
    ...profile,
    totalRekebots: profile.totalRekebots - safeAmount,
  });
  saveLocalProfile(updatedProfile);
  if (updatedProfile.uid.startsWith('tg_')) {
    void saveCloudProfileWithQueue(updatedProfile);
  }
  return {
    success: true,
    updatedProfile,
    deducted: safeAmount,
  };
}

export function unlockRunnerOutfit(
  profile: PlayerProfile,
  runnerId: RunnerId,
  outfitId: RunnerOutfitId,
): {
  success: boolean;
  updatedProfile: PlayerProfile;
  cost: number;
  error?: string;
} {
  if (!profile.unlockedRunners.includes(runnerId)) {
    return {
      success: false,
      updatedProfile: profile,
      cost: 0,
      error: 'Character must be unlocked first',
    };
  }

  const outfit = getOutfitDefinition(runnerId, outfitId);
  if (outfit.id !== outfitId || outfitId === 'default' || isOutfitUnlocked(profile, runnerId, outfitId)) {
    return {
      success: false,
      updatedProfile: profile,
      cost: 0,
      error: 'Outfit is already unlocked',
    };
  }

  const cost = outfit.costRekebots;
  if (profile.totalRekebots < cost) {
    return {
      success: false,
      updatedProfile: profile,
      cost,
      error: 'Not enough Rekebots',
    };
  }

  const currentUnlocked = sanitizeUnlockedOutfits(profile.unlockedOutfits);
  const currentEquipped = sanitizeEquippedOutfits(profile.equippedOutfits, currentUnlocked);
  const nextUnlocked = {
    ...currentUnlocked,
    [runnerId]: [...currentUnlocked[runnerId], outfitId],
  };
  const nextEquipped = {
    ...currentEquipped,
    [runnerId]: outfitId,
  };

  const updatedProfile = sanitizeProfilePayload({
    ...profile,
    totalRekebots: profile.totalRekebots - cost,
    unlockedOutfits: nextUnlocked,
    equippedOutfits: nextEquipped,
  });

  saveLocalProfile(updatedProfile);
  if (updatedProfile.uid.startsWith('tg_')) {
    void saveCloudProfileWithQueue(updatedProfile);
  }

  return {
    success: true,
    updatedProfile,
    cost,
  };
}

export function equipRunnerOutfit(
  profile: PlayerProfile,
  runnerId: RunnerId,
  outfitId: RunnerOutfitId,
): {
  success: boolean;
  updatedProfile: PlayerProfile;
  error?: string;
} {
  if (!profile.unlockedRunners.includes(runnerId)) {
    return {
      success: false,
      updatedProfile: profile,
      error: 'Character must be unlocked first',
    };
  }

  if (!isOutfitUnlocked(profile, runnerId, outfitId)) {
    return {
      success: false,
      updatedProfile: profile,
      error: 'Outfit is locked',
    };
  }

  const currentUnlocked = sanitizeUnlockedOutfits(profile.unlockedOutfits);
  const currentEquipped = sanitizeEquippedOutfits(profile.equippedOutfits, currentUnlocked);
  const nextEquipped = {
    ...currentEquipped,
    [runnerId]: outfitId,
  };

  const updatedProfile = sanitizeProfilePayload({
    ...profile,
    unlockedOutfits: currentUnlocked,
    equippedOutfits: nextEquipped,
  });

  saveLocalProfile(updatedProfile);
  if (updatedProfile.uid.startsWith('tg_')) {
    void saveCloudProfileWithQueue(updatedProfile);
  }

  return {
    success: true,
    updatedProfile,
  };
}

export function recordRunStartActivity(): void {
  if (typeof window === 'undefined' || !getActiveAuthToken()) return;
  void fetchWithTimeout(
    '/api/activity/run-start',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    },
    3500,
  ).catch(() => {
    // Best-effort activity ping; never block gameplay start.
  });
}

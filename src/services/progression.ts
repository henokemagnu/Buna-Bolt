import {
  createEmptyMissionStats,
  evaluateMissions,
  getActiveMissionSet,
  getMissionsForSet,
  isValidMissionId,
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
  getUtcWeekStartMs,
  isTimestampInUtcWeek,
  LEADERBOARD_TOP_LIMIT,
} from './profileHelpers';

const LOCAL_PROFILE_KEY = 'buna_bolt_profile_v1';
const PENDING_PROFILE_SYNC_KEY = 'buna_bolt_pending_profile_v1';
const PENDING_RUNS_SYNC_KEY = 'buna_bolt_pending_runs_v1';
const LEADERBOARD_CACHE_KEY = 'buna_bolt_leaderboard_cache_v1';
const MAX_QUEUED_RUNS = 25;
const VALID_RUNNERS: RunnerId[] = ['abebe', 'selam', 'dawit'];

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
  return safeRun > safeBest;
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
    missionStats: {
      totalDistance: 0,
      totalSini: 0,
      totalRekebots: 0,
      totalPowerups: 0,
      totalSlides: 0,
      totalJumps: 0,
      bestRunScore: 0,
    },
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

  const completedMissionIds = Array.from(
    new Set(profile.completedMissionIds.filter((id) => isValidMissionId(id))),
  );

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
    missionStats: {
      totalDistance: Math.max(0, Math.floor(profile.missionStats.totalDistance)),
      totalSini: Math.max(0, Math.floor(profile.missionStats.totalSini)),
      totalRekebots: Math.max(0, Math.floor(profile.missionStats.totalRekebots)),
      totalPowerups: Math.max(0, Math.floor(profile.missionStats.totalPowerups)),
      totalSlides: Math.max(0, Math.floor(profile.missionStats.totalSlides)),
      totalJumps: Math.max(0, Math.floor(profile.missionStats.totalJumps)),
      bestRunScore: Math.max(0, Math.floor(profile.missionStats.bestRunScore)),
    },
    powerUpLevels,
    upgrades,
    freeSurpriseBoxes: Math.max(0, Math.floor(profile.freeSurpriseBoxes ?? 0)),
  };
}

export function loadLocalProfile(): PlayerProfile {
  try {
    const raw = localStorage.getItem(LOCAL_PROFILE_KEY);
    if (!raw) return createDefaultProfile();
    const parsed = JSON.parse(raw) as Partial<PlayerProfile>;
    const defaults = createDefaultProfile();
    return sanitizeProfilePayload({
      ...defaults,
      ...parsed,
      missionStats: {
        ...defaults.missionStats,
        ...(parsed.missionStats || {}),
      },
      upgrades: {
        ...DEFAULT_PLAYER_UPGRADES,
        ...(parsed.upgrades || {}),
      },
    });
  } catch {
    return createDefaultProfile();
  }
}

export function saveLocalProfile(profile: PlayerProfile): PlayerProfile {
  const clean = sanitizeProfilePayload(profile);
  try {
    localStorage.setItem(LOCAL_PROFILE_KEY, JSON.stringify(clean));
  } catch {
    // Ignore storage quota errors
  }
  return clean;
}

export function getPendingProfileSync(): PlayerProfile | null {
  const raw = safeReadJson<PlayerProfile>(PENDING_PROFILE_SYNC_KEY);
  if (!raw || !raw.uid || !raw.uid.startsWith('tg_')) return null;
  return sanitizeProfilePayload(raw);
}

export function queuePendingProfileSync(profile: PlayerProfile): void {
  const clean = sanitizeProfilePayload(profile);
  if (!clean.uid.startsWith('tg_')) return;
  safeWriteJson(PENDING_PROFILE_SYNC_KEY, clean);
}

export function getQueuedPendingRuns(): PendingLeaderboardRun[] {
  const raw = safeReadJson<PendingLeaderboardRun[]>(PENDING_RUNS_SYNC_KEY);
  return Array.isArray(raw) ? raw : [];
}

export function queuePendingRunSubmission(item: PendingLeaderboardRun): void {
  if (!item.uid.startsWith('tg_')) return;
  const current = getQueuedPendingRuns();
  if (item.runId && current.some((entry) => entry.uid === item.uid && entry.runId === item.runId)) {
    return;
  }
  current.push(item);
  const trimmed = current.length > MAX_QUEUED_RUNS ? current.slice(-MAX_QUEUED_RUNS) : current;
  safeWriteJson(PENDING_RUNS_SYNC_KEY, trimmed);
}

interface CachedLeaderboardPayload {
  weekStartMs: number;
  entries: LeaderboardEntry[];
}

export function loadCachedLeaderboard(nowMs: number = Date.now()): LeaderboardEntry[] {
  const currentWeekStart = getUtcWeekStartMs(nowMs);
  const raw = safeReadJson<CachedLeaderboardPayload | LeaderboardEntry[]>(LEADERBOARD_CACHE_KEY);
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return raw
      .filter(
        (entry) =>
          entry.updatedAtMs !== undefined &&
          isTimestampInUtcWeek(entry.updatedAtMs, currentWeekStart),
      )
      .slice(0, LEADERBOARD_TOP_LIMIT);
  }
  if (raw.weekStartMs !== currentWeekStart || !Array.isArray(raw.entries)) {
    return [];
  }
  return raw.entries
    .filter(
      (entry) =>
        entry.updatedAtMs === undefined ||
        isTimestampInUtcWeek(entry.updatedAtMs, currentWeekStart),
    )
    .slice(0, LEADERBOARD_TOP_LIMIT);
}

export function saveCachedLeaderboard(
  entries: LeaderboardEntry[],
  nowMs: number = Date.now(),
): void {
  if (!Array.isArray(entries)) return;
  const payload: CachedLeaderboardPayload = {
    weekStartMs: getUtcWeekStartMs(nowMs),
    entries: entries.slice(0, LEADERBOARD_TOP_LIMIT),
  };
  safeWriteJson(LEADERBOARD_CACHE_KEY, payload);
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

  const resp = await fetchWithTimeout('/api/profile', { credentials: 'include' }, 4500);
  if (!resp.ok) {
    throw new Error('Unable to load Telegram cloud profile');
  }
  const { profile: serverProfile } = (await resp.json()) as { profile: PlayerProfile };
  const serverHasProgress =
    serverProfile.runsCompleted > 0 ||
    serverProfile.totalSini > 0 ||
    serverProfile.bestScore > 0 ||
    hasAlternateOutfitsUnlocked(serverProfile) ||
    (serverProfile.upgrades?.multiplierSiniTier ?? 0) > 0 ||
    (serverProfile.upgrades?.surpriseBoxCadenceTier ?? 0) > 0 ||
    (serverProfile.upgrades?.powerUpAbundanceTier ?? 0) > 0 ||
    (serverProfile.freeSurpriseBoxes ?? 0) > 0;
  const localHasProgress =
    localFallback.runsCompleted > 0 ||
    localFallback.totalSini > 0 ||
    localFallback.bestScore > 0 ||
    hasAlternateOutfitsUnlocked(localFallback) ||
    (localFallback.upgrades?.multiplierSiniTier ?? 0) > 0 ||
    (localFallback.upgrades?.surpriseBoxCadenceTier ?? 0) > 0 ||
    (localFallback.upgrades?.powerUpAbundanceTier ?? 0) > 0 ||
    (localFallback.freeSurpriseBoxes ?? 0) > 0;

  const pendingProfile = getPendingProfileSync();
  const hasUnsyncedLocalLead =
    (pendingProfile && pendingProfile.uid === uid) ||
    localFallback.runsCompleted > serverProfile.runsCompleted ||
    localFallback.bestScore > serverProfile.bestScore ||
    localFallback.bestDistance > serverProfile.bestDistance;

  if ((!serverHasProgress && localHasProgress) || hasUnsyncedLocalLead) {
    const mergedSource =
      pendingProfile && pendingProfile.uid === uid && pendingProfile.runsCompleted >= localFallback.runsCompleted
        ? pendingProfile
        : localFallback;
    const merged = sanitizeProfilePayload({
      ...mergedSource,
      uid,
      displayName: sanitizeDisplayName(displayName, 40),
    });
    await saveCloudProfileWithQueue(merged);
    return merged;
  }

  return sanitizeProfilePayload({
    ...serverProfile,
    uid,
    displayName: sanitizeDisplayName(displayName || serverProfile.displayName, 40),
  });
}

export async function saveCloudProfile(profile: PlayerProfile): Promise<void> {
  const clean = sanitizeProfilePayload(profile);
  if (!clean.uid.startsWith('tg_')) {
    return;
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
  const data = (await resp.json().catch(() => null)) as { entries?: LeaderboardEntry[] } | null;
  if (data && Array.isArray(data.entries)) {
    saveCachedLeaderboard(data.entries.slice(0, LEADERBOARD_TOP_LIMIT));
  }
}

export async function saveCloudProfileWithQueue(
  profile: PlayerProfile,
): Promise<'synced' | 'queued' | 'local'> {
  const clean = sanitizeProfilePayload(profile);
  if (!clean.uid.startsWith('tg_')) {
    return 'local';
  }
  if (isBrowserOffline()) {
    queuePendingProfileSync(clean);
    return 'queued';
  }
  try {
    await saveCloudProfile(clean);
    const pending = getPendingProfileSync();
    if (pending && pending.uid === clean.uid && pending.runsCompleted <= clean.runsCompleted) {
      safeRemoveKey(PENDING_PROFILE_SYNC_KEY);
    }
    return 'synced';
  } catch {
    queuePendingProfileSync(clean);
    return 'queued';
  }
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

    authoritativeProfile = sanitizeProfilePayload({
      ...createDefaultProfile(resolvedUid, resolvedName),
      ...(payload.profile as Partial<PlayerProfile>),
      uid: resolvedUid,
      displayName: sanitizeDisplayName(
        (payload.profile as Partial<PlayerProfile>).displayName || resolvedName,
        40,
      ),
    });
  }

  // Only clear cached progress after server confirmation (preserves auth session & preferences).
  saveLocalProfile(authoritativeProfile);
  safeRemoveKey(PENDING_PROFILE_SYNC_KEY);
  safeRemoveKey(PENDING_RUNS_SYNC_KEY);
  safeRemoveKey(LEADERBOARD_CACHE_KEY);

  return authoritativeProfile;
}

export function clearAllLocalProgressAndCaches(): PlayerProfile {
  const fresh = createDefaultProfile('local_runner', 'Addis Runner');
  safeRemoveKey(LOCAL_PROFILE_KEY);
  saveLocalProfile(fresh);
  safeRemoveKey(PENDING_PROFILE_SYNC_KEY);
  safeRemoveKey(PENDING_RUNS_SYNC_KEY);
  safeRemoveKey(LEADERBOARD_CACHE_KEY);
  return fresh;
}

export async function fetchGlobalLeaderboard(): Promise<LeaderboardEntry[]> {
  const resp = await fetchWithTimeout('/api/leaderboard', { credentials: 'include' }, 4500);
  if (!resp.ok) {
    throw new Error('Unable to load global leaderboard.');
  }
  const data = (await resp.json()) as { entries?: LeaderboardEntry[] };
  const entries = (Array.isArray(data.entries) ? data.entries : []).slice(0, LEADERBOARD_TOP_LIMIT);
  saveCachedLeaderboard(entries);
  return entries;
}

export async function syncBestScoreToLeaderboard(
  uid?: string,
): Promise<{ synced: boolean; entries?: LeaderboardEntry[] }> {
  if (!uid || !uid.startsWith('tg_') || isBrowserOffline()) {
    return { synced: false };
  }
  const resp = await fetchWithTimeout(
    '/api/leaderboard/sync-best',
    {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'BunaBolt',
      },
      body: JSON.stringify({}),
    },
    4500,
  );
  if (!resp.ok) {
    throw new Error('Unable to sync best score to leaderboard.');
  }
  const data = (await resp.json()) as {
    synced?: boolean;
    entries?: LeaderboardEntry[];
  };
  const entries = Array.isArray(data.entries)
    ? data.entries.slice(0, LEADERBOARD_TOP_LIMIT)
    : undefined;
  if (entries) {
    saveCachedLeaderboard(entries);
  }
  return { synced: Boolean(data.synced), entries };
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
): Promise<{ submitted: boolean; isNewBest: boolean; duplicate?: boolean; entries?: LeaderboardEntry[] }> {
  const resp = await fetchWithTimeout(
    '/api/leaderboard',
    {
      method: 'POST',
      credentials: 'include',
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
    throw new Error(`Failed to post run to Telegram leaderboard (HTTP ${resp.status})`);
  }
  const data = (await resp.json()) as {
    submitted: boolean;
    isNewBest: boolean;
    duplicate?: boolean;
    entries?: LeaderboardEntry[];
  };
  if (Array.isArray(data.entries)) {
    saveCachedLeaderboard(data.entries.slice(0, LEADERBOARD_TOP_LIMIT));
  }
  return data;
}

export async function submitLeaderboardRun(
  uid: string,
  runnerName: string,
  characterId: RunnerId,
  runStats: RunStats,
  runId?: string,
): Promise<{ submitted: boolean; isNewBest: boolean; duplicate?: boolean; entries?: LeaderboardEntry[] }> {
  const payload = buildPendingRunPayload(uid, runnerName, characterId, runStats, runId);
  if (!uid.startsWith('tg_')) {
    return { submitted: false, isNewBest: false };
  }
  return postLeaderboardPayload(payload);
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
  try {
    const res = await postLeaderboardPayload(payload);
    if (runId) {
      rememberSubmittedRunId(`${uid}:${runId}`);
    }
    return { ...res, queued: false };
  } catch {
    queuePendingRunSubmission(payload);
    return { submitted: false, isNewBest: false, queued: true };
  }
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
  };
}> {
  const [profileRes, scoreRes] = await Promise.all([
    saveCloudProfileWithQueue(params.updatedProfile),
    submitLeaderboardRunWithQueue(
      params.uid,
      params.runnerName,
      params.characterId,
      params.runStats,
      params.runId,
    ),
  ]);
  return { profileRes, scoreRes };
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

    const pendingProfile = getPendingProfileSync();
    if (pendingProfile && (!currentUid || pendingProfile.uid === currentUid)) {
      try {
        await saveCloudProfile(pendingProfile);
        safeRemoveKey(PENDING_PROFILE_SYNC_KEY);
        syncedProfile = true;
      } catch {
        // Keep pending profile queued for the next online retry
      }
    }

    const pendingRuns = getQueuedPendingRuns();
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
        safeRemoveKey(PENDING_RUNS_SYNC_KEY);
      } else {
        safeWriteJson(PENDING_RUNS_SYNC_KEY, remaining);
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
} {
  const activeMissions =
    lockedSetNumber !== undefined
      ? getMissionsForSet(lockedSetNumber)
      : getActiveMissionSet(profile.completedMissionIds).missions;
  const activeKeys = new Set(activeMissions.map((m) => m.statKey));
  const nextStats = {
    totalDistance:
      profile.missionStats.totalDistance +
      (activeKeys.has('totalDistance') ? Math.floor(run.distance) : 0),
    totalSini:
      profile.missionStats.totalSini +
      (activeKeys.has('totalSini') ? Math.floor(run.coinsCollected) : 0),
    totalRekebots:
      profile.missionStats.totalRekebots +
      (activeKeys.has('totalRekebots') ? Math.floor(run.rekebotsCollected) : 0),
    totalPowerups:
      profile.missionStats.totalPowerups +
      (activeKeys.has('totalPowerups') ? Math.floor(run.powerupsCollected) : 0),
    totalSlides:
      profile.missionStats.totalSlides +
      (activeKeys.has('totalSlides') ? Math.floor(run.slidesCount) : 0),
    totalJumps:
      profile.missionStats.totalJumps +
      (activeKeys.has('totalJumps') ? Math.floor(run.jumpsCount) : 0),
    bestRunScore: activeKeys.has('bestRunScore')
      ? Math.max(profile.missionStats.bestRunScore, Math.floor(run.score))
      : profile.missionStats.bestRunScore,
  };

  const evalRes = evaluateMissions(nextStats, profile.completedMissionIds, lockedSetNumber);
  const finalMissionStats = evalRes.resetMissionStatsForNextSet
    ? createEmptyMissionStats()
    : nextStats;

  const earnedFreeBoxes = Math.max(0, Math.floor(run.surpriseBoxesCollected ?? 0));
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
    freeSurpriseBoxes: Math.max(0, Math.floor(profile.freeSurpriseBoxes ?? 0)) + earnedFreeBoxes,
  });

  return {
    updatedProfile,
    newlyCompletedMissions: evalRes.newlyCompleted,
    setCompleted: evalRes.setCompleted,
    bonusRekebots: evalRes.bonusRekebots,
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



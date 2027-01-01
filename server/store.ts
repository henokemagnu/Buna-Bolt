import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  createEmptyMissionStats,
  mergeMissionStats,
  sanitizeMissionIds,
  sanitizeMissionStats,
} from '../src/game/missions.ts';
import {
  calculateFinalScore,
  clampUpgradeTier,
  DEFAULT_PLAYER_UPGRADES,
} from '../src/game/rules.ts';
import {
  createDefaultEquippedOutfits,
  createDefaultUnlockedOutfits,
  sanitizeEquippedOutfits,
  sanitizeUnlockedOutfits,
} from '../src/game/outfits.ts';
import type { LeaderboardEntry, PlayerProfile, RunnerId } from '../src/game/types.ts';
import {
  getNameChangeCooldownStatus,
  LEADERBOARD_TOP_LIMIT,
  normalizeAuthUsername,
  normalizeAuthUsernameKey,
  resolveInGameAvatar,
  sanitizeAvatarUpdatedAt,
  sanitizeLastNameChangedAt,
  validateOnboardingAge,
  validateOnboardingCountry,
  validateOnboardingGender,
  validateStrictAuthUsername,
  type CeremonyAvatarId,
  type OnboardingGender,
  type ProfileImageMode,
} from '../src/services/profileHelpers.ts';
import {
  normalizePhoneToE164,
  PHONE_AUTH_ERRORS,
  sanitizeE164Phone,
} from '../src/services/phoneFormat.ts';

const VALID_RUNNERS: RunnerId[] = ['abebe', 'selam', 'dawit'];
const DEFAULT_STORE_PATH = path.resolve('.data/buna-bolt-store.json');

export function resolveStorePath(): string {
  const override = process.env['BUNA_BOLT_STORE_PATH']?.trim();
  return override ? path.resolve(override) : DEFAULT_STORE_PATH;
}

const SYNTHETIC_FIXTURE_USER_ID_RE = /^(?:tg_sync_|tg_unit_test_|tg_pb_dedupe_|tg_test_)/i;
const SYNTHETIC_FIXTURE_NAMES = new Set(['multidevice runner', 'reset tester', 'unit runner', 'pb runner']);

export function isSyntheticTestFixtureEntry(entry: {
  userId?: unknown;
  runnerName?: unknown;
}): boolean {
  const uid = typeof entry.userId === 'string' ? entry.userId.trim() : '';
  const name = typeof entry.runnerName === 'string' ? entry.runnerName.trim().toLowerCase() : '';
  if (uid && SYNTHETIC_FIXTURE_USER_ID_RE.test(uid)) {
    return true;
  }
  if (name && SYNTHETIC_FIXTURE_NAMES.has(name)) {
    return true;
  }
  return false;
}

export function allowTestFixturesInLeaderboard(): boolean {
  return (
    process.env['NODE_ENV'] !== 'production' &&
    process.env['BUNA_BOLT_ALLOW_TEST_FIXTURES'] === 'true'
  );
}

export interface BunaBoltUserRecord {
  uid: string;
  telegramId: string;
  displayName: string;
  name?: string;
  username: string | null;
  passwordHash?: string;
  profileImageMode?: ProfileImageMode;
  avatarId?: CeremonyAvatarId | null;
  customAvatarUrl?: string | null;
  avatarUpdatedAt?: number;
  photoUrl: string | null;
  phoneNumber?: string;
  age?: number;
  gender?: OnboardingGender;
  country?: string;
  language?: string;
  lastNameChangedAt?: string;
  authMethod?: 'telegram';
  permanent?: true;
  createdAt: string;
  lastPlayedAt?: string;
  lastPlayedAtMs?: number;
  hasCompletedRun?: boolean;
  runsCount?: number;
  bestScore?: number;
  leaderboardEligible?: boolean;
  lastCommittedRunId?: string;
  lastRunAtMs?: number;
  lastInactivityReminderSentAt?: string;
  lastInactivityReminderSentAtMs?: number;
  lastReminderBlockedAt?: string;
}

export type PublicServerUserRecord = Omit<BunaBoltUserRecord, 'passwordHash'> & {
  hasPassword?: boolean;
};

export function toPublicServerUserRecord(record: BunaBoltUserRecord): PublicServerUserRecord {
  const { passwordHash, ...rest } = record;
  const resolvedAvatar = resolveInGameAvatar({
    profileImageMode: rest.profileImageMode,
    avatarId: rest.avatarId,
    customAvatarUrl: rest.customAvatarUrl,
    photoUrl: rest.photoUrl,
  });
  const avatarUpdatedAt = sanitizeAvatarUpdatedAt(rest.avatarUpdatedAt);
  const runsCount = Math.max(0, toInt(rest.runsCount, 0));
  const bestScore = Math.max(0, toInt(rest.bestScore, 0));
  const hasCompletedRun = rest.hasCompletedRun === true && runsCount >= 1;
  const leaderboardEligible = rest.leaderboardEligible === true && hasCompletedRun && bestScore > 0;
  return {
    ...rest,
    hasCompletedRun,
    runsCount,
    bestScore,
    leaderboardEligible,
    profileImageMode: resolvedAvatar.profileImageMode,
    avatarId: resolvedAvatar.avatarId,
    customAvatarUrl: resolvedAvatar.customAvatarUrl,
    ...(avatarUpdatedAt ? { avatarUpdatedAt } : {}),
    photoUrl: resolvedAvatar.displayUrl,
    hasPassword: Boolean(passwordHash),
  };
}

export class UsernameRequiredError extends Error {
  readonly code = 'USERNAME_REQUIRED';
  constructor(message = 'Please enter a username.') {
    super(message);
    this.name = 'UsernameRequiredError';
  }
}

export class UsernameInvalidError extends Error {
  readonly code = 'USERNAME_INVALID';
  constructor(message: string) {
    super(message);
    this.name = 'UsernameInvalidError';
  }
}

export class UsernameConflictError extends Error {
  readonly code = 'USERNAME_TAKEN';
  constructor(message = 'This username is already taken. Please choose another one.') {
    super(message);
    this.name = 'UsernameConflictError';
  }
}

export class PhoneRequiredError extends Error {
  readonly code = 'PHONE_REQUIRED';
  constructor(message: string = PHONE_AUTH_ERRORS.REQUIRED) {
    super(message);
    this.name = 'PhoneRequiredError';
  }
}

export class PhoneInvalidError extends Error {
  readonly code = 'PHONE_INVALID';
  constructor(message = 'Please enter a valid international phone number.') {
    super(message);
    this.name = 'PhoneInvalidError';
  }
}

export class PhoneConflictError extends Error {
  readonly code = 'PHONE_TAKEN';
  constructor(message: string = PHONE_AUTH_ERRORS.DUPLICATE_ACCOUNT) {
    super(message);
    this.name = 'PhoneConflictError';
  }
}

export class NameChangeCooldownError extends Error {
  nextAvailableAtIso: string | null;
  remainingDays: number;

  constructor(message: string, nextAvailableAtIso: string | null, remainingDays: number) {
    super(message);
    this.name = 'NameChangeCooldownError';
    this.nextAvailableAtIso = nextAvailableAtIso;
    this.remainingDays = remainingDays;
  }
}

export class CredentialImmutableError extends Error {
  readonly code = 'CREDENTIALS_LOCKED';
  readonly field: 'username' | 'phoneNumber' | 'password';
  constructor(field: 'username' | 'phoneNumber' | 'password', message?: string) {
    super(
      message ??
        'Your registered username, phone number, and password are permanently locked after Sign-Up. Contact t.me/spursfanforever (Heni Martin) for assistance.',
    );
    this.name = 'CredentialImmutableError';
    this.field = field;
  }
}

const SCRYPT_KEYLEN = 64;

export async function hashPasswordScrypt(password: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString('hex');
  const derivedKey = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(password, salt, SCRYPT_KEYLEN, { N: 16384, r: 8, p: 1 }, (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });
  return `${salt}:${derivedKey.toString('hex')}`;
}

export async function verifyPasswordScrypt(password: string, storedHash: string): Promise<boolean> {
  if (typeof password !== 'string' || !password || typeof storedHash !== 'string' || !storedHash) {
    return false;
  }
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex || !/^[0-9a-f]+$/i.test(keyHex)) return false;

  try {
    const expectedBuf = Buffer.from(keyHex, 'hex');
    const derivedKey = await new Promise<Buffer>((resolve, reject) => {
      crypto.scrypt(password, salt, expectedBuf.length, { N: 16384, r: 8, p: 1 }, (err, key) => {
        if (err) reject(err);
        else resolve(key);
      });
    });
    return expectedBuf.length === derivedKey.length && crypto.timingSafeEqual(expectedBuf, derivedKey);
  } catch {
    return false;
  }
}

export interface PhoneToChatRecord {
  phoneE164: string;
  chatId: string;
  telegramId: string;
  startedAt: string;
  verifiedAt?: string;
}

export interface BotChatRecord {
  chatId: string;
  telegramId: string;
  startedAt: string;
}

export type PhoneVerificationSource = 'contact_share' | 'dm_text' | 'miniapp_continue';

export interface TelegramPhoneVerificationRecord {
  telegramUserId: string;
  chatId: string;
  username?: string;
  phoneE164: string | null;
  source: PhoneVerificationSource;
  isVerifiedSelfShare: boolean;
  verifiedAt: string | null;
  pendingFlow: 'signin' | 'signup' | null;
  pendingPhoneE164: string | null;
  mismatchWarning?: string | null;
  mismatchSharedLast4?: string | null;
  mismatchEnteredE164?: string | null;
  updatedAt: string;
}

export interface PersistedSessionUser {
  uid: string;
  telegramId: string;
  displayName: string;
  username: string | null;
  profileImageMode?: ProfileImageMode;
  avatarId?: string | null;
  customAvatarUrl?: string | null;
  avatarUpdatedAt?: number;
  photoUrl: string | null;
  phoneNumber?: string;
  country?: string;
  language?: string;
}

export interface PersistedSessionRecord {
  user: PersistedSessionUser;
  expiresAt: number;
  createdAt: string;
}

export interface PersistedAvatarState {
  uid: string;
  telegramId: string;
  profileImageMode: ProfileImageMode;
  avatarId: CeremonyAvatarId | null;
  customAvatarUrl: string | null;
  avatarUpdatedAt?: number;
  photoUrl: string | null;
}

interface StoreData {
  users?: Record<string, BunaBoltUserRecord>;
  avatarOverrides?: Record<string, PersistedAvatarState>;
  profiles: Record<string, PlayerProfile>;
  leaderboard: Record<string, LeaderboardEntry & { updatedAtMs: number; lastRunId?: string }>;
  phoneToChat?: Record<string, PhoneToChatRecord>;
  botChats?: Record<string, BotChatRecord>;
  telegramPhoneVerifications?: Record<string, TelegramPhoneVerificationRecord>;
  processedWebhookUpdates?: number[];
  sessions?: Record<string, PersistedSessionRecord>;
  revokedSessionHashes?: string[];
}

const globalStore = globalThis as typeof globalThis & {
  __bunaBoltStore?: StoreData;
  __bunaBoltStoreLoaded?: boolean;
  __bunaBoltStorePath?: string;
};

function sanitizeDisplayName(raw: unknown, maxLen: number): string {
  const cleaned = typeof raw === 'string' ? raw.trim().replace(/\s+/g, ' ') : '';
  return (cleaned.length > 0 ? cleaned : 'Addis Runner').slice(0, maxLen);
}

function toInt(val: unknown, fallback = 0): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(0, Math.floor(num));
}

export function createServerDefaultProfile(uid: string, displayName: string): PlayerProfile {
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
    powerUpLevels: {
      buna_magnet: 0,
      jebena_boost: 0,
      teff_shield: 0,
    },
    upgrades: { ...DEFAULT_PLAYER_UPGRADES },
    freeSurpriseBoxes: 0,
    missionStats: createEmptyMissionStats(),
    revision: 0,
  };
}

export function sanitizeServerProfile(
  uid: string,
  displayNameFallback: string,
  input: Partial<PlayerProfile> | null | undefined,
): PlayerProfile {
  const base = createServerDefaultProfile(uid, displayNameFallback);
  if (!input || typeof input !== 'object') return base;

  const runnersRaw = Array.isArray(input.unlockedRunners) ? input.unlockedRunners : ['abebe'];
  const unlockedRunners = Array.from(
    new Set(runnersRaw.filter((r): r is RunnerId => VALID_RUNNERS.includes(r as RunnerId))),
  );
  if (!unlockedRunners.includes('abebe')) unlockedRunners.unshift('abebe');

  const selectedRunner = unlockedRunners.includes(input.selectedRunner as RunnerId)
    ? (input.selectedRunner as RunnerId)
    : 'abebe';

  const missionsRaw = Array.isArray(input.completedMissionIds) ? input.completedMissionIds : [];
  const completedMissionIds = sanitizeMissionIds(missionsRaw).slice(0, 5000);

  const unlockedOutfits = sanitizeUnlockedOutfits(input.unlockedOutfits);
  const equippedOutfits = sanitizeEquippedOutfits(input.equippedOutfits, unlockedOutfits);
  const cleanLanguage =
    typeof input.language === 'string' && /^[a-z]{2,8}$/i.test(input.language.trim())
      ? input.language.trim().toLowerCase()
      : undefined;

  return {
    uid,
    displayName: sanitizeDisplayName(input.displayName ?? displayNameFallback, 40),
    totalSini: toInt(input.totalSini, 0),
    totalRekebots: toInt(input.totalRekebots, 0),
    bestScore: toInt(input.bestScore, 0),
    bestDistance: toInt(input.bestDistance, 0),
    runsCompleted: toInt(input.runsCompleted, 0),
    selectedRunner,
    unlockedRunners: unlockedRunners.slice(0, 10),
    unlockedOutfits,
    equippedOutfits,
    completedMissionIds,
    powerUpLevels: {
      buna_magnet: Math.max(0, Math.min(5, toInt(input.powerUpLevels?.buna_magnet, 0))),
      jebena_boost: Math.max(0, Math.min(5, toInt(input.powerUpLevels?.jebena_boost, 0))),
      teff_shield: Math.max(0, Math.min(5, toInt(input.powerUpLevels?.teff_shield, 0))),
    },
    upgrades: {
      multiplierSiniTier: clampUpgradeTier(input.upgrades?.multiplierSiniTier),
      surpriseBoxCadenceTier: clampUpgradeTier(input.upgrades?.surpriseBoxCadenceTier),
      powerUpAbundanceTier: clampUpgradeTier(input.upgrades?.powerUpAbundanceTier),
    },
    freeSurpriseBoxes: toInt(input.freeSurpriseBoxes, 0),
    missionStats: sanitizeMissionStats(input.missionStats),
    ...(cleanLanguage ? { language: cleanLanguage } : {}),
    revision: toInt(input.revision, 0),
    updatedAtMs:
      typeof input.updatedAtMs === 'number' && Number.isFinite(input.updatedAtMs)
        ? Math.max(0, Math.floor(input.updatedAtMs))
        : undefined,
    resetAtMs:
      typeof input.resetAtMs === 'number' && Number.isFinite(input.resetAtMs)
        ? Math.max(0, Math.floor(input.resetAtMs))
        : undefined,
  };
}

function getStore(): StoreData {
  const storePath = resolveStorePath();
  if (!globalStore.__bunaBoltStoreLoaded || globalStore.__bunaBoltStorePath !== storePath) {
    globalStore.__bunaBoltStoreLoaded = true;
    globalStore.__bunaBoltStorePath = storePath;
    try {
      if (fs.existsSync(storePath)) {
        const raw = fs.readFileSync(storePath, 'utf8');
        const parsed = JSON.parse(raw) as Partial<StoreData>;
        globalStore.__bunaBoltStore = {
          users: parsed.users && typeof parsed.users === 'object' ? parsed.users : {},
          avatarOverrides:
            parsed.avatarOverrides && typeof parsed.avatarOverrides === 'object'
              ? parsed.avatarOverrides
              : {},
          profiles: parsed.profiles && typeof parsed.profiles === 'object' ? parsed.profiles : {},
          leaderboard: parsed.leaderboard && typeof parsed.leaderboard === 'object' ? parsed.leaderboard : {},
          phoneToChat:
            parsed.phoneToChat && typeof parsed.phoneToChat === 'object'
              ? parsed.phoneToChat
              : {},
          botChats:
            parsed.botChats && typeof parsed.botChats === 'object' ? parsed.botChats : {},
          telegramPhoneVerifications:
            parsed.telegramPhoneVerifications && typeof parsed.telegramPhoneVerifications === 'object'
              ? parsed.telegramPhoneVerifications
              : {},
          processedWebhookUpdates: Array.isArray(parsed.processedWebhookUpdates)
            ? parsed.processedWebhookUpdates.filter((id): id is number => typeof id === 'number' && Number.isFinite(id)).slice(-500)
            : [],
          sessions:
            parsed.sessions && typeof parsed.sessions === 'object' && !Array.isArray(parsed.sessions)
              ? parsed.sessions
              : {},
          revokedSessionHashes: Array.isArray(parsed.revokedSessionHashes)
            ? parsed.revokedSessionHashes.filter((h): h is string => typeof h === 'string' && h.length > 0).slice(-5000)
            : [],
        };
      } else {
        globalStore.__bunaBoltStore = {
          users: {},
          avatarOverrides: {},
          profiles: {},
          leaderboard: {},
          phoneToChat: {},
          botChats: {},
          telegramPhoneVerifications: {},
          processedWebhookUpdates: [],
          sessions: {},
          revokedSessionHashes: [],
        };
      }
    } catch {
      globalStore.__bunaBoltStore = {
        users: {},
        avatarOverrides: {},
        profiles: {},
        leaderboard: {},
        phoneToChat: {},
        botChats: {},
        telegramPhoneVerifications: {},
        processedWebhookUpdates: [],
        sessions: {},
        revokedSessionHashes: [],
      };
    }
  }
  const store = (globalStore.__bunaBoltStore ??= {
    users: {},
    avatarOverrides: {},
    profiles: {},
    leaderboard: {},
    phoneToChat: {},
    botChats: {},
    telegramPhoneVerifications: {},
    processedWebhookUpdates: [],
    sessions: {},
    revokedSessionHashes: [],
  });
  store.users ??= {};
  store.avatarOverrides ??= {};
  store.phoneToChat ??= {};
  store.botChats ??= {};
  store.telegramPhoneVerifications ??= {};
  store.processedWebhookUpdates ??= [];
  store.sessions ??= {};
  store.revokedSessionHashes ??= [];
  return store;
}

const MAX_PERSISTED_SESSIONS = 5000;

function hashSessionToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken, 'utf8').digest('hex');
}

export function savePersistedSession(
  rawToken: string,
  user: PersistedSessionUser,
  ttlMs = 7 * 24 * 60 * 60 * 1000,
): void {
  if (typeof rawToken !== 'string' || !rawToken.trim()) return;
  const now = Date.now();
  const store = getStore();
  const sessions = (store.sessions ??= {});
  for (const [key, entry] of Object.entries(sessions)) {
    if (!entry || typeof entry.expiresAt !== 'number' || entry.expiresAt <= now) {
      delete sessions[key];
    }
  }
  const keys = Object.keys(sessions);
  if (keys.length >= MAX_PERSISTED_SESSIONS) {
    keys.sort((a, b) => (sessions[a]?.expiresAt ?? 0) - (sessions[b]?.expiresAt ?? 0));
    const excess = keys.length - MAX_PERSISTED_SESSIONS + 1;
    for (let i = 0; i < excess; i += 1) {
      const k = keys[i];
      if (k) delete sessions[k];
    }
  }
  const tokenHash = hashSessionToken(rawToken.trim());
  sessions[tokenHash] = {
    user: { ...user },
    expiresAt: now + ttlMs,
    createdAt: new Date(now).toISOString(),
  };
  persistStore();
}

export function getPersistedSession(rawToken: string | undefined): PersistedSessionUser | null {
  if (typeof rawToken !== 'string' || !rawToken.trim()) return null;
  const store = getStore();
  const sessions = store.sessions;
  if (!sessions) return null;
  const tokenHash = hashSessionToken(rawToken.trim());
  const entry = sessions[tokenHash];
  if (!entry || !entry.user) return null;
  if (typeof entry.expiresAt !== 'number' || entry.expiresAt <= Date.now()) {
    delete sessions[tokenHash];
    persistStore();
    return null;
  }
  return { ...entry.user };
}

export function isPersistedSessionRevoked(rawToken: string | undefined): boolean {
  if (typeof rawToken !== 'string' || !rawToken.trim()) return false;
  const store = getStore();
  const revoked = store.revokedSessionHashes;
  if (!revoked || revoked.length === 0) return false;
  const tokenHash = hashSessionToken(rawToken.trim());
  return revoked.includes(tokenHash);
}

function recordRevokedSessionTokenHash(tokenHash: string): void {
  const store = getStore();
  const revoked = (store.revokedSessionHashes ??= []);
  if (!revoked.includes(tokenHash)) {
    revoked.push(tokenHash);
    if (revoked.length > 5000) {
      revoked.splice(0, revoked.length - 5000);
    }
  }
}

export function deletePersistedSession(rawToken: string | undefined): void {
  if (typeof rawToken !== 'string' || !rawToken.trim()) return;
  const store = getStore();
  const sessions = store.sessions;
  const tokenHash = hashSessionToken(rawToken.trim());
  if (sessions && Object.prototype.hasOwnProperty.call(sessions, tokenHash)) {
    delete sessions[tokenHash];
  }
  recordRevokedSessionTokenHash(tokenHash);
  persistStore();
}

export function deletePersistedSessionsForUser(telegramId: string, uid?: string): void {
  const cleanTgId = String(telegramId ?? '').trim();
  const cleanUid = String(uid ?? '').trim();
  const store = getStore();
  const sessions = store.sessions;
  if (!sessions) return;
  let mutated = false;
  for (const [tokenHash, entry] of Object.entries(sessions)) {
    if (
      (cleanTgId && entry?.user?.telegramId === cleanTgId) ||
      (cleanUid && entry?.user?.uid === cleanUid)
    ) {
      delete sessions[tokenHash];
      recordRevokedSessionTokenHash(tokenHash);
      mutated = true;
    }
  }
  if (mutated) {
    persistStore();
  }
}

function persistStore(throwOnError = false): void {
  const store = getStore();
  const storePath = resolveStorePath();
  const tmp = `${storePath}.tmp`;
  try {
    fs.mkdirSync(path.dirname(storePath), { recursive: true });
    fs.writeFileSync(tmp, JSON.stringify(store), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmp, storePath);
  } catch (err) {
    try {
      if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
    } catch {
      // Ignore cleanup failure
    }
    if (throwOnError) {
      throw err;
    }
    // Non-fatal in read-only or ephemeral test environments
  }
}

export function findServerUserByTelegramId(telegramId: string): BunaBoltUserRecord | null {
  const cleanId = String(telegramId).trim();
  if (!cleanId) return null;
  const store = getStore();
  const existing = store.users?.[cleanId];
  return existing ? { ...existing } : null;
}

export function findServerUserByPhoneNumber(phoneNumber: string): BunaBoltUserRecord | null {
  const normalized = normalizePhoneToE164(phoneNumber) ?? sanitizeE164Phone(phoneNumber);
  if (!normalized) return null;
  const store = getStore();
  const users = store.users ?? {};
  for (const record of Object.values(users)) {
    if (record?.phoneNumber && sanitizeE164Phone(record.phoneNumber) === normalized) {
      return { ...record };
    }
  }
  return null;
}

export function findServerUserByUsername(username: string): BunaBoltUserRecord | null {
  const key = normalizeAuthUsernameKey(username);
  if (!key) return null;
  const store = getStore();
  const users = store.users ?? {};
  for (const record of Object.values(users)) {
    if (record?.username && normalizeAuthUsernameKey(record.username) === key) {
      return { ...record };
    }
  }
  return null;
}

export function recordBotChatStart(input: {
  chatId: string | number;
  telegramId: string | number;
  startedAt?: string;
}): BotChatRecord | null {
  const chatId = String(input.chatId ?? '').trim();
  const telegramId = String(input.telegramId ?? '').trim();
  if (!/^-?\d{1,30}$/.test(chatId) || !/^\d{1,30}$/.test(telegramId)) {
    return null;
  }
  const startedAt =
    typeof input.startedAt === 'string' && input.startedAt.trim()
      ? input.startedAt.trim()
      : new Date().toISOString();
  const store = getStore();
  store.botChats ??= {};
  const record: BotChatRecord = { chatId, telegramId, startedAt };
  store.botChats[telegramId] = record;
  persistStore();
  return { ...record };
}

export function getBotChatStart(telegramId: string | number): BotChatRecord | null {
  const cleanId = String(telegramId ?? '').trim();
  if (!cleanId) return null;
  const record = getStore().botChats?.[cleanId];
  return record ? { ...record } : null;
}

export function linkPhoneToTelegramChat(input: {
  phoneNumber: string;
  chatId: string | number;
  telegramId: string | number;
  startedAt?: string;
  verifiedAt?: string;
}): PhoneToChatRecord | null {
  const normalizedPhone = sanitizeE164Phone(input.phoneNumber);
  const chatId = String(input.chatId ?? '').trim();
  const telegramId = String(input.telegramId ?? '').trim();
  if (!normalizedPhone || !/^-?\d{1,30}$/.test(chatId) || !/^\d{1,30}$/.test(telegramId)) {
    return null;
  }

  const store = getStore();
  store.phoneToChat ??= {};
  store.botChats ??= {};

  const nowIso = new Date().toISOString();
  const existingBotStart = store.botChats[telegramId];
  const startedAt =
    typeof input.startedAt === 'string' && input.startedAt.trim()
      ? input.startedAt.trim()
      : existingBotStart?.startedAt || nowIso;
  const verifiedAt =
    typeof input.verifiedAt === 'string' && input.verifiedAt.trim()
      ? input.verifiedAt.trim()
      : nowIso;

  // Remove any stale phone mapping previously linked to this same Telegram user
  for (const [phoneKey, entry] of Object.entries(store.phoneToChat)) {
    if (entry?.telegramId === telegramId && phoneKey !== normalizedPhone) {
      delete store.phoneToChat[phoneKey];
    }
  }

  const record: PhoneToChatRecord = {
    phoneE164: normalizedPhone,
    chatId,
    telegramId,
    startedAt,
    verifiedAt,
  };
  store.phoneToChat[normalizedPhone] = record;
  store.botChats[telegramId] = {
    chatId,
    telegramId,
    startedAt,
  };
  persistStore();
  return { ...record };
}

export function getPhoneToChatMapping(phoneNumber: string): PhoneToChatRecord | null {
  const normalized = sanitizeE164Phone(phoneNumber);
  if (!normalized) return null;
  const record = getStore().phoneToChat?.[normalized];
  return record ? { ...record } : null;
}

export function getPhoneToChatMappingByTelegramId(
  telegramId: string | number,
): PhoneToChatRecord | null {
  const cleanId = String(telegramId ?? '').trim();
  if (!cleanId) return null;
  const entries = getStore().phoneToChat ?? {};
  for (const record of Object.values(entries)) {
    if (record?.telegramId === cleanId) {
      return { ...record };
    }
  }
  return null;
}

export function deletePhoneToChatByTelegramId(telegramId: string): boolean {
  const cleanId = String(telegramId ?? '').trim();
  if (!cleanId) return false;
  const store = getStore();
  let mutated = false;
  if (store.phoneToChat) {
    for (const [phoneKey, entry] of Object.entries(store.phoneToChat)) {
      if (entry?.telegramId === cleanId) {
        delete store.phoneToChat[phoneKey];
        mutated = true;
      }
    }
  }
  if (store.botChats?.[cleanId]) {
    delete store.botChats[cleanId];
    mutated = true;
  }
  if (store.telegramPhoneVerifications?.[cleanId]) {
    delete store.telegramPhoneVerifications[cleanId];
    mutated = true;
  }
  if (mutated) {
    persistStore();
  }
  return mutated;
}

const MAX_PROCESSED_WEBHOOK_UPDATES = 500;

export function getTelegramPhoneVerification(
  telegramUserId: string | number,
): TelegramPhoneVerificationRecord | null {
  const cleanId = String(telegramUserId ?? '').trim();
  if (!cleanId) return null;
  const rec = getStore().telegramPhoneVerifications?.[cleanId];
  return rec ? { ...rec } : null;
}

export function findTelegramPhoneVerificationByPhone(
  phoneE164: string,
): TelegramPhoneVerificationRecord | null {
  const normalized = sanitizeE164Phone(phoneE164);
  if (!normalized) return null;
  const entries = getStore().telegramPhoneVerifications ?? {};
  for (const rec of Object.values(entries)) {
    if (rec?.isVerifiedSelfShare && rec.phoneE164 === normalized) {
      return { ...rec };
    }
  }
  return null;
}

export function upsertTelegramPhoneVerification(input: {
  telegramUserId: string | number;
  chatId?: string | number | null;
  username?: string | null;
  phoneE164?: string | null;
  source?: PhoneVerificationSource;
  isVerifiedSelfShare?: boolean;
  verifiedAt?: string | null;
  pendingFlow?: 'signin' | 'signup' | null;
  pendingPhoneE164?: string | null;
  mismatchWarning?: string | null;
  mismatchSharedLast4?: string | null;
  mismatchEnteredE164?: string | null;
}): TelegramPhoneVerificationRecord | null {
  const telegramUserId = String(input.telegramUserId ?? '').trim();
  if (!/^\d{1,30}$/.test(telegramUserId)) return null;

  const store = getStore();
  store.telegramPhoneVerifications ??= {};
  store.phoneToChat ??= {};
  store.botChats ??= {};

  const existing = store.telegramPhoneVerifications[telegramUserId];
  const nowIso = new Date().toISOString();

  const rawChatId =
    input.chatId !== undefined && input.chatId !== null
      ? String(input.chatId).trim()
      : existing?.chatId || store.botChats[telegramUserId]?.chatId || telegramUserId;
  const chatId = /^-?\d{1,30}$/.test(rawChatId) ? rawChatId : telegramUserId;

  const nextIsVerified =
    input.isVerifiedSelfShare !== undefined
      ? Boolean(input.isVerifiedSelfShare)
      : Boolean(existing?.isVerifiedSelfShare);
  const nextPhoneE164 =
    input.phoneE164 !== undefined
      ? input.phoneE164
        ? sanitizeE164Phone(input.phoneE164)
        : null
      : existing?.phoneE164 ?? null;
  const nextVerifiedAt =
    input.verifiedAt !== undefined
      ? input.verifiedAt
      : nextIsVerified
        ? existing?.verifiedAt || nowIso
        : existing?.verifiedAt ?? null;
  const nextUsername =
    input.username !== undefined
      ? typeof input.username === 'string' && input.username.trim()
        ? input.username.trim()
        : undefined
      : existing?.username;

  const record: TelegramPhoneVerificationRecord = {
    telegramUserId,
    chatId,
    ...(nextUsername ? { username: nextUsername } : {}),
    phoneE164: nextPhoneE164,
    source: input.source ?? existing?.source ?? 'miniapp_continue',
    isVerifiedSelfShare: nextIsVerified,
    verifiedAt: nextVerifiedAt,
    pendingFlow: input.pendingFlow !== undefined ? input.pendingFlow : existing?.pendingFlow ?? null,
    pendingPhoneE164:
      input.pendingPhoneE164 !== undefined
        ? input.pendingPhoneE164
          ? sanitizeE164Phone(input.pendingPhoneE164)
          : null
        : existing?.pendingPhoneE164 ?? null,
    mismatchWarning:
      input.mismatchWarning !== undefined
        ? input.mismatchWarning
        : existing?.mismatchWarning ?? null,
    mismatchSharedLast4:
      input.mismatchSharedLast4 !== undefined
        ? input.mismatchSharedLast4
        : existing?.mismatchSharedLast4 ?? null,
    mismatchEnteredE164:
      input.mismatchEnteredE164 !== undefined
        ? input.mismatchEnteredE164
        : existing?.mismatchEnteredE164 ?? null,
    updatedAt: nowIso,
  };

  store.telegramPhoneVerifications[telegramUserId] = record;

  // Keep phoneToChat and botChats synchronized when a self-shared contact is verified
  if (record.isVerifiedSelfShare && record.phoneE164) {
    for (const [phoneKey, entry] of Object.entries(store.phoneToChat)) {
      if (entry?.telegramId === telegramUserId && phoneKey !== record.phoneE164) {
        delete store.phoneToChat[phoneKey];
      }
    }
    const existingBotStart = store.botChats[telegramUserId];
    const startedAt = existingBotStart?.startedAt || record.verifiedAt || nowIso;
    store.phoneToChat[record.phoneE164] = {
      phoneE164: record.phoneE164,
      chatId: record.chatId,
      telegramId: telegramUserId,
      startedAt,
      verifiedAt: record.verifiedAt || nowIso,
    };
    store.botChats[telegramUserId] = {
      chatId: record.chatId,
      telegramId: telegramUserId,
      startedAt,
    };
  } else if (input.chatId !== undefined && input.chatId !== null && /^-?\d{1,30}$/.test(chatId)) {
    const existingBotStart = store.botChats[telegramUserId];
    store.botChats[telegramUserId] = {
      chatId,
      telegramId: telegramUserId,
      startedAt: existingBotStart?.startedAt || nowIso,
    };
  }

  persistStore();
  return { ...record };
}

export function deleteTelegramPhoneVerification(telegramUserId: string | number): boolean {
  const cleanId = String(telegramUserId ?? '').trim();
  if (!cleanId) return false;
  const store = getStore();
  if (!store.telegramPhoneVerifications?.[cleanId]) return false;
  delete store.telegramPhoneVerifications[cleanId];
  persistStore();
  return true;
}

export function hasProcessedWebhookUpdate(updateId: number): boolean {
  if (!Number.isFinite(updateId)) return false;
  const list = getStore().processedWebhookUpdates ?? [];
  return list.includes(updateId);
}

export function markWebhookUpdateProcessed(updateId: number): void {
  if (!Number.isFinite(updateId)) return;
  const store = getStore();
  store.processedWebhookUpdates ??= [];
  if (!store.processedWebhookUpdates.includes(updateId)) {
    store.processedWebhookUpdates.push(updateId);
    if (store.processedWebhookUpdates.length > MAX_PROCESSED_WEBHOOK_UPDATES) {
      store.processedWebhookUpdates = store.processedWebhookUpdates.slice(
        -MAX_PROCESSED_WEBHOOK_UPDATES,
      );
    }
    persistStore();
  }
}

export function createServerUserAccount(
  input: {
    telegramId: string;
    displayName: string;
    username: string | null | undefined;
    passwordHash?: string;
    profileImageMode?: ProfileImageMode;
    avatarId?: string | null;
    customAvatarUrl?: string | null;
    avatarUpdatedAt?: number;
    photoUrl: string | null;
    phoneNumber: string | null | undefined;
    age?: number | string;
    gender?: unknown;
    country?: unknown;
    language?: unknown;
  },
  nowMs: number = Date.now(),
): BunaBoltUserRecord {
  const cleanId = String(input.telegramId).trim();
  if (!/^[a-zA-Z0-9_-]{1,100}$/.test(cleanId)) {
    throw new Error('Invalid Telegram user identifier');
  }
  const trimmedName = typeof input.displayName === 'string'
    ? input.displayName.trim().replace(/\s+/g, ' ').slice(0, 40)
    : '';
  if (!trimmedName) {
    throw new Error('Display name cannot be empty.');
  }

  // Enforce NOT NULL + regex + UNIQUE constraint on username
  const usernameCheck = validateStrictAuthUsername(input.username);
  if (!usernameCheck.valid) {
    if (usernameCheck.code === 'USERNAME_REQUIRED') {
      throw new UsernameRequiredError(usernameCheck.error);
    }
    throw new UsernameInvalidError(usernameCheck.error);
  }
  const usernameOwner = findServerUserByUsername(usernameCheck.username);
  if (usernameOwner && usernameOwner.telegramId !== cleanId) {
    throw new UsernameConflictError();
  }
  const validatedUsername = usernameCheck.username;

  // Enforce NOT NULL + E.164 + UNIQUE constraint on phoneNumber
  if (
    input.phoneNumber === undefined ||
    input.phoneNumber === null ||
    String(input.phoneNumber).trim() === ''
  ) {
    throw new PhoneRequiredError();
  }
  const validatedPhone =
    normalizePhoneToE164(input.phoneNumber) ?? sanitizeE164Phone(input.phoneNumber);
  if (!validatedPhone) {
    throw new PhoneInvalidError();
  }
  const phoneOwner = findServerUserByPhoneNumber(validatedPhone);
  if (phoneOwner && phoneOwner.telegramId !== cleanId) {
    throw new PhoneConflictError();
  }

  let validatedAge: number | undefined;
  if (input.age !== undefined && input.age !== '') {
    const ageCheck = validateOnboardingAge(input.age);
    if (!ageCheck.valid) {
      throw new Error(ageCheck.error);
    }
    validatedAge = ageCheck.age;
  }

  let validatedGender: OnboardingGender | undefined;
  if (input.gender !== undefined && input.gender !== null && String(input.gender).trim() !== '') {
    const parsedGender = validateOnboardingGender(input.gender);
    if (!parsedGender) {
      throw new Error('Please select a valid gender.');
    }
    validatedGender = parsedGender;
  }

  let validatedCountry: string | undefined;
  if (input.country !== undefined && input.country !== null && String(input.country).trim() !== '') {
    const parsedCountry = validateOnboardingCountry(input.country);
    if (!parsedCountry) {
      throw new Error('Please select a valid country.');
    }
    validatedCountry = parsedCountry;
  }

  const cleanLanguage =
    typeof input.language === 'string' && /^[a-z]{2,8}$/i.test(input.language.trim())
      ? input.language.trim().toLowerCase()
      : undefined;

  const store = getStore();
  store.users ??= {};
  const existing = store.users[cleanId];
  if (existing) {
    return { ...existing };
  }

  const uid = `tg_${cleanId}`;
  const existingOverride = store.avatarOverrides?.[uid];
  const incomingResolvedAvatar = resolveInGameAvatar({
    profileImageMode: input.profileImageMode,
    avatarId: input.avatarId,
    customAvatarUrl: input.customAvatarUrl,
    photoUrl: input.photoUrl,
  });
  const resolvedAvatar =
    !incomingResolvedAvatar.displayUrl && existingOverride
      ? resolveInGameAvatar({
          profileImageMode: existingOverride.profileImageMode,
          avatarId: existingOverride.avatarId,
          customAvatarUrl: existingOverride.customAvatarUrl,
          photoUrl: existingOverride.photoUrl,
        })
      : incomingResolvedAvatar;
  const avatarUpdatedAt =
    sanitizeAvatarUpdatedAt(input.avatarUpdatedAt) ??
    (!incomingResolvedAvatar.displayUrl && existingOverride
      ? sanitizeAvatarUpdatedAt(existingOverride.avatarUpdatedAt)
      : undefined) ??
    (resolvedAvatar.displayUrl ? nowMs : undefined);
  const record: BunaBoltUserRecord = {
    uid,
    telegramId: cleanId,
    displayName: trimmedName,
    name: trimmedName,
    username: validatedUsername,
    ...(typeof input.passwordHash === 'string' && input.passwordHash
      ? { passwordHash: input.passwordHash }
      : {}),
    profileImageMode: resolvedAvatar.profileImageMode,
    avatarId: resolvedAvatar.avatarId,
    customAvatarUrl: resolvedAvatar.customAvatarUrl,
    ...(avatarUpdatedAt ? { avatarUpdatedAt } : {}),
    photoUrl: resolvedAvatar.displayUrl,
    phoneNumber: validatedPhone,
    ...(validatedAge !== undefined ? { age: validatedAge } : {}),
    ...(validatedGender ? { gender: validatedGender } : {}),
    ...(validatedCountry ? { country: validatedCountry } : {}),
    ...(cleanLanguage ? { language: cleanLanguage } : {}),
    authMethod: 'telegram',
    permanent: true,
    createdAt: new Date(nowMs).toISOString(),
    lastPlayedAt: new Date(nowMs).toISOString(),
    lastPlayedAtMs: nowMs,
    hasCompletedRun: false,
    runsCount: 0,
    bestScore: 0,
    leaderboardEligible: false,
  };
  const hadProfile = Object.prototype.hasOwnProperty.call(store.profiles, uid);
  const prevProfile = hadProfile ? store.profiles[uid] : undefined;
  const hadLeaderboard = Object.prototype.hasOwnProperty.call(store.leaderboard, uid);
  const prevLeaderboard = hadLeaderboard ? store.leaderboard[uid] : undefined;
  const hadOverride = Boolean(store.avatarOverrides && Object.prototype.hasOwnProperty.call(store.avatarOverrides, uid));
  const prevOverride = hadOverride ? store.avatarOverrides?.[uid] : undefined;
  store.users[cleanId] = record;
  if (store.avatarOverrides && hadOverride) {
    delete store.avatarOverrides[uid];
  }

  if (!hadProfile) {
    store.profiles[uid] = createServerDefaultProfile(uid, trimmedName);
    if (hadLeaderboard) {
      delete store.leaderboard[uid];
    }
  }
  try {
    persistStore(true);
  } catch (err) {
    delete store.users[cleanId];
    if (hadOverride && prevOverride) {
      store.avatarOverrides ??= {};
      store.avatarOverrides[uid] = prevOverride;
    }
    if (!hadProfile) {
      delete store.profiles[uid];
    } else if (prevProfile) {
      store.profiles[uid] = prevProfile;
    }
    if (hadLeaderboard && prevLeaderboard) {
      store.leaderboard[uid] = prevLeaderboard;
    }
    throw err;
  }
  return { ...record };
}

export function updateServerUserAccount(
  input: {
    telegramId: string;
    displayName: string;
    username?: string | null;
    passwordHash?: string;
    profileImageMode?: ProfileImageMode;
    avatarId?: string | null;
    customAvatarUrl?: string | null;
    avatarUpdatedAt?: number;
    photoUrl?: string | null;
    phoneNumber?: string | null;
    age?: number | string;
    gender?: unknown;
    country?: unknown;
    language?: unknown;
  },
  nowMs: number = Date.now(),
): BunaBoltUserRecord {
  const cleanId = String(input.telegramId).trim();
  if (!/^[a-zA-Z0-9_-]{1,100}$/.test(cleanId)) {
    throw new Error('Invalid Telegram user identifier');
  }
  const trimmedName = typeof input.displayName === 'string'
    ? input.displayName.trim().replace(/\s+/g, ' ').slice(0, 40)
    : '';
  if (!trimmedName) {
    throw new Error('Display name cannot be empty.');
  }

  const store = getStore();
  store.users ??= {};
  const existing = store.users[cleanId];
  const uid = existing?.uid || `tg_${cleanId}`;

  // Permanently lock username once registered at Sign-Up.
  let validatedUsername: string | undefined;
  if (existing?.username) {
    if (input.username !== undefined) {
      const normalizedIncoming = normalizeAuthUsername(input.username);
      if (normalizedIncoming !== normalizeAuthUsername(existing.username)) {
        throw new CredentialImmutableError('username');
      }
    }
    validatedUsername = existing.username;
  } else if (input.username !== undefined) {
    const check = validateStrictAuthUsername(input.username);
    if (!check.valid) {
      if (check.code === 'USERNAME_REQUIRED') {
        throw new UsernameRequiredError(check.error);
      }
      throw new UsernameInvalidError(check.error);
    }
    const owner = findServerUserByUsername(check.username);
    if (owner && owner.telegramId !== cleanId) {
      throw new UsernameConflictError();
    }
    validatedUsername = check.username;
  } else {
    throw new UsernameRequiredError('Username is required and cannot be empty.');
  }

  let validatedAge: number | undefined;
  if (input.age !== undefined && input.age !== '') {
    const ageCheck = validateOnboardingAge(input.age);
    if (!ageCheck.valid) {
      throw new Error(ageCheck.error);
    }
    validatedAge = ageCheck.age;
  }

  let validatedGender: OnboardingGender | undefined;
  if (input.gender !== undefined && input.gender !== null && String(input.gender).trim() !== '') {
    const parsedGender = validateOnboardingGender(input.gender);
    if (!parsedGender) {
      throw new Error('Please select a valid gender.');
    }
    validatedGender = parsedGender;
  }

  let validatedCountry: string | undefined;
  if (input.country !== undefined && input.country !== null && String(input.country).trim() !== '') {
    const parsedCountry = validateOnboardingCountry(input.country);
    if (!parsedCountry) {
      throw new Error('Please select a valid country.');
    }
    validatedCountry = parsedCountry;
  }

  // Permanently lock normalized E.164 phoneNumber once registered at Sign-Up.
  let validatedPhone: string | undefined;
  const existingPhone = existing?.phoneNumber ? sanitizeE164Phone(existing.phoneNumber) : null;
  if (existingPhone) {
    if (input.phoneNumber !== undefined) {
      const normalizedIncoming =
        normalizePhoneToE164(input.phoneNumber) ?? sanitizeE164Phone(input.phoneNumber);
      if (!normalizedIncoming || normalizedIncoming !== existingPhone) {
        throw new CredentialImmutableError('phoneNumber');
      }
    }
    validatedPhone = existingPhone;
  } else if (input.phoneNumber !== undefined) {
    if (input.phoneNumber === null || String(input.phoneNumber).trim() === '') {
      throw new PhoneRequiredError('Phone number is required and cannot be empty.');
    }
    const cleanPhone =
      normalizePhoneToE164(input.phoneNumber) ?? sanitizeE164Phone(input.phoneNumber);
    if (!cleanPhone) {
      throw new PhoneInvalidError();
    }
    const phoneOwner = findServerUserByPhoneNumber(cleanPhone);
    if (phoneOwner && phoneOwner.telegramId !== cleanId) {
      throw new PhoneConflictError();
    }
    validatedPhone = cleanPhone;
  } else {
    throw new PhoneRequiredError('Phone number is required and cannot be empty.');
  }

  // Permanently lock passwordHash once registered at Sign-Up.
  if (existing && typeof input.passwordHash === 'string' && input.passwordHash) {
    throw new CredentialImmutableError('password');
  }

  const cleanLanguage =
    typeof input.language === 'string' && /^[a-z]{2,8}$/i.test(input.language.trim())
      ? input.language.trim().toLowerCase()
      : undefined;

  const existingName = existing
    ? (existing.name || existing.displayName || '').trim().replace(/\s+/g, ' ').slice(0, 40)
    : '';
  const previousLastNameChangedAt = sanitizeLastNameChangedAt(existing?.lastNameChangedAt);
  const nameChanged = Boolean(existing && existingName && trimmedName !== existingName);

  if (nameChanged) {
    const cooldown = getNameChangeCooldownStatus(previousLastNameChangedAt, nowMs);
    if (cooldown.locked && cooldown.message) {
      throw new NameChangeCooldownError(
        cooldown.message,
        cooldown.nextAvailableAtIso,
        cooldown.remainingDays,
      );
    }
  }

  const nextLastNameChangedAt = nameChanged
    ? new Date(nowMs).toISOString()
    : previousLastNameChangedAt;

  const resolvedPasswordHash = existing?.passwordHash ?? input.passwordHash;
  const resolvedLanguage = cleanLanguage ?? existing?.language;

  const existingAvatar = resolveInGameAvatar({
    profileImageMode: existing?.profileImageMode,
    avatarId: existing?.avatarId,
    customAvatarUrl: existing?.customAvatarUrl,
    photoUrl: existing?.photoUrl,
  });
  const existingAvatarUpdatedAt = sanitizeAvatarUpdatedAt(existing?.avatarUpdatedAt) ?? 0;

  const hasAvatarUpdate =
    input.profileImageMode !== undefined ||
    input.avatarId !== undefined ||
    input.customAvatarUrl !== undefined ||
    input.photoUrl !== undefined;

  const incomingAvatarUpdatedAt = sanitizeAvatarUpdatedAt(input.avatarUpdatedAt);
  const isStaleAvatarUpdate =
    hasAvatarUpdate &&
    incomingAvatarUpdatedAt !== undefined &&
    existingAvatarUpdatedAt > 0 &&
    incomingAvatarUpdatedAt < existingAvatarUpdatedAt;

  const resolvedAvatar =
    hasAvatarUpdate && !isStaleAvatarUpdate
      ? resolveInGameAvatar({
          profileImageMode: input.profileImageMode,
          avatarId: input.avatarId,
          customAvatarUrl: input.customAvatarUrl,
          photoUrl: input.photoUrl,
        })
      : existingAvatar;
  const resolvedAvatarUpdatedAt =
    hasAvatarUpdate && !isStaleAvatarUpdate
      ? Math.max(incomingAvatarUpdatedAt ?? nowMs, existingAvatarUpdatedAt + 1)
      : existingAvatarUpdatedAt || undefined;

  const updated: BunaBoltUserRecord = {
    uid,
    telegramId: cleanId,
    displayName: trimmedName,
    name: trimmedName,
    username: validatedUsername,
    ...(resolvedPasswordHash ? { passwordHash: resolvedPasswordHash } : {}),
    profileImageMode: resolvedAvatar.profileImageMode,
    avatarId: resolvedAvatar.avatarId,
    customAvatarUrl: resolvedAvatar.customAvatarUrl,
    ...(resolvedAvatarUpdatedAt ? { avatarUpdatedAt: resolvedAvatarUpdatedAt } : {}),
    photoUrl: resolvedAvatar.displayUrl,
    phoneNumber: validatedPhone,
    ...(validatedAge !== undefined
      ? { age: validatedAge }
      : existing?.age !== undefined
        ? { age: existing.age }
        : {}),
    ...(validatedGender
      ? { gender: validatedGender }
      : existing?.gender
        ? { gender: existing.gender }
        : {}),
    ...(validatedCountry
      ? { country: validatedCountry }
      : existing?.country
        ? { country: existing.country }
        : {}),
    ...(resolvedLanguage ? { language: resolvedLanguage } : {}),
    ...(nextLastNameChangedAt ? { lastNameChangedAt: nextLastNameChangedAt } : {}),
    authMethod: 'telegram',
    permanent: true,
    createdAt: existing?.createdAt || new Date(nowMs).toISOString(),
    ...(existing?.lastPlayedAt ? { lastPlayedAt: existing.lastPlayedAt } : {}),
    ...(typeof existing?.lastPlayedAtMs === 'number' && Number.isFinite(existing.lastPlayedAtMs)
      ? { lastPlayedAtMs: existing.lastPlayedAtMs }
      : {}),
    hasCompletedRun: existing?.hasCompletedRun ?? false,
    runsCount: Math.max(0, toInt(existing?.runsCount, 0)),
    bestScore: Math.max(0, toInt(existing?.bestScore, 0)),
    leaderboardEligible: existing?.leaderboardEligible ?? false,
    ...(existing?.lastCommittedRunId ? { lastCommittedRunId: existing.lastCommittedRunId } : {}),
    ...(typeof existing?.lastRunAtMs === 'number' && Number.isFinite(existing.lastRunAtMs)
      ? { lastRunAtMs: existing.lastRunAtMs }
      : {}),
    ...(existing?.lastInactivityReminderSentAt
      ? { lastInactivityReminderSentAt: existing.lastInactivityReminderSentAt }
      : {}),
    ...(typeof existing?.lastInactivityReminderSentAtMs === 'number' &&
    Number.isFinite(existing.lastInactivityReminderSentAtMs)
      ? { lastInactivityReminderSentAtMs: existing.lastInactivityReminderSentAtMs }
      : {}),
    ...(existing?.lastReminderBlockedAt
      ? { lastReminderBlockedAt: existing.lastReminderBlockedAt }
      : {}),
  };
  const hadUser = Object.prototype.hasOwnProperty.call(store.users, cleanId);
  const prevUser = hadUser ? store.users[cleanId] : undefined;
  const hadProfile = Object.prototype.hasOwnProperty.call(store.profiles, uid);
  const prevProfile = hadProfile ? store.profiles[uid] : undefined;
  const hadLeaderboard = Object.prototype.hasOwnProperty.call(store.leaderboard, uid);
  const prevLeaderboard = hadLeaderboard ? store.leaderboard[uid] : undefined;

  store.users[cleanId] = updated;

  if (store.profiles[uid]) {
    store.profiles[uid] = {
      ...store.profiles[uid],
      displayName: trimmedName,
      ...(resolvedLanguage ? { language: resolvedLanguage } : {}),
    };
  }
  if (store.leaderboard[uid]) {
    store.leaderboard[uid] = {
      ...store.leaderboard[uid],
      runnerName: trimmedName,
      profileImageMode: resolvedAvatar.profileImageMode,
      avatarId: resolvedAvatar.avatarId,
      customAvatarUrl: resolvedAvatar.customAvatarUrl,
      ...(resolvedAvatarUpdatedAt ? { avatarUpdatedAt: resolvedAvatarUpdatedAt } : {}),
      photoUrl: resolvedAvatar.displayUrl,
      country: updated.country ?? null,
    };
  }

  try {
    persistStore(true);
  } catch (err) {
    if (hadUser && prevUser) {
      store.users[cleanId] = prevUser;
    } else {
      delete store.users[cleanId];
    }
    if (hadProfile && prevProfile) {
      store.profiles[uid] = prevProfile;
    } else {
      delete store.profiles[uid];
    }
    if (hadLeaderboard && prevLeaderboard) {
      store.leaderboard[uid] = prevLeaderboard;
    } else {
      delete store.leaderboard[uid];
    }
    throw err;
  }
  return { ...updated };
}

export function getServerAvatarOverride(telegramIdOrUid: string): PersistedAvatarState | null {
  const raw = String(telegramIdOrUid ?? '').trim();
  if (!raw) return null;
  const uid = raw.startsWith('tg_') ? raw : `tg_${raw}`;
  const store = getStore();
  const entry = store.avatarOverrides?.[uid];
  return entry ? { ...entry } : null;
}

export function updateServerUserAvatar(
  input: {
    telegramId: string;
    profileImageMode?: ProfileImageMode;
    avatarId?: string | null;
    customAvatarUrl?: string | null;
    avatarUpdatedAt?: number;
    photoUrl?: string | null;
  },
  nowMs: number = Date.now(),
): {
  avatar: PersistedAvatarState;
  account: BunaBoltUserRecord | null;
} {
  const cleanId = String(input.telegramId ?? '').trim().replace(/^tg_/, '');
  if (!/^[a-zA-Z0-9_-]{1,100}$/.test(cleanId)) {
    throw new Error('Invalid Telegram user identifier');
  }

  const store = getStore();
  store.users ??= {};
  store.avatarOverrides ??= {};
  const existing = store.users[cleanId];
  const uid = existing?.uid || `tg_${cleanId}`;
  const existingOverride = store.avatarOverrides[uid];

  const existingAvatar = existing
    ? resolveInGameAvatar({
        profileImageMode: existing.profileImageMode,
        avatarId: existing.avatarId,
        customAvatarUrl: existing.customAvatarUrl,
        photoUrl: existing.photoUrl,
      })
    : existingOverride
      ? resolveInGameAvatar({
          profileImageMode: existingOverride.profileImageMode,
          avatarId: existingOverride.avatarId,
          customAvatarUrl: existingOverride.customAvatarUrl,
          photoUrl: existingOverride.photoUrl,
        })
      : resolveInGameAvatar({ profileImageMode: 'preset', avatarId: null, customAvatarUrl: null, photoUrl: null });

  const existingAvatarUpdatedAt =
    sanitizeAvatarUpdatedAt(existing?.avatarUpdatedAt ?? existingOverride?.avatarUpdatedAt) ?? 0;
  const incomingAvatarUpdatedAt = sanitizeAvatarUpdatedAt(input.avatarUpdatedAt);
  const isStaleAvatarUpdate =
    incomingAvatarUpdatedAt !== undefined &&
    existingAvatarUpdatedAt > 0 &&
    incomingAvatarUpdatedAt < existingAvatarUpdatedAt;

  const resolvedAvatar = isStaleAvatarUpdate
    ? existingAvatar
    : resolveInGameAvatar({
        profileImageMode: input.profileImageMode,
        avatarId: input.avatarId,
        customAvatarUrl: input.customAvatarUrl,
        photoUrl: input.photoUrl,
      });
  const resolvedAvatarUpdatedAt = isStaleAvatarUpdate
    ? existingAvatarUpdatedAt || undefined
    : Math.max(incomingAvatarUpdatedAt ?? nowMs, existingAvatarUpdatedAt + 1);

  const nextAvatarState: PersistedAvatarState = {
    uid,
    telegramId: cleanId,
    profileImageMode: resolvedAvatar.profileImageMode,
    avatarId: resolvedAvatar.avatarId,
    customAvatarUrl: resolvedAvatar.customAvatarUrl,
    ...(resolvedAvatarUpdatedAt ? { avatarUpdatedAt: resolvedAvatarUpdatedAt } : {}),
    photoUrl: resolvedAvatar.displayUrl,
  };

  if (isStaleAvatarUpdate) {
    return {
      avatar: nextAvatarState,
      account: existing ? { ...existing } : null,
    };
  }

  const hadUser = Object.prototype.hasOwnProperty.call(store.users, cleanId);
  const prevUser = hadUser ? store.users[cleanId] : undefined;
  const hadOverride = Object.prototype.hasOwnProperty.call(store.avatarOverrides, uid);
  const prevOverride = hadOverride ? store.avatarOverrides[uid] : undefined;
  const hadLeaderboard = Object.prototype.hasOwnProperty.call(store.leaderboard, uid);
  const prevLeaderboard = hadLeaderboard ? store.leaderboard[uid] : undefined;

  let nextAccount: BunaBoltUserRecord | null = null;
  if (existing) {
    nextAccount = {
      ...existing,
      profileImageMode: nextAvatarState.profileImageMode,
      avatarId: nextAvatarState.avatarId,
      customAvatarUrl: nextAvatarState.customAvatarUrl,
      ...(nextAvatarState.avatarUpdatedAt ? { avatarUpdatedAt: nextAvatarState.avatarUpdatedAt } : {}),
      photoUrl: nextAvatarState.photoUrl,
    };
    store.users[cleanId] = nextAccount;
    if (hadOverride) {
      delete store.avatarOverrides[uid];
    }
  } else {
    store.avatarOverrides[uid] = nextAvatarState;
  }

  if (store.leaderboard[uid]) {
    store.leaderboard[uid] = {
      ...store.leaderboard[uid],
      profileImageMode: nextAvatarState.profileImageMode,
      avatarId: nextAvatarState.avatarId,
      customAvatarUrl: nextAvatarState.customAvatarUrl,
      ...(nextAvatarState.avatarUpdatedAt ? { avatarUpdatedAt: nextAvatarState.avatarUpdatedAt } : {}),
      photoUrl: nextAvatarState.photoUrl,
    };
  }

  try {
    persistStore(true);
  } catch (err) {
    if (hadUser && prevUser) {
      store.users[cleanId] = prevUser;
    } else {
      delete store.users[cleanId];
    }
    if (hadOverride && prevOverride) {
      store.avatarOverrides[uid] = prevOverride;
    } else {
      delete store.avatarOverrides[uid];
    }
    if (hadLeaderboard && prevLeaderboard) {
      store.leaderboard[uid] = prevLeaderboard;
    } else {
      delete store.leaderboard[uid];
    }
    throw err;
  }

  return {
    avatar: nextAvatarState,
    account: nextAccount ? { ...nextAccount } : null,
  };
}


export function deleteServerUserByTelegramId(telegramId: string): void {
  const cleanId = String(telegramId).trim();
  if (!cleanId) return;
  const store = getStore();
  if (store.users?.[cleanId]) {
    delete store.users[cleanId];
    persistStore();
  }
}

export interface InactivityReminderCandidate {
  telegramId: string;
  uid: string;
  displayName: string;
  chatId: string;
  lastPlayedAtMs: number;
}

function resolveUserByTelegramIdOrUid(
  store: StoreData,
  telegramIdOrUid: string,
): { key: string; record: BunaBoltUserRecord } | null {
  const clean = String(telegramIdOrUid ?? '').trim();
  if (!clean || !store.users) return null;
  if (store.users[clean]) {
    return { key: clean, record: store.users[clean] };
  }
  const stripped = clean.startsWith('tg_') ? clean.slice(3) : clean;
  if (stripped && store.users[stripped]) {
    return { key: stripped, record: store.users[stripped] };
  }
  for (const [key, entry] of Object.entries(store.users)) {
    if (entry?.uid === clean || entry?.telegramId === stripped) {
      return { key, record: entry };
    }
  }
  return null;
}

function applyUserActivityUpdate(
  store: StoreData,
  telegramIdOrUid: string,
  nowMs: number,
): BunaBoltUserRecord | null {
  const found = resolveUserByTelegramIdOrUid(store, telegramIdOrUid);
  if (!found) return null;
  const prevMs =
    typeof found.record.lastPlayedAtMs === 'number' && Number.isFinite(found.record.lastPlayedAtMs)
      ? found.record.lastPlayedAtMs
      : 0;
  const effectiveNowMs = Math.max(prevMs, nowMs);
  const {
    lastInactivityReminderSentAt: _clearedSentIso,
    lastInactivityReminderSentAtMs: _clearedSentMs,
    ...rest
  } = found.record;
  const updated: BunaBoltUserRecord = {
    ...rest,
    permanent: true,
    lastPlayedAt: new Date(effectiveNowMs).toISOString(),
    lastPlayedAtMs: effectiveNowMs,
  };
  store.users![found.key] = updated;
  return updated;
}

export function recordServerUserActivity(
  telegramIdOrUid: string,
  nowMs: number = Date.now(),
): BunaBoltUserRecord | null {
  const store = getStore();
  const found = resolveUserByTelegramIdOrUid(store, telegramIdOrUid);
  if (!found) return null;
  const prevRecord = found.record;
  const updated = applyUserActivityUpdate(store, telegramIdOrUid, nowMs);
  if (!updated) return null;
  try {
    persistStore(true);
  } catch (err) {
    store.users![found.key] = prevRecord;
    throw err;
  }
  return { ...updated };
}

function getEffectiveLastPlayedMs(user: BunaBoltUserRecord): number {
  if (
    typeof user.lastPlayedAtMs === 'number' &&
    Number.isFinite(user.lastPlayedAtMs) &&
    user.lastPlayedAtMs > 0
  ) {
    return user.lastPlayedAtMs;
  }
  const fromLastPlayed = user.lastPlayedAt ? Date.parse(user.lastPlayedAt) : Number.NaN;
  if (Number.isFinite(fromLastPlayed) && fromLastPlayed > 0) {
    return fromLastPlayed;
  }
  const fromCreated = user.createdAt ? Date.parse(user.createdAt) : Number.NaN;
  if (Number.isFinite(fromCreated) && fromCreated > 0) {
    return fromCreated;
  }
  return 0;
}

export function listInactivityReminderCandidates(
  nowMs: number = Date.now(),
  thresholdMs: number = 90 * 24 * 60 * 60 * 1000,
): InactivityReminderCandidate[] {
  const store = getStore();
  const users = store.users ?? {};
  const candidates: InactivityReminderCandidate[] = [];

  for (const user of Object.values(users)) {
    if (!user?.telegramId) continue;
    const effectiveLastPlayedMs = getEffectiveLastPlayedMs(user);
    if (effectiveLastPlayedMs <= 0) continue;
    if (nowMs - effectiveLastPlayedMs < thresholdMs) continue;

    const sentMs =
      typeof user.lastInactivityReminderSentAtMs === 'number' &&
      Number.isFinite(user.lastInactivityReminderSentAtMs) &&
      user.lastInactivityReminderSentAtMs > 0
        ? user.lastInactivityReminderSentAtMs
        : user.lastInactivityReminderSentAt
          ? Date.parse(user.lastInactivityReminderSentAt)
          : 0;
    if (Number.isFinite(sentMs) && sentMs > 0 && sentMs >= effectiveLastPlayedMs) {
      continue;
    }

    const chatId = store.botChats?.[user.telegramId]?.chatId || user.telegramId;
    candidates.push({
      telegramId: user.telegramId,
      uid: user.uid,
      displayName: sanitizeDisplayName(user.displayName || user.name, 40),
      chatId,
      lastPlayedAtMs: effectiveLastPlayedMs,
    });
  }

  return candidates.sort((a, b) => a.lastPlayedAtMs - b.lastPlayedAtMs);
}

export function markInactivityReminderResult(
  telegramId: string,
  result: { status: 'sent' | 'blocked'; nowMs?: number },
): void {
  const store = getStore();
  const found = resolveUserByTelegramIdOrUid(store, telegramId);
  if (!found) return;
  const nowMs = result.nowMs ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const prevRecord = found.record;
  const next: BunaBoltUserRecord = {
    ...prevRecord,
    permanent: true,
    lastInactivityReminderSentAt: nowIso,
    lastInactivityReminderSentAtMs: nowMs,
    ...(result.status === 'blocked' ? { lastReminderBlockedAt: nowIso } : {}),
  };
  if (result.status === 'sent') {
    delete next.lastReminderBlockedAt;
  }
  store.users![found.key] = next;
  try {
    persistStore(true);
  } catch (err) {
    store.users![found.key] = prevRecord;
    throw err;
  }
}

export function deleteServerAccountCompletely(telegramId: string, uid?: string): void {
  const cleanTgId = String(telegramId ?? '').trim();
  const cleanUid = String(uid ?? '').trim() || (cleanTgId ? `tg_${cleanTgId}` : '');
  const store = getStore();
  let mutated = false;

  if (store.users) {
    if (cleanTgId && store.users[cleanTgId]) {
      delete store.users[cleanTgId];
      mutated = true;
    }
    if (cleanUid) {
      for (const [key, entry] of Object.entries(store.users)) {
        if (entry?.uid === cleanUid || (cleanTgId && entry?.telegramId === cleanTgId)) {
          delete store.users[key];
          mutated = true;
        }
      }
    }
  }

  if (cleanUid && store.profiles[cleanUid]) {
    delete store.profiles[cleanUid];
    mutated = true;
  }

  if (store.avatarOverrides) {
    if (cleanUid && store.avatarOverrides[cleanUid]) {
      delete store.avatarOverrides[cleanUid];
      mutated = true;
    }
    if (cleanTgId && store.avatarOverrides[`tg_${cleanTgId}`]) {
      delete store.avatarOverrides[`tg_${cleanTgId}`];
      mutated = true;
    }
  }

  if (cleanUid && store.leaderboard[cleanUid]) {
    delete store.leaderboard[cleanUid];
    mutated = true;
  }

  if (cleanTgId && store.phoneToChat) {
    for (const [phoneKey, entry] of Object.entries(store.phoneToChat)) {
      if (entry?.telegramId === cleanTgId) {
        delete store.phoneToChat[phoneKey];
        mutated = true;
      }
    }
  }

  if (cleanTgId && store.botChats?.[cleanTgId]) {
    delete store.botChats[cleanTgId];
    mutated = true;
  }

  if (cleanTgId && store.telegramPhoneVerifications?.[cleanTgId]) {
    delete store.telegramPhoneVerifications[cleanTgId];
    mutated = true;
  }

  if (store.sessions) {
    for (const [tokenHash, entry] of Object.entries(store.sessions)) {
      if (
        (cleanTgId && entry?.user?.telegramId === cleanTgId) ||
        (cleanUid && entry?.user?.uid === cleanUid)
      ) {
        delete store.sessions[tokenHash];
        mutated = true;
      }
    }
  }

  if (mutated) {
    persistStore();
  }
}


function lookupPublicUserLeaderboardMeta(
  store: StoreData,
  uid: string,
): {
  hasUser: boolean;
  displayName: string | null;
  profileImageMode: ProfileImageMode;
  avatarId: CeremonyAvatarId | null;
  customAvatarUrl: string | null;
  avatarUpdatedAt?: number;
  photoUrl: string | null;
  country: string | null;
} {
  const users = store.users ?? {};
  const tgKey = uid.startsWith('tg_') ? uid.slice(3) : uid;
  let user: BunaBoltUserRecord | undefined = users[tgKey];
  if (!user) {
    user = Object.values(users).find((u) => u?.uid === uid);
  }
  const rawName = typeof user?.displayName === 'string' && user.displayName.trim()
    ? user.displayName
    : typeof user?.name === 'string' && user.name.trim()
      ? user.name
      : null;
  const avatarOverride = !user ? store.avatarOverrides?.[uid] : undefined;
  const resolvedAvatar = resolveInGameAvatar({
    profileImageMode: user?.profileImageMode ?? avatarOverride?.profileImageMode,
    avatarId: user?.avatarId ?? avatarOverride?.avatarId,
    customAvatarUrl: user?.customAvatarUrl ?? avatarOverride?.customAvatarUrl,
    photoUrl: user?.photoUrl ?? avatarOverride?.photoUrl,
  });
  const avatarUpdatedAt = sanitizeAvatarUpdatedAt(
    user?.avatarUpdatedAt ?? avatarOverride?.avatarUpdatedAt,
  );
  return {
    hasUser: Boolean(user),
    displayName: rawName ? sanitizeDisplayName(rawName, 32) : null,
    profileImageMode: resolvedAvatar.profileImageMode,
    avatarId: resolvedAvatar.avatarId,
    customAvatarUrl: resolvedAvatar.customAvatarUrl,
    ...(avatarUpdatedAt ? { avatarUpdatedAt } : {}),
    photoUrl: resolvedAvatar.displayUrl,
    country: validateOnboardingCountry(user?.country ?? null),
  };
}

function hasUserCompletedRun(
  user: BunaBoltUserRecord | undefined,
  profile: PlayerProfile | undefined,
  existingLeaderboardEntry?: LeaderboardEntry,
): boolean {
  if (!user) {
    return false;
  }
  const hasExplicitEligibilityFlags =
    user.hasCompletedRun !== undefined ||
    user.leaderboardEligible !== undefined ||
    user.runsCount !== undefined;
  if (hasExplicitEligibilityFlags) {
    return user.hasCompletedRun === true && Math.max(0, toInt(user.runsCount, 0)) >= 1;
  }
  // Legacy records created before explicit run-eligibility flags existed:
  const profileRuns = Math.max(0, toInt(profile?.runsCompleted, 0));
  const entryScore = Math.max(0, toInt(existingLeaderboardEntry?.bestScore ?? existingLeaderboardEntry?.score, 0));
  return profileRuns >= 1 || entryScore > 0;
}

function isUserLeaderboardEligibleRecord(
  user: BunaBoltUserRecord | undefined,
  profile: PlayerProfile | undefined,
  existingLeaderboardEntry?: LeaderboardEntry,
): boolean {
  if (!hasUserCompletedRun(user, profile, existingLeaderboardEntry)) {
    return false;
  }
  const hasExplicitEligibilityFlags =
    user?.hasCompletedRun !== undefined ||
    user?.leaderboardEligible !== undefined ||
    user?.runsCount !== undefined;
  if (hasExplicitEligibilityFlags && user?.leaderboardEligible !== true) {
    return false;
  }
  const userBest = Math.max(0, toInt(user?.bestScore, 0));
  const profileBest = Math.max(0, toInt(profile?.bestScore, 0));
  const entryBest = Math.max(0, toInt(existingLeaderboardEntry?.bestScore ?? existingLeaderboardEntry?.score, 0));
  return Math.max(userBest, profileBest, entryBest) > 0;
}

function applyProfileBestToLeaderboardEntry(
  store: StoreData,
  uid: string,
  profile: PlayerProfile,
  displayNameFallback: string,
  nowMs: number,
): boolean {
  const bestScore = Math.max(0, Math.floor(profile.bestScore));
  if (bestScore <= 0) {
    return false;
  }
  const existing = store.leaderboard[uid];
  if (existing && existing.score >= bestScore) {
    return false;
  }

  const userLookup = resolveUserByTelegramIdOrUid(store, uid);
  if (!isUserLeaderboardEligibleRecord(userLookup?.record, profile, existing)) {
    return false;
  }

  const publicMeta = lookupPublicUserLeaderboardMeta(store, uid);
  // Only sync real registered accounts into the global leaderboard (never orphan/test profile writes).
  if (!publicMeta.hasUser) {
    return false;
  }
  const runnerName =
    publicMeta.displayName ??
    sanitizeDisplayName(existing?.runnerName || profile.displayName || displayNameFallback, 32);
  const country = publicMeta.country ?? validateOnboardingCountry(existing?.country ?? null);
  const distance = Math.max(existing?.distance ?? 0, Math.max(0, Math.floor(profile.bestDistance)));
  const achievementTs =
    typeof profile.updatedAtMs === 'number' && Number.isFinite(profile.updatedAtMs) && profile.updatedAtMs > 0
      ? profile.updatedAtMs
      : nowMs;

  store.leaderboard[uid] = {
    userId: uid,
    runnerName,
    profileImageMode: publicMeta.profileImageMode,
    avatarId: publicMeta.avatarId,
    customAvatarUrl: publicMeta.customAvatarUrl,
    ...(publicMeta.avatarUpdatedAt ? { avatarUpdatedAt: publicMeta.avatarUpdatedAt } : {}),
    photoUrl: publicMeta.photoUrl,
    country,
    score: bestScore,
    bestScore,
    distance,
    multiplier: Math.max(1, existing?.multiplier ?? 1),
    sini: Math.max(0, existing?.sini ?? 0),
    powerups: Math.max(0, existing?.powerups ?? 0),
    rekebots: Math.max(0, existing?.rekebots ?? 0),
    characterId: VALID_RUNNERS.includes(profile.selectedRunner)
      ? profile.selectedRunner
      : existing?.characterId ?? 'abebe',
    updatedAtMs: achievementTs,
    achievedAtMs: achievementTs,
    ...(existing?.lastRunId ? { lastRunId: existing.lastRunId } : {}),
  };
  return true;
}

export interface ProfileBestReconcileCandidate {
  bestScore?: unknown;
  bestDistance?: unknown;
  updatedAtMs?: unknown;
  resetAtMs?: unknown;
}

export function syncServerProfileBestToLeaderboard(
  uid: string,
  displayNameFallback: string,
  nowMs: number = Date.now(),
  clientCandidate?: ProfileBestReconcileCandidate,
): { synced: boolean; entry: LeaderboardEntry | null; profileBestScore: number } {
  const store = getStore();
  const publicMeta = lookupPublicUserLeaderboardMeta(store, uid);
  const userLookup = resolveUserByTelegramIdOrUid(store, uid);
  const hadUser = Boolean(userLookup);
  const prevUser = userLookup?.record;
  const hadProfile = Object.prototype.hasOwnProperty.call(store.profiles, uid);
  const prevProfile = hadProfile ? store.profiles[uid] : undefined;
  const hadLeaderboard = Object.prototype.hasOwnProperty.call(store.leaderboard, uid);
  const prevLeaderboard = hadLeaderboard ? store.leaderboard[uid] : undefined;

  // Never allow an account with 0 completed runs (e.g. newly signed up or freshly reset)
  // to backfill or elevate a score onto the leaderboard before a validated run finishes.
  if (!publicMeta.hasUser || !hasUserCompletedRun(prevUser, prevProfile, prevLeaderboard)) {
    return {
      synced: false,
      entry: null,
      profileBestScore: prevProfile?.bestScore ?? 0,
    };
  }

  let activeProfile = prevProfile;
  let profileMutated = false;

  if (clientCandidate) {
    const serverResetAtMs = prevProfile?.resetAtMs ?? 0;
    const candidateBest = toInt(clientCandidate.bestScore, 0);
    const candidateDistance = toInt(clientCandidate.bestDistance, 0);
    const candidateUpdatedAtMs =
      typeof clientCandidate.updatedAtMs === 'number' &&
      Number.isFinite(clientCandidate.updatedAtMs) &&
      clientCandidate.updatedAtMs > 0
        ? Math.floor(clientCandidate.updatedAtMs)
        : 0;
    const candidateResetAtMs =
      typeof clientCandidate.resetAtMs === 'number' &&
      Number.isFinite(clientCandidate.resetAtMs) &&
      clientCandidate.resetAtMs > 0
        ? Math.floor(clientCandidate.resetAtMs)
        : 0;

    // Reset guard: never let a stale pre-reset device resurrect wiped scores.
    const isStalePreReset =
      serverResetAtMs > 0 &&
      candidateResetAtMs < serverResetAtMs &&
      candidateUpdatedAtMs <= serverResetAtMs;

    if (
      !isStalePreReset &&
      (candidateBest > (prevProfile?.bestScore ?? 0) ||
        candidateDistance > (prevProfile?.bestDistance ?? 0))
    ) {
      const base = prevProfile ?? createServerDefaultProfile(uid, displayNameFallback);
      const achievementTs =
        candidateUpdatedAtMs > 0
          ? candidateUpdatedAtMs
          : typeof base.updatedAtMs === 'number' && base.updatedAtMs > 0
            ? base.updatedAtMs
            : nowMs;
      activeProfile = sanitizeServerProfile(uid, displayNameFallback, {
        ...base,
        displayName: publicMeta.displayName ?? base.displayName,
        bestScore: Math.max(base.bestScore, candidateBest),
        bestDistance: Math.max(base.bestDistance, candidateDistance),
        revision: (prevProfile?.revision ?? 0) + 1,
        updatedAtMs: Math.max(base.updatedAtMs ?? 0, achievementTs),
      });
      store.profiles[uid] = activeProfile;
      if (userLookup && prevUser) {
        const nextBest = Math.max(toInt(prevUser.bestScore, 0), activeProfile.bestScore);
        store.users![userLookup.key] = {
          ...prevUser,
          bestScore: nextBest,
          leaderboardEligible: nextBest > 0 && (prevUser.hasCompletedRun ?? true),
        };
      }
      profileMutated = true;
    }
  }

  if (!activeProfile || activeProfile.bestScore <= 0) {
    return {
      synced: false,
      entry: store.leaderboard[uid] ?? null,
      profileBestScore: activeProfile?.bestScore ?? 0,
    };
  }

  const leaderboardChanged = applyProfileBestToLeaderboardEntry(
    store,
    uid,
    activeProfile,
    displayNameFallback,
    nowMs,
  );
  const changed = profileMutated || leaderboardChanged;
  if (changed) {
    try {
      persistStore(true);
    } catch (err) {
      if (hadUser && userLookup && prevUser) {
        store.users![userLookup.key] = prevUser;
      }
      if (hadProfile && prevProfile) {
        store.profiles[uid] = prevProfile;
      } else {
        delete store.profiles[uid];
      }
      if (hadLeaderboard && prevLeaderboard) {
        store.leaderboard[uid] = prevLeaderboard;
      } else {
        delete store.leaderboard[uid];
      }
      throw err;
    }
  }
  return {
    synced: changed,
    entry: store.leaderboard[uid] ?? null,
    profileBestScore: activeProfile.bestScore,
  };
}

export function getOrInitServerProfile(
  uid: string,
  displayName: string,
  nowMs: number = Date.now(),
): PlayerProfile {
  const store = getStore();
  const existing = store.profiles[uid];
  if (existing) {
    const clean = sanitizeServerProfile(uid, displayName, existing);
    if (clean.bestScore > 0) {
      const hadLeaderboard = Object.prototype.hasOwnProperty.call(store.leaderboard, uid);
      const prevLeaderboard = hadLeaderboard ? store.leaderboard[uid] : undefined;
      const synced = applyProfileBestToLeaderboardEntry(store, uid, clean, displayName, nowMs);
      if (synced) {
        try {
          persistStore(true);
        } catch (err) {
          if (hadLeaderboard && prevLeaderboard) {
            store.leaderboard[uid] = prevLeaderboard;
          } else {
            delete store.leaderboard[uid];
          }
          throw err;
        }
      }
    }
    return clean;
  }
  const fresh = createServerDefaultProfile(uid, displayName);
  store.profiles[uid] = fresh;
  try {
    persistStore(true);
  } catch (err) {
    delete store.profiles[uid];
    throw err;
  }
  return fresh;
}

export function saveServerProfile(
  uid: string,
  displayNameFallback: string,
  incoming: Partial<PlayerProfile>,
  nowMs: number = Date.now(),
): PlayerProfile {
  const store = getStore();
  const hadProfile = Object.prototype.hasOwnProperty.call(store.profiles, uid);
  const prevProfile = hadProfile ? store.profiles[uid] : undefined;
  const hadLeaderboard = Object.prototype.hasOwnProperty.call(store.leaderboard, uid);
  const prevLeaderboard = hadLeaderboard ? store.leaderboard[uid] : undefined;

  const sanitizedIncoming = sanitizeServerProfile(uid, displayNameFallback, incoming);

  // Reset timestamp guard: if the server profile was reset after this incoming profile was created/updated,
  // reject the stale incoming payload so an old device cache can never resurrect wiped scores, coins, or outfits.
  const serverResetAtMs = prevProfile?.resetAtMs ?? 0;
  const incomingResetAtMs = sanitizedIncoming.resetAtMs ?? 0;
  const incomingUpdatedAtMs = sanitizedIncoming.updatedAtMs ?? 0;

  if (serverResetAtMs > 0 && incomingResetAtMs < serverResetAtMs && incomingUpdatedAtMs <= serverResetAtMs) {
    return prevProfile!;
  }

  // Guard against a stale device cache overwriting newer display/runner/outfit choices.
  const prevUpdatedAtMs = prevProfile?.updatedAtMs ?? 0;
  const prevRevision = prevProfile?.revision ?? 0;
  const incomingRevision = sanitizedIncoming.revision ?? 0;
  const isStaleIncoming =
    Boolean(prevProfile) &&
    ((prevRevision > 0 && incomingRevision > 0 && incomingRevision < prevRevision) ||
      (prevUpdatedAtMs > 0 && incomingUpdatedAtMs > 0 && incomingUpdatedAtMs < prevUpdatedAtMs));

  // Cross-device monotonic merge: union unlocks, take max of stats/currencies/upgrades, preserve newer choices
  const mergedRunners = Array.from(
    new Set([...(prevProfile?.unlockedRunners ?? ['abebe']), ...sanitizedIncoming.unlockedRunners]),
  ).filter((r): r is RunnerId => VALID_RUNNERS.includes(r as RunnerId));
  if (!mergedRunners.includes('abebe')) mergedRunners.unshift('abebe');

  const prevUnlockedOutfits = prevProfile?.unlockedOutfits ?? createDefaultUnlockedOutfits();
  const incomingUnlockedOutfits = sanitizedIncoming.unlockedOutfits ?? createDefaultUnlockedOutfits();
  const mergedUnlockedOutfits = sanitizeUnlockedOutfits({
    abebe: Array.from(new Set([...prevUnlockedOutfits.abebe, ...incomingUnlockedOutfits.abebe])),
    selam: Array.from(new Set([...prevUnlockedOutfits.selam, ...incomingUnlockedOutfits.selam])),
    dawit: Array.from(new Set([...prevUnlockedOutfits.dawit, ...incomingUnlockedOutfits.dawit])),
  });

  const preferredEquipped = isStaleIncoming
    ? prevProfile?.equippedOutfits ?? sanitizedIncoming.equippedOutfits
    : sanitizedIncoming.equippedOutfits ?? prevProfile?.equippedOutfits;
  const mergedEquippedOutfits = sanitizeEquippedOutfits(
    preferredEquipped,
    mergedUnlockedOutfits,
  );

  const mergedCompletedMissions = sanitizeMissionIds([
    ...(prevProfile?.completedMissionIds ?? []),
    ...sanitizedIncoming.completedMissionIds,
  ]).slice(0, 5000);

  const preferredRunner = isStaleIncoming
    ? prevProfile?.selectedRunner ?? sanitizedIncoming.selectedRunner
    : sanitizedIncoming.selectedRunner;
  const preferredDisplayName = isStaleIncoming
    ? prevProfile?.displayName || sanitizedIncoming.displayName || displayNameFallback
    : sanitizedIncoming.displayName || prevProfile?.displayName || displayNameFallback;

  const clean: PlayerProfile = {
    ...(isStaleIncoming && prevProfile ? prevProfile : sanitizedIncoming),
    displayName: sanitizeDisplayName(preferredDisplayName, 40),
    totalSini: Math.max(prevProfile?.totalSini ?? 0, sanitizedIncoming.totalSini),
    totalRekebots: Math.max(prevProfile?.totalRekebots ?? 0, sanitizedIncoming.totalRekebots),
    bestScore: Math.max(prevProfile?.bestScore ?? 0, sanitizedIncoming.bestScore),
    bestDistance: Math.max(prevProfile?.bestDistance ?? 0, sanitizedIncoming.bestDistance),
    runsCompleted: Math.max(prevProfile?.runsCompleted ?? 0, sanitizedIncoming.runsCompleted),
    freeSurpriseBoxes: Math.max(prevProfile?.freeSurpriseBoxes ?? 0, sanitizedIncoming.freeSurpriseBoxes ?? 0),
    selectedRunner: mergedRunners.includes(preferredRunner)
      ? preferredRunner
      : prevProfile?.selectedRunner ?? 'abebe',
    unlockedRunners: mergedRunners.slice(0, 10),
    unlockedOutfits: mergedUnlockedOutfits,
    equippedOutfits: mergedEquippedOutfits,
    completedMissionIds: mergedCompletedMissions,
    powerUpLevels: {
      buna_magnet: Math.max(prevProfile?.powerUpLevels?.buna_magnet ?? 0, sanitizedIncoming.powerUpLevels?.buna_magnet ?? 0),
      jebena_boost: Math.max(prevProfile?.powerUpLevels?.jebena_boost ?? 0, sanitizedIncoming.powerUpLevels?.jebena_boost ?? 0),
      teff_shield: Math.max(prevProfile?.powerUpLevels?.teff_shield ?? 0, sanitizedIncoming.powerUpLevels?.teff_shield ?? 0),
    },
    upgrades: {
      multiplierSiniTier: clampUpgradeTier(
        Math.max(prevProfile?.upgrades?.multiplierSiniTier ?? 0, sanitizedIncoming.upgrades?.multiplierSiniTier ?? 0),
      ),
      surpriseBoxCadenceTier: clampUpgradeTier(
        Math.max(prevProfile?.upgrades?.surpriseBoxCadenceTier ?? 0, sanitizedIncoming.upgrades?.surpriseBoxCadenceTier ?? 0),
      ),
      powerUpAbundanceTier: clampUpgradeTier(
        Math.max(prevProfile?.upgrades?.powerUpAbundanceTier ?? 0, sanitizedIncoming.upgrades?.powerUpAbundanceTier ?? 0),
      ),
    },
    missionStats: mergeMissionStats(prevProfile?.missionStats, sanitizedIncoming.missionStats),
    ...(sanitizedIncoming.language || prevProfile?.language
      ? {
          language: isStaleIncoming
            ? prevProfile?.language ?? sanitizedIncoming.language
            : sanitizedIncoming.language ?? prevProfile?.language,
        }
      : {}),
    revision: Math.max(prevProfile?.revision ?? 0, sanitizedIncoming.revision ?? 0) + (isStaleIncoming ? 0 : 1),
    updatedAtMs: isStaleIncoming
      ? prevUpdatedAtMs
      : Math.max(prevUpdatedAtMs, incomingUpdatedAtMs, nowMs),
    resetAtMs: Math.max(serverResetAtMs, incomingResetAtMs) || undefined,
  };

  store.profiles[uid] = clean;
  applyProfileBestToLeaderboardEntry(store, uid, clean, displayNameFallback, nowMs);

  try {
    persistStore(true);
  } catch (err) {
    if (hadProfile && prevProfile) {
      store.profiles[uid] = prevProfile;
    } else {
      delete store.profiles[uid];
    }
    if (hadLeaderboard && prevLeaderboard) {
      store.leaderboard[uid] = prevLeaderboard;
    } else {
      delete store.leaderboard[uid];
    }
    throw err;
  }
  return clean;
}

export function resetServerProfileAndScore(
  uid: string,
  displayName: string,
  nowMs: number = Date.now(),
): PlayerProfile {
  const store = getStore();
  const hadProfile = Object.prototype.hasOwnProperty.call(store.profiles, uid);
  const prevProfile = store.profiles[uid];
  const hadLeaderboard = Object.prototype.hasOwnProperty.call(store.leaderboard, uid);
  const prevLeaderboard = store.leaderboard[uid];

  // Reset gameplay progress, run eligibility, & leaderboard entry; preserve permanent store.users identity untouched.
  const userLookup = resolveUserByTelegramIdOrUid(store, uid);
  const prevUser = userLookup?.record;
  if (userLookup && prevUser) {
    const {
      lastCommittedRunId: _clearedRunId,
      lastRunAtMs: _clearedRunAtMs,
      ...restUser
    } = prevUser;
    store.users![userLookup.key] = {
      ...restUser,
      permanent: true,
      hasCompletedRun: false,
      runsCount: 0,
      bestScore: 0,
      leaderboardEligible: false,
    };
  }
  const fresh = createServerDefaultProfile(uid, displayName);
  fresh.resetAtMs = nowMs;
  fresh.updatedAtMs = nowMs;
  fresh.revision = (prevProfile?.revision ?? 0) + 1;
  store.profiles[uid] = fresh;
  delete store.leaderboard[uid];

  try {
    persistStore(true);
  } catch (err) {
    if (userLookup && prevUser) {
      store.users![userLookup.key] = prevUser;
    }
    if (hadProfile) {
      store.profiles[uid] = prevProfile;
    } else {
      delete store.profiles[uid];
    }
    if (hadLeaderboard) {
      store.leaderboard[uid] = prevLeaderboard;
    } else {
      delete store.leaderboard[uid];
    }
    throw err;
  }

  return fresh;
}

export function submitServerLeaderboardRun(
  uid: string,
  runnerName: string,
  payload: {
    runId?: unknown;
    distance?: unknown;
    multiplier?: unknown;
    sini?: unknown;
    powerups?: unknown;
    rekebots?: unknown;
    powerUpScoreBonus?: unknown;
    characterId?: unknown;
    photoUrl?: unknown;
    country?: unknown;
  },
  nowMs: number = Date.now(),
): { submitted: boolean; isNewBest: boolean; duplicate?: boolean; entry: LeaderboardEntry } {
  const store = getStore();
  const rawRunId = typeof payload.runId === 'string' ? payload.runId.trim() : '';
  const cleanRunId = /^[a-zA-Z0-9_-]{6,80}$/.test(rawRunId) ? rawRunId : undefined;
  const distance = toInt(payload.distance, 0);
  const multiplier = Math.max(1, Math.min(10000, toInt(payload.multiplier, 1)));
  const sini = toInt(payload.sini, 0);
  const powerups = toInt(payload.powerups, 0);
  const rekebots = toInt(payload.rekebots, 0);
  const powerUpScoreBonus = toInt(payload.powerUpScoreBonus, 0);
  const characterId: RunnerId = VALID_RUNNERS.includes(payload.characterId as RunnerId)
    ? (payload.characterId as RunnerId)
    : 'abebe';

  // Enforce exact scoring formula server-side (+1/Sini, +3/Rekebot, +5/s active power-up)
  const score = calculateFinalScore(distance, multiplier, sini, rekebots, powerUpScoreBonus);
  const cleanName = sanitizeDisplayName(runnerName, 32);
  const existing = store.leaderboard[uid];
  const userLookup = resolveUserByTelegramIdOrUid(store, uid);
  const prevUserRecord = userLookup?.record;
  const publicMeta = lookupPublicUserLeaderboardMeta(store, uid);

  const isDuplicateRun = Boolean(
    cleanRunId &&
      ((existing && existing.lastRunId === cleanRunId) ||
        prevUserRecord?.lastCommittedRunId === cleanRunId),
  );
  if (isDuplicateRun) {
    return {
      submitted: false,
      isNewBest: false,
      duplicate: true,
      entry: existing ?? {
        userId: uid,
        runnerName: publicMeta.displayName ?? cleanName,
        profileImageMode: publicMeta.profileImageMode,
        avatarId: publicMeta.avatarId,
        customAvatarUrl: publicMeta.customAvatarUrl,
        ...(publicMeta.avatarUpdatedAt ? { avatarUpdatedAt: publicMeta.avatarUpdatedAt } : {}),
        photoUrl: publicMeta.photoUrl,
        country: publicMeta.country,
        score: 0,
        bestScore: 0,
        distance,
        multiplier,
        sini,
        powerups,
        rekebots,
        characterId,
        updatedAtMs: nowMs,
      },
    };
  }

  const hadProfile = Object.prototype.hasOwnProperty.call(store.profiles, uid);
  const prevProfile = hadProfile ? store.profiles[uid] : undefined;
  const hadLeaderboard = Object.prototype.hasOwnProperty.call(store.leaderboard, uid);
  const prevLeaderboard = hadLeaderboard ? store.leaderboard[uid] : undefined;
  const existingProfileBest = prevProfile?.bestScore ?? 0;
  const existingProfileBestDistance = prevProfile?.bestDistance ?? 0;

  const hasPriorCommittedRun =
    prevUserRecord?.hasCompletedRun === true ||
    toInt(prevUserRecord?.runsCount, 0) >= 1 ||
    (existing !== undefined && existing.score > 0);
  const baselineBest = hasPriorCommittedRun
    ? Math.max(toInt(prevUserRecord?.bestScore, 0), existingProfileBest)
    : 0;
  const nextProfileBest = Math.max(baselineBest, score);
  const nextProfileBestDistance = Math.max(existingProfileBestDistance, distance);
  const nextUserRunsCount = Math.max(1, toInt(prevUserRecord?.runsCount, 0) + 1);
  const nextProfileRunsCompleted = Math.max(1, toInt(prevProfile?.runsCompleted, 0) + 1);
  const nextLeaderboardEligible = nextProfileBest > 0;

  // Record player activity & commit run completion eligibility on store.users atomically.
  const activeUserAfterActivity = applyUserActivityUpdate(store, uid, nowMs);
  if (userLookup && (activeUserAfterActivity || prevUserRecord)) {
    const baseUser = activeUserAfterActivity ?? prevUserRecord!;
    store.users![userLookup.key] = {
      ...baseUser,
      hasCompletedRun: true,
      runsCount: nextUserRunsCount,
      bestScore: nextProfileBest,
      leaderboardEligible: nextLeaderboardEligible,
      ...(cleanRunId ? { lastCommittedRunId: cleanRunId } : {}),
      lastRunAtMs: nowMs,
    };
  }

  const nextProfile = sanitizeServerProfile(uid, cleanName, {
    ...(prevProfile ?? createServerDefaultProfile(uid, cleanName)),
    bestScore: nextProfileBest,
    bestDistance: nextProfileBestDistance,
    runsCompleted: nextProfileRunsCompleted,
    revision: (prevProfile?.revision ?? 0) + 1,
    updatedAtMs: nowMs,
  });
  store.profiles[uid] = nextProfile;

  // Canonical all-time Top 10: only overwrite the leaderboard entry when no entry exists or the score is strictly higher
  // and score > 0 (zero-score runs increment runsCount without creating a 0-score placeholder row).
  // Ties preserve the existing entry so the earliest achievement timestamp wins deterministically.
  const isNewBest = score > 0 && (!existing || score > existing.score);
  const avatarId = publicMeta.avatarId;
  const photoUrl = publicMeta.photoUrl;
  const country =
    payload.country !== undefined
      ? validateOnboardingCountry(payload.country) ?? publicMeta.country
      : publicMeta.country;

  const candidateEntry: LeaderboardEntry & { updatedAtMs: number; lastRunId?: string } = {
    userId: uid,
    runnerName: publicMeta.displayName ?? cleanName,
    profileImageMode: publicMeta.profileImageMode,
    avatarId,
    customAvatarUrl: publicMeta.customAvatarUrl,
    ...(publicMeta.avatarUpdatedAt ? { avatarUpdatedAt: publicMeta.avatarUpdatedAt } : {}),
    photoUrl,
    country,
    score,
    bestScore: score,
    distance,
    multiplier,
    sini,
    powerups,
    rekebots,
    characterId,
    updatedAtMs: nowMs,
    achievedAtMs: nowMs,
    ...(cleanRunId ? { lastRunId: cleanRunId } : {}),
  };

  if (publicMeta.hasUser && isNewBest) {
    store.leaderboard[uid] = candidateEntry;
  } else if (publicMeta.hasUser && existing) {
    // If leaderboard row somehow lagged behind profile.bestScore, heal it automatically.
    applyProfileBestToLeaderboardEntry(store, uid, nextProfile, cleanName, nowMs);
  } else if (publicMeta.hasUser && !existing && nextProfileBest > 0) {
    applyProfileBestToLeaderboardEntry(store, uid, nextProfile, cleanName, nowMs);
  }

  try {
    persistStore(true);
  } catch (err) {
    if (userLookup && prevUserRecord) {
      store.users![userLookup.key] = prevUserRecord;
    }
    if (hadLeaderboard && prevLeaderboard) {
      store.leaderboard[uid] = prevLeaderboard;
    } else {
      delete store.leaderboard[uid];
    }
    if (hadProfile && prevProfile) {
      store.profiles[uid] = prevProfile;
    } else {
      delete store.profiles[uid];
    }
    throw err;
  }

  return {
    submitted: isNewBest,
    isNewBest,
    entry: store.leaderboard[uid] ?? (existing ?? candidateEntry),
  };
}

function getEntryTieBreakMs(entry: LeaderboardEntry): number {
  const achieved = entry.achievedAtMs;
  if (typeof achieved === 'number' && Number.isFinite(achieved) && achieved > 0) {
    return achieved;
  }
  const updated = entry.updatedAtMs;
  if (typeof updated === 'number' && Number.isFinite(updated) && updated > 0) {
    return updated;
  }
  return Number.MAX_SAFE_INTEGER;
}

export function compareLeaderboardEntries(a: LeaderboardEntry, b: LeaderboardEntry): number {
  const aScore = Math.max(0, Math.floor(a.bestScore ?? a.score ?? 0));
  const bScore = Math.max(0, Math.floor(b.bestScore ?? b.score ?? 0));
  if (bScore !== aScore) {
    return bScore - aScore;
  }
  const aTs = getEntryTieBreakMs(a);
  const bTs = getEntryTieBreakMs(b);
  if (aTs !== bTs) {
    return aTs - bTs;
  }
  return String(a.userId).localeCompare(String(b.userId));
}

function shouldReplaceLeaderboardCandidate(prev: LeaderboardEntry, next: LeaderboardEntry): boolean {
  const nextScore = Math.max(0, Math.floor(next.bestScore ?? next.score ?? 0));
  const prevScore = Math.max(0, Math.floor(prev.bestScore ?? prev.score ?? 0));
  if (nextScore !== prevScore) {
    return nextScore > prevScore;
  }
  return getEntryTieBreakMs(next) < getEntryTieBreakMs(prev);
}

export function mergeLeaderboardEntries(
  primary: LeaderboardEntry[],
  secondary: LeaderboardEntry[],
  limitCount = LEADERBOARD_TOP_LIMIT,
  _nowMs: number = Date.now(),
): LeaderboardEntry[] {
  const byUser = new Map<string, LeaderboardEntry>();
  for (const entry of [...secondary, ...primary]) {
    if (!entry?.userId || !Number.isFinite(entry.score) || entry.score <= 0) {
      continue;
    }
    const prev = byUser.get(entry.userId);
    if (!prev || shouldReplaceLeaderboardCandidate(prev, entry)) {
      byUser.set(entry.userId, entry);
    }
  }
  return Array.from(byUser.values())
    .sort(compareLeaderboardEntries)
    .slice(0, limitCount);
}

export function listServerLeaderboard(
  limitCount = LEADERBOARD_TOP_LIMIT,
  _nowMs: number = Date.now(),
): LeaderboardEntry[] {
  const store = getStore();
  const byUser = new Map<string, LeaderboardEntry>();

  const includeFixtures = allowTestFixturesInLeaderboard();
  for (const entry of Object.values(store.leaderboard)) {
    if (!entry?.userId || !Number.isFinite(entry.score) || entry.score <= 0) {
      continue;
    }
    const publicMeta = lookupPublicUserLeaderboardMeta(store, entry.userId);
    // Guarantee only real registered accounts with a completed run appear on the global leaderboard.
    if (!publicMeta.hasUser) {
      continue;
    }
    const userLookup = resolveUserByTelegramIdOrUid(store, entry.userId);
    const profile = store.profiles[entry.userId];
    if (!isUserLeaderboardEligibleRecord(userLookup?.record, profile, entry)) {
      continue;
    }
    if (!includeFixtures && isSyntheticTestFixtureEntry(entry)) {
      continue;
    }
    byUser.set(entry.userId, {
      ...entry,
      runnerName: publicMeta.displayName ?? sanitizeDisplayName(entry.runnerName, 32),
      profileImageMode: publicMeta.profileImageMode,
      avatarId: publicMeta.avatarId,
      customAvatarUrl: publicMeta.customAvatarUrl,
      ...(publicMeta.avatarUpdatedAt ? { avatarUpdatedAt: publicMeta.avatarUpdatedAt } : {}),
      photoUrl: publicMeta.photoUrl,
      country: publicMeta.country ?? validateOnboardingCountry(entry.country ?? null),
    });
  }

  // Reconcile every registered account's canonical profile.bestScore so qualifying Top 10
  // players with at least 1 completed run are never dropped even if a leaderboard row lagged behind.
  const users = store.users ?? {};
  for (const user of Object.values(users)) {
    if (!user?.uid) continue;
    const profile = store.profiles[user.uid];
    if (!profile) continue;
    const bestScore = Math.max(0, Math.floor(profile.bestScore));
    if (bestScore <= 0) continue;
    if (!isUserLeaderboardEligibleRecord(user, profile, byUser.get(user.uid))) {
      continue;
    }

    const existing = byUser.get(user.uid);
    if (existing && existing.score >= bestScore) {
      continue;
    }

    const publicMeta = lookupPublicUserLeaderboardMeta(store, user.uid);
    const tsMs =
      typeof profile.updatedAtMs === 'number' && Number.isFinite(profile.updatedAtMs) && profile.updatedAtMs > 0
        ? profile.updatedAtMs
        : getEffectiveLastPlayedMs(user);
    byUser.set(user.uid, {
      userId: user.uid,
      runnerName:
        publicMeta.displayName ?? sanitizeDisplayName(existing?.runnerName || profile.displayName, 32),
      profileImageMode: publicMeta.profileImageMode,
      avatarId: publicMeta.avatarId,
      customAvatarUrl: publicMeta.customAvatarUrl,
      ...(publicMeta.avatarUpdatedAt ? { avatarUpdatedAt: publicMeta.avatarUpdatedAt } : {}),
      photoUrl: publicMeta.photoUrl,
      country: publicMeta.country ?? validateOnboardingCountry(existing?.country ?? null),
      score: bestScore,
      distance: Math.max(existing?.distance ?? 0, Math.max(0, Math.floor(profile.bestDistance))),
      multiplier: Math.max(1, existing?.multiplier ?? 1),
      sini: Math.max(0, existing?.sini ?? 0),
      powerups: Math.max(0, existing?.powerups ?? 0),
      rekebots: Math.max(0, existing?.rekebots ?? 0),
      characterId: VALID_RUNNERS.includes(profile.selectedRunner)
        ? profile.selectedRunner
        : existing?.characterId ?? 'abebe',
      updatedAtMs: tsMs || undefined,
      achievedAtMs: existing?.achievedAtMs ?? (tsMs || undefined),
    });
  }

  return Array.from(byUser.values())
    .sort(compareLeaderboardEntries)
    .slice(0, limitCount);
}


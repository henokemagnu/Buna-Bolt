import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { isValidMissionId } from '../src/game/missions.ts';
import {
  calculateFinalScore,
  clampUpgradeTier,
  DEFAULT_PLAYER_UPGRADES,
} from '../src/game/rules.ts';
import type { LeaderboardEntry, PlayerProfile, RunnerId } from '../src/game/types.ts';
import {
  getNameChangeCooldownStatus,
  getUtcWeekStartMs,
  isTimestampInUtcWeek,
  LEADERBOARD_TOP_LIMIT,
  normalizeAuthUsername,
  normalizeAuthUsernameKey,
  sanitizeAvatarOrPresetUrl,
  sanitizeLastNameChangedAt,
  validateOnboardingAge,
  validateOnboardingCountry,
  validateOnboardingGender,
  validateStrictAuthUsername,
  type OnboardingGender,
} from '../src/services/profileHelpers.ts';
import {
  normalizePhoneToE164,
  PHONE_AUTH_ERRORS,
  sanitizeE164Phone,
} from '../src/services/phoneFormat.ts';

const VALID_RUNNERS: RunnerId[] = ['abebe', 'selam', 'dawit'];
const STORE_PATH = path.resolve('.data/buna-bolt-store.json');

export interface ShopOrder {
  orderId: string;
  uid: string;
  packageId: string;
  currency: 'XTR';
  starsAmount: number;
  grantType: 'sini' | 'rekebot';
  grantAmount: number;
  status: 'pending' | 'paid' | 'failed';
  invoiceUrl?: string;
  telegramChargeId?: string;
  createdAtMs: number;
  paidAtMs?: number;
}

export interface BunaBoltUserRecord {
  uid: string;
  telegramId: string;
  displayName: string;
  name?: string;
  username: string | null;
  passwordHash?: string;
  photoUrl: string | null;
  phoneNumber?: string;
  age?: number;
  gender?: OnboardingGender;
  country?: string;
  language?: string;
  lastNameChangedAt?: string;
  authMethod?: 'telegram';
  createdAt: string;
}

export type PublicServerUserRecord = Omit<BunaBoltUserRecord, 'passwordHash'> & {
  hasPassword?: boolean;
};

export function toPublicServerUserRecord(record: BunaBoltUserRecord): PublicServerUserRecord {
  const { passwordHash, ...rest } = record;
  return {
    ...rest,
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

interface StoreData {
  users?: Record<string, BunaBoltUserRecord>;
  profiles: Record<string, PlayerProfile>;
  leaderboard: Record<string, LeaderboardEntry & { updatedAtMs: number; lastRunId?: string }>;
  shopOrders?: Record<string, ShopOrder>;
  processedChargeIds?: Record<string, string>;
  phoneToChat?: Record<string, PhoneToChatRecord>;
  botChats?: Record<string, BotChatRecord>;
  telegramPhoneVerifications?: Record<string, TelegramPhoneVerificationRecord>;
  processedWebhookUpdates?: number[];
}

const globalStore = globalThis as typeof globalThis & {
  __bunaBoltStore?: StoreData;
  __bunaBoltStoreLoaded?: boolean;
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
    completedMissionIds: [],
    powerUpLevels: {
      buna_magnet: 0,
      jebena_boost: 0,
      teff_shield: 0,
    },
    upgrades: { ...DEFAULT_PLAYER_UPGRADES },
    freeSurpriseBoxes: 0,
    missionStats: {
      totalDistance: 0,
      totalSini: 0,
      totalRekebots: 0,
      totalPowerups: 0,
      totalSlides: 0,
      totalJumps: 0,
      bestRunScore: 0,
    },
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
  const completedMissionIds = Array.from(
    new Set(missionsRaw.filter((id): id is string => typeof id === 'string' && isValidMissionId(id))),
  ).slice(0, 5000);

  const ms = input.missionStats && typeof input.missionStats === 'object' ? input.missionStats : base.missionStats;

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
    completedMissionIds,
    powerUpLevels: {
      buna_magnet: Math.max(0, Math.min(5, toInt(input.powerUpLevels?.buna_magnet, 0))),
      jebena_boost: Math.max(0, Math.min(5, toInt(input.powerUpLevels?.jebena_boost, 0))),
      teff_shield: Math.max(0, Math.min(5, toInt(input.powerUpLevels?.teff_shield, 0))),
    },
    upgrades: {
      multiplierSiniTier: clampUpgradeTier(input.upgrades?.multiplierSiniTier),
      surpriseBoxCadenceTier: clampUpgradeTier(input.upgrades?.surpriseBoxCadenceTier),
    },
    freeSurpriseBoxes: toInt(input.freeSurpriseBoxes, 0),
    missionStats: {
      totalDistance: toInt(ms.totalDistance, 0),
      totalSini: toInt(ms.totalSini, 0),
      totalRekebots: toInt(ms.totalRekebots, 0),
      totalPowerups: toInt(ms.totalPowerups, 0),
      totalSlides: toInt(ms.totalSlides, 0),
      totalJumps: toInt(ms.totalJumps, 0),
      bestRunScore: toInt(ms.bestRunScore, 0),
    },
  };
}

function getStore(): StoreData {
  if (!globalStore.__bunaBoltStoreLoaded) {
    globalStore.__bunaBoltStoreLoaded = true;
    try {
      if (fs.existsSync(STORE_PATH)) {
        const raw = fs.readFileSync(STORE_PATH, 'utf8');
        const parsed = JSON.parse(raw) as Partial<StoreData>;
        globalStore.__bunaBoltStore = {
          users: parsed.users && typeof parsed.users === 'object' ? parsed.users : {},
          profiles: parsed.profiles && typeof parsed.profiles === 'object' ? parsed.profiles : {},
          leaderboard: parsed.leaderboard && typeof parsed.leaderboard === 'object' ? parsed.leaderboard : {},
          shopOrders: parsed.shopOrders && typeof parsed.shopOrders === 'object' ? parsed.shopOrders : {},
          processedChargeIds:
            parsed.processedChargeIds && typeof parsed.processedChargeIds === 'object'
              ? parsed.processedChargeIds
              : {},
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
        };
      } else {
        globalStore.__bunaBoltStore = {
          users: {},
          profiles: {},
          leaderboard: {},
          shopOrders: {},
          processedChargeIds: {},
          phoneToChat: {},
          botChats: {},
          telegramPhoneVerifications: {},
          processedWebhookUpdates: [],
        };
      }
    } catch {
      globalStore.__bunaBoltStore = {
        users: {},
        profiles: {},
        leaderboard: {},
        shopOrders: {},
        processedChargeIds: {},
        phoneToChat: {},
        botChats: {},
        telegramPhoneVerifications: {},
        processedWebhookUpdates: [],
      };
    }
  }
  const store = (globalStore.__bunaBoltStore ??= {
    users: {},
    profiles: {},
    leaderboard: {},
    shopOrders: {},
    processedChargeIds: {},
    phoneToChat: {},
    botChats: {},
    telegramPhoneVerifications: {},
    processedWebhookUpdates: [],
  });
  store.users ??= {};
  store.shopOrders ??= {};
  store.processedChargeIds ??= {};
  store.phoneToChat ??= {};
  store.botChats ??= {};
  store.telegramPhoneVerifications ??= {};
  store.processedWebhookUpdates ??= [];
  return store;
}

function persistStore(throwOnError = false): void {
  const store = getStore();
  const tmp = `${STORE_PATH}.tmp`;
  try {
    fs.mkdirSync(path.dirname(STORE_PATH), { recursive: true });
    fs.writeFileSync(tmp, JSON.stringify(store), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmp, STORE_PATH);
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

export function createServerUserAccount(input: {
  telegramId: string;
  displayName: string;
  username: string | null | undefined;
  passwordHash?: string;
  photoUrl: string | null;
  phoneNumber: string | null | undefined;
  age?: number | string;
  gender?: unknown;
  country?: unknown;
  language?: unknown;
}): BunaBoltUserRecord {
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
  const record: BunaBoltUserRecord = {
    uid,
    telegramId: cleanId,
    displayName: trimmedName,
    name: trimmedName,
    username: validatedUsername,
    ...(typeof input.passwordHash === 'string' && input.passwordHash
      ? { passwordHash: input.passwordHash }
      : {}),
    photoUrl: sanitizeAvatarOrPresetUrl(input.photoUrl),
    phoneNumber: validatedPhone,
    ...(validatedAge !== undefined ? { age: validatedAge } : {}),
    ...(validatedGender ? { gender: validatedGender } : {}),
    ...(validatedCountry ? { country: validatedCountry } : {}),
    ...(cleanLanguage ? { language: cleanLanguage } : {}),
    authMethod: 'telegram',
    createdAt: new Date().toISOString(),
  };
  const hadProfile = Object.prototype.hasOwnProperty.call(store.profiles, uid);
  const prevProfile = hadProfile ? store.profiles[uid] : undefined;
  store.users[cleanId] = record;

  if (!hadProfile) {
    store.profiles[uid] = createServerDefaultProfile(uid, trimmedName);
  }
  try {
    persistStore(true);
  } catch (err) {
    delete store.users[cleanId];
    if (!hadProfile) {
      delete store.profiles[uid];
    } else if (prevProfile) {
      store.profiles[uid] = prevProfile;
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
    photoUrl: string | null;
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

  let validatedUsername: string | undefined;
  if (input.username !== undefined) {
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
    const existingUsernameCheck = validateStrictAuthUsername(existing?.username);
    if (!existingUsernameCheck.valid) {
      throw new UsernameRequiredError('Username is required and cannot be empty.');
    }
    validatedUsername = existingUsernameCheck.username;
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

  let validatedPhone: string | undefined;
  if (input.phoneNumber !== undefined) {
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
    const existingPhone = existing?.phoneNumber ? sanitizeE164Phone(existing.phoneNumber) : null;
    if (!existingPhone) {
      throw new PhoneRequiredError('Phone number is required and cannot be empty.');
    }
    validatedPhone = existingPhone;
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

  const resolvedPasswordHash =
    typeof input.passwordHash === 'string' && input.passwordHash
      ? input.passwordHash
      : existing?.passwordHash;
  const resolvedLanguage = cleanLanguage ?? existing?.language;

  const updated: BunaBoltUserRecord = {
    uid,
    telegramId: cleanId,
    displayName: trimmedName,
    name: trimmedName,
    username: validatedUsername,
    ...(resolvedPasswordHash ? { passwordHash: resolvedPasswordHash } : {}),
    photoUrl: sanitizeAvatarOrPresetUrl(input.photoUrl),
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
    createdAt: existing?.createdAt || new Date(nowMs).toISOString(),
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
    };
  }
  if (store.leaderboard[uid]) {
    store.leaderboard[uid] = {
      ...store.leaderboard[uid],
      runnerName: trimmedName,
      photoUrl: updated.photoUrl ?? null,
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


export function deleteServerUserByTelegramId(telegramId: string): void {
  const cleanId = String(telegramId).trim();
  if (!cleanId) return;
  const store = getStore();
  if (store.users?.[cleanId]) {
    delete store.users[cleanId];
    persistStore();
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

  if (mutated) {
    persistStore();
  }
}


export function getOrInitServerProfile(uid: string, displayName: string): PlayerProfile {
  const store = getStore();
  const existing = store.profiles[uid];
  if (existing) {
    return sanitizeServerProfile(uid, displayName, existing);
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
): PlayerProfile {
  const store = getStore();
  const hadProfile = Object.prototype.hasOwnProperty.call(store.profiles, uid);
  const prevProfile = hadProfile ? store.profiles[uid] : undefined;
  const clean = sanitizeServerProfile(uid, displayNameFallback, incoming);
  store.profiles[uid] = clean;
  try {
    persistStore(true);
  } catch (err) {
    if (hadProfile && prevProfile) {
      store.profiles[uid] = prevProfile;
    } else {
      delete store.profiles[uid];
    }
    throw err;
  }
  return clean;
}

export function resetServerProfileAndScore(uid: string, displayName: string): PlayerProfile {
  const store = getStore();
  const hadProfile = Object.prototype.hasOwnProperty.call(store.profiles, uid);
  const prevProfile = store.profiles[uid];
  const hadLeaderboard = Object.prototype.hasOwnProperty.call(store.leaderboard, uid);
  const prevLeaderboard = store.leaderboard[uid];

  // Reset only gameplay progress & leaderboard entry; preserve store.users identity untouched.
  const fresh = createServerDefaultProfile(uid, displayName);
  store.profiles[uid] = fresh;
  delete store.leaderboard[uid];

  try {
    persistStore(true);
  } catch (err) {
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

function lookupPublicUserLeaderboardMeta(
  store: StoreData,
  uid: string,
): { photoUrl: string | null; country: string | null } {
  const users = store.users ?? {};
  const tgKey = uid.startsWith('tg_') ? uid.slice(3) : uid;
  let user: BunaBoltUserRecord | undefined = users[tgKey];
  if (!user) {
    user = Object.values(users).find((u) => u?.uid === uid);
  }
  return {
    photoUrl: sanitizeAvatarOrPresetUrl(user?.photoUrl ?? null),
    country: validateOnboardingCountry(user?.country ?? null),
  };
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
  const weekStartMs = getUtcWeekStartMs(nowMs);
  const existing = store.leaderboard[uid];
  const existingInCurrentWeek = existing ? isTimestampInUtcWeek(existing.updatedAtMs, weekStartMs) : false;

  if (existing && cleanRunId && existing.lastRunId === cleanRunId) {
    return { submitted: false, isNewBest: false, duplicate: true, entry: existing };
  }

  const hadProfile = Object.prototype.hasOwnProperty.call(store.profiles, uid);
  const prevProfile = hadProfile ? store.profiles[uid] : undefined;
  const existingProfileBest = prevProfile?.bestScore ?? 0;
  const existingProfileBestDistance = prevProfile?.bestDistance ?? 0;
  const nextProfileBest = Math.max(existingProfileBest, score);
  const nextProfileBestDistance = Math.max(existingProfileBestDistance, distance);
  const profileNeedsBestUpdate =
    nextProfileBest > existingProfileBest || nextProfileBestDistance > existingProfileBestDistance;

  // Only overwrite the leaderboard entry when no current-week entry exists or the score is strictly higher.
  const shouldUpdateLeaderboard = !existing || !existingInCurrentWeek || score > existing.score;
  if (!shouldUpdateLeaderboard) {
    if (profileNeedsBestUpdate) {
      const updatedProfile = sanitizeServerProfile(uid, cleanName, {
        ...(prevProfile ?? createServerDefaultProfile(uid, cleanName)),
        bestScore: nextProfileBest,
        bestDistance: nextProfileBestDistance,
      });
      store.profiles[uid] = updatedProfile;
      try {
        persistStore(true);
      } catch (err) {
        if (hadProfile && prevProfile) {
          store.profiles[uid] = prevProfile;
        } else {
          delete store.profiles[uid];
        }
        throw err;
      }
    }
    return { submitted: false, isNewBest: false, entry: existing };
  }

  const publicMeta = lookupPublicUserLeaderboardMeta(store, uid);
  const photoUrl =
    payload.photoUrl !== undefined
      ? sanitizeAvatarOrPresetUrl(payload.photoUrl) ?? publicMeta.photoUrl
      : publicMeta.photoUrl;
  const country =
    payload.country !== undefined
      ? validateOnboardingCountry(payload.country) ?? publicMeta.country
      : publicMeta.country;

  const nextEntry: LeaderboardEntry & { updatedAtMs: number; lastRunId?: string } = {
    userId: uid,
    runnerName: cleanName,
    photoUrl,
    country,
    score,
    distance,
    multiplier,
    sini,
    powerups,
    rekebots,
    characterId,
    updatedAtMs: nowMs,
    ...(cleanRunId ? { lastRunId: cleanRunId } : {}),
  };

  const hadLeaderboard = Object.prototype.hasOwnProperty.call(store.leaderboard, uid);
  const prevLeaderboard = hadLeaderboard ? store.leaderboard[uid] : undefined;

  store.leaderboard[uid] = nextEntry;
  if (profileNeedsBestUpdate || !hadProfile) {
    store.profiles[uid] = sanitizeServerProfile(uid, cleanName, {
      ...(prevProfile ?? createServerDefaultProfile(uid, cleanName)),
      bestScore: nextProfileBest,
      bestDistance: nextProfileBestDistance,
    });
  }

  try {
    persistStore(true);
  } catch (err) {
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
    submitted: true,
    isNewBest: !existingInCurrentWeek || score > existing.score,
    entry: nextEntry,
  };
}

export function mergeLeaderboardEntries(
  primary: LeaderboardEntry[],
  secondary: LeaderboardEntry[],
  limitCount = LEADERBOARD_TOP_LIMIT,
  nowMs: number = Date.now(),
): LeaderboardEntry[] {
  const weekStartMs = getUtcWeekStartMs(nowMs);
  const byUser = new Map<string, LeaderboardEntry>();
  for (const entry of [...secondary, ...primary]) {
    if (
      entry.updatedAtMs !== undefined &&
      !isTimestampInUtcWeek(entry.updatedAtMs, weekStartMs)
    ) {
      continue;
    }
    const prev = byUser.get(entry.userId);
    if (!prev || entry.score > prev.score) {
      byUser.set(entry.userId, entry);
    }
  }
  return Array.from(byUser.values())
    .sort((a, b) => b.score - a.score)
    .slice(0, limitCount);
}

export function listServerLeaderboard(
  limitCount = LEADERBOARD_TOP_LIMIT,
  nowMs: number = Date.now(),
): LeaderboardEntry[] {
  const store = getStore();
  const weekStartMs = getUtcWeekStartMs(nowMs);
  return Object.values(store.leaderboard)
    .filter((entry) => isTimestampInUtcWeek(entry.updatedAtMs, weekStartMs))
    .map((entry) => {
      const publicMeta = lookupPublicUserLeaderboardMeta(store, entry.userId);
      return {
        ...entry,
        photoUrl: sanitizeAvatarOrPresetUrl(entry.photoUrl ?? null) ?? publicMeta.photoUrl,
        country: validateOnboardingCountry(entry.country ?? null) ?? publicMeta.country,
      };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, limitCount);
}

export function createShopOrder(params: {
  orderId: string;
  uid: string;
  packageId: string;
  starsAmount: number;
  grantType: 'sini' | 'rekebot';
  grantAmount: number;
  invoiceUrl?: string;
}): ShopOrder {
  const store = getStore();
  const order: ShopOrder = {
    orderId: params.orderId,
    uid: params.uid,
    packageId: params.packageId,
    currency: 'XTR',
    starsAmount: toInt(params.starsAmount, 0),
    grantType: params.grantType,
    grantAmount: toInt(params.grantAmount, 0),
    status: 'pending',
    invoiceUrl: params.invoiceUrl,
    createdAtMs: Date.now(),
  };
  store.shopOrders![order.orderId] = order;
  persistStore();
  return order;
}

export function setShopOrderInvoiceUrl(orderId: string, invoiceUrl: string): ShopOrder | null {
  const store = getStore();
  const order = store.shopOrders![orderId];
  if (!order) return null;
  order.invoiceUrl = invoiceUrl;
  persistStore();
  return order;
}

export function markShopOrderFailed(orderId: string): void {
  const store = getStore();
  const order = store.shopOrders![orderId];
  if (!order || order.status === 'paid') return;
  order.status = 'failed';
  persistStore();
}

export function getShopOrder(orderId: string): ShopOrder | null {
  const store = getStore();
  return store.shopOrders![orderId] ?? null;
}

/**
 * Idempotently fulfills a paid Telegram Stars order and credits the buyer's server profile.
 * Replays using the same telegramChargeId or already-paid orderId never double-credit.
 */
export function fulfillShopOrder(params: {
  orderId: string;
  telegramChargeId: string;
  currency: string;
  totalAmount: number;
}): { ok: boolean; alreadyProcessed?: boolean; order?: ShopOrder; profile?: PlayerProfile; reason?: string } {
  const store = getStore();
  const chargeId = params.telegramChargeId.trim();
  if (!chargeId) {
    return { ok: false, reason: 'Missing telegram_payment_charge_id' };
  }

  const existingOrderId = store.processedChargeIds![chargeId];
  if (existingOrderId) {
    const existingOrder = store.shopOrders![existingOrderId];
    const existingProfile = existingOrder ? store.profiles[existingOrder.uid] : undefined;
    return { ok: true, alreadyProcessed: true, order: existingOrder, profile: existingProfile };
  }

  const order = store.shopOrders![params.orderId];
  if (!order) {
    return { ok: false, reason: 'Order not found' };
  }
  if (order.status === 'paid') {
    return {
      ok: true,
      alreadyProcessed: true,
      order,
      profile: store.profiles[order.uid],
    };
  }
  if (params.currency !== 'XTR' || params.totalAmount !== order.starsAmount) {
    return { ok: false, reason: 'Payment currency or amount mismatch' };
  }

  const currentProfile = getOrInitServerProfile(order.uid, 'Telegram Runner');
  const updatedProfile: PlayerProfile =
    order.grantType === 'sini'
      ? { ...currentProfile, totalSini: currentProfile.totalSini + order.grantAmount }
      : { ...currentProfile, totalRekebots: currentProfile.totalRekebots + order.grantAmount };

  store.profiles[order.uid] = sanitizeServerProfile(
    order.uid,
    currentProfile.displayName,
    updatedProfile,
  );
  order.status = 'paid';
  order.telegramChargeId = chargeId;
  order.paidAtMs = Date.now();
  store.processedChargeIds![chargeId] = order.orderId;
  persistStore();

  return { ok: true, order, profile: store.profiles[order.uid] };
}

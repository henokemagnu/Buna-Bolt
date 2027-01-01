import { COUNTRY_DIAL_CODES } from '../data/countryDialCodes.ts';

export const TELEGRAM_BOT_URL = 'https://t.me/bunaboltgame';
export const DEFAULT_PROFILE_ICON_URL = '/assets/aistudio/image_e072499a.png';

export const TELEGRAM_AUTH_ERRORS = {
  NO_ACCOUNT_FOR_TELEGRAM:
    'No Buna Bolt account found for your Telegram account. Please Sign-Up.',
  ACCOUNT_EXISTS_FOR_TELEGRAM:
    'An account already exists with this Telegram account.',
} as const;

export const ONBOARDING_MIN_AGE = 5;
export const ONBOARDING_MAX_AGE = 120;

export const GENDER_OPTIONS = [
  'Male',
  'Female',
  'Other / Prefer not to say',
] as const;

export type OnboardingGender = (typeof GENDER_OPTIONS)[number];

export interface CountryOption {
  code: string;
  name: string;
  flag: string;
}

export const DEFAULT_COUNTRY_NAME = 'Ethiopia';

export const COUNTRY_OPTIONS: readonly CountryOption[] = [
  ...COUNTRY_DIAL_CODES.map((entry) => ({
    code: entry.iso,
    name: entry.name,
    flag: entry.flag,
  })),
  { code: 'OTHER', name: 'Other', flag: '🌍' },
];


export function validateOnboardingAge(
  raw: string | number,
): { valid: true; age: number } | { valid: false; error: string } {
  const text = typeof raw === 'number' ? String(raw) : raw.trim();
  if (!text) {
    return { valid: false, error: 'Please enter your age.' };
  }
  if (!/^\d+$/.test(text)) {
    return {
      valid: false,
      error: `Please enter a whole number between ${ONBOARDING_MIN_AGE} and ${ONBOARDING_MAX_AGE}.`,
    };
  }
  const parsed = Number.parseInt(text, 10);
  if (!Number.isInteger(parsed) || parsed < ONBOARDING_MIN_AGE || parsed > ONBOARDING_MAX_AGE) {
    return {
      valid: false,
      error: `Age must be between ${ONBOARDING_MIN_AGE} and ${ONBOARDING_MAX_AGE}.`,
    };
  }
  return { valid: true, age: parsed };
}

export function validateOnboardingGender(raw: unknown): OnboardingGender | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return GENDER_OPTIONS.find((opt) => opt === trimmed) ?? null;
}

export function validateOnboardingCountry(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const lower = trimmed.toLowerCase();
  const match = COUNTRY_OPTIONS.find(
    (c) => c.name.toLowerCase() === lower || c.code.toLowerCase() === lower,
  );
  return match ? match.name : null;
}

export const AUTH_USERNAME_REGEX = /^[a-z][a-z0-9._]{2,29}$/;
export const AUTH_USERNAME_ERROR =
  'Username must be 3–30 characters, start with a lowercase letter (a–z), and use only letters, numbers, . or _.';

export const PASSWORD_MIN_LENGTH = 8;
export const AUTH_PASSWORD_RULE_ERROR =
  'Password must be at least 8 characters with at least 1 uppercase letter (A–Z) and 1 number (0–9).';

export interface PasswordRuleStatus {
  minLength: boolean;
  hasUppercase: boolean;
  hasNumber: boolean;
  isValid: boolean;
}

export function normalizeAuthUsername(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().replace(/^@+/, '').toLowerCase();
}

export function normalizeAuthUsernameKey(raw: unknown): string {
  return normalizeAuthUsername(raw);
}

export function validateStrictAuthUsername(
  raw: unknown,
):
  | { valid: true; username: string }
  | { valid: false; code: 'USERNAME_REQUIRED' | 'USERNAME_INVALID'; error: string } {
  if (typeof raw !== 'string' || !raw.trim()) {
    return { valid: false, code: 'USERNAME_REQUIRED', error: 'Please enter a username.' };
  }
  const cleaned = normalizeAuthUsername(raw);
  if (!cleaned) {
    return { valid: false, code: 'USERNAME_REQUIRED', error: 'Please enter a username.' };
  }
  if (!AUTH_USERNAME_REGEX.test(cleaned)) {
    return { valid: false, code: 'USERNAME_INVALID', error: AUTH_USERNAME_ERROR };
  }
  return { valid: true, username: cleaned };
}

export function validateOptionalAuthUsername(
  raw: unknown,
): { valid: true; username: string | null } | { valid: false; error: string } {
  if (raw === undefined || raw === null) {
    return { valid: true, username: null };
  }
  if (typeof raw !== 'string') {
    return { valid: false, error: AUTH_USERNAME_ERROR };
  }
  if (raw.trim() === '') {
    return { valid: true, username: null };
  }
  const cleaned = normalizeAuthUsername(raw);
  if (!cleaned || !AUTH_USERNAME_REGEX.test(cleaned)) {
    return { valid: false, error: AUTH_USERNAME_ERROR };
  }
  return { valid: true, username: cleaned };
}

export function checkPasswordRules(raw: string): PasswordRuleStatus {
  const str = typeof raw === 'string' ? raw : '';
  const minLength = str.length >= PASSWORD_MIN_LENGTH;
  const hasUppercase = /[A-Z]/.test(str);
  const hasNumber = /[0-9]/.test(str);
  return {
    minLength,
    hasUppercase,
    hasNumber,
    isValid: minLength && hasUppercase && hasNumber,
  };
}

export function validateStrictAuthPassword(
  raw: unknown,
):
  | { valid: true; password: string }
  | { valid: false; code: 'PASSWORD_REQUIRED' | 'WEAK_PASSWORD'; error: string } {
  if (typeof raw !== 'string' || raw === '') {
    return { valid: false, code: 'PASSWORD_REQUIRED', error: AUTH_PASSWORD_RULE_ERROR };
  }
  if (raw.length > 128) {
    return {
      valid: false,
      code: 'WEAK_PASSWORD',
      error: 'Password must be 128 characters or less.',
    };
  }
  const rules = checkPasswordRules(raw);
  if (!rules.isValid) {
    return { valid: false, code: 'WEAK_PASSWORD', error: AUTH_PASSWORD_RULE_ERROR };
  }
  return { valid: true, password: raw };
}

export function validateOptionalAuthPassword(
  raw: unknown,
): { valid: true; password: string | null } | { valid: false; error: string } {
  if (raw === undefined || raw === null || raw === '') {
    return { valid: true, password: null };
  }
  return validateStrictAuthPassword(raw);
}

export function sanitizeAvatarPhotoUrl(_raw: unknown): string | null {
  // Telegram profile photos (https://t.me/...) and arbitrary external URLs are strictly blocked.
  return null;
}

import {
  CEREMONY_AVATAR_IDS,
  ETHIOPIAN_COFFEE_CEREMONY_AVATARS,
  getCeremonyAvatarDataUrlById,
  getCeremonyAvatarIdByDataUrl,
  isValidCeremonyAvatarId,
  type CeremonyAvatarId,
  type PresetAvatarOption,
} from './coffeeCeremonyAvatars.ts';

export {
  CEREMONY_AVATAR_IDS,
  getCeremonyAvatarDataUrlById,
  getCeremonyAvatarIdByDataUrl,
  isValidCeremonyAvatarId,
};
export type { CeremonyAvatarId, PresetAvatarOption };

export type ProfileImageMode = 'preset' | 'custom';
export const CUSTOM_AVATAR_MAX_CHARS = 120_000;
const CUSTOM_AVATAR_DATA_URL_RE = /^data:image\/(webp|jpeg);base64,([A-Za-z0-9+/=]{16,})$/i;

export const PRESET_AVATARS: readonly PresetAvatarOption[] = ETHIOPIAN_COFFEE_CEREMONY_AVATARS;

export function isPresetAvatarDataUrl(raw: unknown): boolean {
  return getCeremonyAvatarIdByDataUrl(raw) !== null;
}

/**
 * Resolves a strict in-game ceremony `avatarId` from either an explicit ID
 * or a matching bundled ceremony preset data URL. Rejects Telegram photo URLs
 * and custom uploaded images.
 */
export function sanitizeAvatarId(raw: unknown): CeremonyAvatarId | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (isValidCeremonyAvatarId(trimmed)) {
    return trimmed;
  }
  return getCeremonyAvatarIdByDataUrl(trimmed);
}

export function sanitizeAvatarOrPresetUrl(raw: unknown): string | null {
  const id = sanitizeAvatarId(raw);
  return id ? getCeremonyAvatarDataUrlById(id) : null;
}

/**
 * Validates a client-cropped custom profile picture data URI.
 * Only allows compressed raster WebP or JPEG data URIs within size caps;
 * strictly blocks external HTTP(S)/tg:// URLs, SVG data URIs, and javascript: URIs.
 */
export function sanitizeCustomAvatarDataUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > CUSTOM_AVATAR_MAX_CHARS) return null;
  const match = CUSTOM_AVATAR_DATA_URL_RE.exec(trimmed);
  if (!match) return null;
  const mimeSubtype = match[1].toLowerCase();
  const base64Body = match[2];
  return `data:image/${mimeSubtype};base64,${base64Body}`;
}

export function sanitizeProfileImageMode(
  raw: unknown,
  hasValidCustomAvatar = false,
): ProfileImageMode {
  if (raw === 'custom' && hasValidCustomAvatar) return 'custom';
  if (raw === 'preset') return 'preset';
  return hasValidCustomAvatar ? 'custom' : 'preset';
}

export function sanitizeAvatarUpdatedAt(raw: unknown): number | undefined {
  const num = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(num) || num <= 0) return undefined;
  return Math.floor(num);
}

export function resolveInGameAvatar(input?: {
  profileImageMode?: unknown;
  avatarId?: unknown;
  customAvatarUrl?: unknown;
  photoUrl?: unknown;
} | null): {
  profileImageMode: ProfileImageMode;
  avatarId: CeremonyAvatarId | null;
  customAvatarUrl: string | null;
  displayUrl: string | null;
} {
  if (!input || typeof input !== 'object') {
    return {
      profileImageMode: 'preset',
      avatarId: null,
      customAvatarUrl: null,
      displayUrl: null,
    };
  }
  const explicitCustom = sanitizeCustomAvatarDataUrl(input.customAvatarUrl);
  const photoAsCustom =
    input.customAvatarUrl === undefined ? sanitizeCustomAvatarDataUrl(input.photoUrl) : null;
  const validCustom = explicitCustom ?? photoAsCustom;
  const validPresetId = sanitizeAvatarId(
    input.avatarId !== undefined ? input.avatarId : input.photoUrl,
  );

  if (input.profileImageMode === 'custom' && validCustom) {
    return {
      profileImageMode: 'custom',
      avatarId: null,
      customAvatarUrl: validCustom,
      displayUrl: validCustom,
    };
  }
  if (input.profileImageMode === 'preset') {
    return {
      profileImageMode: 'preset',
      avatarId: validPresetId,
      customAvatarUrl: null,
      displayUrl: validPresetId ? getCeremonyAvatarDataUrlById(validPresetId) : null,
    };
  }
  if (validCustom && !validPresetId) {
    return {
      profileImageMode: 'custom',
      avatarId: null,
      customAvatarUrl: validCustom,
      displayUrl: validCustom,
    };
  }
  if (validPresetId) {
    return {
      profileImageMode: 'preset',
      avatarId: validPresetId,
      customAvatarUrl: null,
      displayUrl: getCeremonyAvatarDataUrlById(validPresetId),
    };
  }
  return {
    profileImageMode: 'preset',
    avatarId: null,
    customAvatarUrl: null,
    displayUrl: null,
  };
}

export function resolveInGameAvatarDisplayUrl(input?: {
  profileImageMode?: unknown;
  avatarId?: unknown;
  customAvatarUrl?: unknown;
  photoUrl?: unknown;
} | null): string | null {
  return resolveInGameAvatar(input).displayUrl;
}

export const NAME_CHANGE_COOLDOWN_DAYS = 7;
export const NAME_CHANGE_COOLDOWN_MS = NAME_CHANGE_COOLDOWN_DAYS * 24 * 60 * 60 * 1000;

export interface NameChangeCooldownStatus {
  locked: boolean;
  remainingMs: number;
  remainingDays: number;
  nextAvailableAtIso: string | null;
  message: string | null;
}

export function sanitizeLastNameChangedAt(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const ts = new Date(trimmed).getTime();
  if (!Number.isFinite(ts) || ts <= 0) return undefined;
  return new Date(ts).toISOString();
}

export function getNameChangeCooldownStatus(
  lastNameChangedAt: string | null | undefined,
  nowMs: number = Date.now(),
): NameChangeCooldownStatus {
  const validIso = sanitizeLastNameChangedAt(lastNameChangedAt);
  if (!validIso) {
    return {
      locked: false,
      remainingMs: 0,
      remainingDays: 0,
      nextAvailableAtIso: null,
      message: null,
    };
  }
  const changedAtMs = new Date(validIso).getTime();
  const elapsedMs = nowMs - changedAtMs;
  if (elapsedMs >= NAME_CHANGE_COOLDOWN_MS) {
    return {
      locked: false,
      remainingMs: 0,
      remainingDays: 0,
      nextAvailableAtIso: null,
      message: null,
    };
  }
  const remainingMs = NAME_CHANGE_COOLDOWN_MS - Math.max(0, elapsedMs);
  const remainingDays = Math.max(1, Math.ceil(remainingMs / (24 * 60 * 60 * 1000)));
  const nextAvailableAtIso = new Date(changedAtMs + NAME_CHANGE_COOLDOWN_MS).toISOString();
  const unit = remainingDays === 1 ? 'day' : 'days';
  return {
    locked: true,
    remainingMs,
    remainingDays,
    nextAvailableAtIso,
    message: `You can change your name once every 7 days. Next change available in ${remainingDays} ${unit}.`,
  };
}

export function buildTelegramInitialDisplayName(
  user?: { first_name?: unknown; last_name?: unknown } | null,
): string {
  if (!user || typeof user !== 'object') return '';
  const first = typeof user.first_name === 'string' ? user.first_name.trim() : '';
  const last = typeof user.last_name === 'string' ? user.last_name.trim() : '';
  return [first, last].filter(Boolean).join(' ').replace(/\s+/g, ' ').slice(0, 40);
}


const CAPTCHA_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateDeleteAccountCaptchaCode(
  length = 4,
  rng: () => number = Math.random,
): string {
  let code = '';
  for (let i = 0; i < length; i++) {
    const idx = Math.floor(rng() * CAPTCHA_ALPHABET.length) % CAPTCHA_ALPHABET.length;
    code += CAPTCHA_ALPHABET[idx];
  }
  return code;
}

export function validateDeleteAccountCaptchaInput(expectedCode: string, userInput: string): boolean {
  const expected = expectedCode.trim().toUpperCase();
  const actual = userInput.trim().toUpperCase();
  return expected.length === 4 && actual === expected;
}

export const LEADERBOARD_TOP_LIMIT = 10;
export const LEADERBOARD_WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Computes the UTC timestamp (ms) of Monday 00:00:00.000 UTC
 * for the weekly leaderboard window containing `nowMs`.
 */
export function getUtcWeekStartMs(nowMs: number = Date.now()): number {
  const d = new Date(nowMs);
  const utcDay = d.getUTCDay(); // 0 = Sun, 1 = Mon, ... 6 = Sat
  const daysSinceMonday = (utcDay + 6) % 7;
  return Date.UTC(
    d.getUTCFullYear(),
    d.getUTCMonth(),
    d.getUTCDate() - daysSinceMonday,
    0,
    0,
    0,
    0,
  );
}

export function isTimestampInUtcWeek(tsMs: unknown, weekStartMs: number): boolean {
  const num = typeof tsMs === 'number' ? tsMs : Number(tsMs);
  if (!Number.isFinite(num) || num <= 0) return false;
  return num >= weekStartMs && num < weekStartMs + LEADERBOARD_WEEK_MS;
}

export function getCountryIsoCode(country?: string | null): string | null {
  if (typeof country !== 'string') return null;
  const trimmed = country.trim();
  if (!trimmed) return null;
  const lower = trimmed.toLowerCase();
  const match = COUNTRY_OPTIONS.find(
    (c) => c.name.toLowerCase() === lower || c.code.toLowerCase() === lower,
  );
  if (!match || !/^[A-Z]{2}$/.test(match.code)) return null;
  return match.code;
}

export function getCountryFlagEmoji(country?: string | null): string {
  if (typeof country !== 'string') return '🌍';
  const trimmed = country.trim();
  if (!trimmed) return '🌍';
  const lower = trimmed.toLowerCase();
  const match = COUNTRY_OPTIONS.find(
    (c) => c.name.toLowerCase() === lower || c.code.toLowerCase() === lower,
  );
  return match ? match.flag : '🌍';
}


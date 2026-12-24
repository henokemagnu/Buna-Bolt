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
  { code: 'ET', name: 'Ethiopia', flag: '🇪🇹' },
  { code: 'US', name: 'United States', flag: '🇺🇸' },
  { code: 'GB', name: 'United Kingdom', flag: '🇬🇧' },
  { code: 'CA', name: 'Canada', flag: '🇨🇦' },
  { code: 'KE', name: 'Kenya', flag: '🇰🇪' },
  { code: 'UG', name: 'Uganda', flag: '🇺🇬' },
  { code: 'TZ', name: 'Tanzania', flag: '🇹🇿' },
  { code: 'RW', name: 'Rwanda', flag: '🇷🇼' },
  { code: 'DJ', name: 'Djibouti', flag: '🇩🇯' },
  { code: 'SO', name: 'Somalia', flag: '🇸🇴' },
  { code: 'ER', name: 'Eritrea', flag: '🇪🇷' },
  { code: 'SD', name: 'Sudan', flag: '🇸🇩' },
  { code: 'SS', name: 'South Sudan', flag: '🇸🇸' },
  { code: 'EG', name: 'Egypt', flag: '🇪🇬' },
  { code: 'NG', name: 'Nigeria', flag: '🇳🇬' },
  { code: 'GH', name: 'Ghana', flag: '🇬🇭' },
  { code: 'ZA', name: 'South Africa', flag: '🇿🇦' },
  { code: 'AE', name: 'United Arab Emirates', flag: '🇦🇪' },
  { code: 'SA', name: 'Saudi Arabia', flag: '🇸🇦' },
  { code: 'QA', name: 'Qatar', flag: '🇶🇦' },
  { code: 'KW', name: 'Kuwait', flag: '🇰🇼' },
  { code: 'DE', name: 'Germany', flag: '🇩🇪' },
  { code: 'FR', name: 'France', flag: '🇫🇷' },
  { code: 'IT', name: 'Italy', flag: '🇮🇹' },
  { code: 'ES', name: 'Spain', flag: '🇪🇸' },
  { code: 'NL', name: 'Netherlands', flag: '🇳🇱' },
  { code: 'SE', name: 'Sweden', flag: '🇸🇪' },
  { code: 'NO', name: 'Norway', flag: '🇳🇴' },
  { code: 'CH', name: 'Switzerland', flag: '🇨🇭' },
  { code: 'AU', name: 'Australia', flag: '🇦🇺' },
  { code: 'IN', name: 'India', flag: '🇮🇳' },
  { code: 'CN', name: 'China', flag: '🇨🇳' },
  { code: 'JP', name: 'Japan', flag: '🇯🇵' },
  { code: 'BR', name: 'Brazil', flag: '🇧🇷' },
  { code: 'TR', name: 'Turkey', flag: '🇹🇷' },
  { code: 'OTHER', name: 'Other', flag: '🌍' },
];

const ALLOWED_DATA_IMAGE_REGEX = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
const MAX_AVATAR_DATA_URL_LENGTH = 55_000;
const MAX_AVATAR_HTTPS_LENGTH = 500;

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
  const match = COUNTRY_OPTIONS.find((c) => c.name === trimmed);
  return match ? match.name : null;
}

export function sanitizeAvatarPhotoUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith('data:')) {
    if (trimmed.length > MAX_AVATAR_DATA_URL_LENGTH) return null;
    return ALLOWED_DATA_IMAGE_REGEX.test(trimmed) ? trimmed : null;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    return parsed.toString().slice(0, MAX_AVATAR_HTTPS_LENGTH);
  } catch {
    return null;
  }
}

export interface PresetAvatarOption {
  id: string;
  label: string;
  dataUrl: string;
}

function makePresetSvgDataUrl(bgTop: string, bgBottom: string, emoji: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${bgTop}"/><stop offset="100%" stop-color="${bgBottom}"/></linearGradient></defs><rect width="120" height="120" rx="60" fill="url(#g)"/><text x="60" y="76" font-size="58" text-anchor="middle">${emoji}</text></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

export const PRESET_AVATARS: readonly PresetAvatarOption[] = [
  { id: 'coffee', label: 'Buna', dataUrl: makePresetSvgDataUrl('#d97706', '#451a03', '☕') },
  { id: 'bolt', label: 'Bolt', dataUrl: makePresetSvgDataUrl('#f59e0b', '#78350f', '⚡') },
  { id: 'runner', label: 'Runner', dataUrl: makePresetSvgDataUrl('#b45309', '#291205', '🏃') },
  { id: 'star', label: 'Champion', dataUrl: makePresetSvgDataUrl('#ca8a04', '#422006', '🌟') },
];

export function isPresetAvatarDataUrl(raw: unknown): boolean {
  if (typeof raw !== 'string') return false;
  return PRESET_AVATARS.some((preset) => preset.dataUrl === raw);
}

export function sanitizeAvatarOrPresetUrl(raw: unknown): string | null {
  if (isPresetAvatarDataUrl(raw)) return raw as string;
  return sanitizeAvatarPhotoUrl(raw);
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

export function formatSignupBotVerificationMessage(code: string): string {
  const cleanCode = String(code).trim();
  return `Your Buna Bolt verification code is: ${cleanCode}. If you didn't request this, you can safely ignore this message.`;
}

export function isValidSignupVerificationCodeFormat(raw: unknown): boolean {
  return typeof raw === 'string' && /^\d{6}$/.test(raw.trim());
}

export const SIGNUP_CODE_COOLDOWN_SECONDS = 60;
export const SIGNUP_CODE_COOLDOWN_MS = SIGNUP_CODE_COOLDOWN_SECONDS * 1000;
export const SIGNUP_CODE_COOLDOWN_STORAGE_KEY = 'buna_bolt_signup_code_cooldown_v1';
export const SIGNUP_CODE_MISMATCH_MESSAGE =
  'Incorrect verification code. Please check the 6-digit code sent by the bot.';
export const SIGNUP_CODE_EXPIRED_MESSAGE =
  'Verification code expired. Please tap Resend 6-Digit Code.';

export interface SignupCodeCooldownRecord {
  telegramId: string;
  sentAtMs: number;
  expiresAtMs: number;
}

interface CooldownStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?: (key: string) => void;
}

function getCooldownStorage(override?: CooldownStorageLike): CooldownStorageLike | null {
  if (override) return override;
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export function computeRemainingCooldownSeconds(
  expiresAtMs: number | null | undefined,
  nowMs: number = Date.now(),
): number {
  if (typeof expiresAtMs !== 'number' || !Number.isFinite(expiresAtMs) || expiresAtMs <= nowMs) {
    return 0;
  }
  return Math.min(SIGNUP_CODE_COOLDOWN_SECONDS, Math.ceil((expiresAtMs - nowMs) / 1000));
}

export function saveSignupCodeCooldown(
  telegramId: string,
  sentAtMs: number,
  expiresAtMs: number,
  storageOverride?: CooldownStorageLike,
): void {
  const cleanTgId = String(telegramId ?? '').trim();
  const storage = getCooldownStorage(storageOverride);
  if (!cleanTgId || !storage) return;
  try {
    const raw = storage.getItem(SIGNUP_CODE_COOLDOWN_STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as Record<string, SignupCodeCooldownRecord>) : {};
    const map = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    map[cleanTgId] = { telegramId: cleanTgId, sentAtMs, expiresAtMs };
    storage.setItem(SIGNUP_CODE_COOLDOWN_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage errors
  }
}

export function loadSignupCodeCooldown(
  telegramId: string,
  nowMs: number = Date.now(),
  storageOverride?: CooldownStorageLike,
): (SignupCodeCooldownRecord & { remainingSeconds: number }) | null {
  const cleanTgId = String(telegramId ?? '').trim();
  const storage = getCooldownStorage(storageOverride);
  if (!cleanTgId || !storage) return null;
  try {
    const raw = storage.getItem(SIGNUP_CODE_COOLDOWN_STORAGE_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, SignupCodeCooldownRecord>;
    const entry = map?.[cleanTgId];
    if (!entry) return null;
    const remainingSeconds = computeRemainingCooldownSeconds(entry.expiresAtMs, nowMs);
    if (remainingSeconds <= 0) {
      delete map[cleanTgId];
      storage.setItem(SIGNUP_CODE_COOLDOWN_STORAGE_KEY, JSON.stringify(map));
      return null;
    }
    return { ...entry, remainingSeconds };
  } catch {
    return null;
  }
}

export function clearSignupCodeCooldown(
  telegramId: string,
  storageOverride?: CooldownStorageLike,
): void {
  const cleanTgId = String(telegramId ?? '').trim();
  const storage = getCooldownStorage(storageOverride);
  if (!cleanTgId || !storage) return;
  try {
    const raw = storage.getItem(SIGNUP_CODE_COOLDOWN_STORAGE_KEY);
    if (!raw) return;
    const map = JSON.parse(raw) as Record<string, SignupCodeCooldownRecord>;
    if (map && typeof map === 'object' && cleanTgId in map) {
      delete map[cleanTgId];
      storage.setItem(SIGNUP_CODE_COOLDOWN_STORAGE_KEY, JSON.stringify(map));
    }
  } catch {
    // Ignore storage errors
  }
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


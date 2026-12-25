import { COUNTRY_DIAL_CODES } from '../data/countryDialCodes.ts';

export const TELEGRAM_BOT_URL = 'https://t.me/bunaboltgame';
export const TELEGRAM_BOT_VERIFY_URL = 'https://t.me/bunaboltgame?start=verify';
export const BOT_NOT_STARTED_MESSAGE =
  'Please start @bunaboltgame on Telegram first before we can send a verification code.';
export const PHONE_CHAT_MISMATCH_MESSAGE =
  'This number does not match the phone number you shared with @bunaboltgame.';
export const CONTACT_PROMPT_MESSAGE =
  'Tap Open Bot and press Share Phone Number in @bunaboltgame to verify your account.';
export const BOT_SHARE_PHONE_DM_TEXT =
  'Tap below to share your phone number with Buna Bolt so we can verify your account.';
export const PHONE_SHARED_MISMATCH_MESSAGE =
  'This number does not match the phone number you shared with @bunaboltgame.';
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
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${bgTop}"/><stop offset="100%" stop-color="${bgBottom}"/></linearGradient></defs><rect width="120" height="120" rx="60" fill="url(#g)"/><text x="60" y="77" font-size="56" text-anchor="middle">${emoji}</text></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

function makeCustomPresetSvgDataUrl(bgTop: string, bgBottom: string, innerSvg: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${bgTop}"/><stop offset="100%" stop-color="${bgBottom}"/></linearGradient></defs><rect width="120" height="120" rx="60" fill="url(#g)"/>${innerSvg}</svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

const SINI_CUP_SVG = `<path d="M46 28c0-6 5-8 5-14M60 26c0-6 5-8 5-14M74 28c0-6 5-8 5-14" fill="none" stroke="#fef3c7" stroke-width="4" stroke-linecap="round" opacity="0.85"/><path d="M36 42h48l-6 36c-1.2 7.5-7.6 13-15.2 13h-5.6c-7.6 0-14-5.5-15.2-13L36 42z" fill="#fffbeb" stroke="#78350f" stroke-width="3"/><ellipse cx="60" cy="43" rx="22" ry="5" fill="#451a03"/><path d="M41 56h38" stroke="#16a34a" stroke-width="4"/><path d="M42.5 64h35" stroke="#eab308" stroke-width="4"/><path d="M44 72h32" stroke="#dc2626" stroke-width="4"/><ellipse cx="60" cy="95" rx="28" ry="6" fill="#fef3c7" stroke="#78350f" stroke-width="2.5"/>`;

const COFFEE_BEAN_SVG = `<g transform="rotate(-24 60 60)"><ellipse cx="60" cy="60" rx="27" ry="38" fill="#5c2d16" stroke="#2a1106" stroke-width="3"/><ellipse cx="52" cy="48" rx="9" ry="18" fill="#7c3f20" opacity="0.55"/><path d="M60 23c-11 18 11 54 0 74" fill="none" stroke="#230d04" stroke-width="5.5" stroke-linecap="round"/></g>`;

const ETHIOPIA_FLAG_SVG = `<clipPath id="ef"><circle cx="60" cy="60" r="46"/></clipPath><g clip-path="url(#ef)"><rect x="14" y="14" width="92" height="31" fill="#078930"/><rect x="14" y="45" width="92" height="30" fill="#FCDD09"/><rect x="14" y="75" width="92" height="31" fill="#DA121A"/><circle cx="60" cy="60" r="19" fill="#0F47AF"/><polygon points="60,44 63.6,55 75.2,55 65.8,61.8 69.4,72.8 60,66 50.6,72.8 54.2,61.8 44.8,55 56.4,55" fill="none" stroke="#FCDD09" stroke-width="2.8" stroke-linejoin="round"/></g><circle cx="60" cy="60" r="46" fill="none" stroke="#fef08a" stroke-width="3"/>`;

const LIGHTNING_RUNNER_SVG = `<polygon points="68,18 36,64 56,64 49,102 84,54 62,54" fill="#fde047" stroke="#92400e" stroke-width="3" stroke-linejoin="round"/><circle cx="84" cy="30" r="7" fill="#fff8eb"/>`;

export const PRESET_AVATARS: readonly PresetAvatarOption[] = [
  { id: 'coffee', label: 'Buna', dataUrl: makePresetSvgDataUrl('#d97706', '#451a03', '☕') },
  { id: 'bolt', label: 'Bolt', dataUrl: makePresetSvgDataUrl('#f59e0b', '#78350f', '⚡') },
  { id: 'runner', label: 'Runner', dataUrl: makePresetSvgDataUrl('#b45309', '#291205', '🏃') },
  { id: 'star', label: 'Champion', dataUrl: makePresetSvgDataUrl('#ca8a04', '#422006', '🌟') },
  { id: 'sini', label: 'Sini Cup', dataUrl: makeCustomPresetSvgDataUrl('#92400e', '#291205', SINI_CUP_SVG) },
  { id: 'bean', label: 'Coffee Bean', dataUrl: makeCustomPresetSvgDataUrl('#b45309', '#301407', COFFEE_BEAN_SVG) },
  { id: 'flame', label: 'Flame', dataUrl: makePresetSvgDataUrl('#ea580c', '#431407', '🔥') },
  { id: 'trophy', label: 'Trophy', dataUrl: makePresetSvgDataUrl('#eab308', '#522607', '🏆') },
  { id: 'crown', label: 'Crown', dataUrl: makePresetSvgDataUrl('#f59e0b', '#451a03', '👑') },
  { id: 'lightning_runner', label: 'Spark Dash', dataUrl: makeCustomPresetSvgDataUrl('#d97706', '#3b1506', LIGHTNING_RUNNER_SVG) },
  { id: 'ethiopia', label: 'Ethiopia', dataUrl: makeCustomPresetSvgDataUrl('#3b1f0e', '#1a0d05', ETHIOPIA_FLAG_SVG) },
  { id: 'headphones', label: 'Headphones', dataUrl: makePresetSvgDataUrl('#a16207', '#271306', '🎧') },
  { id: 'sneaker', label: 'Sneaker', dataUrl: makePresetSvgDataUrl('#c2410c', '#301105', '👟') },
  { id: 'shield', label: 'Shield', dataUrl: makePresetSvgDataUrl('#78350f', '#1c0c04', '🛡️') },
];

export function isPresetAvatarDataUrl(raw: unknown): boolean {
  if (typeof raw !== 'string') return false;
  return PRESET_AVATARS.some((preset) => preset.dataUrl === raw);
}

export function sanitizeAvatarOrPresetUrl(raw: unknown): string | null {
  if (isPresetAvatarDataUrl(raw)) return raw as string;
  return sanitizeAvatarPhotoUrl(raw);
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


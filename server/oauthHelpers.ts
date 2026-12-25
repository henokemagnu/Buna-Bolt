import crypto from 'node:crypto';

const STATE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const MAX_PENDING_STATES = 1000;
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const MAX_SESSIONS = 5000;

export interface TelegramSessionUser {
  uid: string;
  telegramId: string;
  displayName: string;
  username: string | null;
  photoUrl: string | null;
  phoneNumber?: string;
  country?: string;
}

export interface PendingStateEntry {
  nonceHash: string;
  codeVerifier: string;
  mode: 'oidc' | 'bot';
  expiresAt: number;
}

interface SessionEntry {
  user: TelegramSessionUser;
  expiresAt: number;
}

export interface PendingRegistrationEntry {
  telegramUser: TelegramSessionUser;
  phoneNumber?: string;
  purpose?: 'signin' | 'signup';
  codeVerified?: boolean;
  expiresAt: number;
}

interface PendingSignupCodeEntry {
  telegramId: string;
  codeHash: string;
  sentAtMs?: number;
  expiresAt: number;
  attempts: number;
}

interface SignupCodeCooldownEntry {
  sentAtMs: number;
  expiresAtMs: number;
}

const REGISTRATION_TTL_MS = 10 * 60 * 1000; // 10 minutes
const MAX_PENDING_REGISTRATIONS = 1000;
export const SIGNUP_CODE_TTL_MS = 60 * 1000; // 60 seconds
export const SIGNUP_CODE_COOLDOWN_MS = 60 * 1000; // 60 seconds
const MAX_SIGNUP_CODE_ATTEMPTS = 5;

const globalStore = globalThis as typeof globalThis & {
  __oauthPendingStates?: Map<string, PendingStateEntry>;
  __oauthSessions?: Map<string, SessionEntry>;
  __oauthPendingRegistrations?: Map<string, PendingRegistrationEntry>;
  __oauthPendingSignupCodes?: Map<string, PendingSignupCodeEntry>;
  __oauthSignupCodeCooldowns?: Map<string, SignupCodeCooldownEntry>;
};

const pendingStates = (globalStore.__oauthPendingStates ??= new Map());
const sessions = (globalStore.__oauthSessions ??= new Map());
const pendingRegistrations = (globalStore.__oauthPendingRegistrations ??= new Map());
const pendingSignupCodes = (globalStore.__oauthPendingSignupCodes ??= new Map());
const signupCodeCooldowns = (globalStore.__oauthSignupCodeCooldowns ??= new Map());

export const STATE_COOKIE_NAME = 'oauth_state_nonce';
export const SESSION_COOKIE_NAME = 'oauth_session';

export function getAppUrl(): string {
  const raw = process.env['APP_URL'] || 'http://localhost:3000';
  return raw.replace(/\/+$/, '');
}

export function getExpectedOrigin(): string {
  return new URL(getAppUrl()).origin;
}

export function isAllowedRequestOrigin(
  originHeader: string | undefined,
  hostHeader?: string | string[] | undefined,
): boolean {
  if (!originHeader || typeof originHeader !== 'string') return false;
  const trimmedOrigin = originHeader.trim();
  if (!trimmedOrigin) return false;

  if (trimmedOrigin === getExpectedOrigin()) {
    return true;
  }

  let parsedOrigin: URL;
  try {
    parsedOrigin = new URL(trimmedOrigin);
  } catch {
    return false;
  }
  if (parsedOrigin.protocol !== 'https:' && parsedOrigin.protocol !== 'http:') {
    return false;
  }

  const rawHost = Array.isArray(hostHeader) ? hostHeader[0] : hostHeader;
  const firstHost = typeof rawHost === 'string' ? rawHost.split(',')[0]?.trim().toLowerCase() : '';
  if (!firstHost) return false;

  return parsedOrigin.host.toLowerCase() === firstHost;
}

export function getRedirectUri(callbackPath = '/auth/callback'): string {
  return `${getAppUrl()}${callbackPath}`;
}

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

function toBase64Url(buf: Buffer): string {
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function computePkceChallenge(codeVerifier: string): string {
  return toBase64Url(crypto.createHash('sha256').update(codeVerifier, 'utf8').digest());
}

export function createOAuthState(mode: 'oidc' | 'bot'): {
  state: string;
  nonce: string;
  codeVerifier: string;
  codeChallenge: string;
} {
  const now = Date.now();
  for (const [key, entry] of pendingStates.entries()) {
    if (entry.expiresAt <= now) pendingStates.delete(key);
  }
  while (pendingStates.size >= MAX_PENDING_STATES) {
    const oldestKey = pendingStates.keys().next().value;
    if (!oldestKey) break;
    pendingStates.delete(oldestKey);
  }
  const state = crypto.randomBytes(32).toString('hex');
  const nonce = crypto.randomBytes(32).toString('hex');
  const codeVerifier = toBase64Url(crypto.randomBytes(32));
  const codeChallenge = computePkceChallenge(codeVerifier);
  pendingStates.set(state, {
    nonceHash: sha256Hex(nonce),
    codeVerifier,
    mode,
    expiresAt: now + STATE_TTL_MS,
  });
  return { state, nonce, codeVerifier, codeChallenge };
}

export function consumeOAuthState(
  incomingState: string | undefined,
  cookieNonce: string | undefined,
  expectedMode?: 'oidc' | 'bot',
): { valid: boolean; codeVerifier?: string; mode?: 'oidc' | 'bot' } {
  if (!incomingState || !cookieNonce) return { valid: false };
  const entry = pendingStates.get(incomingState);
  if (!entry) return { valid: false };
  pendingStates.delete(incomingState); // Single-use
  if (entry.expiresAt <= Date.now()) return { valid: false };
  if (expectedMode && entry.mode !== expectedMode) return { valid: false };

  const expectedBuf = Buffer.from(entry.nonceHash, 'utf8');
  const actualBuf = Buffer.from(sha256Hex(cookieNonce), 'utf8');
  if (
    expectedBuf.length !== actualBuf.length ||
    !crypto.timingSafeEqual(expectedBuf, actualBuf)
  ) {
    return { valid: false };
  }
  return { valid: true, codeVerifier: entry.codeVerifier, mode: entry.mode };
}

export function createPendingRegistration(
  telegramUser: TelegramSessionUser,
  options?: { phoneNumber?: string; purpose?: 'signin' | 'signup' },
): string {
  const now = Date.now();
  for (const [key, entry] of pendingRegistrations.entries()) {
    if (entry.expiresAt <= now) pendingRegistrations.delete(key);
  }
  while (pendingRegistrations.size >= MAX_PENDING_REGISTRATIONS) {
    const oldestKey = pendingRegistrations.keys().next().value;
    if (!oldestKey) break;
    pendingRegistrations.delete(oldestKey);
  }
  const token = crypto.randomBytes(32).toString('hex');
  pendingRegistrations.set(token, {
    telegramUser,
    ...(options?.phoneNumber ? { phoneNumber: options.phoneNumber } : {}),
    purpose: options?.purpose === 'signin' ? 'signin' : 'signup',
    codeVerified: false,
    expiresAt: now + REGISTRATION_TTL_MS,
  });
  return token;
}

export function getPendingRegistrationEntry(
  token: string | undefined,
): PendingRegistrationEntry | null {
  if (!token) return null;
  const entry = pendingRegistrations.get(token);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    pendingRegistrations.delete(token);
    pendingSignupCodes.delete(token);
    return null;
  }
  return entry;
}

export function markPendingRegistrationCodeVerified(token: string | undefined): boolean {
  const entry = getPendingRegistrationEntry(token);
  if (!entry || !token) return false;
  entry.codeVerified = true;
  pendingSignupCodes.delete(token); // Single-use code consumed upon verification
  return true;
}

export function getPendingRegistrationUser(token: string | undefined): TelegramSessionUser | null {
  return getPendingRegistrationEntry(token)?.telegramUser ?? null;
}

export function findPendingRegistrationByTelegramId(
  telegramId: string,
): { token: string; entry: PendingRegistrationEntry } | null {
  const cleanTgId = String(telegramId ?? '').trim();
  if (!cleanTgId) return null;
  const now = Date.now();
  let latest: { token: string; entry: PendingRegistrationEntry } | null = null;
  for (const [token, entry] of pendingRegistrations.entries()) {
    if (entry.expiresAt <= now) {
      pendingRegistrations.delete(token);
      pendingSignupCodes.delete(token);
      continue;
    }
    if (entry.telegramUser.telegramId === cleanTgId) {
      if (!latest || entry.expiresAt >= latest.entry.expiresAt) {
        latest = { token, entry };
      }
    }
  }
  return latest;
}

export function updatePendingRegistrationPhone(
  token: string | undefined,
  phoneNumber: string,
): boolean {
  const entry = getPendingRegistrationEntry(token);
  if (!entry) return false;
  entry.phoneNumber = phoneNumber;
  return true;
}

export function updatePendingRegistrationTarget(
  token: string | undefined,
  updates: { phoneNumber?: string; purpose?: 'signin' | 'signup' },
): boolean {
  const entry = getPendingRegistrationEntry(token);
  if (!entry) return false;
  if (updates.phoneNumber !== undefined) {
    entry.phoneNumber = updates.phoneNumber;
  }
  if (updates.purpose === 'signin' || updates.purpose === 'signup') {
    entry.purpose = updates.purpose;
  }
  return true;
}

export function consumePendingRegistration(token: string | undefined): TelegramSessionUser | null {
  if (!token) return null;
  const entry = pendingRegistrations.get(token);
  if (!entry) return null;
  pendingRegistrations.delete(token); // Single-use
  pendingSignupCodes.delete(token);
  if (entry.expiresAt <= Date.now()) return null;
  clearSignupCodeCooldownForTelegramId(entry.telegramUser.telegramId);
  return {
    ...entry.telegramUser,
    ...(entry.phoneNumber ? { phoneNumber: entry.phoneNumber } : {}),
  };
}

export function deletePendingRegistration(token: string | undefined): void {
  if (token) {
    pendingRegistrations.delete(token);
    pendingSignupCodes.delete(token);
  }
}

export function getSignupCodeCooldownStatus(
  telegramId: string,
  nowMs = Date.now(),
): {
  active: boolean;
  remainingSeconds: number;
  sentAtMs: number | null;
  expiresAtMs: number | null;
} {
  for (const [id, entry] of signupCodeCooldowns.entries()) {
    if (entry.expiresAtMs <= nowMs) {
      signupCodeCooldowns.delete(id);
    }
  }
  const cleanTgId = String(telegramId ?? '').trim();
  if (!cleanTgId) {
    return { active: false, remainingSeconds: 0, sentAtMs: null, expiresAtMs: null };
  }
  const entry = signupCodeCooldowns.get(cleanTgId);
  if (!entry || entry.expiresAtMs <= nowMs) {
    signupCodeCooldowns.delete(cleanTgId);
    return { active: false, remainingSeconds: 0, sentAtMs: null, expiresAtMs: null };
  }
  const remainingSeconds = Math.min(60, Math.ceil((entry.expiresAtMs - nowMs) / 1000));
  return {
    active: true,
    remainingSeconds,
    sentAtMs: entry.sentAtMs,
    expiresAtMs: entry.expiresAtMs,
  };
}

export function clearSignupCodeCooldownForTelegramId(telegramId: string): void {
  const cleanTgId = String(telegramId ?? '').trim();
  if (cleanTgId) {
    signupCodeCooldowns.delete(cleanTgId);
  }
}

export function issuePendingSignupCode(
  token: string,
  telegramId: string,
  code: string,
  nowMs = Date.now(),
): { sentAtMs: number; expiresAtMs: number } {
  const cleanTgId = String(telegramId ?? '').trim();
  for (const [key, entry] of pendingSignupCodes.entries()) {
    if (entry.expiresAt <= nowMs || (cleanTgId && entry.telegramId === cleanTgId)) {
      pendingSignupCodes.delete(key);
    }
  }
  const expiresAtMs = nowMs + SIGNUP_CODE_TTL_MS;
  pendingSignupCodes.set(token, {
    telegramId: cleanTgId,
    codeHash: sha256Hex(`${token}:${code}`),
    sentAtMs: nowMs,
    expiresAt: expiresAtMs,
    attempts: 0,
  });
  if (cleanTgId) {
    signupCodeCooldowns.set(cleanTgId, {
      sentAtMs: nowMs,
      expiresAtMs: nowMs + SIGNUP_CODE_COOLDOWN_MS,
    });
  }
  return { sentAtMs: nowMs, expiresAtMs };
}

export function getActivePendingSignupCodeMeta(
  token: string | undefined,
  nowMs = Date.now(),
): { active: boolean; sentAtMs: number | null; expiresAtMs: number | null } {
  if (!token) {
    return { active: false, sentAtMs: null, expiresAtMs: null };
  }
  const entry = pendingSignupCodes.get(token);
  if (!entry || entry.expiresAt <= nowMs) {
    if (entry) pendingSignupCodes.delete(token);
    return { active: false, sentAtMs: null, expiresAtMs: null };
  }
  return {
    active: true,
    sentAtMs: entry.sentAtMs ?? entry.expiresAt - SIGNUP_CODE_TTL_MS,
    expiresAtMs: entry.expiresAt,
  };
}

export function verifyPendingSignupCode(
  token: string | undefined,
  submittedCode: string | undefined,
  nowMs = Date.now(),
): { ok: true } | { ok: false; reason: 'missing' | 'expired' | 'too_many_attempts' | 'mismatch' } {
  if (!token || !submittedCode) {
    return { ok: false, reason: 'missing' };
  }
  const entry = pendingSignupCodes.get(token);
  if (!entry) {
    return { ok: false, reason: 'missing' };
  }
  if (entry.expiresAt <= nowMs) {
    pendingSignupCodes.delete(token);
    return { ok: false, reason: 'expired' };
  }
  if (entry.attempts >= MAX_SIGNUP_CODE_ATTEMPTS) {
    pendingSignupCodes.delete(token);
    return { ok: false, reason: 'too_many_attempts' };
  }

  const cleanCode = submittedCode.trim();
  if (!/^\d{6}$/.test(cleanCode)) {
    entry.attempts += 1;
    if (entry.attempts >= MAX_SIGNUP_CODE_ATTEMPTS) {
      pendingSignupCodes.delete(token);
      return { ok: false, reason: 'too_many_attempts' };
    }
    return { ok: false, reason: 'mismatch' };
  }

  const expectedBuf = Buffer.from(entry.codeHash, 'utf8');
  const actualBuf = Buffer.from(sha256Hex(`${token}:${cleanCode}`), 'utf8');
  const match =
    expectedBuf.length === actualBuf.length && crypto.timingSafeEqual(expectedBuf, actualBuf);

  if (!match) {
    entry.attempts += 1;
    if (entry.attempts >= MAX_SIGNUP_CODE_ATTEMPTS) {
      pendingSignupCodes.delete(token);
      return { ok: false, reason: 'too_many_attempts' };
    }
    return { ok: false, reason: 'mismatch' };
  }

  return { ok: true };
}

export function saveSessionUser(sessionId: string, user: TelegramSessionUser): void {
  const now = Date.now();
  for (const [key, entry] of sessions.entries()) {
    if (entry.expiresAt <= now) sessions.delete(key);
  }
  while (sessions.size >= MAX_SESSIONS) {
    const oldestKey = sessions.keys().next().value;
    if (!oldestKey) break;
    sessions.delete(oldestKey);
  }
  sessions.set(sessionId, { user, expiresAt: now + SESSION_TTL_MS });
}

export function getSessionUser(sessionId: string | undefined): TelegramSessionUser | null {
  if (!sessionId) return null;
  const entry = sessions.get(sessionId);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    sessions.delete(sessionId);
    return null;
  }
  return entry.user;
}

export function deleteSessionUser(sessionId: string | undefined): void {
  if (sessionId) sessions.delete(sessionId);
}

export function renderOAuthCallbackHtml(
  success: boolean,
  errorMessage?: string,
): string {
  const payload = success
    ? { type: 'OAUTH_AUTH_SUCCESS' }
    : { type: 'OAUTH_AUTH_ERROR', error: errorMessage || 'Telegram authentication failed' };
  const safeJson = JSON.stringify(payload).replace(/</g, '\\u003c');
  const statusText = success
    ? 'Telegram sign-in successful. This window will close automatically.'
    : 'Telegram sign-in could not be completed. You can close this window and try again.';

  return `<!doctype html>
<html>
  <head><meta charset="utf-8" /><title>Telegram Sign-In</title></head>
  <body style="font-family: system-ui, sans-serif; background:#1c0f07; color:#fef3c7; display:flex; align-items:center; justify-content:center; min-height:100vh; margin:0; padding:24px; text-align:center;">
    <script>
      (function () {
        var msg = ${safeJson};
        if (window.opener) {
          window.opener.postMessage(msg, window.location.origin);
          window.close();
        } else {
          window.location.href = '/';
        }
      })();
    </script>
    <p>${statusText}</p>
  </body>
</html>`;
}

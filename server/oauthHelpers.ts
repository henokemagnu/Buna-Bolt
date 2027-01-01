import crypto from 'node:crypto';
import {
  deletePersistedSession,
  findServerUserByTelegramId,
  getPersistedSession,
  getServerAvatarOverride,
  isPersistedSessionRevoked,
  savePersistedSession,
} from './store.ts';
import {
  resolveInGameAvatar,
  sanitizeAvatarId,
  sanitizeAvatarUpdatedAt,
  type ProfileImageMode,
} from '../src/services/profileHelpers.ts';

const STATE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const MAX_PENDING_STATES = 1000;
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const MAX_SESSIONS = 5000;

export interface TelegramSessionUser {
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
  expiresAt: number;
}

const REGISTRATION_TTL_MS = 10 * 60 * 1000; // 10 minutes
const MAX_PENDING_REGISTRATIONS = 1000;

const globalStore = globalThis as typeof globalThis & {
  __oauthPendingStates?: Map<string, PendingStateEntry>;
  __oauthSessions?: Map<string, SessionEntry>;
  __oauthPendingRegistrations?: Map<string, PendingRegistrationEntry>;
  __bunaSessionSecret?: string;
};

const pendingStates = (globalStore.__oauthPendingStates ??= new Map());
const sessions = (globalStore.__oauthSessions ??= new Map());
const pendingRegistrations = (globalStore.__oauthPendingRegistrations ??= new Map());

function getSessionSigningKey(): Buffer {
  const configuredSecret = (
    process.env['SESSION_SECRET'] ||
    process.env['TELEGRAM_BOT_TOKEN'] ||
    process.env['BOT_TOKEN'] ||
    ''
  ).trim();
  const baseSecret =
    configuredSecret ||
    (globalStore.__bunaSessionSecret ??= crypto.randomBytes(32).toString('hex'));
  return crypto
    .createHash('sha256')
    .update(`buna-bolt-session-v1:${baseSecret}`, 'utf8')
    .digest();
}

export type SessionLookupReason =
  | 'missing_token'
  | 'token_malformed'
  | 'token_signature_invalid'
  | 'token_expired'
  | 'token_revoked'
  | 'token_unknown';

export type SessionLookupResult =
  | {
      user: TelegramSessionUser;
      via: 'session_store' | 'signed_token';
    }
  | {
      user: null;
      reason: SessionLookupReason;
    };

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

export function resolveLiveMiniAppUrl(
  reqHostHeader?: string | string[] | undefined,
  reqProtoHeader?: string | string[] | undefined,
): string | null {
  const rawAppUrl = (process.env['APP_URL'] || '').trim();
  if (rawAppUrl && rawAppUrl !== 'MY_APP_URL') {
    try {
      const parsed = new URL(rawAppUrl);
      const host = parsed.hostname.toLowerCase();
      if (parsed.protocol === 'https:' && host !== 'localhost' && host !== '127.0.0.1') {
        return parsed.origin;
      }
    } catch {
      // Fall back to forwarded host header below
    }
  }

  const rawHost = Array.isArray(reqHostHeader) ? reqHostHeader[0] : reqHostHeader;
  const firstHost = typeof rawHost === 'string' ? rawHost.split(',')[0]?.trim() || '' : '';
  if (!firstHost) return null;

  const hostWithoutPort = firstHost.split(':')[0]?.toLowerCase() || '';
  if (!hostWithoutPort || hostWithoutPort === 'localhost' || hostWithoutPort === '127.0.0.1') {
    return null;
  }
  if (!/^[a-z0-9.-]+(?::\d{1,5})?$/i.test(firstHost)) {
    return null;
  }

  const rawProto = Array.isArray(reqProtoHeader) ? reqProtoHeader[0] : reqProtoHeader;
  const firstProto = typeof rawProto === 'string' ? rawProto.split(',')[0]?.trim().toLowerCase() : '';
  if (firstProto && firstProto !== 'https') {
    return null;
  }

  return `https://${firstHost}`;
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
    return null;
  }
  return entry;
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
  if (entry.expiresAt <= Date.now()) return null;
  return {
    ...entry.telegramUser,
    ...(entry.phoneNumber ? { phoneNumber: entry.phoneNumber } : {}),
  };
}

export function deletePendingRegistration(token: string | undefined): void {
  if (token) {
    pendingRegistrations.delete(token);
  }
}

export function extractBearerToken(authHeader: unknown): string | undefined {
  const raw = Array.isArray(authHeader) ? authHeader[0] : authHeader;
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  const match = /^Bearer\s+([^\s]+)$/i.exec(trimmed);
  if (!match || !match[1]) return undefined;
  const token = match[1].trim();
  return token.length >= 16 && token.length <= 2048 ? token : undefined;
}

export function createSignedSessionToken(
  user: TelegramSessionUser,
  ttlMs = SESSION_TTL_MS,
): string {
  const safeTtl = Number.isFinite(ttlMs) ? Math.floor(ttlMs) : SESSION_TTL_MS;
  const payload = {
    v: 1,
    exp: Date.now() + safeTtl,
    jti: crypto.randomBytes(8).toString('hex'),
    user: {
      uid: user.uid,
      telegramId: user.telegramId,
      displayName: user.displayName,
      username: user.username,
      profileImageMode: user.profileImageMode === 'custom' ? 'custom' : 'preset',
      avatarId: sanitizeAvatarId(user.avatarId ?? user.photoUrl),
      ...(sanitizeAvatarUpdatedAt(user.avatarUpdatedAt)
        ? { avatarUpdatedAt: sanitizeAvatarUpdatedAt(user.avatarUpdatedAt) }
        : {}),
      photoUrl: null,
      ...(user.phoneNumber ? { phoneNumber: user.phoneNumber } : {}),
      ...(user.country ? { country: user.country } : {}),
      ...(user.language ? { language: user.language } : {}),
    },
  };
  const encoded = toBase64Url(Buffer.from(JSON.stringify(payload), 'utf8'));
  const signingInput = `v1.${encoded}`;
  const sigHex = crypto
    .createHmac('sha256', getSessionSigningKey())
    .update(signingInput, 'utf8')
    .digest('hex');
  return `${signingInput}.${sigHex}`;
}

function decodeBase64UrlToString(segment: string): string {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  return Buffer.from(padded, 'base64').toString('utf8');
}

function verifySignedSessionToken(
  rawToken: string,
):
  | { user: TelegramSessionUser; exp: number }
  | { user: null; reason: Exclude<SessionLookupReason, 'missing_token' | 'token_unknown'> } {
  const parts = rawToken.split('.');
  if (parts.length !== 3 || parts[0] !== 'v1' || !parts[1] || !parts[2]) {
    return { user: null, reason: 'token_malformed' };
  }
  const [, encoded, sigHex] = parts;
  if (!/^[0-9a-f]{64}$/i.test(sigHex)) {
    return { user: null, reason: 'token_malformed' };
  }

  const expectedSigHex = crypto
    .createHmac('sha256', getSessionSigningKey())
    .update(`v1.${encoded}`, 'utf8')
    .digest('hex');
  const actualBuf = Buffer.from(sigHex.toLowerCase(), 'utf8');
  const expectedBuf = Buffer.from(expectedSigHex, 'utf8');
  if (
    actualBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(actualBuf, expectedBuf)
  ) {
    return { user: null, reason: 'token_signature_invalid' };
  }

  if (isPersistedSessionRevoked(rawToken)) {
    return { user: null, reason: 'token_revoked' };
  }

  let parsed: {
    v?: unknown;
    exp?: unknown;
    user?: Partial<TelegramSessionUser>;
  };
  try {
    parsed = JSON.parse(decodeBase64UrlToString(encoded)) as {
      v?: unknown;
      exp?: unknown;
      user?: Partial<TelegramSessionUser>;
    };
  } catch {
    return { user: null, reason: 'token_malformed' };
  }

  if (
    parsed.v !== 1 ||
    typeof parsed.exp !== 'number' ||
    !Number.isFinite(parsed.exp) ||
    !parsed.user ||
    typeof parsed.user.uid !== 'string' ||
    !parsed.user.uid.trim() ||
    typeof parsed.user.telegramId !== 'string' ||
    !parsed.user.telegramId.trim()
  ) {
    return { user: null, reason: 'token_malformed' };
  }

  if (parsed.exp <= Date.now()) {
    return { user: null, reason: 'token_expired' };
  }

  const tgId = parsed.user.telegramId.trim();
  const hydratedUser = hydrateSessionUserFromStore({
    uid: parsed.user.uid.trim(),
    telegramId: tgId,
    displayName:
      typeof parsed.user.displayName === 'string' && parsed.user.displayName.trim()
        ? parsed.user.displayName.trim()
        : 'Runner',
    username: typeof parsed.user.username === 'string' ? parsed.user.username : null,
    profileImageMode: parsed.user.profileImageMode === 'custom' ? 'custom' : 'preset',
    avatarId: parsed.user.avatarId ?? null,
    customAvatarUrl: null,
    ...(sanitizeAvatarUpdatedAt(parsed.user.avatarUpdatedAt)
      ? { avatarUpdatedAt: sanitizeAvatarUpdatedAt(parsed.user.avatarUpdatedAt) }
      : {}),
    photoUrl: parsed.user.photoUrl ?? null,
    ...(typeof parsed.user.phoneNumber === 'string' && parsed.user.phoneNumber
      ? { phoneNumber: parsed.user.phoneNumber }
      : {}),
    ...(typeof parsed.user.country === 'string' && parsed.user.country
      ? { country: parsed.user.country }
      : {}),
    ...(typeof parsed.user.language === 'string' && parsed.user.language
      ? { language: parsed.user.language }
      : {}),
  });

  return { user: hydratedUser, exp: parsed.exp };
}

function hydrateSessionUserFromStore(base: TelegramSessionUser): TelegramSessionUser {
  const persistedUser = findServerUserByTelegramId(base.telegramId);
  if (persistedUser) {
    const resolved = resolveInGameAvatar({
      profileImageMode: persistedUser.profileImageMode,
      avatarId: persistedUser.avatarId,
      customAvatarUrl: persistedUser.customAvatarUrl,
      photoUrl: persistedUser.photoUrl,
    });
    const avatarUpdatedAt = sanitizeAvatarUpdatedAt(persistedUser.avatarUpdatedAt);
    return {
      uid: persistedUser.uid,
      telegramId: persistedUser.telegramId,
      displayName: persistedUser.displayName,
      username: persistedUser.username,
      profileImageMode: resolved.profileImageMode,
      avatarId: resolved.avatarId,
      customAvatarUrl: resolved.customAvatarUrl,
      ...(avatarUpdatedAt ? { avatarUpdatedAt } : {}),
      photoUrl: resolved.displayUrl,
      ...(persistedUser.phoneNumber ? { phoneNumber: persistedUser.phoneNumber } : {}),
      ...(persistedUser.country ? { country: persistedUser.country } : {}),
      ...(persistedUser.language ? { language: persistedUser.language } : {}),
    };
  }
  const avatarOverride = getServerAvatarOverride(base.uid || base.telegramId);
  const baseAvatarUpdatedAt = sanitizeAvatarUpdatedAt(base.avatarUpdatedAt) ?? 0;
  const overrideAvatarUpdatedAt = sanitizeAvatarUpdatedAt(avatarOverride?.avatarUpdatedAt) ?? 0;
  const useOverride = Boolean(
    avatarOverride &&
      (overrideAvatarUpdatedAt >= baseAvatarUpdatedAt || !base.customAvatarUrl),
  );
  const resolved = resolveInGameAvatar({
    profileImageMode: useOverride ? avatarOverride?.profileImageMode : base.profileImageMode,
    avatarId: useOverride ? avatarOverride?.avatarId : base.avatarId,
    customAvatarUrl: useOverride ? avatarOverride?.customAvatarUrl : base.customAvatarUrl,
    photoUrl: useOverride ? avatarOverride?.photoUrl : base.photoUrl,
  });
  const avatarUpdatedAt = sanitizeAvatarUpdatedAt(
    useOverride ? avatarOverride?.avatarUpdatedAt : base.avatarUpdatedAt,
  );
  return {
    ...base,
    profileImageMode: resolved.profileImageMode,
    avatarId: resolved.avatarId,
    customAvatarUrl: resolved.customAvatarUrl,
    ...(avatarUpdatedAt ? { avatarUpdatedAt } : {}),
    photoUrl: resolved.displayUrl,
  };
}

export function saveSessionUser(sessionId: string, user: TelegramSessionUser): void {
  const cleanId = typeof sessionId === 'string' ? sessionId.trim() : '';
  if (!cleanId) return;
  const now = Date.now();
  for (const [key, entry] of sessions.entries()) {
    if (entry.expiresAt <= now) sessions.delete(key);
  }
  while (sessions.size >= MAX_SESSIONS) {
    const oldestKey = sessions.keys().next().value;
    if (!oldestKey) break;
    sessions.delete(oldestKey);
  }
  sessions.set(cleanId, { user, expiresAt: now + SESSION_TTL_MS });
  savePersistedSession(cleanId, user, SESSION_TTL_MS);
}

export function getSessionUserDetailed(sessionId: string | undefined): SessionLookupResult {
  const cleanId = typeof sessionId === 'string' ? sessionId.trim() : '';
  if (!cleanId) {
    return { user: null, reason: 'missing_token' };
  }
  if (isPersistedSessionRevoked(cleanId)) {
    sessions.delete(cleanId);
    return { user: null, reason: 'token_revoked' };
  }

  const entry = sessions.get(cleanId);
  if (entry) {
    if (entry.expiresAt <= Date.now()) {
      sessions.delete(cleanId);
      deletePersistedSession(cleanId);
      return { user: null, reason: 'token_expired' };
    }
    const hydrated = hydrateSessionUserFromStore(entry.user);
    entry.user = hydrated;
    return { user: hydrated, via: 'session_store' };
  }

  const persisted = getPersistedSession(cleanId);
  if (persisted) {
    const hydrated = hydrateSessionUserFromStore(persisted);
    sessions.set(cleanId, { user: hydrated, expiresAt: Date.now() + SESSION_TTL_MS });
    return { user: hydrated, via: 'session_store' };
  }

  if (cleanId.startsWith('v1.')) {
    const signed = verifySignedSessionToken(cleanId);
    if (signed.user) {
      sessions.set(cleanId, { user: signed.user, expiresAt: signed.exp });
      return { user: signed.user, via: 'signed_token' };
    }
    return { user: null, reason: signed.reason };
  }

  return { user: null, reason: 'token_unknown' };
}

export function getSessionUser(sessionId: string | undefined): TelegramSessionUser | null {
  return getSessionUserDetailed(sessionId).user;
}

export function deleteSessionUser(sessionId: string | undefined): void {
  const cleanId = typeof sessionId === 'string' ? sessionId.trim() : '';
  if (!cleanId) return;
  sessions.delete(cleanId);
  deletePersistedSession(cleanId);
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

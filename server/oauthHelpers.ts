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

interface PendingRegistrationEntry {
  telegramUser: TelegramSessionUser;
  expiresAt: number;
}

const REGISTRATION_TTL_MS = 10 * 60 * 1000; // 10 minutes
const MAX_PENDING_REGISTRATIONS = 1000;

const globalStore = globalThis as typeof globalThis & {
  __oauthPendingStates?: Map<string, PendingStateEntry>;
  __oauthSessions?: Map<string, SessionEntry>;
  __oauthPendingRegistrations?: Map<string, PendingRegistrationEntry>;
};

const pendingStates = (globalStore.__oauthPendingStates ??= new Map());
const sessions = (globalStore.__oauthSessions ??= new Map());
const pendingRegistrations = (globalStore.__oauthPendingRegistrations ??= new Map());

export const STATE_COOKIE_NAME = 'oauth_state_nonce';
export const SESSION_COOKIE_NAME = 'oauth_session';

export function getAppUrl(): string {
  const raw = process.env['APP_URL'] || 'http://localhost:3000';
  return raw.replace(/\/+$/, '');
}

export function getExpectedOrigin(): string {
  return new URL(getAppUrl()).origin;
}

export function isAllowedRequestOrigin(originHeader: string | undefined): boolean {
  return Boolean(originHeader && originHeader === getExpectedOrigin());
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

export function createPendingRegistration(telegramUser: TelegramSessionUser): string {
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
    expiresAt: now + REGISTRATION_TTL_MS,
  });
  return token;
}

export function consumePendingRegistration(token: string | undefined): TelegramSessionUser | null {
  if (!token) return null;
  const entry = pendingRegistrations.get(token);
  if (!entry) return null;
  pendingRegistrations.delete(token); // Single-use
  if (entry.expiresAt <= Date.now()) return null;
  return entry.telegramUser;
}

export function deletePendingRegistration(token: string | undefined): void {
  if (token) pendingRegistrations.delete(token);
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

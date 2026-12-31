import crypto from 'node:crypto';
import type { TelegramSessionUser } from './oauthHelpers.ts';

const TELEGRAM_ISSUER = 'https://oauth.telegram.org';
const TELEGRAM_JWKS_URL = 'https://oauth.telegram.org/.well-known/jwks.json';
const MAX_AUTH_AGE_SECONDS = 86400; // 24 hours
const MAX_FUTURE_SKEW_SECONDS = 300; // 5 minutes
const JWKS_CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour

export type TelegramConfigMode =
  | { mode: 'oidc'; clientId: string; clientSecret?: string; botToken?: string }
  | { mode: 'bot'; botId: string; botToken: string }
  | { mode: 'unconfigured' };

export interface TelegramJwk {
  kty: string;
  kid?: string;
  alg?: string;
  use?: string;
  crv?: string;
  x?: string;
  y?: string;
  n?: string;
  e?: string;
  ext?: boolean;
  key_ops?: string[];
}

interface CachedJwks {
  keys: TelegramJwk[];
  fetchedAt: number;
}

let jwksCache: CachedJwks | null = null;

export function resolveTelegramConfig(env: NodeJS.ProcessEnv = process.env): TelegramConfigMode {
  const clientId = (env['TELEGRAM_CLIENT_ID'] || env['VITE_TELEGRAM_CLIENT_ID'] || '').trim();
  const clientSecret = (env['TELEGRAM_CLIENT_SECRET'] || '').trim() || undefined;
  const botToken = (env['TELEGRAM_BOT_TOKEN'] || env['BOT_TOKEN'] || '').trim();
  const validBotToken = botToken && botToken.includes(':') ? botToken : undefined;

  if (clientId) {
    return {
      mode: 'oidc',
      clientId,
      ...(clientSecret ? { clientSecret } : {}),
      ...(validBotToken ? { botToken: validBotToken } : {}),
    };
  }

  if (validBotToken) {
    const botId = validBotToken.split(':')[0]?.trim() || '';
    if (/^\d+$/.test(botId)) {
      return { mode: 'bot', botId, botToken: validBotToken };
    }
  }

  return { mode: 'unconfigured' };
}

export function getPublicTelegramClientId(config: TelegramConfigMode): string | null {
  if (config.mode === 'oidc') return config.clientId;
  if (config.mode === 'bot') return config.botId;
  return null;
}

export function buildTelegramUid(telegramId: string | number): string {
  const clean = String(telegramId).trim();
  if (!/^[a-zA-Z0-9_-]{1,100}$/.test(clean)) {
    throw new Error('Invalid Telegram user identifier');
  }
  return `tg_${clean}`;
}

export function sanitizeUsername(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().replace(/^@+/, '').replace(/[^a-zA-Z0-9_]/g, '').slice(0, 32);
  return cleaned.length > 0 ? cleaned : null;
}

export function formatTelegramDisplayName(data: {
  firstName?: unknown;
  lastName?: unknown;
  name?: unknown;
  username?: unknown;
}): string {
  const full =
    typeof data.name === 'string' && data.name.trim()
      ? data.name.trim()
      : [data.firstName, data.lastName]
          .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
          .map((v) => v.trim())
          .join(' ');
  const username = sanitizeUsername(data.username);
  const candidate = full || (username ? `@${username}` : 'Telegram Runner');
  return candidate.replace(/\s+/g, ' ').slice(0, 40);
}

export function sanitizePhotoUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    return parsed.toString().slice(0, 500);
  } catch {
    return null;
  }
}

export function decodeTgAuthResultBase64(raw: string): Record<string, unknown> {
  const normalized = raw.trim().replace(/-/g, '+').replace(/_/g, '/');
  if (!normalized || normalized.length > 8192) {
    throw new Error('Invalid Telegram auth payload size');
  }
  const json = Buffer.from(normalized, 'base64').toString('utf8');
  const parsed: unknown = JSON.parse(json);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Malformed Telegram auth payload');
  }
  return parsed as Record<string, unknown>;
}

/**
 * Verifies classic Telegram Login Widget / OAuth redirect data using
 * secret_key = SHA256(bot_token) and HMAC-SHA256(data_check_string, secret_key).
 */
export function verifyTelegramBotAuthPayload(
  payload: Record<string, unknown>,
  botToken: string,
  nowSec: number = Math.floor(Date.now() / 1000),
): TelegramSessionUser {
  if (!botToken || !botToken.includes(':')) {
    throw new Error('Telegram bot token is missing or malformed');
  }

  const receivedHash = typeof payload['hash'] === 'string' ? payload['hash'].trim().toLowerCase() : '';
  if (!/^[a-f0-9]{64}$/.test(receivedHash)) {
    throw new Error('Missing or invalid Telegram hash');
  }

  const authDateNum = Number(payload['auth_date']);
  if (!Number.isFinite(authDateNum) || authDateNum <= 0) {
    throw new Error('Missing or invalid auth_date');
  }
  const age = nowSec - authDateNum;
  if (age > MAX_AUTH_AGE_SECONDS || age < -MAX_FUTURE_SKEW_SECONDS) {
    throw new Error('Telegram login payload expired');
  }

  const rawId = payload['id'];
  if (rawId === undefined || rawId === null || !/^\d{1,30}$/.test(String(rawId))) {
    throw new Error('Missing or invalid Telegram user id');
  }

  const checkPairs: string[] = [];
  for (const key of Object.keys(payload).sort()) {
    if (key === 'hash') continue;
    const val = payload[key];
    if (val === undefined || val === null) continue;
    checkPairs.push(`${key}=${String(val)}`);
  }
  const dataCheckString = checkPairs.join('\n');

  const secretKey = crypto.createHash('sha256').update(botToken, 'utf8').digest();
  const expectedHash = crypto
    .createHmac('sha256', secretKey)
    .update(dataCheckString, 'utf8')
    .digest('hex');

  const expectedBuf = Buffer.from(expectedHash, 'hex');
  const actualBuf = Buffer.from(receivedHash, 'hex');
  if (expectedBuf.length !== actualBuf.length || !crypto.timingSafeEqual(expectedBuf, actualBuf)) {
    throw new Error('Telegram signature verification failed');
  }

  const telegramId = String(rawId);
  return {
    uid: buildTelegramUid(telegramId),
    telegramId,
    username: sanitizeUsername(payload['username']),
    displayName: formatTelegramDisplayName({
      firstName: payload['first_name'],
      lastName: payload['last_name'],
      username: payload['username'],
    }),
    photoUrl: sanitizePhotoUrl(payload['photo_url']),
  };
}

export function resolveInitDataMaxAgeSeconds(
  env: NodeJS.ProcessEnv = process.env,
): number {
  const raw = env['TELEGRAM_INITDATA_MAX_AGE_SECONDS'];
  if (typeof raw === 'string' && raw.trim().length > 0) {
    const parsed = Number(raw.trim());
    if (Number.isFinite(parsed) && parsed >= 60) {
      return Math.floor(parsed);
    }
  }
  return MAX_AUTH_AGE_SECONDS;
}

/**
 * Verifies Telegram Mini App `window.Telegram.WebApp.initData` query string using
 * secret_key = HMAC-SHA256("WebAppData", bot_token) and HMAC-SHA256(data_check_string, secret_key).
 */
export function verifyTelegramWebAppInitData(
  initDataRaw: string,
  botToken: string,
  nowSec: number = Math.floor(Date.now() / 1000),
  maxAgeSeconds: number = resolveInitDataMaxAgeSeconds(),
): TelegramSessionUser {
  if (!botToken || !botToken.includes(':')) {
    throw new Error('Telegram bot token is missing or malformed');
  }

  const trimmed = initDataRaw.trim();
  if (!trimmed || trimmed.length > 8192) {
    throw new Error('Missing or invalid Telegram Mini App initData');
  }

  const params = new URLSearchParams(trimmed);
  const receivedHash = (params.get('hash') ?? '').trim().toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(receivedHash)) {
    throw new Error('Missing or invalid Telegram Mini App hash');
  }

  const authDateNum = Number(params.get('auth_date'));
  if (!Number.isFinite(authDateNum) || authDateNum <= 0) {
    throw new Error('Missing or invalid Telegram Mini App auth_date');
  }
  const age = nowSec - authDateNum;
  if (age > maxAgeSeconds || age < -MAX_FUTURE_SKEW_SECONDS) {
    throw new Error('Telegram Mini App initData expired');
  }

  const checkPairs: string[] = [];
  const entries: Array<[string, string]> = [];
  params.forEach((value, key) => {
    if (key === 'hash') return;
    entries.push([key, value]);
  });
  entries.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  for (const [key, value] of entries) {
    checkPairs.push(`${key}=${value}`);
  }
  const dataCheckString = checkPairs.join('\n');

  const secretKey = crypto.createHmac('sha256', 'WebAppData').update(botToken, 'utf8').digest();
  const expectedHash = crypto
    .createHmac('sha256', secretKey)
    .update(dataCheckString, 'utf8')
    .digest('hex');

  const expectedBuf = Buffer.from(expectedHash, 'hex');
  const actualBuf = Buffer.from(receivedHash, 'hex');
  if (expectedBuf.length !== actualBuf.length || !crypto.timingSafeEqual(expectedBuf, actualBuf)) {
    throw new Error('Telegram Mini App signature verification failed');
  }

  const rawUserJson = params.get('user');
  if (!rawUserJson) {
    throw new Error('Missing Telegram Mini App user payload');
  }
  let parsedUser: unknown;
  try {
    parsedUser = JSON.parse(rawUserJson);
  } catch {
    throw new Error('Malformed Telegram Mini App user payload');
  }
  if (!parsedUser || typeof parsedUser !== 'object' || Array.isArray(parsedUser)) {
    throw new Error('Malformed Telegram Mini App user payload');
  }

  return sanitizeTelegramMiniAppUser(parsedUser);
}

export type TelegramMiniAppCheckResult =
  | { ok: true; telegramUser: TelegramSessionUser }
  | { ok: false; status: 403; error: 'TELEGRAM_BOT_REQUIRED'; reasonCode: string; reason: string };

/**
 * Fail-closed gate check used by protected API endpoints.
 * Requires a valid bot token and cryptographically verified Telegram Mini App initData.
 */
export function verifyTelegramMiniAppRequest(params: {
  rawInitData: unknown;
  botToken?: string | null;
  nowSec?: number;
  maxAgeSeconds?: number;
}): TelegramMiniAppCheckResult {
  const botToken =
    (params.botToken === undefined ? resolveTelegramBotToken() : params.botToken)?.trim() || '';
  if (!botToken || !botToken.includes(':')) {
    return {
      ok: false,
      status: 403,
      error: 'TELEGRAM_BOT_REQUIRED',
      reasonCode: 'bot_token_missing',
      reason: 'TELEGRAM_BOT_TOKEN is not configured on the server.',
    };
  }

  const rawInitData = typeof params.rawInitData === 'string' ? params.rawInitData.trim() : '';
  if (!rawInitData) {
    return {
      ok: false,
      status: 403,
      error: 'TELEGRAM_BOT_REQUIRED',
      reasonCode: 'initdata_missing',
      reason: 'Missing Telegram Mini App initData.',
    };
  }

  try {
    const telegramUser = verifyTelegramWebAppInitData(
      rawInitData,
      botToken,
      params.nowSec ?? Math.floor(Date.now() / 1000),
      params.maxAgeSeconds ?? resolveInitDataMaxAgeSeconds(),
    );
    return { ok: true, telegramUser };
  } catch (err) {
    const reason = err instanceof Error ? err.message : 'Invalid Telegram Mini App initData.';
    const reasonCode = /expired/i.test(reason)
      ? 'initdata_expired'
      : /signature/i.test(reason)
        ? 'initdata_signature_invalid'
        : 'initdata_invalid';
    return {
      ok: false,
      status: 403,
      error: 'TELEGRAM_BOT_REQUIRED',
      reasonCode,
      reason,
    };
  }
}

/**
 * Normalizes and validates a raw Telegram WebApp `user` object (used both after
 * HMAC verification and as a non-production fallback when TELEGRAM_BOT_TOKEN is unset).
 */
export function sanitizeTelegramMiniAppUser(rawUser: unknown): TelegramSessionUser {
  if (!rawUser || typeof rawUser !== 'object' || Array.isArray(rawUser)) {
    throw new Error('Malformed Telegram Mini App user payload');
  }
  const userObj = rawUser as Record<string, unknown>;
  const rawId = userObj['id'];
  if (rawId === undefined || rawId === null || !/^\d{1,30}$/.test(String(rawId).trim())) {
    throw new Error('Missing or invalid Telegram user id');
  }

  const telegramId = String(rawId).trim();
  return {
    uid: buildTelegramUid(telegramId),
    telegramId,
    username: sanitizeUsername(userObj['username']),
    displayName: formatTelegramDisplayName({
      firstName: userObj['first_name'],
      lastName: userObj['last_name'],
      name: userObj['name'],
      username: userObj['username'],
    }),
    photoUrl: sanitizePhotoUrl(userObj['photo_url']),
  };
}

/**
 * Preview/dev fallback parser used ONLY when neither TELEGRAM_BOT_TOKEN nor BOT_TOKEN
 * is set in backend secrets yet. Extracts the Telegram Mini App user from `initData` or
 * `initDataUnsafe.user` without cryptographic HMAC verification.
 */
export function parseUnsafeTelegramWebAppInitData(
  initDataRaw: string,
  unsafeUserFallback?: unknown,
): TelegramSessionUser {
  const trimmed = typeof initDataRaw === 'string' ? initDataRaw.trim() : '';
  if (trimmed && trimmed.length <= 8192) {
    const params = new URLSearchParams(trimmed);
    const rawUserJson = params.get('user');
    if (rawUserJson) {
      let parsedUser: unknown;
      try {
        parsedUser = JSON.parse(rawUserJson);
      } catch {
        throw new Error('Malformed Telegram Mini App user payload');
      }
      return sanitizeTelegramMiniAppUser(parsedUser);
    }
  }

  if (unsafeUserFallback && typeof unsafeUserFallback === 'object' && !Array.isArray(unsafeUserFallback)) {
    return sanitizeTelegramMiniAppUser(unsafeUserFallback);
  }

  throw new Error('Telegram Mini App user data is missing.');
}

function decodeBase64UrlBuffer(segment: string): Buffer {
  const padded =
    segment.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (segment.length % 4)) % 4);
  return Buffer.from(padded, 'base64');
}

function decodeBase64UrlJson(segment: string): Record<string, unknown> {
  const parsed: unknown = JSON.parse(decodeBase64UrlBuffer(segment).toString('utf8'));
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Malformed JWT segment');
  }
  return parsed as Record<string, unknown>;
}

/**
 * Parses and validates claims inside a Telegram OIDC id_token JWT.
 */
export function decodeAndValidateTelegramIdToken(
  idToken: string,
  expectedClientId: string,
  nowSec: number = Math.floor(Date.now() / 1000),
): TelegramSessionUser {
  const parts = idToken.split('.');
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) {
    throw new Error('Invalid Telegram id_token format');
  }

  const claims = decodeBase64UrlJson(parts[1]);
  const iss = typeof claims['iss'] === 'string' ? claims['iss'].replace(/\/+$/, '') : '';
  if (iss !== TELEGRAM_ISSUER) {
    throw new Error('Invalid Telegram id_token issuer');
  }

  const aud = claims['aud'];
  const audValid =
    (typeof aud === 'string' && aud === expectedClientId) ||
    (Array.isArray(aud) && aud.includes(expectedClientId));
  if (!audValid) {
    throw new Error('Invalid Telegram id_token audience');
  }

  const exp = Number(claims['exp']);
  if (!Number.isFinite(exp) || exp <= nowSec - 60) {
    throw new Error('Telegram id_token expired');
  }

  const iat = claims['iat'] !== undefined ? Number(claims['iat']) : null;
  if (iat !== null && (!Number.isFinite(iat) || iat > nowSec + MAX_FUTURE_SKEW_SECONDS)) {
    throw new Error('Invalid Telegram id_token issued-at claim');
  }

  const sub = claims['sub'] ?? claims['id'];
  if (sub === undefined || sub === null || String(sub).trim().length === 0) {
    throw new Error('Missing Telegram subject claim');
  }

  const telegramId = String(sub).trim();
  const username = sanitizeUsername(claims['preferred_username'] ?? claims['username']);
  return {
    uid: buildTelegramUid(telegramId),
    telegramId,
    username,
    displayName: formatTelegramDisplayName({
      name: claims['name'],
      firstName: claims['given_name'] ?? claims['first_name'],
      lastName: claims['family_name'] ?? claims['last_name'],
      username,
    }),
    photoUrl: sanitizePhotoUrl(claims['picture'] ?? claims['photo_url']),
  };
}

export async function fetchTelegramJwks(forceRefresh = false): Promise<TelegramJwk[]> {
  const now = Date.now();
  if (!forceRefresh && jwksCache && now - jwksCache.fetchedAt < JWKS_CACHE_TTL_MS) {
    return jwksCache.keys;
  }

  const resp = await fetch(TELEGRAM_JWKS_URL, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(5000),
  });
  if (!resp.ok) {
    throw new Error(`Failed to fetch Telegram JWKS (${resp.status})`);
  }
  const data = (await resp.json()) as { keys?: unknown };
  if (!Array.isArray(data.keys) || data.keys.length === 0) {
    throw new Error('Telegram JWKS response did not include any signing keys');
  }
  const keys = data.keys.filter(
    (k): k is TelegramJwk => Boolean(k && typeof k === 'object' && typeof (k as TelegramJwk).kty === 'string'),
  );
  jwksCache = { keys, fetchedAt: now };
  return keys;
}

function verifyJwtSignatureWithJwk(
  signingInput: Buffer,
  signature: Buffer,
  alg: string,
  jwk: TelegramJwk,
): boolean {
  const publicKey = crypto.createPublicKey({
    key: jwk as unknown as crypto.JsonWebKey,
    format: 'jwk',
  });
  if (alg === 'RS256') {
    return crypto.verify('sha256', signingInput, publicKey, signature);
  }
  if (alg === 'ES256' || alg === 'ES256K') {
    return crypto.verify(
      'sha256',
      signingInput,
      { key: publicKey, dsaEncoding: 'ieee-p1363' },
      signature,
    );
  }
  if (alg === 'EdDSA') {
    return crypto.verify(null, signingInput, publicKey, signature);
  }
  return false;
}

/**
 * Cryptographically verifies a Telegram id_token JWT using Telegram's official
 * JWKS public keys and validates issuer, audience, expiry, and subject claims.
 */
export async function verifyTelegramIdToken(
  idToken: string,
  expectedClientId: string,
  opts?: {
    nowSec?: number;
    getJwks?: (forceRefresh?: boolean) => Promise<TelegramJwk[]>;
  },
): Promise<TelegramSessionUser> {
  const parts = idToken.split('.');
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) {
    throw new Error('Invalid Telegram id_token format');
  }

  const header = decodeBase64UrlJson(parts[0]);
  const alg = typeof header['alg'] === 'string' ? header['alg'] : '';
  const kid = typeof header['kid'] === 'string' ? header['kid'] : undefined;
  if (!['RS256', 'ES256', 'ES256K', 'EdDSA'].includes(alg)) {
    throw new Error(`Unsupported Telegram id_token signing algorithm: ${alg || 'none'}`);
  }

  const getJwks = opts?.getJwks ?? fetchTelegramJwks;
  let keys = await getJwks(false);
  let candidates = keys.filter((k) => (!kid || k.kid === kid) && (!k.alg || k.alg === alg));

  if (candidates.length === 0) {
    keys = await getJwks(true);
    candidates = keys.filter((k) => (!kid || k.kid === kid) && (!k.alg || k.alg === alg));
  }
  if (candidates.length === 0) {
    throw new Error('No matching Telegram JWKS signing key found for id_token');
  }

  const signingInput = Buffer.from(`${parts[0]}.${parts[1]}`, 'utf8');
  const signature = decodeBase64UrlBuffer(parts[2]);

  const signatureValid = candidates.some((jwk) => {
    try {
      return verifyJwtSignatureWithJwk(signingInput, signature, alg, jwk);
    } catch {
      return false;
    }
  });
  if (!signatureValid) {
    throw new Error('Telegram id_token cryptographic signature verification failed');
  }

  return decodeAndValidateTelegramIdToken(idToken, expectedClientId, opts?.nowSec);
}

export function resolveTelegramBotToken(env: NodeJS.ProcessEnv = process.env): string | null {
  const token = (env['TELEGRAM_BOT_TOKEN'] || env['BOT_TOKEN'] || '').trim();
  return token && token.includes(':') ? token : null;
}

export function isTelegramBotNotStartedError(status: number, description?: string): boolean {
  if (status === 403) return true;
  if (typeof description !== 'string') return false;
  return /bot was blocked|can't initiate conversation|chat not found|user is deactivated|forbidden/i.test(
    description,
  );
}

export async function sendTelegramBotMessage(params: {
  chatId: string | number;
  text: string;
  replyMarkup?: Record<string, unknown>;
  botToken?: string | null;
  fetchImpl?: typeof fetch;
}): Promise<{
  ok: boolean;
  httpStatus?: number;
  botApiError?: string;
  botNotStarted?: boolean;
  retryAfterSec?: number;
}> {
  const botToken = (params.botToken ?? resolveTelegramBotToken())?.trim() || null;
  if (!botToken) {
    return {
      ok: false,
      botApiError: 'TELEGRAM_BOT_TOKEN is not configured on the server.',
    };
  }
  const doFetch = params.fetchImpl ?? fetch;
  try {
    const resp = await doFetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: params.chatId,
        text: params.text,
        ...(params.replyMarkup ? { reply_markup: params.replyMarkup } : {}),
      }),
      signal: AbortSignal.timeout(6000),
    });

    const data = (await resp.json().catch(() => ({}))) as {
      ok?: boolean;
      description?: string;
      parameters?: { retry_after?: number };
    };

    if (!resp.ok || !data.ok) {
      const desc = data.description || `Telegram Bot API returned HTTP ${resp.status}`;
      const rawRetry = data.parameters?.retry_after;
      const retryAfterSec =
        resp.status === 429 && typeof rawRetry === 'number' && Number.isFinite(rawRetry) && rawRetry > 0
          ? Math.ceil(rawRetry)
          : undefined;
      return {
        ok: false,
        httpStatus: resp.status,
        botApiError: desc,
        botNotStarted: isTelegramBotNotStartedError(resp.status, desc),
        ...(retryAfterSec !== undefined ? { retryAfterSec } : {}),
      };
    }

    return { ok: true, httpStatus: resp.status };
  } catch (err) {
    return {
      ok: false,
      botApiError: err instanceof Error ? err.message : 'Unable to reach Telegram Bot API',
    };
  }
}


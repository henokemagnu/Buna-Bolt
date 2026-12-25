import { fetchWithTimeout } from './network';
import { PHONE_AUTH_ERRORS, sanitizeE164Phone } from './phoneFormat';
import {
  getLocalUserByPhoneNumber,
  getLocalUserByTelegramId,
  sanitizeAccountDisplayName,
  saveLocalUserRecord,
  type BunaBoltUserRecord,
} from './userStore';

const TELEGRAM_LOGIN_SCRIPT_URL = 'https://oauth.telegram.org/js/telegram-login.js?6';
const TELEGRAM_TRUSTED_ORIGINS = new Set(['https://oauth.telegram.org', 'https://oauth.tg.dev']);
const TELEGRAM_MINI_APP_SIGNED_OUT_KEY = 'buna_bolt_tg_signed_out';
const SDK_LOAD_TIMEOUT_MS = 10_000;
const AUTH_POPUP_TIMEOUT_MS = 120_000;

export interface TelegramUser {
  uid: string;
  telegramId: string;
  displayName: string;
  username: string | null;
  photoUrl: string | null;
  phoneNumber?: string;
}

export interface PendingTelegramRegistration {
  telegramUser: TelegramUser;
  pendingRegistrationToken: string;
  suggestedDisplayName: string;
  phoneNumber?: string;
}

export type TelegramSignInFlowResult =
  | {
      status: 'authenticated';
      user: TelegramUser;
      account?: BunaBoltUserRecord;
    }
  | ({
      status: 'needs_registration';
    } & PendingTelegramRegistration)
  | {
      status: 'no_account';
      telegramUser: TelegramUser;
    }
  | {
      status: 'account_exists';
      telegramUser: TelegramUser;
    };

export interface TelegramAuthStatus {
  connected: boolean;
  user: TelegramUser | null;
  configured: boolean;
  clientId?: string | null;
  mode?: 'oidc' | 'bot' | 'unconfigured';
  callbackUrl?: string;
  origin?: string;
}

interface TelegramLoginSdkResult {
  id_token?: string;
  user?: Record<string, unknown>;
  result?: unknown;
  tgAuthResult?: string;
  error?: string;
  id?: number | string;
  first_name?: string;
  last_name?: string;
  username?: string;
  photo_url?: string;
  hash?: string;
  auth_date?: number | string;
  [key: string]: unknown;
}

interface TelegramLoginSdk {
  init?: (
    options: {
      client_id: string;
      request_access?: string | string[];
      nonce?: string;
      lang?: string;
    },
    callback?: (result: TelegramLoginSdkResult | false | null | undefined) => void,
  ) => void;
  open?: (
    callback?: (result: TelegramLoginSdkResult | false | null | undefined) => void,
  ) => void;
  auth?: (
    options: {
      client_id: string;
      request_access?: string | string[];
      nonce?: string;
      lang?: string;
    },
    callback?: (result: TelegramLoginSdkResult | false | null | undefined) => void,
  ) => void;
  close?: () => void;
}

export interface TelegramWebAppUser {
  id: number | string;
  first_name?: string;
  last_name?: string;
  username?: string;
  photo_url?: string;
}

export interface TelegramWebApp {
  initData?: string;
  initDataUnsafe?: {
    user?: TelegramWebAppUser;
    [key: string]: unknown;
  };
  ready?: () => void;
  expand?: () => void;
  openInvoice?: (
    url: string,
    callback?: (status: 'paid' | 'cancelled' | 'failed' | 'pending') => void,
  ) => void;
  openTelegramLink?: (url: string) => void;
}

interface GlobalTelegramWindow {
  Telegram?: {
    Login?: TelegramLoginSdk;
    WebApp?: TelegramWebApp;
  };
  __bunaTelegramOnAuth?: (result: TelegramLoginSdkResult) => void;
}

export type NormalizedTelegramAuthPayload =
  | {
      kind: 'id_token';
      idToken: string;
      claims: Record<string, unknown>;
      keys: string[];
    }
  | {
      kind: 'user_auth';
      userAuth: Record<string, unknown>;
      keys: string[];
    }
  | {
      kind: 'tg_auth_result';
      tgAuthResult: string;
      keys: string[];
    }
  | {
      kind: 'webapp_init_data';
      initData: string;
      initDataUnsafeUser?: TelegramWebAppUser | null;
      keys: string[];
    };

export class TelegramAuthError extends Error {
  setupRequired: boolean;
  callbackUrl?: string;
  origin?: string;
  rateLimited?: boolean;
  retryAfterSeconds?: number;
  sentAt?: number;
  expiresAt?: number;
  codeReason?: string;
  errorCode?: string;
  botUrl?: string;

  constructor(
    message: string,
    opts?: {
      setupRequired?: boolean;
      callbackUrl?: string;
      origin?: string;
      rateLimited?: boolean;
      retryAfterSeconds?: number;
      sentAt?: number;
      expiresAt?: number;
      codeReason?: string;
      errorCode?: string;
      botUrl?: string;
    },
  ) {
    super(message);
    this.name = 'TelegramAuthError';
    this.setupRequired = Boolean(opts?.setupRequired);
    this.callbackUrl = opts?.callbackUrl;
    this.origin = opts?.origin;
    this.rateLimited = opts?.rateLimited;
    this.retryAfterSeconds = opts?.retryAfterSeconds;
    this.sentAt = opts?.sentAt;
    this.expiresAt = opts?.expiresAt;
    this.codeReason = opts?.codeReason;
    this.errorCode = opts?.errorCode;
    this.botUrl = opts?.botUrl;
  }
}

export function isSafeTelegramBotUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'https:' && parsed.hostname === 't.me';
  } catch {
    return false;
  }
}

export function isTrustedOAuthOrigin(origin: string): boolean {
  return origin === window.location.origin;
}

function getSafeSessionStorage(): Storage | null {
  try {
    return typeof sessionStorage !== 'undefined' ? sessionStorage : null;
  } catch {
    return null;
  }
}

export function getTelegramMiniAppWebApp(
  win: GlobalTelegramWindow | undefined =
    typeof window !== 'undefined' ? (window as unknown as GlobalTelegramWindow) : undefined,
): TelegramWebApp | null {
  return win?.Telegram?.WebApp ?? null;
}

export function getTelegramMiniAppUser(
  win: GlobalTelegramWindow | undefined =
    typeof window !== 'undefined' ? (window as unknown as GlobalTelegramWindow) : undefined,
): TelegramWebAppUser | null {
  const user = getTelegramMiniAppWebApp(win)?.initDataUnsafe?.user;
  if (!user || typeof user !== 'object') return null;
  const rawId = user.id;
  if (rawId === undefined || rawId === null || String(rawId).trim().length === 0) {
    return null;
  }
  return user;
}

export function isInsideTelegramMiniApp(
  win: GlobalTelegramWindow | undefined =
    typeof window !== 'undefined' ? (window as unknown as GlobalTelegramWindow) : undefined,
): boolean {
  return Boolean(getTelegramMiniAppUser(win));
}

export function initTelegramMiniApp(
  win: GlobalTelegramWindow | undefined =
    typeof window !== 'undefined' ? (window as unknown as GlobalTelegramWindow) : undefined,
): boolean {
  const webApp = getTelegramMiniAppWebApp(win);
  if (!webApp) return false;
  try {
    webApp.ready?.();
  } catch {
    // Non-fatal in partial WebView environments
  }
  try {
    webApp.expand?.();
  } catch {
    // Non-fatal in partial WebView environments
  }
  return true;
}

export function hasMiniAppSignedOutThisSession(storage: Storage | null = getSafeSessionStorage()): boolean {
  try {
    return storage?.getItem(TELEGRAM_MINI_APP_SIGNED_OUT_KEY) === '1';
  } catch {
    return false;
  }
}

export function setMiniAppSignedOutThisSession(
  signedOut: boolean,
  storage: Storage | null = getSafeSessionStorage(),
): void {
  try {
    if (signedOut) {
      storage?.setItem(TELEGRAM_MINI_APP_SIGNED_OUT_KEY, '1');
    } else {
      storage?.removeItem(TELEGRAM_MINI_APP_SIGNED_OUT_KEY);
    }
  } catch {
    // Ignore restricted sessionStorage errors
  }
}

export function isTrustedTelegramOAuthOrigin(origin: string): boolean {
  return TELEGRAM_TRUSTED_ORIGINS.has(origin);
}

export function getValidatedTelegramOrigin(
  rawOrigin: string = typeof window !== 'undefined' ? window.location.origin : '',
): string {
  const origin = rawOrigin.trim();
  if (!origin || origin === 'null') {
    throw new TelegramAuthError(
      'Unable to determine a valid site origin for Telegram Sign-In.',
      { setupRequired: true },
    );
  }
  return origin;
}

export function appendOriginToTelegramAuthUrl(
  rawUrl: string,
  origin: string = getValidatedTelegramOrigin(),
): string {
  const cleanOrigin = getValidatedTelegramOrigin(origin);
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return rawUrl;
  }

  if (TELEGRAM_TRUSTED_ORIGINS.has(parsed.origin) && parsed.pathname === '/auth') {
    const existingOrigin = parsed.searchParams.get('origin');
    if (!existingOrigin || existingOrigin.trim().length === 0) {
      if (parsed.searchParams.has('origin')) {
        parsed.searchParams.set('origin', cleanOrigin);
        return parsed.toString();
      }
      const sep = rawUrl.includes('?') ? '&' : '?';
      return `${rawUrl}${sep}origin=${encodeURIComponent(cleanOrigin)}`;
    }
  }

  return rawUrl;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

function safeJsonParse(raw: string): unknown {
  const trimmed = raw.trim();
  if (!trimmed || (!trimmed.startsWith('{') && !trimmed.startsWith('['))) {
    return null;
  }
  try {
    return JSON.parse(trimmed);
  } catch {
    return null;
  }
}

function isJwtString(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  const parts = trimmed.split('.');
  return parts.length === 3 && parts[0].length > 0 && parts[1].length > 0 && parts[2].length > 0;
}

function decodeBase64UrlUtf8(segment: string): string {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  if (typeof atob === 'function') {
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder().decode(bytes);
  }
  return Buffer.from(padded, 'base64').toString('utf8');
}

/**
 * Decodes the payload segment of a JWT id_token safely for claim inspection
 * (`sub`, `name`, `preferred_username`, `picture`). Signature verification
 * is still enforced on the backend via Telegram JWKS before issuing a session.
 */
export function decodeJwtPayloadClient(idToken: string): Record<string, unknown> | null {
  if (!isJwtString(idToken)) return null;
  try {
    const parts = idToken.trim().split('.');
    const decoded = JSON.parse(decodeBase64UrlUtf8(parts[1])) as unknown;
    return isRecord(decoded) ? decoded : null;
  } catch {
    return null;
  }
}

function hasTelegramUserFields(obj: Record<string, unknown>): boolean {
  if (obj['id'] !== undefined && obj['id'] !== null && String(obj['id']).trim() !== '') {
    return true;
  }
  return Boolean(obj['hash'] && obj['auth_date']);
}

export function collectPayloadKeys(raw: unknown, prefix = '', depth = 0): string[] {
  if (depth > 3 || raw === null || raw === undefined) return [];
  let value: unknown = raw;
  if (typeof value === 'string') {
    const parsed = safeJsonParse(value);
    if (!parsed) return [];
    value = parsed;
  }
  if (!isRecord(value)) return [];

  const keys: string[] = [];
  for (const key of Object.keys(value)) {
    const fullKey = prefix ? `${prefix}.${key}` : key;
    keys.push(fullKey);
    const nested = value[key];
    if (isRecord(nested) || (typeof nested === 'string' && nested.trim().startsWith('{'))) {
      keys.push(...collectPayloadKeys(nested, fullKey, depth + 1));
    }
  }
  return Array.from(new Set(keys));
}

/**
 * Parses and normalizes all supported Telegram Login popup / postMessage response formats:
 * - JWT `id_token` (or `result` JWT string / `auth_result` wrapper)
 * - Nested JSON strings in `event.data` or `result`
 * - Direct Telegram user object (`id`, `first_name`, `last_name`, `username`, `photo_url`, `auth_date`, `hash`)
 * - Classic base64 `tgAuthResult`
 */
export function normalizeTelegramAuthPayload(
  raw: unknown,
  depth = 0,
): NormalizedTelegramAuthPayload | null {
  if (depth > 4 || raw === null || raw === undefined) return null;

  const keys = collectPayloadKeys(raw);

  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    if (isJwtString(trimmed)) {
      const claims = decodeJwtPayloadClient(trimmed);
      if (claims && (claims['sub'] !== undefined || claims['id'] !== undefined)) {
        return { kind: 'id_token', idToken: trimmed, claims, keys: keys.length ? keys : ['id_token'] };
      }
    }
    const parsedJson = safeJsonParse(trimmed);
    if (parsedJson) {
      return normalizeTelegramAuthPayload(parsedJson, depth + 1);
    }
    return null;
  }

  if (!isRecord(raw)) return null;

  // 1. Explicit id_token or JWT in `id_token` / `idToken` / `result`
  const tokenCandidate =
    (typeof raw['id_token'] === 'string' && raw['id_token'].trim()) ||
    (typeof raw['idToken'] === 'string' && raw['idToken'].trim()) ||
    (isJwtString(raw['result']) && raw['result'].trim()) ||
    '';

  if (tokenCandidate && isJwtString(tokenCandidate)) {
    const claims = decodeJwtPayloadClient(tokenCandidate);
    if (claims && (claims['sub'] !== undefined || claims['id'] !== undefined)) {
      return { kind: 'id_token', idToken: tokenCandidate, claims, keys };
    }
  }

  // 2. Nested `result` (object or JSON string inside postMessage payload)
  if (raw['result'] !== undefined && raw['result'] !== null) {
    const nestedResult = normalizeTelegramAuthPayload(raw['result'], depth + 1);
    if (nestedResult) {
      return { ...nestedResult, keys: Array.from(new Set([...keys, ...nestedResult.keys])) };
    }
  }

  // 3. Base64url `tgAuthResult`
  if (typeof raw['tgAuthResult'] === 'string' && raw['tgAuthResult'].trim().length > 0) {
    return {
      kind: 'tg_auth_result',
      tgAuthResult: raw['tgAuthResult'].trim(),
      keys,
    };
  }

  // 4. Direct Telegram user object at top level (`id`, `first_name`, `username`, `auth_date`, `hash`, ...)
  if (hasTelegramUserFields(raw)) {
    return { kind: 'user_auth', userAuth: raw, keys };
  }

  // 5. Nested `user` object (`{ user: { id, first_name, ... } }`)
  if (isRecord(raw['user']) && hasTelegramUserFields(raw['user'])) {
    return { kind: 'user_auth', userAuth: raw['user'], keys };
  }

  return null;
}

function formatTelegramFailureMessage(
  rawPayload: unknown,
  sdkResult: unknown,
  fallbackReason?: string,
): string {
  const keys = Array.from(
    new Set([...collectPayloadKeys(rawPayload), ...collectPayloadKeys(sdkResult)]),
  );
  const keysText = keys.length > 0 ? keys.join(', ') : 'none';
  const base = fallbackReason && fallbackReason !== 'missing id_token'
    ? fallbackReason
    : 'Telegram did not return a valid id_token or user payload';
  return `${base} (received keys: ${keysText})`;
}

let cachedServerClientId: string | null = null;
let cachedOrigin: string | null = null;
let sdkLoadPromise: Promise<TelegramLoginSdk> | null = null;
let sdkLoadedClientId: string | null = null;

function getEnvTelegramClientId(): string {
  const raw = (import.meta as unknown as { env?: Record<string, unknown> }).env?.[
    'VITE_TELEGRAM_CLIENT_ID'
  ];
  return typeof raw === 'string' ? raw.trim() : '';
}

function getKnownTelegramClientId(): string {
  return getEnvTelegramClientId() || cachedServerClientId || '';
}

function getTelegramLoginSdk(): TelegramLoginSdk | null {
  if (typeof window === 'undefined') return null;
  return (window as unknown as GlobalTelegramWindow).Telegram?.Login ?? null;
}

/**
 * Loads Telegram's official Web Login SDK (https://oauth.telegram.org/js/telegram-login.js?6)
 * with data-client-id and data-request-access="write" so popup opening stays synchronous
 * on user click once preloaded.
 */
export function loadTelegramLoginSdk(clientId: string): Promise<TelegramLoginSdk> {
  const cleanId = clientId.trim();
  if (!cleanId) {
    return Promise.reject(
      new TelegramAuthError(
        'Telegram Sign-In requires VITE_TELEGRAM_CLIENT_ID (or TELEGRAM_CLIENT_ID) to be configured.',
        {
          setupRequired: true,
          origin: typeof window !== 'undefined' ? window.location.origin : cachedOrigin || undefined,
        },
      ),
    );
  }

  const existing = getTelegramLoginSdk();
  if (existing && sdkLoadedClientId === cleanId && (existing.init || existing.auth)) {
    return Promise.resolve(existing);
  }

  if (sdkLoadPromise && sdkLoadedClientId === cleanId) {
    return sdkLoadPromise;
  }

  sdkLoadedClientId = cleanId;
  sdkLoadPromise = new Promise<TelegramLoginSdk>((resolve, reject) => {
    if (typeof document === 'undefined') {
      reject(new TelegramAuthError('Telegram Sign-In is only available in a browser.'));
      return;
    }

    const oldScript = document.querySelector<HTMLScriptElement>('script[data-buna-telegram-login="1"]');
    if (oldScript) {
      oldScript.remove();
    }

    const script = document.createElement('script');
    script.src = TELEGRAM_LOGIN_SCRIPT_URL;
    script.async = true;
    script.setAttribute('data-buna-telegram-login', '1');
    script.setAttribute('data-client-id', cleanId);
    script.setAttribute('data-request-access', 'write');
    script.setAttribute('data-onauth', 'window.__bunaTelegramOnAuth && window.__bunaTelegramOnAuth(data)');

    const timeoutId = window.setTimeout(() => {
      sdkLoadPromise = null;
      reject(
        new TelegramAuthError('Timed out loading Telegram Login SDK. Please check your connection.'),
      );
    }, SDK_LOAD_TIMEOUT_MS);

    script.onload = () => {
      window.clearTimeout(timeoutId);
      const api = getTelegramLoginSdk();
      if (!api || (!api.init && !api.auth)) {
        sdkLoadPromise = null;
        reject(new TelegramAuthError('Telegram Login SDK failed to initialize.'));
        return;
      }
      resolve(api);
    };

    script.onerror = () => {
      window.clearTimeout(timeoutId);
      sdkLoadPromise = null;
      reject(
        new TelegramAuthError(
          'Unable to reach oauth.telegram.org. Check your connection or content blocker.',
        ),
      );
    };

    (document.head || document.body || document.documentElement).appendChild(script);
  });

  return sdkLoadPromise;
}

export function preloadTelegramLoginSdk(clientId?: string | null): void {
  const targetId = (clientId || getKnownTelegramClientId()).trim();
  if (!targetId || typeof document === 'undefined') return;
  void loadTelegramLoginSdk(targetId).catch(() => {
    // Non-fatal background preload; click flow will retry and report errors cleanly
  });
}

// Preload immediately if VITE_TELEGRAM_CLIENT_ID is available at build time
if (typeof window !== 'undefined' && getEnvTelegramClientId()) {
  preloadTelegramLoginSdk(getEnvTelegramClientId());
}

export async function fetchTelegramAuthStatus(): Promise<TelegramAuthStatus> {
  const resp = await fetchWithTimeout('/api/auth/status', { credentials: 'include' }, 3500);
  if (!resp.ok) {
    throw new Error('Unable to check Telegram sign-in status');
  }
  const status = (await resp.json()) as TelegramAuthStatus;
  if (typeof status.clientId === 'string' && status.clientId.trim()) {
    cachedServerClientId = status.clientId.trim();
    preloadTelegramLoginSdk(cachedServerClientId);
  }
  if (typeof status.origin === 'string' && status.origin) {
    cachedOrigin = status.origin;
  }
  return status;
}

export async function signOutTelegram(): Promise<void> {
  if (isInsideTelegramMiniApp()) {
    setMiniAppSignedOutThisSession(true);
  }
  await fetchWithTimeout(
    '/api/auth/logout',
    {
      method: 'POST',
      credentials: 'include',
    },
    3500,
  );
}

async function resolveClientIdForSignIn(): Promise<string> {
  const known = getKnownTelegramClientId();
  if (known) return known;

  const resp = await fetchWithTimeout('/api/auth/url', { credentials: 'include' }, 5000);
  const data = (await resp.json().catch(() => ({}))) as {
    clientId?: string;
    error?: string;
    setupRequired?: boolean;
    callbackUrl?: string;
    origin?: string;
  };

  if (!resp.ok || !data.clientId) {
    throw new TelegramAuthError(
      data.error ||
        'Telegram Sign-In requires VITE_TELEGRAM_CLIENT_ID (or TELEGRAM_CLIENT_ID) to be configured.',
      {
        setupRequired: data.setupRequired ?? true,
        callbackUrl: data.callbackUrl,
        origin: data.origin || window.location.origin,
      },
    );
  }

  cachedServerClientId = data.clientId.trim();
  if (data.origin) cachedOrigin = data.origin;
  return cachedServerClientId;
}

function buildSuggestedDisplayName(user: TelegramUser): string {
  if (user.displayName && user.displayName !== 'Telegram Runner') {
    const clean = sanitizeAccountDisplayName(user.displayName);
    if (clean) return clean;
  }
  if (user.username) {
    return sanitizeAccountDisplayName(user.username);
  }
  return '';
}

async function verifyTelegramAuthWithBackend(
  normalized: NormalizedTelegramAuthPayload,
  intent?: 'signin' | 'signup',
): Promise<TelegramSignInFlowResult> {
  const baseBody =
    normalized.kind === 'webapp_init_data'
      ? {
          initData: normalized.initData,
          ...(normalized.initDataUnsafeUser
            ? { initDataUnsafeUser: normalized.initDataUnsafeUser }
            : {}),
        }
      : normalized.kind === 'id_token'
        ? { id_token: normalized.idToken }
        : normalized.kind === 'tg_auth_result'
          ? { tgAuthResult: normalized.tgAuthResult }
          : { queryAuth: normalized.userAuth };
  const body = intent ? { ...baseBody, intent } : baseBody;

  const resp = await fetchWithTimeout(
    '/api/auth/telegram/verify',
    {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    },
    8000,
  );

  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    accountExists?: boolean;
    user?: TelegramUser;
    account?: BunaBoltUserRecord;
    telegramUser?: TelegramUser;
    pendingRegistrationToken?: string;
    error?: string;
    setupRequired?: boolean;
    origin?: string;
  };

  if (!resp.ok || !data.ok) {
    throw new TelegramAuthError(
      data.error || 'Telegram session verification failed.',
      {
        setupRequired: Boolean(data.setupRequired),
        origin: data.origin || window.location.origin,
      },
    );
  }

  if (intent === 'signin' && data.accountExists === false && data.telegramUser) {
    return {
      status: 'no_account',
      telegramUser: data.telegramUser,
    };
  }

  if (intent === 'signup' && data.accountExists === true && data.telegramUser) {
    return {
      status: 'account_exists',
      telegramUser: data.telegramUser,
    };
  }

  if (data.accountExists === false && data.telegramUser && data.pendingRegistrationToken) {
    const existingLocal = getLocalUserByTelegramId(data.telegramUser.telegramId);
    const suggestedDisplayName =
      existingLocal?.displayName || buildSuggestedDisplayName(data.telegramUser);
    return {
      status: 'needs_registration',
      telegramUser: data.telegramUser,
      pendingRegistrationToken: data.pendingRegistrationToken,
      suggestedDisplayName,
    };
  }

  if (!data.user) {
    throw new TelegramAuthError('Telegram session could not be established.');
  }

  const savedAccount = saveLocalUserRecord(
    data.account ?? {
      uid: data.user.uid,
      telegramId: data.user.telegramId,
      displayName: data.user.displayName,
      name: data.user.displayName,
      username: data.user.username,
      photoUrl: data.user.photoUrl,
      authMethod: 'telegram',
      createdAt: new Date().toISOString(),
    },
  );

  return {
    status: 'authenticated',
    user: data.user,
    account: savedAccount,
  };
}

export interface SignupVerificationCodeResult {
  delivered: boolean;
  fallback: boolean;
  fallbackReason?: 'missing_token' | 'bot_api_error';
  fallbackCode?: string;
  fallbackMessage?: string;
  botApiError?: string;
  sentAt?: number;
  expiresAt?: number;
  cooldownSeconds?: number;
}

export async function sendTelegramSignupCode(
  pendingRegistrationToken: string,
  opts?: { phoneNumber?: string },
): Promise<SignupVerificationCodeResult> {
  const token = pendingRegistrationToken.trim();
  if (!token) {
    throw new TelegramAuthError('Missing pending registration session. Please restart Sign-Up.');
  }

  const webApp = getTelegramMiniAppWebApp();
  const rawInitData = typeof webApp?.initData === 'string' ? webApp.initData.trim() : '';

  const resp = await fetchWithTimeout(
    '/api/telegram/send-signup-code',
    {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        pendingRegistrationToken: token,
        ...(rawInitData ? { initData: rawInitData } : {}),
        ...(opts?.phoneNumber ? { phoneNumber: opts.phoneNumber } : {}),
      }),
    },
    8000,
  );

  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    code?: string;
    botUrl?: string;
    delivered?: boolean;
    fallback?: boolean;
    fallbackReason?: 'missing_token' | 'bot_api_error';
    fallbackCode?: string;
    fallbackMessage?: string;
    botApiError?: string;
    sentAt?: number;
    expiresAt?: number;
    cooldownSeconds?: number;
    rateLimited?: boolean;
    retryAfterSeconds?: number;
    error?: string;
  };

  if (!resp.ok || !data.ok) {
    throw new TelegramAuthError(data.error || 'Unable to send Telegram verification code.', {
      rateLimited: Boolean(data.rateLimited || resp.status === 429),
      retryAfterSeconds:
        typeof data.retryAfterSeconds === 'number' ? data.retryAfterSeconds : undefined,
      sentAt: typeof data.sentAt === 'number' ? data.sentAt : undefined,
      expiresAt: typeof data.expiresAt === 'number' ? data.expiresAt : undefined,
      errorCode: typeof data.code === 'string' ? data.code : undefined,
      botUrl: isSafeTelegramBotUrl(data.botUrl) ? data.botUrl : undefined,
    });
  }

  return {
    delivered: Boolean(data.delivered),
    fallback: Boolean(data.fallback),
    ...(data.fallbackReason === 'missing_token' || data.fallbackReason === 'bot_api_error'
      ? { fallbackReason: data.fallbackReason }
      : {}),
    ...(typeof data.fallbackCode === 'string' ? { fallbackCode: data.fallbackCode } : {}),
    ...(typeof data.fallbackMessage === 'string' ? { fallbackMessage: data.fallbackMessage } : {}),
    ...(typeof data.botApiError === 'string' ? { botApiError: data.botApiError } : {}),
    ...(typeof data.sentAt === 'number' ? { sentAt: data.sentAt } : {}),
    ...(typeof data.expiresAt === 'number' ? { expiresAt: data.expiresAt } : {}),
    ...(typeof data.cooldownSeconds === 'number' ? { cooldownSeconds: data.cooldownSeconds } : {}),
  };
}

export interface PhoneSignInResult {
  found: boolean;
  user?: TelegramUser;
  account?: BunaBoltUserRecord;
  error?: string;
}

export async function signInWithPhoneNumber(rawPhoneNumber: string): Promise<PhoneSignInResult> {
  const cleanPhone = sanitizeE164Phone(rawPhoneNumber);
  if (!cleanPhone) {
    throw new TelegramAuthError(PHONE_AUTH_ERRORS.INVALID_FORMAT);
  }

  let serverError: string | null = null;
  try {
    const resp = await fetchWithTimeout(
      '/api/auth/phone/signin',
      {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phoneNumber: cleanPhone }),
      },
      8000,
    );
    const data = (await resp.json().catch(() => ({}))) as {
      ok?: boolean;
      found?: boolean;
      user?: TelegramUser;
      account?: BunaBoltUserRecord;
      error?: string;
    };

    if (resp.ok && data.ok && data.found && data.user && data.account) {
      const savedAccount = saveLocalUserRecord({
        ...data.account,
        phoneNumber: data.account.phoneNumber || cleanPhone,
      });
      return {
        found: true,
        user: {
          ...data.user,
          phoneNumber: data.user.phoneNumber || cleanPhone,
        },
        account: savedAccount,
      };
    }

    if (!resp.ok && resp.status >= 400 && resp.status < 500 && data.error) {
      serverError = data.error;
    }
  } catch {
    // Fall back to local buna_bolt_users lookup when backend is unreachable
  }

  const localMatch = getLocalUserByPhoneNumber(cleanPhone);
  if (localMatch) {
    return {
      found: true,
      user: {
        uid: localMatch.uid,
        telegramId: localMatch.telegramId,
        displayName: localMatch.displayName,
        username: localMatch.username,
        photoUrl: localMatch.photoUrl,
        ...(localMatch.phoneNumber ? { phoneNumber: localMatch.phoneNumber } : {}),
      },
      account: localMatch,
    };
  }

  return {
    found: false,
    error: serverError || PHONE_AUTH_ERRORS.NO_ACCOUNT,
  };
}

export interface StartPhoneSignUpResult extends SignupVerificationCodeResult {
  pendingRegistrationToken: string;
  phoneNumber: string;
  telegramUser: TelegramUser;
  rateLimited?: boolean;
  retryAfterSeconds?: number;
}

export async function startPhoneSignUp(rawPhoneNumber: string): Promise<StartPhoneSignUpResult> {
  const cleanPhone = sanitizeE164Phone(rawPhoneNumber);
  if (!cleanPhone) {
    throw new TelegramAuthError(PHONE_AUTH_ERRORS.INVALID_FORMAT);
  }

  if (getLocalUserByPhoneNumber(cleanPhone)) {
    throw new TelegramAuthError(PHONE_AUTH_ERRORS.DUPLICATE_ACCOUNT);
  }

  const webApp = getTelegramMiniAppWebApp();
  const miniAppUser = getTelegramMiniAppUser();
  if (!miniAppUser) {
    throw new TelegramAuthError('Telegram Mini App user data is not available.');
  }

  const rawInitData = typeof webApp?.initData === 'string' ? webApp.initData.trim() : '';

  const resp = await fetchWithTimeout(
    '/api/auth/phone/start-signup',
    {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        phoneNumber: cleanPhone,
        initData: rawInitData,
        initDataUnsafeUser: miniAppUser,
      }),
    },
    8000,
  );

  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    code?: string;
    botUrl?: string;
    pendingRegistrationToken?: string;
    phoneNumber?: string;
    telegramUser?: TelegramUser;
    delivered?: boolean;
    fallback?: boolean;
    fallbackReason?: 'missing_token' | 'bot_api_error';
    fallbackCode?: string;
    fallbackMessage?: string;
    botApiError?: string;
    sentAt?: number;
    expiresAt?: number;
    cooldownSeconds?: number;
    rateLimited?: boolean;
    retryAfterSeconds?: number;
    error?: string;
    setupRequired?: boolean;
    origin?: string;
  };

  if (!resp.ok || !data.ok || !data.pendingRegistrationToken || !data.telegramUser) {
    throw new TelegramAuthError(data.error || 'Unable to start Sign-Up with this phone number.', {
      setupRequired: Boolean(data.setupRequired),
      origin: data.origin,
      rateLimited: Boolean(data.rateLimited || resp.status === 429),
      retryAfterSeconds:
        typeof data.retryAfterSeconds === 'number' ? data.retryAfterSeconds : undefined,
      sentAt: typeof data.sentAt === 'number' ? data.sentAt : undefined,
      expiresAt: typeof data.expiresAt === 'number' ? data.expiresAt : undefined,
      errorCode: typeof data.code === 'string' ? data.code : undefined,
      botUrl: isSafeTelegramBotUrl(data.botUrl) ? data.botUrl : undefined,
    });
  }

  return {
    pendingRegistrationToken: data.pendingRegistrationToken,
    phoneNumber: data.phoneNumber || cleanPhone,
    telegramUser: data.telegramUser,
    delivered: Boolean(data.delivered),
    fallback: Boolean(data.fallback),
    ...(data.fallbackReason === 'missing_token' || data.fallbackReason === 'bot_api_error'
      ? { fallbackReason: data.fallbackReason }
      : {}),
    ...(typeof data.fallbackCode === 'string' ? { fallbackCode: data.fallbackCode } : {}),
    ...(typeof data.fallbackMessage === 'string' ? { fallbackMessage: data.fallbackMessage } : {}),
    ...(typeof data.botApiError === 'string' ? { botApiError: data.botApiError } : {}),
    ...(typeof data.sentAt === 'number' ? { sentAt: data.sentAt } : {}),
    ...(typeof data.expiresAt === 'number' ? { expiresAt: data.expiresAt } : {}),
    ...(typeof data.cooldownSeconds === 'number' ? { cooldownSeconds: data.cooldownSeconds } : {}),
    ...(data.rateLimited ? { rateLimited: true } : {}),
    ...(typeof data.retryAfterSeconds === 'number'
      ? { retryAfterSeconds: data.retryAfterSeconds }
      : {}),
  };
}

export type RequestContactOrCodeResult =
  | {
      status: 'CODE_SENT';
      mode: 'signin' | 'signup';
      reusedCode: boolean;
      delivered: boolean;
      fallback: boolean;
      pendingRegistrationToken: string;
      phoneNumber: string;
      telegramUser: TelegramUser;
      sentAt: number;
      expiresAt: number;
      cooldownSeconds: number;
    }
  | {
      status: 'NEEDS_CONTACT';
      botStarted: boolean;
      mode: 'signin' | 'signup';
      message: string;
      botUrl: string;
      pendingRegistrationToken: string;
      phoneNumber: string;
      telegramUser: TelegramUser;
    };

export async function requestContactOrSignupCode(
  rawPhoneE164: string,
  mode: 'signin' | 'signup' = 'signup',
): Promise<RequestContactOrCodeResult> {
  const cleanPhone = sanitizeE164Phone(rawPhoneE164);
  if (!cleanPhone) {
    throw new TelegramAuthError(PHONE_AUTH_ERRORS.INVALID_FORMAT);
  }

  if (mode === 'signup' && getLocalUserByPhoneNumber(cleanPhone)) {
    throw new TelegramAuthError(PHONE_AUTH_ERRORS.DUPLICATE_ACCOUNT);
  }

  const webApp = getTelegramMiniAppWebApp();
  const miniAppUser = getTelegramMiniAppUser();
  if (!miniAppUser) {
    throw new TelegramAuthError('Telegram Mini App user data is not available.');
  }

  const rawInitData = typeof webApp?.initData === 'string' ? webApp.initData.trim() : '';

  const resp = await fetchWithTimeout(
    '/api/telegram/request-code',
    {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        phoneE164: cleanPhone,
        telegramId: String(miniAppUser.id),
        initData: rawInitData,
        mode,
      }),
    },
    8000,
  );

  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    status?: 'CODE_SENT' | 'NEEDS_CONTACT' | 'PHONE_MISMATCH' | 'BOT_NOT_STARTED';
    botStarted?: boolean;
    mode?: 'signin' | 'signup';
    reusedCode?: boolean;
    delivered?: boolean;
    fallback?: boolean;
    message?: string;
    botUrl?: string;
    code?: string;
    pendingRegistrationToken?: string;
    phoneNumber?: string;
    telegramUser?: TelegramUser;
    sentAt?: number;
    expiresAt?: number;
    cooldownSeconds?: number;
    rateLimited?: boolean;
    retryAfterSeconds?: number;
    error?: string;
  };

  if (!resp.ok || !data.ok) {
    const resolvedErrorCode =
      typeof data.code === 'string'
        ? data.code
        : data.status === 'PHONE_MISMATCH' || data.status === 'BOT_NOT_STARTED'
          ? data.status
          : undefined;
    throw new TelegramAuthError(
      data.error || 'Unable to verify your phone number with Telegram right now.',
      {
        rateLimited: Boolean(data.rateLimited || resp.status === 429),
        retryAfterSeconds:
          typeof data.retryAfterSeconds === 'number' ? data.retryAfterSeconds : undefined,
        sentAt: typeof data.sentAt === 'number' ? data.sentAt : undefined,
        expiresAt: typeof data.expiresAt === 'number' ? data.expiresAt : undefined,
        errorCode: resolvedErrorCode,
        botUrl: isSafeTelegramBotUrl(data.botUrl) ? data.botUrl : undefined,
      },
    );
  }

  if (
    data.status === 'CODE_SENT' &&
    data.pendingRegistrationToken &&
    data.telegramUser
  ) {
    const nowMs = Date.now();
    const sentAt = typeof data.sentAt === 'number' ? data.sentAt : nowMs;
    const expiresAt = typeof data.expiresAt === 'number' ? data.expiresAt : sentAt + 60_000;
    return {
      status: 'CODE_SENT',
      mode: data.mode === 'signin' ? 'signin' : mode,
      reusedCode: Boolean(data.reusedCode),
      delivered: Boolean(data.delivered),
      fallback: Boolean(data.fallback),
      pendingRegistrationToken: data.pendingRegistrationToken,
      phoneNumber: data.phoneNumber || cleanPhone,
      telegramUser: data.telegramUser,
      sentAt,
      expiresAt,
      cooldownSeconds: typeof data.cooldownSeconds === 'number' ? data.cooldownSeconds : 60,
    };
  }

  if (
    data.status === 'NEEDS_CONTACT' &&
    data.pendingRegistrationToken &&
    data.telegramUser
  ) {
    return {
      status: 'NEEDS_CONTACT',
      botStarted: Boolean(data.botStarted),
      mode: data.mode === 'signin' ? 'signin' : mode,
      message:
        data.message ||
        'Tap Open Bot and press Share Phone Number in @bunaboltgame to verify your account.',
      botUrl: isSafeTelegramBotUrl(data.botUrl)
        ? data.botUrl
        : 'https://t.me/bunaboltgame?start=verify',
      pendingRegistrationToken: data.pendingRegistrationToken,
      phoneNumber: data.phoneNumber || cleanPhone,
      telegramUser: data.telegramUser,
    };
  }

  throw new TelegramAuthError('Unexpected verification response from server.');
}


export type TelegramVerificationStatusResult =
  | {
      status: 'CODE_SENT';
      mode: 'signin' | 'signup';
      delivered: boolean;
      fallback: boolean;
      pendingRegistrationToken: string | null;
      phoneNumber: string;
      telegramUser: TelegramUser;
      sentAt: number;
      expiresAt: number;
      cooldownSeconds: number;
    }
  | {
      status: 'PHONE_MISMATCH';
      mode: 'signin' | 'signup';
      error: string;
      expectedLast4?: string;
      botUrl: string;
    }
  | {
      status: 'NEEDS_CONTACT';
      mode: 'signin' | 'signup';
      isVerifiedSelfShare: boolean;
      pendingPhoneE164: string | null;
      botUrl: string;
    };

export async function checkTelegramVerificationStatus(): Promise<TelegramVerificationStatusResult> {
  const webApp = getTelegramMiniAppWebApp();
  const rawInitData = typeof webApp?.initData === 'string' ? webApp.initData.trim() : '';
  if (!rawInitData) {
    throw new TelegramAuthError('Signed Telegram initData is required.');
  }

  const resp = await fetchWithTimeout(
    '/api/telegram/verification-status',
    {
      method: 'GET',
      credentials: 'include',
      headers: {
        'X-Telegram-Init-Data': rawInitData,
      },
    },
    6000,
  );

  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    status?: 'CODE_SENT' | 'PHONE_MISMATCH' | 'NEEDS_CONTACT';
    mode?: 'signin' | 'signup';
    delivered?: boolean;
    fallback?: boolean;
    pendingRegistrationToken?: string | null;
    phoneNumber?: string;
    telegramUser?: TelegramUser;
    sentAt?: number;
    expiresAt?: number;
    cooldownSec?: number;
    cooldownSeconds?: number;
    error?: string;
    expectedLast4?: string;
    botUrl?: string;
    isVerifiedSelfShare?: boolean;
    pendingPhoneE164?: string | null;
  };

  if (!resp.ok || !data.ok) {
    throw new TelegramAuthError(
      data.error || 'Unable to check verification status right now.',
      { errorCode: resp.status === 401 ? 'INVALID_INIT_DATA' : undefined },
    );
  }

  const safeBotUrl = isSafeTelegramBotUrl(data.botUrl)
    ? data.botUrl
    : 'https://t.me/bunaboltgame?start=verify';
  const mode: 'signin' | 'signup' = data.mode === 'signin' ? 'signin' : 'signup';

  if (data.status === 'CODE_SENT' && data.telegramUser && data.phoneNumber) {
    const nowMs = Date.now();
    const sentAt = typeof data.sentAt === 'number' ? data.sentAt : nowMs;
    const expiresAt = typeof data.expiresAt === 'number' ? data.expiresAt : sentAt + 60_000;
    return {
      status: 'CODE_SENT',
      mode,
      delivered: Boolean(data.delivered),
      fallback: Boolean(data.fallback),
      pendingRegistrationToken:
        typeof data.pendingRegistrationToken === 'string' ? data.pendingRegistrationToken : null,
      phoneNumber: data.phoneNumber,
      telegramUser: data.telegramUser,
      sentAt,
      expiresAt,
      cooldownSeconds:
        typeof data.cooldownSeconds === 'number'
          ? data.cooldownSeconds
          : typeof data.cooldownSec === 'number'
            ? data.cooldownSec
            : 60,
    };
  }

  if (data.status === 'PHONE_MISMATCH') {
    return {
      status: 'PHONE_MISMATCH',
      mode,
      error:
        data.error ||
        'This number does not match the phone number you shared with @bunaboltgame.',
      ...(typeof data.expectedLast4 === 'string' ? { expectedLast4: data.expectedLast4 } : {}),
      botUrl: safeBotUrl,
    };
  }

  return {
    status: 'NEEDS_CONTACT',
    mode,
    isVerifiedSelfShare: Boolean(data.isVerifiedSelfShare),
    pendingPhoneE164: typeof data.pendingPhoneE164 === 'string' ? data.pendingPhoneE164 : null,
    botUrl: safeBotUrl,
  };
}

export async function verifyTelegramSignupCode(
  pendingRegistrationToken: string,
  verificationCode: string,
): Promise<{
  verified: boolean;
  mode?: 'signin' | 'signup';
  phoneNumber?: string;
  user?: TelegramUser;
  account?: BunaBoltUserRecord;
}> {
  const token = pendingRegistrationToken.trim();
  const code = verificationCode.trim();
  const resp = await fetchWithTimeout(
    '/api/telegram/verify-code',
    {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pendingRegistrationToken: token, verificationCode: code }),
    },
    8000,
  );

  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    verified?: boolean;
    mode?: 'signin' | 'signup';
    phoneNumber?: string;
    user?: TelegramUser;
    account?: BunaBoltUserRecord;
    error?: string;
    codeReason?: string;
  };

  if (!resp.ok || !data.ok || !data.verified) {
    throw new TelegramAuthError(
      data.error || 'Incorrect verification code. Please check the 6-digit code sent by the bot.',
      { codeReason: typeof data.codeReason === 'string' ? data.codeReason : undefined },
    );
  }

  if (data.mode === 'signin' && data.account) {
    saveLocalUserRecord(data.account);
  }

  return {
    verified: true,
    ...(data.mode === 'signin' || data.mode === 'signup' ? { mode: data.mode } : {}),
    ...(typeof data.phoneNumber === 'string' ? { phoneNumber: data.phoneNumber } : {}),
    ...(data.user ? { user: data.user } : {}),
    ...(data.account ? { account: data.account } : {}),
  };
}

export async function completeTelegramAccountCreation(params: {
  pendingRegistrationToken: string;
  verificationCode?: string;
  phoneNumber?: string;
  displayName: string;
  photoUrl?: string | null;
  age?: number;
  gender?: string;
  country?: string;
}): Promise<{ user: TelegramUser; account: BunaBoltUserRecord }> {
  const cleanName = sanitizeAccountDisplayName(params.displayName);
  if (!cleanName) {
    throw new TelegramAuthError('Please enter a display name.');
  }

  const resp = await fetchWithTimeout(
    '/api/auth/telegram/register',
    {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        pendingRegistrationToken: params.pendingRegistrationToken,
        ...(params.verificationCode !== undefined
          ? { verificationCode: params.verificationCode }
          : {}),
        ...(params.phoneNumber !== undefined ? { phoneNumber: params.phoneNumber } : {}),
        displayName: cleanName,
        name: cleanName,
        ...(params.photoUrl !== undefined ? { photoUrl: params.photoUrl } : {}),
        ...(params.age !== undefined ? { age: params.age } : {}),
        ...(params.gender !== undefined ? { gender: params.gender } : {}),
        ...(params.country !== undefined ? { country: params.country } : {}),
      }),
    },
    8000,
  );

  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    user?: TelegramUser;
    account?: BunaBoltUserRecord;
    error?: string;
    codeReason?: string;
  };

  if (!resp.ok || !data.ok || !data.user || !data.account) {
    throw new TelegramAuthError(data.error || 'Unable to create Buna Bolt account.', {
      codeReason: typeof data.codeReason === 'string' ? data.codeReason : undefined,
    });
  }

  const savedAccount = saveLocalUserRecord(data.account);
  return { user: data.user, account: savedAccount };
}

export async function updateTelegramAccountProfile(params: {
  name: string;
  photoUrl: string | null;
  age: number;
  gender: string;
  country: string;
}): Promise<{ user: TelegramUser; account: BunaBoltUserRecord } | null> {
  const cleanName = sanitizeAccountDisplayName(params.name);
  if (!cleanName) {
    throw new TelegramAuthError('Please enter your name.');
  }

  const resp = await fetchWithTimeout(
    '/api/auth/telegram/profile',
    {
      method: 'PUT',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: cleanName,
        displayName: cleanName,
        photoUrl: params.photoUrl,
        age: params.age,
        gender: params.gender,
        country: params.country,
      }),
    },
    6000,
  );

  if (resp.status === 401) {
    // Player has a local session without an active server cookie yet; caller persists locally.
    return null;
  }

  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    user?: TelegramUser;
    account?: BunaBoltUserRecord;
    error?: string;
  };

  if (!resp.ok || !data.ok || !data.user || !data.account) {
    throw new TelegramAuthError(data.error || 'Unable to update your Buna Bolt profile.');
  }

  const savedAccount = saveLocalUserRecord(data.account);
  return { user: data.user, account: savedAccount };
}

export async function deleteTelegramAccount(): Promise<void> {
  if (isInsideTelegramMiniApp()) {
    setMiniAppSignedOutThisSession(true);
  }
  const resp = await fetchWithTimeout(
    '/api/auth/telegram/account',
    {
      method: 'DELETE',
      credentials: 'include',
    },
    6000,
  );
  if (!resp.ok && resp.status !== 401) {
    const data = (await resp.json().catch(() => ({}))) as { error?: string };
    throw new TelegramAuthError(data.error || 'Unable to delete Telegram account.');
  }
}


export async function cancelTelegramRegistration(
  pendingRegistrationToken: string,
): Promise<void> {
  if (!pendingRegistrationToken) return;
  try {
    await fetchWithTimeout(
      '/api/auth/telegram/register/cancel',
      {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pendingRegistrationToken }),
      },
      3000,
    );
  } catch {
    // Non-fatal cleanup; server token expires cleanly on its own
  }
}

export async function signInWithTelegramMiniApp(
  intent?: 'signin' | 'signup',
): Promise<TelegramSignInFlowResult> {
  const webApp = getTelegramMiniAppWebApp();
  const miniAppUser = getTelegramMiniAppUser();
  if (!miniAppUser) {
    throw new TelegramAuthError('Telegram Mini App user data is not available.');
  }

  const rawInitData = typeof webApp?.initData === 'string' ? webApp.initData.trim() : '';

  return await verifyTelegramAuthWithBackend(
    {
      kind: 'webapp_init_data',
      initData: rawInitData,
      initDataUnsafeUser: miniAppUser,
      keys: rawInitData ? ['initData', 'initDataUnsafeUser'] : ['initDataUnsafeUser'],
    },
    intent,
  );
}

export async function startTelegramPopupSignIn(): Promise<TelegramSignInFlowResult> {
  // Never call window.open() inside Telegram Mini App — verify WebApp initData directly
  if (isInsideTelegramMiniApp()) {
    setMiniAppSignedOutThisSession(false);
    return await signInWithTelegramMiniApp();
  }

  const verifiedOrigin = getValidatedTelegramOrigin();
  const clientId = await resolveClientIdForSignIn();
  const loginApi = await loadTelegramLoginSdk(clientId);

  const normalizedPayload = await new Promise<NormalizedTelegramAuthPayload>((resolve, reject) => {
    let settled = false;
    let capturedPopup: Window | null = null;
    let lastRawPostMessage: unknown = null;
    let lastSdkResult: unknown = null;

    const cleanup = () => {
      window.clearTimeout(timeoutId);
      window.removeEventListener('message', handleRawPostMessage);
      const win = window as unknown as GlobalTelegramWindow;
      if (win.__bunaTelegramOnAuth) {
        delete win.__bunaTelegramOnAuth;
      }
    };

    const resolveWithPayload = (normalized: NormalizedTelegramAuthPayload) => {
      if (settled) return;
      settled = true;
      cleanup();
      try {
        loginApi.close?.();
      } catch {
        // Ignore popup close errors
      }
      resolve(normalized);
    };

    const rejectWithFailure = (message: string, setupRequired = false) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(
        new TelegramAuthError(message, {
          setupRequired,
          origin: verifiedOrigin,
        }),
      );
    };

    const timeoutId = window.setTimeout(() => {
      if (settled) return;
      try {
        loginApi.close?.();
      } catch {
        // Ignore close errors
      }
      rejectWithFailure(
        'Telegram sign-in did not complete. Please allow popups for this site and ensure your HTTPS origin is registered in @BotFather.',
        true,
      );
    }, AUTH_POPUP_TIMEOUT_MS);

    const handleRawPostMessage = (event: MessageEvent) => {
      if (!isTrustedTelegramOAuthOrigin(event.origin)) return;
      if (capturedPopup && event.source && event.source !== capturedPopup) return;

      console.log('[TelegramAuth] Raw postMessage payload from', event.origin, event.data);
      lastRawPostMessage = event.data;

      const parsed = normalizeTelegramAuthPayload(event.data);
      if (parsed) {
        resolveWithPayload(parsed);
      }
    };

    const handleSdkResult = (result: TelegramLoginSdkResult | false | null | undefined) => {
      console.log('[TelegramAuth] Telegram.Login callback payload:', result);
      lastSdkResult = result;
      if (settled) return;

      // Always prefer a valid extracted payload from either raw postMessage or SDK result
      const extracted =
        normalizeTelegramAuthPayload(lastRawPostMessage) ?? normalizeTelegramAuthPayload(result);
      if (extracted) {
        resolveWithPayload(extracted);
        return;
      }

      if (!result) {
        rejectWithFailure('Telegram sign-in was cancelled.');
        return;
      }

      const rawError =
        (isRecord(lastRawPostMessage) && typeof lastRawPostMessage['error'] === 'string'
          ? lastRawPostMessage['error']
          : '') || (typeof result.error === 'string' ? result.error : '');

      if (rawError === 'popup_closed') {
        rejectWithFailure('Telegram sign-in window was closed before completing.');
        return;
      }

      const msg = formatTelegramFailureMessage(lastRawPostMessage, lastSdkResult, rawError);
      const looksLikeConfigIssue = /origin|domain|client_id|bot_id|redirect|access/i.test(msg);
      rejectWithFailure(`Telegram sign-in failed: ${msg}`, looksLikeConfigIssue);
    };

    window.addEventListener('message', handleRawPostMessage);
    (window as unknown as GlobalTelegramWindow).__bunaTelegramOnAuth = handleSdkResult;

    const originalOpen = window.open.bind(window);
    let popupBlocked = false;
    window.open = (url?: string | URL, target?: string, features?: string): Window | null => {
      const originCheck = getValidatedTelegramOrigin();
      const targetUrl =
        typeof url === 'string'
          ? appendOriginToTelegramAuthUrl(url, originCheck)
          : url instanceof URL
            ? appendOriginToTelegramAuthUrl(url.toString(), originCheck)
            : url;
      const opened = originalOpen(targetUrl, target, features);
      if (opened) {
        capturedPopup = opened;
      } else {
        popupBlocked = true;
      }
      return opened;
    };

    try {
      if (typeof loginApi.init === 'function' && typeof loginApi.open === 'function') {
        loginApi.init(
          {
            client_id: clientId,
            request_access: ['write'],
          },
          handleSdkResult,
        );
        loginApi.open();
      } else if (typeof loginApi.auth === 'function') {
        loginApi.auth(
          {
            client_id: clientId,
            request_access: ['write'],
          },
          handleSdkResult,
        );
      } else {
        throw new Error('Telegram.Login.init / open API unavailable');
      }

      if (popupBlocked && !settled) {
        rejectWithFailure('Please allow popups for this site to sign in with Telegram.');
      }
    } catch (err) {
      rejectWithFailure(
        err instanceof Error ? err.message : 'Unable to launch Telegram Login popup.',
        true,
      );
    } finally {
      window.open = originalOpen;
    }
  });

  return await verifyTelegramAuthWithBackend(normalizedPayload);
}

import type { PlayerProfile } from '../game/types';
import {
  clearActiveAuthToken,
  fetchWithTimeout,
  getActiveAuthToken,
  setActiveAuthToken,
} from './network';
import { normalizePhoneToE164, PHONE_AUTH_ERRORS, sanitizeE164Phone } from './phoneFormat';
import {
  normalizeAuthUsername,
  resolveInGameAvatar,
  sanitizeAvatarUpdatedAt,
  validateStrictAuthPassword,
  validateStrictAuthUsername,
  type ProfileImageMode,
} from './profileHelpers';
import {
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
  profileImageMode?: ProfileImageMode;
  avatarId?: string | null;
  customAvatarUrl?: string | null;
  avatarUpdatedAt?: number;
  photoUrl: string | null;
  phoneNumber?: string;
  country?: string;
  language?: string;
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
  sessionToken?: string;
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
  platform?: string;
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
  resendAvailableAt?: number;
  codeReason?: string;
  errorCode?: string;
  botUrl?: string;
  recoveryToken?: string;
  maskedHint?: string;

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
      resendAvailableAt?: number;
      codeReason?: string;
      errorCode?: string;
      botUrl?: string;
      recoveryToken?: string;
      maskedHint?: string;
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
    this.resendAvailableAt = opts?.resendAvailableAt;
    this.codeReason = opts?.codeReason;
    this.errorCode = opts?.errorCode;
    this.botUrl = opts?.botUrl;
    this.recoveryToken = opts?.recoveryToken;
    this.maskedHint = opts?.maskedHint;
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

export function getTelegramInitData(
  win: GlobalTelegramWindow | undefined =
    typeof window !== 'undefined' ? (window as unknown as GlobalTelegramWindow) : undefined,
): string {
  const raw = getTelegramMiniAppWebApp(win)?.initData;
  return typeof raw === 'string' ? raw.trim() : '';
}

export function isActiveTelegramMiniApp(
  win: GlobalTelegramWindow | undefined =
    typeof window !== 'undefined' ? (window as unknown as GlobalTelegramWindow) : undefined,
): boolean {
  const webApp = getTelegramMiniAppWebApp(win);
  if (!webApp) return false;
  const initData = getTelegramInitData(win);
  if (!initData) return false;
  const platform =
    typeof webApp.platform === 'string' ? webApp.platform.trim().toLowerCase() : '';
  if (!platform || platform === 'unknown') return false;
  return true;
}

export function isInsideTelegramMiniApp(
  win: GlobalTelegramWindow | undefined =
    typeof window !== 'undefined' ? (window as unknown as GlobalTelegramWindow) : undefined,
): boolean {
  return isActiveTelegramMiniApp(win) && Boolean(getTelegramMiniAppUser(win));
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
  const signedOut = hasMiniAppSignedOutThisSession();
  const resp = await fetchWithTimeout(
    '/api/auth/status',
    {
      credentials: 'include',
      ...(signedOut ? { headers: { 'X-Buna-Signed-Out': '1' } } : {}),
    },
    3500,
  );
  if (!resp.ok) {
    throw new Error('Unable to check Telegram sign-in status');
  }
  const status = (await resp.json()) as TelegramAuthStatus;
  if (status.connected && status.sessionToken) {
    setActiveAuthToken(status.sessionToken);
  } else if (!status.connected) {
    clearActiveAuthToken();
  }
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
  try {
    await fetchWithTimeout(
      '/api/auth/logout',
      {
        method: 'POST',
        credentials: 'include',
      },
      3500,
    );
  } finally {
    clearActiveAuthToken();
  }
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
    sessionToken?: string;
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

  if (data.sessionToken) {
    setActiveAuthToken(data.sessionToken);
  }
  setMiniAppSignedOutThisSession(false);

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


export async function checkPhoneRegistered(params: {
  phoneNumber: string;
  countryDialCode?: string;
}): Promise<{ registered: boolean; error?: string; code?: string }> {
  const defaultDial = params.countryDialCode?.trim() || '+251';
  const cleanPhone =
    normalizePhoneToE164(params.phoneNumber, defaultDial) ?? sanitizeE164Phone(params.phoneNumber);
  if (!cleanPhone) {
    return {
      registered: false,
      code: 'INVALID_FORMAT',
      error: PHONE_AUTH_ERRORS.INVALID_FORMAT,
    };
  }
  const resp = await fetchWithTimeout(
    '/api/auth/check-phone-registered',
    {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'BunaBolt',
      },
      body: JSON.stringify({
        phoneNumber: cleanPhone,
        ...(params.countryDialCode ? { countryDialCode: params.countryDialCode } : {}),
      }),
    },
    6000,
  );
  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    registered?: boolean;
    code?: string;
    error?: string;
  };
  if (!resp.ok || !data.registered) {
    return {
      registered: false,
      code: typeof data.code === 'string' ? data.code : 'PHONE_NOT_REGISTERED',
      error:
        data.error ||
        'This phone number is not registered. Please Sign-Up to create an account.',
    };
  }
  return { registered: true };
}

export async function signInWithUsernamePassword(params: {
  username?: string;
  phoneNumber?: string;
  countryDialCode?: string;
  password: string;
}): Promise<{ user: TelegramUser; account: BunaBoltUserRecord; profile?: PlayerProfile }> {
  const rawPhone = typeof params.phoneNumber === 'string' ? params.phoneNumber.trim() : '';
  const cleanUsername = params.username ? normalizeAuthUsername(params.username) : '';
  const rawPassword = typeof params.password === 'string' ? params.password : '';
  if ((!cleanUsername && !rawPhone) || !rawPassword) {
    throw new TelegramAuthError('Please enter your username or registered phone number and password.', {
      errorCode: 'CREDENTIALS_REQUIRED',
    });
  }

  let bodyPayload: Record<string, string>;
  if (rawPhone) {
    const defaultDial = params.countryDialCode?.trim() || '+251';
    const normalizedPhone =
      normalizePhoneToE164(rawPhone, defaultDial) ?? sanitizeE164Phone(rawPhone);
    if (!normalizedPhone) {
      throw new TelegramAuthError(PHONE_AUTH_ERRORS.INVALID_FORMAT, {
        errorCode: 'INVALID_FORMAT',
      });
    }
    bodyPayload = {
      phoneNumber: normalizedPhone,
      ...(params.countryDialCode ? { countryDialCode: params.countryDialCode } : {}),
      password: rawPassword,
    };
  } else {
    const usernameCheck = validateStrictAuthUsername(cleanUsername);
    if (!usernameCheck.valid) {
      throw new TelegramAuthError(usernameCheck.error, {
        errorCode: 'INVALID_USERNAME',
      });
    }
    bodyPayload = {
      username: usernameCheck.username,
      password: rawPassword,
    };
  }

  const resp = await fetchWithTimeout(
    '/api/auth/signin-password',
    {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'BunaBolt',
      },
      body: JSON.stringify(bodyPayload),
    },
    8000,
  );

  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    code?: string;
    user?: TelegramUser;
    account?: BunaBoltUserRecord;
    profile?: PlayerProfile;
    sessionToken?: string;
    error?: string;
  };

  if (!resp.ok || !data.ok || !data.user || !data.account) {
    throw new TelegramAuthError(data.error || 'Wrong password, try again!', {
      errorCode: typeof data.code === 'string' ? data.code : undefined,
    });
  }

  if (data.sessionToken) {
    setActiveAuthToken(data.sessionToken);
  }
  setMiniAppSignedOutThisSession(false);

  const savedAccount = saveLocalUserRecord(data.account);
  return { user: data.user, account: savedAccount, ...(data.profile ? { profile: data.profile } : {}) };
}

export async function resetPasswordWithPhone(params: {
  username: string;
  phoneNumber: string;
  countryDialCode?: string;
  newPassword: string;
}): Promise<{ user: TelegramUser; account: BunaBoltUserRecord; profile?: PlayerProfile }> {
  const cleanUsername = normalizeAuthUsername(params.username);
  const usernameCheck = validateStrictAuthUsername(cleanUsername);
  if (!usernameCheck.valid) {
    throw new TelegramAuthError(usernameCheck.error, {
      errorCode: 'INVALID_USERNAME',
    });
  }

  const defaultDial = params.countryDialCode?.trim() || '+251';
  const cleanPhone =
    normalizePhoneToE164(params.phoneNumber, defaultDial) ?? sanitizeE164Phone(params.phoneNumber);
  if (!cleanPhone) {
    throw new TelegramAuthError(PHONE_AUTH_ERRORS.INVALID_FORMAT, {
      errorCode: 'INVALID_PHONE',
    });
  }

  const pwCheck = validateStrictAuthPassword(params.newPassword);
  if (!pwCheck.valid) {
    throw new TelegramAuthError(pwCheck.error, { errorCode: 'WEAK_PASSWORD' });
  }

  const resp = await fetchWithTimeout(
    '/api/auth/forgot-password/reset',
    {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'BunaBolt',
      },
      body: JSON.stringify({
        username: usernameCheck.username,
        phoneNumber: cleanPhone,
        ...(params.countryDialCode ? { countryDialCode: params.countryDialCode } : {}),
        newPassword: pwCheck.password,
      }),
    },
    8000,
  );

  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    code?: string;
    user?: TelegramUser;
    account?: BunaBoltUserRecord;
    profile?: PlayerProfile;
    sessionToken?: string;
    error?: string;
  };

  if (!resp.ok || !data.ok || !data.user || !data.account) {
    throw new TelegramAuthError(
      data.error || 'No matching account found for that username and phone number.',
      {
        errorCode: typeof data.code === 'string' ? data.code : undefined,
      },
    );
  }

  if (data.sessionToken) {
    setActiveAuthToken(data.sessionToken);
  }
  setMiniAppSignedOutThisSession(false);

  const savedAccount = saveLocalUserRecord(data.account);
  return { user: data.user, account: savedAccount, ...(data.profile ? { profile: data.profile } : {}) };
}

export async function setAccountPassword(
  password: string,
): Promise<{ account: BunaBoltUserRecord }> {
  const pwCheck = validateStrictAuthPassword(password);
  if (!pwCheck.valid) {
    throw new TelegramAuthError(pwCheck.error, { errorCode: 'WEAK_PASSWORD' });
  }
  const resp = await fetchWithTimeout(
    '/api/auth/set-password',
    {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: pwCheck.password }),
    },
    8000,
  );
  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    code?: string;
    account?: BunaBoltUserRecord;
    error?: string;
  };
  if (!resp.ok || !data.ok || !data.account) {
    throw new TelegramAuthError(data.error || 'Unable to update password.', {
      errorCode: typeof data.code === 'string' ? data.code : undefined,
    });
  }
  const savedAccount = saveLocalUserRecord(data.account);
  return { account: savedAccount };
}

export interface AuthAvailabilityResult {
  ok: boolean;
  username?: {
    valid: boolean;
    available: boolean;
    normalized?: string;
    code?: string;
    error?: string;
  };
  phone?: {
    valid: boolean;
    available: boolean;
    e164?: string;
    code?: string;
    error?: string;
  };
}

export async function checkAuthAvailability(params: {
  username?: string;
  phoneNumber?: string;
  countryDialCode?: string;
}): Promise<AuthAvailabilityResult> {
  const payload: Record<string, string> = {};
  if (params.username !== undefined) {
    payload['username'] = params.username;
  }
  if (params.phoneNumber !== undefined) {
    payload['phoneNumber'] = params.phoneNumber;
  }
  if (params.countryDialCode !== undefined) {
    payload['countryDialCode'] = params.countryDialCode;
  }

  const resp = await fetchWithTimeout(
    '/api/auth/check-availability',
    {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    5000,
  );
  const data = (await resp.json().catch(() => ({}))) as Partial<AuthAvailabilityResult> & {
    error?: string;
  };
  if (!resp.ok || !data.ok) {
    throw new TelegramAuthError(data.error || 'Unable to verify field availability.');
  }
  return {
    ok: true,
    ...(data.username ? { username: data.username } : {}),
    ...(data.phone ? { phone: data.phone } : {}),
  };
}

export async function signUpWithCredentials(params: {
  username: string;
  phoneNumber: string;
  countryDialCode?: string;
  password: string;
  displayName?: string;
  language?: string;
  profileImageMode?: ProfileImageMode;
  avatarId?: string | null;
  customAvatarUrl?: string | null;
  avatarUpdatedAt?: number;
  photoUrl?: string | null;
}): Promise<{ user: TelegramUser; account: BunaBoltUserRecord; redirectTo: 'profile_adjust' }> {
  const usernameCheck = validateStrictAuthUsername(params.username);
  if (!usernameCheck.valid) {
    throw new TelegramAuthError(usernameCheck.error, {
      errorCode: usernameCheck.code,
    });
  }

  const rawPhone = typeof params.phoneNumber === 'string' ? params.phoneNumber.trim() : '';
  if (!rawPhone) {
    throw new TelegramAuthError(PHONE_AUTH_ERRORS.REQUIRED, {
      errorCode: 'PHONE_REQUIRED',
    });
  }
  const defaultDial = params.countryDialCode?.trim() || '+251';
  const cleanPhone =
    normalizePhoneToE164(rawPhone, defaultDial) ?? sanitizeE164Phone(rawPhone);
  if (!cleanPhone) {
    throw new TelegramAuthError(PHONE_AUTH_ERRORS.INVALID_FORMAT, {
      errorCode: 'PHONE_INVALID',
    });
  }

  const passwordCheck = validateStrictAuthPassword(params.password);
  if (!passwordCheck.valid) {
    throw new TelegramAuthError(passwordCheck.error, {
      errorCode: passwordCheck.code,
    });
  }

  const cleanDisplayName = params.displayName
    ? sanitizeAccountDisplayName(params.displayName)
    : '';
  const hasAvatarParam =
    params.profileImageMode !== undefined ||
    params.avatarId !== undefined ||
    params.customAvatarUrl !== undefined ||
    params.photoUrl !== undefined;
  const resolvedAvatar = hasAvatarParam
    ? resolveInGameAvatar({
        profileImageMode: params.profileImageMode,
        avatarId: params.avatarId,
        customAvatarUrl: params.customAvatarUrl,
        photoUrl: params.photoUrl,
      })
    : null;
  const validAvatarUpdatedAt = sanitizeAvatarUpdatedAt(params.avatarUpdatedAt);

  const resp = await fetchWithTimeout(
    '/api/auth/signup',
    {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'BunaBolt',
      },
      body: JSON.stringify({
        username: usernameCheck.username,
        phoneNumber: cleanPhone,
        ...(params.countryDialCode ? { countryDialCode: params.countryDialCode } : {}),
        password: passwordCheck.password,
        ...(cleanDisplayName ? { displayName: cleanDisplayName, name: cleanDisplayName } : {}),
        ...(params.language ? { language: params.language } : {}),
        ...(resolvedAvatar
          ? {
              profileImageMode: resolvedAvatar.profileImageMode,
              avatarId: resolvedAvatar.avatarId,
              customAvatarUrl: resolvedAvatar.customAvatarUrl,
              ...(validAvatarUpdatedAt ? { avatarUpdatedAt: validAvatarUpdatedAt } : {}),
            }
          : {}),
      }),
    },
    8000,
  );

  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    code?: string;
    user?: TelegramUser;
    account?: BunaBoltUserRecord;
    redirectTo?: string;
    sessionToken?: string;
    error?: string;
    setupRequired?: boolean;
    origin?: string;
  };

  if (!resp.ok || !data.ok || !data.user || !data.account) {
    throw new TelegramAuthError(data.error || 'Unable to create your Buna Bolt account.', {
      setupRequired: Boolean(data.setupRequired),
      origin: data.origin,
      errorCode: typeof data.code === 'string' ? data.code : undefined,
    });
  }

  if (data.sessionToken) {
    setActiveAuthToken(data.sessionToken);
  }
  setMiniAppSignedOutThisSession(false);

  const savedAccount = saveLocalUserRecord(data.account);
  return {
    user: data.user,
    account: savedAccount,
    redirectTo: data.redirectTo === 'profile_adjust' ? 'profile_adjust' : 'profile_adjust',
  };
}

export async function completeTelegramAccountCreation(params: {
  pendingRegistrationToken: string;
  phoneNumber?: string;
  displayName: string;
  username?: string | null;
  password?: string;
  profileImageMode?: ProfileImageMode;
  avatarId?: string | null;
  customAvatarUrl?: string | null;
  avatarUpdatedAt?: number;
  photoUrl?: string | null;
  age?: number;
  gender?: string;
  country?: string;
  language?: string;
}): Promise<{ user: TelegramUser; account: BunaBoltUserRecord }> {
  const cleanName = sanitizeAccountDisplayName(params.displayName);
  if (!cleanName) {
    throw new TelegramAuthError('Please enter a display name.');
  }

  const hasAvatarParam =
    params.profileImageMode !== undefined ||
    params.avatarId !== undefined ||
    params.customAvatarUrl !== undefined ||
    params.photoUrl !== undefined;
  const resolvedAvatar = hasAvatarParam
    ? resolveInGameAvatar({
        profileImageMode: params.profileImageMode,
        avatarId: params.avatarId,
        customAvatarUrl: params.customAvatarUrl,
        photoUrl: params.photoUrl,
      })
    : null;
  const validAvatarUpdatedAt = sanitizeAvatarUpdatedAt(params.avatarUpdatedAt);

  const resp = await fetchWithTimeout(
    '/api/auth/telegram/register',
    {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        pendingRegistrationToken: params.pendingRegistrationToken,
        ...(params.phoneNumber !== undefined ? { phoneNumber: params.phoneNumber } : {}),
        displayName: cleanName,
        name: cleanName,
        ...(params.username !== undefined ? { username: params.username } : {}),
        ...(params.password ? { password: params.password } : {}),
        ...(resolvedAvatar
          ? {
              profileImageMode: resolvedAvatar.profileImageMode,
              avatarId: resolvedAvatar.avatarId,
              customAvatarUrl: resolvedAvatar.customAvatarUrl,
              ...(validAvatarUpdatedAt ? { avatarUpdatedAt: validAvatarUpdatedAt } : {}),
            }
          : {}),
        ...(params.age !== undefined ? { age: params.age } : {}),
        ...(params.gender !== undefined ? { gender: params.gender } : {}),
        ...(params.country !== undefined ? { country: params.country } : {}),
        ...(params.language !== undefined ? { language: params.language } : {}),
      }),
    },
    8000,
  );

  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    user?: TelegramUser;
    account?: BunaBoltUserRecord;
    sessionToken?: string;
    error?: string;
    code?: string;
  };

  if (!resp.ok || !data.ok || !data.user || !data.account) {
    throw new TelegramAuthError(data.error || 'Unable to create Buna Bolt account.', {
      errorCode: typeof data.code === 'string' ? data.code : undefined,
    });
  }

  if (data.sessionToken) {
    setActiveAuthToken(data.sessionToken);
  }
  setMiniAppSignedOutThisSession(false);

  const savedAccount = saveLocalUserRecord(data.account);
  return { user: data.user, account: savedAccount };
}

export async function updateTelegramAccountProfile(params: {
  name: string;
  username?: string;
  phoneNumber?: string;
  countryDialCode?: string;
  password?: string;
  profileImageMode?: ProfileImageMode;
  avatarId?: string | null;
  customAvatarUrl?: string | null;
  avatarUpdatedAt?: number;
  photoUrl: string | null;
  age: number;
  gender: string;
  country: string;
  language?: string;
}): Promise<{ user: TelegramUser; account: BunaBoltUserRecord } | null> {
  const cleanName = sanitizeAccountDisplayName(params.name);
  if (!cleanName) {
    throw new TelegramAuthError('Please enter your name.');
  }

  let validatedUsername: string | undefined;
  if (params.username !== undefined) {
    const usernameCheck = validateStrictAuthUsername(params.username);
    if (!usernameCheck.valid) {
      throw new TelegramAuthError(usernameCheck.error, {
        errorCode: usernameCheck.code,
      });
    }
    validatedUsername = usernameCheck.username;
  }

  let validatedPhone: string | undefined;
  if (params.phoneNumber !== undefined) {
    const rawPhone = typeof params.phoneNumber === 'string' ? params.phoneNumber.trim() : '';
    if (!rawPhone) {
      throw new TelegramAuthError(PHONE_AUTH_ERRORS.REQUIRED, {
        errorCode: 'PHONE_REQUIRED',
      });
    }
    const defaultDial = params.countryDialCode?.trim() || '+251';
    const cleanPhone =
      normalizePhoneToE164(rawPhone, defaultDial) ?? sanitizeE164Phone(rawPhone);
    if (!cleanPhone) {
      throw new TelegramAuthError(PHONE_AUTH_ERRORS.INVALID_FORMAT, {
        errorCode: 'PHONE_INVALID',
      });
    }
    validatedPhone = cleanPhone;
  }

  const resolvedAvatar = resolveInGameAvatar({
    profileImageMode: params.profileImageMode,
    avatarId: params.avatarId,
    customAvatarUrl: params.customAvatarUrl,
    photoUrl: params.photoUrl,
  });
  const validAvatarUpdatedAt = sanitizeAvatarUpdatedAt(params.avatarUpdatedAt);

  const resp = await fetchWithTimeout(
    '/api/auth/telegram/profile',
    {
      method: 'PUT',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'BunaBolt',
      },
      body: JSON.stringify({
        name: cleanName,
        displayName: cleanName,
        ...(validatedUsername !== undefined ? { username: validatedUsername } : {}),
        ...(validatedPhone !== undefined ? { phoneNumber: validatedPhone } : {}),
        ...(params.countryDialCode ? { countryDialCode: params.countryDialCode } : {}),
        ...(params.password ? { password: params.password } : {}),
        profileImageMode: resolvedAvatar.profileImageMode,
        avatarId: resolvedAvatar.avatarId,
        customAvatarUrl: resolvedAvatar.customAvatarUrl,
        ...(validAvatarUpdatedAt ? { avatarUpdatedAt: validAvatarUpdatedAt } : {}),
        age: params.age,
        gender: params.gender,
        country: params.country,
        ...(params.language !== undefined ? { language: params.language } : {}),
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
    code?: string;
  };

  if (!resp.ok || !data.ok || !data.user || !data.account) {
    throw new TelegramAuthError(data.error || 'Unable to update your Buna Bolt profile.', {
      errorCode: typeof data.code === 'string' ? data.code : undefined,
    });
  }

  const savedAccount = saveLocalUserRecord(data.account);
  return { user: data.user, account: savedAccount };
}

export async function updateTelegramAccountAvatar(params: {
  profileImageMode?: ProfileImageMode;
  avatarId?: string | null;
  customAvatarUrl?: string | null;
  avatarUpdatedAt?: number;
  photoUrl?: string | null;
}): Promise<{
  user: TelegramUser;
  account?: BunaBoltUserRecord;
  avatar: {
    profileImageMode: ProfileImageMode;
    avatarId: string | null;
    customAvatarUrl: string | null;
    avatarUpdatedAt?: number;
    photoUrl: string | null;
  };
} | null> {
  const resolvedAvatar = resolveInGameAvatar({
    profileImageMode: params.profileImageMode,
    avatarId: params.avatarId,
    customAvatarUrl: params.customAvatarUrl,
    photoUrl: params.photoUrl,
  });
  const validAvatarUpdatedAt = sanitizeAvatarUpdatedAt(params.avatarUpdatedAt) ?? Date.now();

  const resp = await fetchWithTimeout(
    '/api/profile/avatar',
    {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'BunaBolt',
      },
      body: JSON.stringify({
        profileImageMode: resolvedAvatar.profileImageMode,
        avatarId: resolvedAvatar.avatarId,
        customAvatarUrl: resolvedAvatar.customAvatarUrl,
        avatarUpdatedAt: validAvatarUpdatedAt,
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
    avatar?: {
      profileImageMode: ProfileImageMode;
      avatarId: string | null;
      customAvatarUrl: string | null;
      avatarUpdatedAt?: number;
      photoUrl: string | null;
    };
    sessionToken?: string;
    error?: string;
    code?: string;
  };

  if (!resp.ok || !data.ok || !data.user) {
    throw new TelegramAuthError(data.error || 'Unable to save your profile picture.', {
      errorCode: typeof data.code === 'string' ? data.code : undefined,
    });
  }

  if (data.sessionToken) {
    setActiveAuthToken(data.sessionToken);
  }
  const savedAccount = data.account ? saveLocalUserRecord(data.account) : undefined;
  const finalAvatar = data.avatar
    ? data.avatar
    : {
        profileImageMode: resolvedAvatar.profileImageMode,
        avatarId: resolvedAvatar.avatarId,
        customAvatarUrl: resolvedAvatar.customAvatarUrl,
        avatarUpdatedAt: validAvatarUpdatedAt,
        photoUrl: resolvedAvatar.displayUrl,
      };
  return {
    user: data.user,
    ...(savedAccount ? { account: savedAccount } : {}),
    avatar: finalAvatar,
  };
}

export async function deleteTelegramAccount(): Promise<void> {
  if (isInsideTelegramMiniApp()) {
    setMiniAppSignedOutThisSession(true);
  }
  try {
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
  } finally {
    clearActiveAuthToken();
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

/**
 * Attempts a silent session re-hydration using cryptographically verified
 * Telegram Mini App initData when an in-memory/cookie session expires or drops.
 */
export async function attemptSilentTelegramReauth(): Promise<boolean> {
  if (!isInsideTelegramMiniApp() || hasMiniAppSignedOutThisSession()) {
    return false;
  }
  try {
    const res = await signInWithTelegramMiniApp('signin');
    return res.status === 'authenticated';
  } catch {
    return false;
  }
}

/**
 * Ensures an in-memory Bearer session token is hydrated after a page reload
 * inside Telegram WebView before firing session-gated mutations like reset.
 */
export async function ensureActiveAuthSession(): Promise<boolean> {
  if (getActiveAuthToken()) {
    return true;
  }
  if (hasMiniAppSignedOutThisSession() || typeof window === 'undefined') {
    return false;
  }
  try {
    const status = await fetchTelegramAuthStatus();
    if (status.connected && (status.sessionToken || getActiveAuthToken())) {
      return true;
    }
  } catch {
    // Fall back to direct Telegram initData re-authentication
  }
  return await attemptSilentTelegramReauth();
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

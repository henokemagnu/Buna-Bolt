import 'dotenv/config';
import crypto from 'node:crypto';
import path from 'node:path';
import cookieParser from 'cookie-parser';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import {
  SESSION_COOKIE_NAME,
  consumePendingRegistration,
  createPendingRegistration,
  createSignedSessionToken,
  deletePendingRegistration,
  deleteSessionUser,
  extractBearerToken,
  getExpectedOrigin,
  getPendingRegistrationEntry,
  getRedirectUri,
  getSessionUserDetailed,
  isAllowedRequestOrigin,
  resolveLiveMiniAppUrl,
  saveSessionUser,
  type SessionLookupReason,
  type TelegramSessionUser,
} from './server/oauthHelpers.ts';
import {
  createServerUserAccount,
  CredentialImmutableError,
  deletePersistedSessionsForUser,
  deleteServerAccountCompletely,
  allowTestFixturesInLeaderboard,
  findServerUserByPhoneNumber,
  findServerUserByTelegramId,
  findServerUserByUsername,
  getOrInitServerProfile,
  getServerAvatarOverride,
  hasProcessedWebhookUpdate,
  hashPasswordScrypt,
  isSyntheticTestFixtureEntry,
  listServerLeaderboard,
  markWebhookUpdateProcessed,
  NameChangeCooldownError,
  PhoneConflictError,
  PhoneInvalidError,
  PhoneRequiredError,
  recordBotChatStart,
  recordServerUserActivity,
  resetServerProfileAndScore,
  saveServerProfile,
  submitServerLeaderboardRun,
  syncServerProfileBestToLeaderboard,
  toPublicServerUserRecord,
  updateServerUserAccount,
  updateServerUserAvatar,
  UsernameConflictError,
  UsernameInvalidError,
  UsernameRequiredError,
  verifyPasswordScrypt,
} from './server/store.ts';
import {
  REMINDER_SWEEP_INTERVAL_MS,
  runInactivityReminderSweep,
} from './server/inactivityReminder.ts';
import type { LeaderboardEntry, ProfileImageMode, RunnerId } from './src/game/types.ts';
import {
  getCeremonyAvatarDataUrlById,
  LEADERBOARD_TOP_LIMIT,
  resolveInGameAvatar,
  sanitizeAvatarId,
  sanitizeAvatarUpdatedAt,
  sanitizeCustomAvatarDataUrl,
  TELEGRAM_BOT_URL,
  validateStrictAuthPassword,
  validateStrictAuthUsername,
} from './src/services/profileHelpers.ts';
import {
  normalizePhoneToE164,
  PHONE_AUTH_ERRORS,
  sanitizeE164Phone,
} from './src/services/phoneFormat.ts';
import {
  getPublicTelegramClientId,
  resolveTelegramBotToken,
  resolveTelegramConfig,
  sendTelegramBotMessage,
  verifyTelegramMiniAppRequest,
} from './server/telegramAuth.ts';

function verifyWebhookSecretHeader(headerValue: unknown): boolean {
  const expected = (process.env['TELEGRAM_WEBHOOK_SECRET'] || '').trim();
  if (!expected) {
    return true;
  }
  if (typeof headerValue !== 'string' || headerValue.length === 0) {
    return false;
  }
  const a = Buffer.from(headerValue, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) {
    return false;
  }
  return crypto.timingSafeEqual(a, b);
}

function verifyInactivityCronHeader(req: express.Request): {
  configured: boolean;
  authorized: boolean;
} {
  const expected = (
    process.env['INACTIVITY_CRON_SECRET'] ||
    process.env['TELEGRAM_WEBHOOK_SECRET'] ||
    ''
  ).trim();
  if (!expected) {
    // Fail closed when no secret is configured.
    return { configured: false, authorized: false };
  }
  const authHeader = req.headers['authorization'];
  const bearerToken =
    typeof authHeader === 'string' && /^Bearer\s+/i.test(authHeader)
      ? authHeader.replace(/^Bearer\s+/i, '').trim()
      : '';
  const candidate =
    (typeof req.headers['x-inactivity-cron-secret'] === 'string'
      ? req.headers['x-inactivity-cron-secret'].trim()
      : '') ||
    (typeof req.headers['x-telegram-bot-api-secret-token'] === 'string'
      ? req.headers['x-telegram-bot-api-secret-token'].trim()
      : '') ||
    bearerToken;
  if (!candidate) {
    return { configured: true, authorized: false };
  }
  const a = Buffer.from(candidate, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) {
    return { configured: true, authorized: false };
  }
  return { configured: true, authorized: crypto.timingSafeEqual(a, b) };
}

const app = express();
// CRITICAL: Nginx terminates TLS and forwards X-Forwarded-Proto: https.
app.set('trust proxy', 1);
app.use((_req, res, next) => {
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  next();
});
app.use(express.json({ limit: '256kb' }));
app.use(cookieParser());

interface TelegramMiniAppRequest extends express.Request {
  telegramMiniAppUser?: TelegramSessionUser;
}

function extractRawTelegramInitData(req: express.Request): string {
  const headerVal = req.headers['x-telegram-init-data'];
  const headerStr = Array.isArray(headerVal) ? headerVal[0] : headerVal;
  if (typeof headerStr === 'string' && headerStr.trim().length > 0) {
    return headerStr.trim();
  }
  if (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) {
    const bodyInitData = (req.body as Record<string, unknown>)['initData'];
    if (typeof bodyInitData === 'string' && bodyInitData.trim().length > 0) {
      return bodyInitData.trim();
    }
  }
  return '';
}

const requireTelegramMiniApp: express.RequestHandler = (req, res, next) => {
  const rawInitData = extractRawTelegramInitData(req);
  const check = verifyTelegramMiniAppRequest({ rawInitData });
  if (!check.ok) {
    console.warn('[telegram-gate] Rejected request:', {
      path: req.path,
      reason: check.reasonCode,
    });
    res.status(403).json({
      ok: false,
      error: 'TELEGRAM_BOT_REQUIRED',
      reason: check.reasonCode,
      message: 'Buna Bolt can only be played inside @bunaboltgame on Telegram.',
      botUrl: TELEGRAM_BOT_URL,
    });
    return;
  }
  (req as TelegramMiniAppRequest).telegramMiniAppUser = check.telegramUser;
  next();
};

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

const SESSION_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

const BASE_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: true,
  sameSite: 'none' as const,
  partitioned: true,
  path: '/',
};

function issueAuthenticatedSession(res: express.Response, user: TelegramSessionUser): string {
  const sessionToken = createSignedSessionToken(user, SESSION_MAX_AGE_MS);
  saveSessionUser(sessionToken, user);
  res.cookie(SESSION_COOKIE_NAME, sessionToken, {
    ...BASE_COOKIE_OPTIONS,
    maxAge: SESSION_MAX_AGE_MS,
  });
  return sessionToken;
}

function buildSessionUserFromAccount(account: ReturnType<typeof findServerUserByTelegramId> & {}): TelegramSessionUser {
  const resolvedAvatar = resolveInGameAvatar({
    profileImageMode: account.profileImageMode,
    avatarId: account.avatarId,
    customAvatarUrl: account.customAvatarUrl,
    photoUrl: account.photoUrl,
  });
  const avatarUpdatedAt = sanitizeAvatarUpdatedAt(account.avatarUpdatedAt);
  return {
    uid: account.uid,
    telegramId: account.telegramId,
    displayName: account.displayName,
    username: account.username,
    profileImageMode: resolvedAvatar.profileImageMode,
    avatarId: resolvedAvatar.avatarId,
    customAvatarUrl: resolvedAvatar.customAvatarUrl,
    ...(avatarUpdatedAt ? { avatarUpdatedAt } : {}),
    photoUrl: resolvedAvatar.displayUrl,
    ...(account.phoneNumber ? { phoneNumber: account.phoneNumber } : {}),
    ...(account.country ? { country: account.country } : {}),
    ...(account.language ? { language: account.language } : {}),
  };
}

type SessionResolveResult =
  | {
      ok: true;
      user: TelegramSessionUser;
      sessionToken: string;
      recovered: boolean;
      via: 'bearer' | 'cookie' | 'init_data_account' | 'verified_init_data';
    }
  | {
      ok: false;
      primaryReason: string;
      reasons: {
        bearer: SessionLookupReason | 'missing_bearer';
        cookie: SessionLookupReason | 'cookie_missing';
        initData: string;
      };
    };

function resolveAuthenticatedSession(
  req: express.Request,
  res: express.Response,
  options?: { autoRecoverFromInitData?: boolean; allowVerifiedInitDataSession?: boolean },
): SessionResolveResult {
  const rawAuthHeader = req.headers['authorization'];
  const bearerToken = extractBearerToken(rawAuthHeader);
  let bearerReason: SessionLookupReason | 'missing_bearer' = 'missing_bearer';
  if (bearerToken) {
    const bearerLookup = getSessionUserDetailed(bearerToken);
    if (bearerLookup.user) {
      return {
        ok: true,
        user: bearerLookup.user,
        sessionToken: bearerToken,
        recovered: false,
        via: 'bearer',
      };
    }
    bearerReason = bearerLookup.reason;
  } else if (typeof rawAuthHeader === 'string' && rawAuthHeader.trim().length > 0) {
    bearerReason = 'token_malformed';
  }

  const cookieToken = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  let cookieReason: SessionLookupReason | 'cookie_missing' = 'cookie_missing';
  if (typeof cookieToken === 'string' && cookieToken.trim()) {
    const cleanCookie = cookieToken.trim();
    const cookieLookup = getSessionUserDetailed(cleanCookie);
    if (cookieLookup.user) {
      return {
        ok: true,
        user: cookieLookup.user,
        sessionToken: cleanCookie,
        recovered: false,
        via: 'cookie',
      };
    }
    cookieReason = cookieLookup.reason;
  }

  let initDataReason = 'initdata_missing';
  if (req.headers['x-buna-signed-out'] === '1') {
    initDataReason = 'explicit_signed_out';
  } else if (options?.autoRecoverFromInitData === false) {
    initDataReason = 'auto_recover_disabled';
  } else {
    const miniAppUser = (req as TelegramMiniAppRequest).telegramMiniAppUser;
    if (miniAppUser) {
      const persistedAccount = findServerUserByTelegramId(miniAppUser.telegramId);
      if (persistedAccount) {
        const user = buildSessionUserFromAccount(persistedAccount);
        const sessionToken = issueAuthenticatedSession(res, user);
        return { ok: true, user, sessionToken, recovered: true, via: 'init_data_account' };
      }
      if (options?.allowVerifiedInitDataSession) {
        const sessionToken = issueAuthenticatedSession(res, miniAppUser);
        return {
          ok: true,
          user: miniAppUser,
          sessionToken,
          recovered: true,
          via: 'verified_init_data',
        };
      }
      initDataReason = 'account_not_found';
    }
  }

  const primaryReason =
    bearerReason !== 'missing_bearer'
      ? bearerReason
      : cookieReason !== 'cookie_missing'
        ? cookieReason
        : initDataReason === 'explicit_signed_out' || initDataReason === 'account_not_found'
          ? initDataReason
          : 'missing_bearer';

  return {
    ok: false,
    primaryReason,
    reasons: {
      bearer: bearerReason,
      cookie: cookieReason,
      initData: initDataReason,
    },
  };
}

function checkOriginIfPresent(req: express.Request, res: express.Response): boolean {
  const hasOriginHeader = typeof req.headers.origin === 'string' && req.headers.origin.trim().length > 0;
  if (
    hasOriginHeader &&
    !isAllowedRequestOrigin(req.headers.origin, req.headers['x-forwarded-host'] || req.headers.host)
  ) {
    res.status(403).json({
      ok: false,
      code: 'FORBIDDEN_ORIGIN',
      error: 'Forbidden origin',
    });
    return false;
  }
  return true;
}

app.get('/api/auth/url', requireTelegramMiniApp, (_req, res) => {
  const config = resolveTelegramConfig();
  const clientId = getPublicTelegramClientId(config);
  if (!clientId) {
    res.status(500).json({
      setupRequired: true,
      configured: false,
      error:
        'Telegram Sign-In requires TELEGRAM_BOT_TOKEN in environment settings.',
      callbackUrl: getRedirectUri('/auth/callback'),
      origin: getExpectedOrigin(),
    });
    return;
  }

  res.json({
    configured: true,
    clientId,
    mode: config.mode,
    origin: getExpectedOrigin(),
  });
});

app.get(['/auth/callback', '/auth/callback/'], (_req, res) => {
  res.status(403).json({
    ok: false,
    error: 'TELEGRAM_BOT_REQUIRED',
    message: 'Buna Bolt can only be opened inside @bunaboltgame on Telegram.',
    botUrl: TELEGRAM_BOT_URL,
  });
});

app.post('/api/auth/telegram/verify', requireTelegramMiniApp, async (req, res) => {
  if (!isAllowedRequestOrigin(req.headers.origin, req.headers['x-forwarded-host'] || req.headers.host)) {
    res.status(403).json({ error: 'Forbidden origin' });
    return;
  }

  const user = (req as TelegramMiniAppRequest).telegramMiniAppUser;
  if (!user) {
    res.status(403).json({
      ok: false,
      error: 'TELEGRAM_BOT_REQUIRED',
      message: 'Buna Bolt can only be played inside @bunaboltgame on Telegram.',
      botUrl: TELEGRAM_BOT_URL,
    });
    return;
  }

  const body = (req.body ?? {}) as { intent?: unknown };
  const intent =
    body.intent === 'signin' || body.intent === 'signup' ? body.intent : undefined;

  const existingAccount = findServerUserByTelegramId(user.telegramId);
  if (!existingAccount) {
    if (intent === 'signin') {
      res.json({
        ok: true,
        accountExists: false,
        telegramUser: user,
      });
      return;
    }
    const pendingRegistrationToken = createPendingRegistration(user);
    res.json({
      ok: true,
      accountExists: false,
      telegramUser: user,
      pendingRegistrationToken,
    });
    return;
  }

  if (intent === 'signup') {
    res.json({
      ok: true,
      accountExists: true,
      telegramUser: user,
    });
    return;
  }

  const sessionUser = buildSessionUserFromAccount(existingAccount);
  const sessionToken = issueAuthenticatedSession(res, sessionUser);
  res.json({
    ok: true,
    accountExists: true,
    user: sessionUser,
    account: toPublicServerUserRecord(existingAccount),
    sessionToken,
  });
});

// OTP routes and passwordless phone sign-in removed; accounts sign in via username + password or Telegram OAuth.

async function handleSignInPassword(req: express.Request, res: express.Response): Promise<void> {
  const hasOriginHeader = typeof req.headers.origin === 'string' && req.headers.origin.trim().length > 0;
  if (
    hasOriginHeader &&
    !isAllowedRequestOrigin(req.headers.origin, req.headers['x-forwarded-host'] || req.headers.host)
  ) {
    res.status(403).json({ ok: false, error: 'Forbidden origin' });
    return;
  }

  const body = (req.body ?? {}) as {
    username?: unknown;
    phoneNumber?: unknown;
    countryDialCode?: unknown;
    password?: unknown;
  };
  const rawUsername = typeof body.username === 'string' ? body.username.trim() : '';
  const rawPhone = typeof body.phoneNumber === 'string' ? body.phoneNumber.trim() : '';
  const rawPassword = typeof body.password === 'string' ? body.password : '';

  if ((!rawUsername && !rawPhone) || !rawPassword) {
    res.status(400).json({
      ok: false,
      code: 'CREDENTIALS_REQUIRED',
      error: 'Please enter your username or registered phone number and password.',
    });
    return;
  }

  let existing: ReturnType<typeof findServerUserByUsername> = null;
  if (rawPhone) {
    const defaultDial =
      typeof body.countryDialCode === 'string' && body.countryDialCode.trim()
        ? body.countryDialCode.trim()
        : '+251';
    const normalizedPhone =
      normalizePhoneToE164(rawPhone, defaultDial) ?? sanitizeE164Phone(rawPhone);
    if (!normalizedPhone) {
      res.status(400).json({
        ok: false,
        code: 'INVALID_FORMAT',
        error: PHONE_AUTH_ERRORS.INVALID_FORMAT,
      });
      return;
    }
    existing = findServerUserByPhoneNumber(normalizedPhone);
    if (!existing) {
      res.status(404).json({
        ok: false,
        code: 'PHONE_NOT_REGISTERED',
        error: 'This phone number is not registered. Please Sign-Up to create an account.',
      });
      return;
    }
  } else {
    const usernameValidation = validateStrictAuthUsername(rawUsername);
    if (!usernameValidation.valid) {
      res.status(400).json({
        ok: false,
        code: 'INVALID_USERNAME',
        error: usernameValidation.error,
      });
      return;
    }
    existing = findServerUserByUsername(usernameValidation.username);
    if (!existing) {
      res.status(401).json({
        ok: false,
        code: 'INVALID_CREDENTIALS',
        error: 'Wrong password, try again!',
      });
      return;
    }
  }

  if (!existing.passwordHash) {
    res.status(403).json({
      ok: false,
      code: 'CREDENTIALS_LOCKED',
      error:
        'This account cannot update its password online. Please contact t.me/spursfanforever (Heni Martin) for assistance.',
    });
    return;
  }

  const valid = await verifyPasswordScrypt(rawPassword, existing.passwordHash);
  if (!valid) {
    res.status(401).json({
      ok: false,
      code: 'INVALID_CREDENTIALS',
      error: 'Wrong password, try again!',
    });
    return;
  }

  const sessionUser = buildSessionUserFromAccount(existing);
  const sessionToken = issueAuthenticatedSession(res, sessionUser);

  const profile = getOrInitServerProfile(existing.uid, existing.displayName);
  res.json({
    ok: true,
    user: sessionUser,
    account: toPublicServerUserRecord(existing),
    profile,
    sessionToken,
  });
}

app.post('/api/auth/signin-password', requireTelegramMiniApp, handleSignInPassword);
app.post('/api/auth/signin', requireTelegramMiniApp, handleSignInPassword);

app.post('/api/auth/check-phone-registered', requireTelegramMiniApp, (req, res) => {
  if (!checkOriginIfPresent(req, res)) {
    return;
  }
  const body = (req.body ?? {}) as { phoneNumber?: unknown; countryDialCode?: unknown };
  const rawPhone = typeof body.phoneNumber === 'string' ? body.phoneNumber.trim() : '';
  const defaultDial =
    typeof body.countryDialCode === 'string' && body.countryDialCode.trim()
      ? body.countryDialCode.trim()
      : '+251';
  const normalizedPhone =
    normalizePhoneToE164(rawPhone, defaultDial) ?? sanitizeE164Phone(rawPhone);
  if (!normalizedPhone) {
    res.status(400).json({
      ok: false,
      registered: false,
      code: 'INVALID_FORMAT',
      error: PHONE_AUTH_ERRORS.INVALID_FORMAT,
    });
    return;
  }
  const existing = findServerUserByPhoneNumber(normalizedPhone);
  if (!existing) {
    res.status(404).json({
      ok: false,
      registered: false,
      code: 'PHONE_NOT_REGISTERED',
      error: 'This phone number is not registered. Please Sign-Up to create an account.',
    });
    return;
  }
  res.status(200).json({
    ok: true,
    registered: true,
  });
});

const CREDENTIALS_LOCKED_MESSAGE =
  'Your registered username, phone number, and password are permanently locked after Sign-Up. Please contact t.me/spursfanforever (Heni Martin) for assistance.';

app.post('/api/auth/set-password', requireTelegramMiniApp, (req, res) => {
  if (!checkOriginIfPresent(req, res)) {
    return;
  }
  res.status(403).json({
    ok: false,
    code: 'CREDENTIALS_LOCKED',
    error: CREDENTIALS_LOCKED_MESSAGE,
  });
});

const handleForgotPasswordReset: express.RequestHandler = (req, res) => {
  if (!checkOriginIfPresent(req, res)) {
    return;
  }
  res.status(403).json({
    ok: false,
    code: 'CREDENTIALS_LOCKED',
    error: CREDENTIALS_LOCKED_MESSAGE,
  });
};

app.post('/api/auth/forgot-password/reset', requireTelegramMiniApp, handleForgotPasswordReset);
app.post('/api/auth/forgot-password', requireTelegramMiniApp, handleForgotPasswordReset);

app.post('/api/auth/check-availability', requireTelegramMiniApp, (req, res) => {
  if (!checkOriginIfPresent(req, res)) {
    return;
  }

  const auth = resolveAuthenticatedSession(req, res, { autoRecoverFromInitData: false });
  const excludeTelegramId = auth.ok ? auth.user.telegramId : undefined;

  const body = (req.body ?? {}) as {
    username?: unknown;
    phoneNumber?: unknown;
    countryDialCode?: unknown;
  };

  const response: {
    ok: true;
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
  } = { ok: true };

  if (body.username !== undefined) {
    const usernameCheck = validateStrictAuthUsername(body.username);
    if (!usernameCheck.valid) {
      response.username = {
        valid: false,
        available: false,
        code: usernameCheck.code,
        error: usernameCheck.error,
      };
    } else {
      const owner = findServerUserByUsername(usernameCheck.username);
      if (owner && owner.telegramId !== excludeTelegramId) {
        response.username = {
          valid: true,
          available: false,
          code: 'USERNAME_TAKEN',
          error: 'This username is already taken. Please choose another one.',
        };
      } else {
        response.username = {
          valid: true,
          available: true,
          normalized: usernameCheck.username,
        };
      }
    }
  }

  if (body.phoneNumber !== undefined) {
    const rawPhone = typeof body.phoneNumber === 'string' ? body.phoneNumber.trim() : '';
    if (!rawPhone) {
      response.phone = {
        valid: false,
        available: false,
        code: 'PHONE_REQUIRED',
        error: PHONE_AUTH_ERRORS.REQUIRED,
      };
    } else {
      const defaultDial =
        typeof body.countryDialCode === 'string' && body.countryDialCode.trim()
          ? body.countryDialCode.trim()
          : '+251';
      const cleanPhone =
        normalizePhoneToE164(rawPhone, defaultDial) ?? sanitizeE164Phone(rawPhone);
      if (!cleanPhone) {
        response.phone = {
          valid: false,
          available: false,
          code: 'PHONE_INVALID',
          error: PHONE_AUTH_ERRORS.INVALID_FORMAT,
        };
      } else {
        const owner = findServerUserByPhoneNumber(cleanPhone);
        if (owner && owner.telegramId !== excludeTelegramId) {
          response.phone = {
            valid: true,
            available: false,
            code: 'PHONE_TAKEN',
            error: PHONE_AUTH_ERRORS.DUPLICATE_ACCOUNT,
          };
        } else {
          response.phone = {
            valid: true,
            available: true,
            e164: cleanPhone,
          };
        }
      }
    }
  }

  res.json(response);
});

const handleDirectSignUp: express.RequestHandler = async (req, res) => {
  const hasOriginHeader = typeof req.headers.origin === 'string' && req.headers.origin.trim().length > 0;
  if (
    hasOriginHeader &&
    !isAllowedRequestOrigin(req.headers.origin, req.headers['x-forwarded-host'] || req.headers.host)
  ) {
    res.status(403).json({ ok: false, error: 'Forbidden origin' });
    return;
  }

  const miniAppUser = (req as TelegramMiniAppRequest).telegramMiniAppUser;
  if (!miniAppUser) {
    res.status(403).json({
      ok: false,
      error: 'TELEGRAM_BOT_REQUIRED',
      message: 'Buna Bolt can only be played inside @bunaboltgame on Telegram.',
      botUrl: TELEGRAM_BOT_URL,
    });
    return;
  }

  const body = (req.body ?? {}) as {
    username?: unknown;
    phoneNumber?: unknown;
    countryDialCode?: unknown;
    password?: unknown;
    displayName?: unknown;
    name?: unknown;
    photoUrl?: unknown;
    age?: unknown;
    gender?: unknown;
    country?: unknown;
    language?: unknown;
  };

  // 1. Validate mandatory Username
  const usernameCheck = validateStrictAuthUsername(body.username);
  if (!usernameCheck.valid) {
    res.status(400).json({
      ok: false,
      code: usernameCheck.code,
      error: usernameCheck.error,
    });
    return;
  }

  // 2. Validate mandatory Phone Number
  const rawPhone = typeof body.phoneNumber === 'string' ? body.phoneNumber.trim() : '';
  if (!rawPhone) {
    res.status(400).json({
      ok: false,
      code: 'PHONE_REQUIRED',
      error: PHONE_AUTH_ERRORS.REQUIRED,
    });
    return;
  }
  const defaultDial =
    typeof body.countryDialCode === 'string' && body.countryDialCode.trim()
      ? body.countryDialCode.trim()
      : '+251';
  const cleanPhone =
    normalizePhoneToE164(rawPhone, defaultDial) ?? sanitizeE164Phone(rawPhone);
  if (!cleanPhone) {
    res.status(400).json({
      ok: false,
      code: 'PHONE_INVALID',
      error: PHONE_AUTH_ERRORS.INVALID_FORMAT,
    });
    return;
  }

  // 3. Validate mandatory Password
  const passwordCheck = validateStrictAuthPassword(body.password);
  if (!passwordCheck.valid) {
    res.status(400).json({
      ok: false,
      code: passwordCheck.code,
      error: passwordCheck.error,
    });
    return;
  }

  // 4. Enforce unique username, unique phone number, and unique Telegram account
  const usernameOwner = findServerUserByUsername(usernameCheck.username);
  if (usernameOwner) {
    res.status(409).json({
      ok: false,
      code: 'USERNAME_TAKEN',
      error: 'This username is already taken. Please choose another one.',
    });
    return;
  }

  const phoneOwner = findServerUserByPhoneNumber(cleanPhone);
  if (phoneOwner) {
    res.status(409).json({
      ok: false,
      duplicate: true,
      code: 'PHONE_TAKEN',
      error: PHONE_AUTH_ERRORS.DUPLICATE_ACCOUNT,
    });
    return;
  }

  const telegramOwner = findServerUserByTelegramId(miniAppUser.telegramId);
  if (telegramOwner) {
    res.status(409).json({
      ok: false,
      duplicate: true,
      code: 'TELEGRAM_ACCOUNT_EXISTS',
      error: 'An account already exists with this Telegram account. Please Sign-In.',
    });
    return;
  }

  const passwordHash = await hashPasswordScrypt(passwordCheck.password);

  const explicitName =
    typeof body.name === 'string' && body.name.trim()
      ? body.name
      : typeof body.displayName === 'string' && body.displayName.trim()
        ? body.displayName
        : '';
  const fallbackTgName =
    miniAppUser.displayName && miniAppUser.displayName !== 'Telegram Runner'
      ? miniAppUser.displayName
      : '';
  const cleanDisplayName = (explicitName || fallbackTgName || usernameCheck.username)
    .trim()
    .replace(/\s+/g, ' ')
    .slice(0, 40);

  const rawBody = body as {
    profileImageMode?: unknown;
    avatarId?: unknown;
    customAvatarUrl?: unknown;
    avatarUpdatedAt?: unknown;
  };
  const bodyCustomAvatarRaw = rawBody.customAvatarUrl;
  const bodyCustomAvatar = sanitizeCustomAvatarDataUrl(
    bodyCustomAvatarRaw !== undefined ? bodyCustomAvatarRaw : body.photoUrl,
  );
  if (
    bodyCustomAvatarRaw !== undefined &&
    bodyCustomAvatarRaw !== null &&
    String(bodyCustomAvatarRaw).trim() !== '' &&
    !bodyCustomAvatar
  ) {
    res.status(400).json({
      ok: false,
      code: 'INVALID_CUSTOM_AVATAR',
      error: 'Invalid or oversized custom profile image.',
    });
    return;
  }
  const bodyAvatarId = sanitizeAvatarId(
    rawBody.avatarId !== undefined ? rawBody.avatarId : body.photoUrl,
  );
  const bodyAvatarUpdatedAt = sanitizeAvatarUpdatedAt(rawBody.avatarUpdatedAt);
  const initialAvatar = resolveInGameAvatar({
    profileImageMode: rawBody.profileImageMode,
    avatarId: bodyAvatarId,
    customAvatarUrl: bodyCustomAvatar,
    photoUrl: bodyCustomAvatar ?? bodyAvatarId,
  });
  try {
    const account = createServerUserAccount({
      telegramId: miniAppUser.telegramId,
      displayName: cleanDisplayName,
      username: usernameCheck.username,
      phoneNumber: cleanPhone,
      passwordHash,
      profileImageMode: initialAvatar.profileImageMode,
      avatarId: initialAvatar.avatarId,
      customAvatarUrl: initialAvatar.customAvatarUrl,
      ...(bodyAvatarUpdatedAt ? { avatarUpdatedAt: bodyAvatarUpdatedAt } : {}),
      photoUrl: initialAvatar.displayUrl,
      ...(body.age !== undefined ? { age: body.age as number | string } : {}),
      ...(body.gender !== undefined ? { gender: body.gender } : {}),
      ...(body.country !== undefined ? { country: body.country } : {}),
      ...(body.language !== undefined ? { language: body.language } : {}),
    });

    const sessionUser = buildSessionUserFromAccount(account);
    const sessionToken = issueAuthenticatedSession(res, sessionUser);

    res.json({
      ok: true,
      user: sessionUser,
      account: toPublicServerUserRecord(account),
      redirectTo: 'profile_adjust',
      sessionToken,
    });
  } catch (err) {
    if (err instanceof UsernameRequiredError) {
      res.status(400).json({ ok: false, code: err.code, error: err.message });
      return;
    }
    if (err instanceof UsernameInvalidError) {
      res.status(400).json({ ok: false, code: err.code, error: err.message });
      return;
    }
    if (err instanceof UsernameConflictError) {
      res.status(409).json({ ok: false, code: err.code, error: err.message });
      return;
    }
    if (err instanceof PhoneRequiredError) {
      res.status(400).json({ ok: false, code: err.code, error: err.message });
      return;
    }
    if (err instanceof PhoneInvalidError) {
      res.status(400).json({ ok: false, code: err.code, error: err.message });
      return;
    }
    if (err instanceof PhoneConflictError) {
      res.status(409).json({ ok: false, duplicate: true, code: err.code, error: err.message });
      return;
    }
    res.status(400).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to create Buna Bolt account.',
    });
  }
};

const handleSignupComplete: express.RequestHandler = async (req, res) => {
  if (!isAllowedRequestOrigin(req.headers.origin, req.headers['x-forwarded-host'] || req.headers.host)) {
    res.status(403).json({ ok: false, error: 'Forbidden origin' });
    return;
  }

  const body = (req.body ?? {}) as {
    pendingRegistrationToken?: unknown;
    phoneNumber?: unknown;
    displayName?: unknown;
    name?: unknown;
    username?: unknown;
    password?: unknown;
    photoUrl?: unknown;
    age?: unknown;
    gender?: unknown;
    country?: unknown;
    language?: unknown;
  };
  const token =
    typeof body?.pendingRegistrationToken === 'string' ? body.pendingRegistrationToken.trim() : '';
  const rawDisplayName =
    typeof body?.name === 'string' && body.name.trim()
      ? body.name
      : typeof body?.displayName === 'string'
        ? body.displayName
        : '';
  const cleanDisplayName = rawDisplayName.trim().replace(/\s+/g, ' ').slice(0, 40);

  if (!cleanDisplayName) {
    res.status(400).json({ ok: false, error: 'Please enter a display name.' });
    return;
  }

  const usernameCheck = validateStrictAuthUsername(body?.username);
  if (!usernameCheck.valid) {
    res.status(400).json({ ok: false, code: usernameCheck.code, error: usernameCheck.error });
    return;
  }

  const passwordCheck = validateStrictAuthPassword(body?.password);
  if (!passwordCheck.valid) {
    res.status(400).json({ ok: false, code: passwordCheck.code, error: passwordCheck.error });
    return;
  }

  const pendingEntry = getPendingRegistrationEntry(token);
  if (!pendingEntry || pendingEntry.purpose === 'signin') {
    res.status(401).json({
      ok: false,
      error: 'Sign-up session expired. Please try again.',
    });
    return;
  }

  const rawPhoneInput =
    body.phoneNumber !== undefined && body.phoneNumber !== null && String(body.phoneNumber).trim() !== ''
      ? body.phoneNumber
      : pendingEntry.phoneNumber;
  if (!rawPhoneInput || String(rawPhoneInput).trim() === '') {
    res.status(400).json({ ok: false, code: 'PHONE_REQUIRED', error: PHONE_AUTH_ERRORS.REQUIRED });
    return;
  }
  const candidatePhone = normalizePhoneToE164(rawPhoneInput) ?? sanitizeE164Phone(rawPhoneInput);
  if (!candidatePhone) {
    res.status(400).json({
      ok: false,
      code: 'PHONE_INVALID',
      error: PHONE_AUTH_ERRORS.INVALID_FORMAT,
    });
    return;
  }

  // Check uniqueness and Telegram conflicts BEFORE consuming the pending token so user can retry!
  const usernameOwner = findServerUserByUsername(usernameCheck.username);
  if (usernameOwner && usernameOwner.telegramId !== pendingEntry.telegramUser.telegramId) {
    res.status(409).json({
      ok: false,
      error: 'This username is already taken. Please choose another one.',
      code: 'USERNAME_TAKEN',
    });
    return;
  }

  const phoneOwner = findServerUserByPhoneNumber(candidatePhone);
  if (phoneOwner && phoneOwner.telegramId !== pendingEntry.telegramUser.telegramId) {
    res.status(409).json({
      ok: false,
      code: 'PHONE_TAKEN',
      error: PHONE_AUTH_ERRORS.DUPLICATE_ACCOUNT,
    });
    return;
  }

  const existing = findServerUserByTelegramId(pendingEntry.telegramUser.telegramId);
  if (existing) {
    res.status(409).json({
      ok: false,
      code: 'TELEGRAM_ACCOUNT_EXISTS',
      error: 'An account already exists with this Telegram account.',
    });
    return;
  }

  const passwordHash = await hashPasswordScrypt(passwordCheck.password);

  const verifiedTelegramUser = consumePendingRegistration(token);
  if (!verifiedTelegramUser) {
    res.status(401).json({
      ok: false,
      error: 'Telegram verification expired. Please try again.',
    });
    return;
  }

  const rawBody = body as {
    profileImageMode?: unknown;
    avatarId?: unknown;
    customAvatarUrl?: unknown;
    avatarUpdatedAt?: unknown;
  };
  const completeCustomAvatarRaw = rawBody.customAvatarUrl;
  const completeCustomAvatar = sanitizeCustomAvatarDataUrl(
    completeCustomAvatarRaw !== undefined ? completeCustomAvatarRaw : body.photoUrl,
  );
  if (
    completeCustomAvatarRaw !== undefined &&
    completeCustomAvatarRaw !== null &&
    String(completeCustomAvatarRaw).trim() !== '' &&
    !completeCustomAvatar
  ) {
    res.status(400).json({
      ok: false,
      code: 'INVALID_CUSTOM_AVATAR',
      error: 'Invalid or oversized custom profile image.',
    });
    return;
  }
  const completeAvatarId = sanitizeAvatarId(
    rawBody.avatarId !== undefined ? rawBody.avatarId : body.photoUrl,
  );
  const completeAvatarUpdatedAt = sanitizeAvatarUpdatedAt(rawBody.avatarUpdatedAt);
  const completeAvatar = resolveInGameAvatar({
    profileImageMode: rawBody.profileImageMode,
    avatarId: completeAvatarId,
    customAvatarUrl: completeCustomAvatar,
    photoUrl: completeCustomAvatar ?? completeAvatarId,
  });
  try {
    const account = createServerUserAccount({
      telegramId: verifiedTelegramUser.telegramId,
      displayName: cleanDisplayName,
      username: usernameCheck.username,
      passwordHash,
      profileImageMode: completeAvatar.profileImageMode,
      avatarId: completeAvatar.avatarId,
      customAvatarUrl: completeAvatar.customAvatarUrl,
      ...(completeAvatarUpdatedAt ? { avatarUpdatedAt: completeAvatarUpdatedAt } : {}),
      photoUrl: completeAvatar.displayUrl,
      phoneNumber: candidatePhone,
      ...(body.age !== undefined ? { age: body.age as number | string } : {}),
      ...(body.gender !== undefined ? { gender: body.gender } : {}),
      ...(body.country !== undefined ? { country: body.country } : {}),
      ...(body.language !== undefined ? { language: body.language } : {}),
    });
    const sessionUser = buildSessionUserFromAccount(account);
    const sessionToken = issueAuthenticatedSession(res, sessionUser);
    res.json({
      ok: true,
      user: sessionUser,
      account: toPublicServerUserRecord(account),
      sessionToken,
    });
  } catch (err) {
    if (err instanceof UsernameRequiredError || err instanceof UsernameInvalidError) {
      res.status(400).json({ ok: false, code: err.code, error: err.message });
      return;
    }
    if (err instanceof UsernameConflictError) {
      res.status(409).json({ ok: false, code: err.code, error: err.message });
      return;
    }
    if (err instanceof PhoneRequiredError || err instanceof PhoneInvalidError) {
      res.status(400).json({ ok: false, code: err.code, error: err.message });
      return;
    }
    if (err instanceof PhoneConflictError) {
      res.status(409).json({ ok: false, code: err.code, error: err.message });
      return;
    }
    res.status(400).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to create Buna Bolt account.',
    });
  }
};

app.post('/api/auth/signup', requireTelegramMiniApp, handleDirectSignUp);
app.post('/api/auth/telegram/register', requireTelegramMiniApp, handleSignupComplete);

app.post('/api/auth/telegram/register/cancel', requireTelegramMiniApp, (req, res) => {
  if (!isAllowedRequestOrigin(req.headers.origin, req.headers['x-forwarded-host'] || req.headers.host)) {
    res.status(403).json({ error: 'Forbidden origin' });
    return;
  }
  const body = req.body as { pendingRegistrationToken?: unknown };
  const token =
    typeof body?.pendingRegistrationToken === 'string' ? body.pendingRegistrationToken.trim() : '';
  deletePendingRegistration(token);
  res.json({ ok: true });
});

function validateAndResolveAvatarPatch(
  body: {
    profileImageMode?: unknown;
    avatarId?: unknown;
    customAvatarUrl?: unknown;
    photoUrl?: unknown;
  },
  existingCustomAvatarUrl?: string | null,
):
  | {
      ok: true;
      avatar: ReturnType<typeof resolveInGameAvatar>;
    }
  | {
      ok: false;
      status: number;
      code: string;
      error: string;
    } {
  const hasNonEmptyRaw = (val: unknown): boolean =>
    val !== undefined && val !== null && String(val).trim() !== '';

  const nextCustomAvatar =
    body.customAvatarUrl !== undefined
      ? sanitizeCustomAvatarDataUrl(body.customAvatarUrl)
      : body.profileImageMode === 'custom'
        ? sanitizeCustomAvatarDataUrl(body.photoUrl)
        : undefined;

  if (hasNonEmptyRaw(body.customAvatarUrl) && !nextCustomAvatar) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_CUSTOM_AVATAR',
      error: 'Invalid or oversized custom profile image. Please upload a cropped JPG, PNG, or WebP picture.',
    };
  }

  const nextAvatarId =
    body.avatarId !== undefined
      ? sanitizeAvatarId(body.avatarId)
      : body.photoUrl !== undefined && !sanitizeCustomAvatarDataUrl(body.photoUrl)
        ? sanitizeAvatarId(body.photoUrl)
        : undefined;

  if (hasNonEmptyRaw(body.avatarId) && !nextAvatarId) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_AVATAR_ID',
      error: 'Only the 18 Ethiopian coffee ceremony avatars or uploaded square crops are allowed.',
    };
  }

  if (
    hasNonEmptyRaw(body.photoUrl) &&
    !sanitizeAvatarId(body.photoUrl) &&
    !sanitizeCustomAvatarDataUrl(body.photoUrl)
  ) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_AVATAR_ID',
      error: 'Telegram profile URLs and unsupported image formats are not allowed.',
    };
  }

  if (
    body.profileImageMode === 'custom' &&
    !nextCustomAvatar &&
    !sanitizeCustomAvatarDataUrl(existingCustomAvatarUrl)
  ) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_CUSTOM_AVATAR',
      error: 'A valid cropped custom image is required when setting custom avatar mode.',
    };
  }

  const avatar = resolveInGameAvatar({
    profileImageMode: body.profileImageMode as ProfileImageMode | undefined,
    avatarId: nextAvatarId !== undefined ? nextAvatarId : null,
    customAvatarUrl:
      nextCustomAvatar !== undefined
        ? nextCustomAvatar
        : body.profileImageMode === 'custom'
          ? existingCustomAvatarUrl ?? null
          : null,
    photoUrl:
      body.photoUrl !== undefined
        ? sanitizeCustomAvatarDataUrl(body.photoUrl) ?? sanitizeAvatarId(body.photoUrl)
        : nextCustomAvatar ?? nextAvatarId ?? null,
  });

  return { ok: true, avatar };
}

const handleProfileAvatarUpdate: express.RequestHandler = (req, res) => {
  if (!checkOriginIfPresent(req, res)) {
    return;
  }
  const auth = resolveAuthenticatedSession(req, res, { allowVerifiedInitDataSession: true });
  if (!auth.ok) {
    res.status(401).json({
      ok: false,
      code: 'NOT_SIGNED_IN',
      reason: auth.primaryReason,
      error: 'Not signed in with Telegram',
    });
    return;
  }
  const sid = auth.sessionToken;
  const sessionUser = auth.user;

  const body = (req.body ?? {}) as {
    profileImageMode?: unknown;
    avatarId?: unknown;
    customAvatarUrl?: unknown;
    avatarUpdatedAt?: unknown;
    photoUrl?: unknown;
  };

  const existingAccount = findServerUserByTelegramId(sessionUser.telegramId);
  const existingOverride = existingAccount ? null : getServerAvatarOverride(sessionUser.telegramId);
  const parsed = validateAndResolveAvatarPatch(
    body,
    existingAccount?.customAvatarUrl ?? existingOverride?.customAvatarUrl ?? sessionUser.customAvatarUrl,
  );
  if (!parsed.ok) {
    res.status(parsed.status).json({
      ok: false,
      code: parsed.code,
      error: parsed.error,
    });
    return;
  }

  const incomingAvatarUpdatedAt = sanitizeAvatarUpdatedAt(body.avatarUpdatedAt);
  try {
    const { avatar, account } = updateServerUserAvatar({
      telegramId: sessionUser.telegramId,
      profileImageMode: parsed.avatar.profileImageMode,
      avatarId: parsed.avatar.avatarId,
      customAvatarUrl: parsed.avatar.customAvatarUrl,
      ...(incomingAvatarUpdatedAt ? { avatarUpdatedAt: incomingAvatarUpdatedAt } : {}),
      photoUrl: parsed.avatar.displayUrl,
    });

    const updatedSessionUser: TelegramSessionUser = account
      ? buildSessionUserFromAccount(account)
      : {
          ...sessionUser,
          profileImageMode: avatar.profileImageMode,
          avatarId: avatar.avatarId,
          customAvatarUrl: avatar.customAvatarUrl,
          ...(avatar.avatarUpdatedAt ? { avatarUpdatedAt: avatar.avatarUpdatedAt } : {}),
          photoUrl: avatar.photoUrl,
        };
    saveSessionUser(sid, updatedSessionUser);
    broadcastLeaderboardUpdate('avatar_updated');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.json({
      ok: true,
      avatar,
      user: updatedSessionUser,
      ...(account ? { account: toPublicServerUserRecord(account) } : {}),
      ...(auth.recovered ? { sessionToken: sid } : {}),
    });
  } catch (err) {
    res.status(400).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to save profile picture.',
    });
  }
};

const handleProfileUpdate: express.RequestHandler = async (req, res) => {
  if (!checkOriginIfPresent(req, res)) {
    return;
  }
  const auth = resolveAuthenticatedSession(req, res, { allowVerifiedInitDataSession: true });
  if (!auth.ok) {
    res.status(401).json({
      ok: false,
      code: 'NOT_SIGNED_IN',
      reason: auth.primaryReason,
      error: 'Not signed in with Telegram',
    });
    return;
  }
  const sid = auth.sessionToken;
  const sessionUser = auth.user;

  const body = (req.body ?? {}) as {
    name?: unknown;
    displayName?: unknown;
    username?: unknown;
    password?: unknown;
    phoneNumber?: unknown;
    countryDialCode?: unknown;
    profileImageMode?: unknown;
    avatarId?: unknown;
    customAvatarUrl?: unknown;
    avatarUpdatedAt?: unknown;
    photoUrl?: unknown;
    age?: unknown;
    gender?: unknown;
    country?: unknown;
    language?: unknown;
  };

  const existingAccount = findServerUserByTelegramId(sessionUser.telegramId);
  const existingOverride = existingAccount ? null : getServerAvatarOverride(sessionUser.telegramId);
  const hasExplicitName = body.name !== undefined || body.displayName !== undefined;
  const rawDisplayName = hasExplicitName
    ? typeof body.name === 'string' && body.name.trim()
      ? body.name
      : typeof body.displayName === 'string'
        ? body.displayName
        : ''
    : existingAccount?.displayName || sessionUser.displayName;

  // Strictly block any post-Sign-Up mutation of username, phoneNumber, or password.
  if (body.password !== undefined && body.password !== null && String(body.password) !== '') {
    res.status(403).json({
      ok: false,
      code: 'CREDENTIALS_LOCKED',
      error: CREDENTIALS_LOCKED_MESSAGE,
    });
    return;
  }

  let nextUsername: string | undefined = undefined;
  if (body.username !== undefined) {
    const usernameCheck = validateStrictAuthUsername(body.username);
    if (!usernameCheck.valid) {
      res.status(400).json({ ok: false, code: usernameCheck.code, error: usernameCheck.error });
      return;
    }
    if (existingAccount?.username && usernameCheck.username !== existingAccount.username) {
      res.status(403).json({
        ok: false,
        code: 'CREDENTIALS_LOCKED',
        error: CREDENTIALS_LOCKED_MESSAGE,
      });
      return;
    }
    nextUsername = usernameCheck.username;
  }

  let nextPhoneNumber: string | undefined = undefined;
  if (body.phoneNumber !== undefined) {
    const rawPhone = typeof body.phoneNumber === 'string' ? body.phoneNumber.trim() : '';
    if (!rawPhone) {
      res.status(400).json({
        ok: false,
        code: 'PHONE_REQUIRED',
        error: 'Phone number is required and cannot be empty.',
      });
      return;
    }
    const defaultDial =
      typeof body.countryDialCode === 'string' && body.countryDialCode.trim()
        ? body.countryDialCode.trim()
        : '+251';
    const cleanPhone =
      normalizePhoneToE164(rawPhone, defaultDial) ?? sanitizeE164Phone(rawPhone);
    if (!cleanPhone) {
      res.status(400).json({
        ok: false,
        code: 'PHONE_INVALID',
        error: PHONE_AUTH_ERRORS.INVALID_FORMAT,
      });
      return;
    }
    const storedPhone = existingAccount?.phoneNumber
      ? sanitizeE164Phone(existingAccount.phoneNumber)
      : null;
    if (storedPhone && cleanPhone !== storedPhone) {
      res.status(403).json({
        ok: false,
        code: 'CREDENTIALS_LOCKED',
        error: CREDENTIALS_LOCKED_MESSAGE,
      });
      return;
    }
    nextPhoneNumber = cleanPhone;
  }

  const hasAvatarUpdate =
    body.profileImageMode !== undefined ||
    body.avatarId !== undefined ||
    body.customAvatarUrl !== undefined ||
    body.photoUrl !== undefined;

  let resolvedIncomingAvatar: ReturnType<typeof resolveInGameAvatar> | null = null;
  if (hasAvatarUpdate) {
    const parsedAvatar = validateAndResolveAvatarPatch(
      body,
      existingAccount?.customAvatarUrl ?? existingOverride?.customAvatarUrl ?? sessionUser.customAvatarUrl,
    );
    if (!parsedAvatar.ok) {
      res.status(parsedAvatar.status).json({
        ok: false,
        code: parsedAvatar.code,
        error: parsedAvatar.error,
      });
      return;
    }
    resolvedIncomingAvatar = parsedAvatar.avatar;
  }
  const incomingAvatarUpdatedAt = sanitizeAvatarUpdatedAt(body.avatarUpdatedAt);

  // If the user record is not on disk yet (e.g. recovered verified_init_data session) and an avatar
  // update is submitted without full Sign-Up credentials, persist the avatar safely without failing
  // with "Username is required and cannot be empty."
  if (!existingAccount && resolvedIncomingAvatar && nextUsername === undefined) {
    try {
      const { avatar } = updateServerUserAvatar({
        telegramId: sessionUser.telegramId,
        profileImageMode: resolvedIncomingAvatar.profileImageMode,
        avatarId: resolvedIncomingAvatar.avatarId,
        customAvatarUrl: resolvedIncomingAvatar.customAvatarUrl,
        ...(incomingAvatarUpdatedAt ? { avatarUpdatedAt: incomingAvatarUpdatedAt } : {}),
        photoUrl: resolvedIncomingAvatar.displayUrl,
      });
      const updatedSessionUser: TelegramSessionUser = {
        ...sessionUser,
        ...(rawDisplayName ? { displayName: rawDisplayName } : {}),
        profileImageMode: avatar.profileImageMode,
        avatarId: avatar.avatarId,
        customAvatarUrl: avatar.customAvatarUrl,
        ...(avatar.avatarUpdatedAt ? { avatarUpdatedAt: avatar.avatarUpdatedAt } : {}),
        photoUrl: avatar.photoUrl,
      };
      saveSessionUser(sid, updatedSessionUser);
      broadcastLeaderboardUpdate('avatar_updated');
      res.json({
        ok: true,
        avatar,
        user: updatedSessionUser,
        ...(auth.recovered ? { sessionToken: sid } : {}),
      });
      return;
    } catch (err) {
      res.status(400).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Unable to save profile picture.',
      });
      return;
    }
  }

  try {
    const account = updateServerUserAccount({
      telegramId: sessionUser.telegramId,
      displayName: rawDisplayName,
      ...(nextUsername !== undefined ? { username: nextUsername } : {}),
      ...(nextPhoneNumber !== undefined ? { phoneNumber: nextPhoneNumber } : {}),
      ...(resolvedIncomingAvatar
        ? {
            profileImageMode: resolvedIncomingAvatar.profileImageMode,
            avatarId: resolvedIncomingAvatar.avatarId,
            customAvatarUrl: resolvedIncomingAvatar.customAvatarUrl,
            ...(incomingAvatarUpdatedAt ? { avatarUpdatedAt: incomingAvatarUpdatedAt } : {}),
            photoUrl: resolvedIncomingAvatar.displayUrl,
          }
        : {}),
      ...(body.age !== undefined ? { age: body.age as number | string } : {}),
      ...(body.gender !== undefined ? { gender: body.gender } : {}),
      ...(body.country !== undefined ? { country: body.country } : {}),
      ...(body.language !== undefined ? { language: body.language } : {}),
    });

    const updatedSessionUser = buildSessionUserFromAccount(account);
    saveSessionUser(sid, updatedSessionUser);
    broadcastLeaderboardUpdate('avatar_updated');
    res.json({ ok: true, user: updatedSessionUser, account: toPublicServerUserRecord(account) });
  } catch (err) {
    if (err instanceof CredentialImmutableError) {
      res.status(403).json({ ok: false, code: err.code, error: err.message });
      return;
    }
    if (err instanceof UsernameRequiredError || err instanceof UsernameInvalidError) {
      res.status(400).json({ ok: false, code: err.code, error: err.message });
      return;
    }
    if (err instanceof UsernameConflictError) {
      res.status(409).json({ ok: false, code: err.code, error: err.message });
      return;
    }
    if (err instanceof PhoneRequiredError || err instanceof PhoneInvalidError) {
      res.status(400).json({ ok: false, code: err.code, error: err.message });
      return;
    }
    if (err instanceof PhoneConflictError) {
      res.status(409).json({ ok: false, code: err.code, error: err.message });
      return;
    }
    if (err instanceof NameChangeCooldownError) {
      res.status(429).json({
        ok: false,
        error: err.message,
        code: 'NAME_CHANGE_COOLDOWN',
        nextAvailableAtIso: err.nextAvailableAtIso,
        remainingDays: err.remainingDays,
      });
      return;
    }
    res.status(400).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to update Buna Bolt profile.',
    });
  }
};

app.post('/api/profile/avatar', requireTelegramMiniApp, handleProfileAvatarUpdate);
app.put('/api/profile/avatar', requireTelegramMiniApp, handleProfileAvatarUpdate);
app.put('/api/auth/telegram/profile', requireTelegramMiniApp, handleProfileUpdate);
app.post('/api/profile/update', requireTelegramMiniApp, handleProfileUpdate);

app.get('/api/auth/status', requireTelegramMiniApp, (req, res) => {
  const auth = resolveAuthenticatedSession(req, res, {
    autoRecoverFromInitData: req.headers['x-buna-signed-out'] !== '1',
  });
  const user = auth.ok ? auth.user : null;
  const config = resolveTelegramConfig();
  const clientId = getPublicTelegramClientId(config);
  res.json({
    connected: Boolean(user),
    user,
    ...(auth.ok ? { sessionToken: auth.sessionToken } : {}),
    configured: Boolean(clientId),
    clientId,
    mode: config.mode,
    callbackUrl: getRedirectUri('/auth/callback'),
    origin: getExpectedOrigin(),
  });
});

app.post('/api/auth/logout', requireTelegramMiniApp, (req, res) => {
  if (!checkOriginIfPresent(req, res)) {
    return;
  }
  const bearerToken = extractBearerToken(req.headers['authorization']);
  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  deleteSessionUser(bearerToken);
  deleteSessionUser(sid);
  res.clearCookie(SESSION_COOKIE_NAME, BASE_COOKIE_OPTIONS);
  res.json({ ok: true });
});

function handleDeleteAccount(req: express.Request, res: express.Response): void {
  if (!checkOriginIfPresent(req, res)) {
    return;
  }
  const auth = resolveAuthenticatedSession(req, res);
  if (!auth.ok) {
    res.status(401).json({
      ok: false,
      code: 'NOT_SIGNED_IN',
      reason: auth.primaryReason,
      error: 'Not signed in with Telegram',
    });
    return;
  }
  const bearerToken = extractBearerToken(req.headers['authorization']);
  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  deleteServerAccountCompletely(auth.user.telegramId, auth.user.uid);
  deletePersistedSessionsForUser(auth.user.telegramId, auth.user.uid);
  deleteSessionUser(bearerToken);
  deleteSessionUser(sid);
  deleteSessionUser(auth.sessionToken);
  broadcastLeaderboardUpdate('account_deleted');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.clearCookie(SESSION_COOKIE_NAME, BASE_COOKIE_OPTIONS);
  res.json({ ok: true });
}

app.delete('/api/auth/telegram/account', requireTelegramMiniApp, handleDeleteAccount);
app.delete('/api/account', requireTelegramMiniApp, handleDeleteAccount);

app.get('/api/profile', requireTelegramMiniApp, (req, res) => {
  const auth = resolveAuthenticatedSession(req, res, { allowVerifiedInitDataSession: true });
  if (!auth.ok) {
    res.status(401).json({
      ok: false,
      code: 'NOT_SIGNED_IN',
      reason: auth.primaryReason,
      error: 'Not signed in with Telegram',
    });
    return;
  }
  const user = auth.user;
  try {
    const profile = getOrInitServerProfile(user.uid, user.displayName);
    res.json({
      profile,
      ...(auth.recovered ? { sessionToken: auth.sessionToken } : {}),
    });
  } catch (err) {
    console.error('[profile:get] Failed to persist default profile:', err);
    res.status(500).json({ error: 'Unable to load profile from database.' });
  }
});

app.put('/api/profile', requireTelegramMiniApp, async (req, res) => {
  if (!checkOriginIfPresent(req, res)) {
    return;
  }
  const auth = resolveAuthenticatedSession(req, res, { allowVerifiedInitDataSession: true });
  if (!auth.ok) {
    res.status(401).json({
      ok: false,
      code: 'NOT_SIGNED_IN',
      reason: auth.primaryReason,
      error: 'Not signed in with Telegram',
    });
    return;
  }
  const user = auth.user;
  const body = (req.body ?? {}) as Record<string, unknown>;
  try {
    const nowMs = Date.now();
    const saved = saveServerProfile(user.uid, user.displayName, body, nowMs);
    const { entries, syncMeta } = broadcastLeaderboardUpdate('profile_updated', nowMs);
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.json({
      profile: saved,
      entries,
      syncMeta,
      ...(auth.recovered ? { sessionToken: auth.sessionToken } : {}),
    });
  } catch (err) {
    console.error('[profile:put] Failed to persist profile update:', err);
    res.status(500).json({ error: 'Unable to save profile to database.' });
  }
});

app.post('/api/profile/reset', requireTelegramMiniApp, async (req, res) => {
  if (!checkOriginIfPresent(req, res)) {
    return;
  }

  const auth = resolveAuthenticatedSession(req, res, { allowVerifiedInitDataSession: true });
  if (!auth.ok) {
    console.warn('[reset-progress] Rejected unauthenticated reset request (401 NOT_SIGNED_IN):', {
      reason: auth.primaryReason,
      ...auth.reasons,
    });
    res.status(401).json({
      ok: false,
      code: 'NOT_SIGNED_IN',
      reason: auth.primaryReason,
      error: 'Not signed in with Telegram',
    });
    return;
  }
  const user = auth.user;

  try {
    const nowMs = Date.now();
    const fresh = resetServerProfileAndScore(user.uid, user.displayName, nowMs);
    const { entries, syncMeta } = broadcastLeaderboardUpdate('progress_reset', nowMs);
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.status(200).json({
      ok: true,
      profile: fresh,
      entries,
      syncMeta,
      ...(auth.recovered ? { sessionToken: auth.sessionToken } : {}),
    });
  } catch (err) {
    console.error('[reset-progress] Failed to reset progress for user:', user.uid, err);
    res.status(500).json({
      ok: false,
      code: 'RESET_PERSIST_FAILED',
      error: 'Unable to save reset progress on the server.',
    });
  }
});

function serializePublicLeaderboardEntry(entry: ReturnType<typeof listServerLeaderboard>[number]) {
  const resolvedAvatar = resolveInGameAvatar({
    profileImageMode: entry.profileImageMode,
    avatarId: entry.avatarId,
    customAvatarUrl: entry.customAvatarUrl,
    photoUrl: entry.photoUrl,
  });
  const avatarUpdatedAt = sanitizeAvatarUpdatedAt(entry.avatarUpdatedAt);
  const score = Math.max(0, Math.floor(entry.bestScore ?? entry.score ?? 0));
  const achievedAtMs = entry.achievedAtMs ?? entry.updatedAtMs;
  return {
    userId: entry.userId,
    tg_user_id: entry.userId,
    runnerName: entry.runnerName,
    username: entry.username ?? null,
    profileImageMode: resolvedAvatar.profileImageMode,
    avatarId: resolvedAvatar.avatarId,
    customAvatarUrl: resolvedAvatar.customAvatarUrl,
    ...(avatarUpdatedAt ? { avatarUpdatedAt } : {}),
    photoUrl: resolvedAvatar.displayUrl,
    country: entry.country ?? null,
    countryCode: entry.countryCode ?? null,
    score,
    bestScore: score,
    updatedAtMs: entry.updatedAtMs,
    updatedAt: entry.updatedAtMs,
    achievedAtMs,
    achievedAt: achievedAtMs,
  };
}

let leaderboardSeq = 0;
const leaderboardStreamClients = new Set<express.Response>();

function getPublicLeaderboardEntriesWithMeta(nowMs: number = Date.now()) {
  const includeFixtures = allowTestFixturesInLeaderboard();
  const rows = listServerLeaderboard(LEADERBOARD_TOP_LIMIT, nowMs)
    .filter((entry) => includeFixtures || !isSyntheticTestFixtureEntry(entry))
    .map(serializePublicLeaderboardEntry);
  return {
    entries: rows,
    syncMeta: {
      source: 'server' as const,
      storage: 'buna-bolt-server-store' as const,
      seq: leaderboardSeq,
      authoritativeCount: rows.length,
      mirrorDegraded: false,
      fetchedAtMs: nowMs,
    },
  };
}

function broadcastLeaderboardUpdate(reason: string, nowMs: number = Date.now()) {
  leaderboardSeq += 1;
  const payload = getPublicLeaderboardEntriesWithMeta(nowMs);
  if (leaderboardStreamClients.size > 0) {
    const frame = `event: leaderboard\ndata: ${JSON.stringify({
      ok: true,
      reason,
      seq: leaderboardSeq,
      entries: payload.entries,
      syncMeta: payload.syncMeta,
    })}\n\n`;
    for (const client of leaderboardStreamClients) {
      try {
        client.write(frame);
      } catch {
        leaderboardStreamClients.delete(client);
      }
    }
  }
  return payload;
}

// Live Server-Sent Events stream for real-time Top 10 leaderboard pushes (header-authenticated; no secrets in query strings)
app.get('/api/leaderboard/stream', requireTelegramMiniApp, (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  const initial = getPublicLeaderboardEntriesWithMeta(Date.now());
  res.write(
    `event: leaderboard\ndata: ${JSON.stringify({
      ok: true,
      reason: 'init',
      seq: leaderboardSeq,
      entries: initial.entries,
      syncMeta: initial.syncMeta,
    })}\n\n`,
  );

  leaderboardStreamClients.add(res);
  const heartbeat = setInterval(() => {
    try {
      res.write(': ping\n\n');
    } catch {
      clearInterval(heartbeat);
      leaderboardStreamClients.delete(res);
    }
  }, 25_000);

  req.on('close', () => {
    clearInterval(heartbeat);
    leaderboardStreamClients.delete(res);
  });
});

// Unified deterministic cross-device force-sync endpoint (replaces all client Firestore sync)
app.post('/api/sync', requireTelegramMiniApp, (req, res) => {
  if (!checkOriginIfPresent(req, res)) {
    return;
  }
  const auth = resolveAuthenticatedSession(req, res, { allowVerifiedInitDataSession: true });
  if (!auth.ok) {
    res.status(401).json({
      ok: false,
      code: 'NOT_SIGNED_IN',
      reason: auth.primaryReason,
      error: 'Not signed in with Telegram',
    });
    return;
  }
  const user = auth.user;
  const body = (req.body ?? {}) as {
    profile?: Record<string, unknown>;
    avatar?: {
      profileImageMode?: unknown;
      avatarId?: unknown;
      customAvatarUrl?: unknown;
      avatarUpdatedAt?: unknown;
      photoUrl?: unknown;
    };
    profileImageMode?: unknown;
    avatarId?: unknown;
    customAvatarUrl?: unknown;
    avatarUpdatedAt?: unknown;
    photoUrl?: unknown;
    bestScore?: unknown;
    bestDistance?: unknown;
    updatedAtMs?: unknown;
    resetAtMs?: unknown;
  };
  try {
    const nowMs = Date.now();
    const profilePayload: Record<string, unknown> =
      body.profile && typeof body.profile === 'object'
        ? body.profile
        : (req.body ?? {}) as Record<string, unknown>;
    const savedProfile = saveServerProfile(user.uid, user.displayName, profilePayload, nowMs);

    let syncedSessionUser = user;
    let syncedAccount = findServerUserByTelegramId(user.telegramId);
    const avatarSource = body.avatar && typeof body.avatar === 'object' ? body.avatar : body;
    const hasSyncAvatarUpdate =
      avatarSource.profileImageMode !== undefined ||
      avatarSource.avatarId !== undefined ||
      avatarSource.customAvatarUrl !== undefined ||
      (body.avatar !== undefined && avatarSource.photoUrl !== undefined);
    if (hasSyncAvatarUpdate) {
      const parsedSyncAvatar = validateAndResolveAvatarPatch(
        avatarSource,
        syncedAccount?.customAvatarUrl ?? user.customAvatarUrl,
      );
      if (parsedSyncAvatar.ok) {
        const avatarRes = updateServerUserAvatar(
          {
            telegramId: user.telegramId,
            profileImageMode: parsedSyncAvatar.avatar.profileImageMode,
            avatarId: parsedSyncAvatar.avatar.avatarId,
            customAvatarUrl: parsedSyncAvatar.avatar.customAvatarUrl,
            avatarUpdatedAt: sanitizeAvatarUpdatedAt(avatarSource.avatarUpdatedAt),
            photoUrl: parsedSyncAvatar.avatar.displayUrl,
          },
          nowMs,
        );
        syncedAccount = avatarRes.account;
        syncedSessionUser = syncedAccount
          ? buildSessionUserFromAccount(syncedAccount)
          : {
              ...user,
              profileImageMode: avatarRes.avatar.profileImageMode,
              avatarId: avatarRes.avatar.avatarId,
              customAvatarUrl: avatarRes.avatar.customAvatarUrl,
              ...(avatarRes.avatar.avatarUpdatedAt
                ? { avatarUpdatedAt: avatarRes.avatar.avatarUpdatedAt }
                : {}),
              photoUrl: avatarRes.avatar.photoUrl,
            };
        saveSessionUser(auth.sessionToken, syncedSessionUser);
      }
    }

    const syncRes = syncServerProfileBestToLeaderboard(
      syncedSessionUser.uid,
      syncedSessionUser.displayName,
      nowMs,
      {
        bestScore: body.bestScore ?? savedProfile.bestScore,
        bestDistance: body.bestDistance ?? savedProfile.bestDistance,
        updatedAtMs: body.updatedAtMs ?? savedProfile.updatedAtMs,
        resetAtMs: body.resetAtMs ?? savedProfile.resetAtMs,
      },
    );
    const { entries, syncMeta } = broadcastLeaderboardUpdate('sync', nowMs);
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.status(200).json({
      ok: true,
      profile: savedProfile,
      ...(syncedAccount ? { account: toPublicServerUserRecord(syncedAccount), user: syncedSessionUser } : {}),
      synced: syncRes.synced,
      profileBestScore: syncRes.profileBestScore,
      entry: syncRes.entry ? serializePublicLeaderboardEntry(syncRes.entry) : null,
      entries,
      syncMeta,
      ...(auth.recovered ? { sessionToken: auth.sessionToken } : {}),
    });
  } catch (err) {
    console.error('[sync:post] Failed to force-sync account:', err);
    res.status(500).json({
      ok: false,
      code: 'SYNC_FAILED',
      error: 'Unable to sync account progress right now.',
    });
  }
});

app.get('/api/leaderboard', requireTelegramMiniApp, (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  try {
    const nowMs = Date.now();
    // Auto-reconcile only if the authenticated account has already completed at least one run.
    const auth = resolveAuthenticatedSession(req, res, { allowVerifiedInitDataSession: true });
    if (auth.ok) {
      const account = findServerUserByTelegramId(auth.user.telegramId);
      if (account && (account.hasCompletedRun || (account.runsCount ?? 0) >= 1)) {
        const syncRes = syncServerProfileBestToLeaderboard(auth.user.uid, auth.user.displayName, nowMs);
        if (syncRes.synced) {
          const { entries, syncMeta } = broadcastLeaderboardUpdate('get_reconcile', nowMs);
          res.status(200).json({ ok: true, entries, syncMeta });
          return;
        }
      }
    }
    const { entries, syncMeta } = getPublicLeaderboardEntriesWithMeta(nowMs);
    res.status(200).json({ ok: true, entries, syncMeta });
  } catch (err) {
    console.error('[leaderboard:get] Authoritative read failed:', err);
    res.status(503).json({
      ok: false,
      code: 'LEADERBOARD_READ_FAILED',
      error: 'Unable to read global leaderboard right now.',
    });
  }
});

function handleLeaderboardSyncBest(req: express.Request, res: express.Response): void {
  if (!checkOriginIfPresent(req, res)) {
    return;
  }

  const auth = resolveAuthenticatedSession(req, res, { allowVerifiedInitDataSession: true });
  if (!auth.ok) {
    res.status(401).json({
      ok: false,
      code: 'NOT_SIGNED_IN',
      reason: auth.primaryReason,
      error: 'Not signed in with Telegram',
    });
    return;
  }
  const user = auth.user;
  const body = (req.body ?? {}) as {
    bestScore?: unknown;
    bestDistance?: unknown;
    updatedAtMs?: unknown;
    resetAtMs?: unknown;
  };
  try {
    const nowMs = Date.now();
    // Auto-reconcile using Math.max(serverBestScore, localBestScore), strictly blocked if server resetAtMs is newer.
    const syncRes = syncServerProfileBestToLeaderboard(user.uid, user.displayName, nowMs, {
      bestScore: body.bestScore,
      bestDistance: body.bestDistance,
      updatedAtMs: body.updatedAtMs,
      resetAtMs: body.resetAtMs,
    });
    const { entries, syncMeta } = syncRes.synced
      ? broadcastLeaderboardUpdate('sync_best', nowMs)
      : getPublicLeaderboardEntriesWithMeta(nowMs);
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.status(200).json({
      ok: true,
      synced: syncRes.synced,
      profileBestScore: syncRes.profileBestScore,
      entry: syncRes.entry ? serializePublicLeaderboardEntry(syncRes.entry) : null,
      entries,
      syncMeta,
      ...(auth.recovered ? { sessionToken: auth.sessionToken } : {}),
    });
  } catch (err) {
    console.error('[leaderboard:sync-best] Failed to reconcile best score:', err);
    res.status(500).json({
      ok: false,
      code: 'LEADERBOARD_SYNC_FAILED',
      error: 'Unable to sync best score to leaderboard.',
    });
  }
}

function handleLeaderboardSubmit(req: express.Request, res: express.Response): void {
  if (!checkOriginIfPresent(req, res)) {
    return;
  }

  const auth = resolveAuthenticatedSession(req, res, { allowVerifiedInitDataSession: true });
  if (!auth.ok) {
    res.status(401).json({
      ok: false,
      code: 'NOT_SIGNED_IN',
      reason: auth.primaryReason,
      error: 'Not signed in with Telegram',
    });
    return;
  }
  const user = auth.user;

  const body = (req.body ?? {}) as {
    runId?: unknown;
    runnerName?: unknown;
    distance?: unknown;
    multiplier?: unknown;
    sini?: unknown;
    powerups?: unknown;
    rekebots?: unknown;
    powerUpScoreBonus?: unknown;
    characterId?: unknown;
    bestScore?: unknown;
    bestDistance?: unknown;
    updatedAtMs?: unknown;
    resetAtMs?: unknown;
  };
  const storedUser = findServerUserByTelegramId(user.telegramId);
  try {
    const nowMs = Date.now();
    const hasRunTelemetry =
      typeof body.distance === 'number' &&
      Number.isFinite(body.distance) &&
      typeof body.multiplier === 'number' &&
      Number.isFinite(body.multiplier);

    if (hasRunTelemetry) {
      const storedAvatarId = sanitizeAvatarId(storedUser?.avatarId ?? storedUser?.photoUrl ?? null);
      const result = submitServerLeaderboardRun(
        user.uid,
        typeof body.runnerName === 'string' && body.runnerName.trim() ? body.runnerName : user.displayName,
        {
          ...body,
          photoUrl: storedAvatarId ? getCeremonyAvatarDataUrlById(storedAvatarId) : null,
          country: storedUser?.country ?? user.country ?? null,
        },
        nowMs,
      );
      const { entries, syncMeta } = result.submitted
        ? broadcastLeaderboardUpdate('run_submitted', nowMs)
        : getPublicLeaderboardEntriesWithMeta(nowMs);
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.status(200).json({ ok: true, ...result, entries, syncMeta });
      return;
    }

    const syncRes = syncServerProfileBestToLeaderboard(user.uid, user.displayName, nowMs, {
      bestScore: body.bestScore,
      bestDistance: body.bestDistance,
      updatedAtMs: body.updatedAtMs,
      resetAtMs: body.resetAtMs,
    });
    const { entries, syncMeta } = syncRes.synced
      ? broadcastLeaderboardUpdate('best_submitted', nowMs)
      : getPublicLeaderboardEntriesWithMeta(nowMs);
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.status(200).json({
      ok: true,
      submitted: syncRes.synced,
      isNewBest: syncRes.synced,
      profileBestScore: syncRes.profileBestScore,
      entry: syncRes.entry ? serializePublicLeaderboardEntry(syncRes.entry) : null,
      entries,
      syncMeta,
      ...(auth.recovered ? { sessionToken: auth.sessionToken } : {}),
    });
  } catch (err) {
    console.error('[leaderboard:submit] Failed to persist score:', err);
    res.status(500).json({
      ok: false,
      code: 'LEADERBOARD_PERSIST_FAILED',
      error: 'Unable to save run score on the server.',
    });
  }
}

app.post('/api/leaderboard/sync-best', requireTelegramMiniApp, handleLeaderboardSyncBest);
app.post('/api/leaderboard/submit', requireTelegramMiniApp, handleLeaderboardSubmit);
app.post('/api/leaderboard', requireTelegramMiniApp, handleLeaderboardSubmit);

app.post('/api/activity/run-start', requireTelegramMiniApp, (req, res) => {
  if (!checkOriginIfPresent(req, res)) {
    return;
  }
  const auth = resolveAuthenticatedSession(req, res, { allowVerifiedInitDataSession: true });
  if (!auth.ok) {
    res.status(401).json({
      ok: false,
      code: 'NOT_SIGNED_IN',
      reason: auth.primaryReason,
      error: 'Not signed in with Telegram',
    });
    return;
  }
  try {
    const updated = recordServerUserActivity(auth.user.telegramId, Date.now());
    res.status(200).json({
      ok: true,
      lastPlayedAt: updated?.lastPlayedAt ?? null,
    });
  } catch (err) {
    console.error('[activity:run-start] Failed to record user activity:', err);
    res.status(500).json({
      ok: false,
      code: 'ACTIVITY_UPDATE_FAILED',
      error: 'Unable to record activity.',
    });
  }
});

app.post('/api/internal/inactivity-reminders/run', async (req, res) => {
  const auth = verifyInactivityCronHeader(req);
  if (!auth.configured) {
    res.status(503).json({
      ok: false,
      code: 'CRON_SECRET_NOT_CONFIGURED',
      error: 'Inactivity reminder secret is not configured on the server.',
    });
    return;
  }
  if (!auth.authorized) {
    res.status(401).json({
      ok: false,
      code: 'UNAUTHORIZED',
      error: 'Invalid inactivity reminder secret.',
    });
    return;
  }
  try {
    const liveMiniAppUrl = resolveLiveMiniAppUrl(
      req.headers['x-forwarded-host'] || req.headers.host,
      req.headers['x-forwarded-proto'],
    );
    const summary = await runInactivityReminderSweep({
      nowMs: Date.now(),
      miniAppUrl: liveMiniAppUrl || process.env['APP_URL'] || null,
    });
    res.status(200).json({ ok: true, summary });
  } catch (err) {
    console.error('[inactivity-reminders] Sweep failed:', err);
    res.status(500).json({
      ok: false,
      code: 'REMINDER_SWEEP_FAILED',
      error: 'Inactivity reminder sweep failed.',
    });
  }
});

app.post('/api/telegram/webhook', async (req, res) => {
  if (!verifyWebhookSecretHeader(req.headers['x-telegram-bot-api-secret-token'])) {
    res.status(401).json({ ok: false, error: 'Invalid webhook secret' });
    return;
  }

  const update = (req.body ?? {}) as {
    update_id?: number;
    message?: {
      text?: string;
      date?: number;
      chat?: { id?: number | string; type?: string };
      from?: { id?: number | string; username?: string };
    };
  };

  // Deduplicate Telegram webhook retries
  if (typeof update.update_id === 'number' && Number.isFinite(update.update_id)) {
    if (hasProcessedWebhookUpdate(update.update_id)) {
      res.status(200).json({ ok: true, duplicate: true });
      return;
    }
    markWebhookUpdateProcessed(update.update_id);
  }

  try {
    const msg = update.message;
    if (msg) {
      const fromId = msg.from?.id !== undefined ? String(msg.from.id).trim() : '';
      const chatId = msg.chat?.id !== undefined ? String(msg.chat.id).trim() : '';
      const msgStartedAt =
        typeof msg.date === 'number' && Number.isFinite(msg.date) && msg.date > 0
          ? new Date(msg.date * 1000).toISOString()
          : new Date().toISOString();
      const trimmedText = typeof msg.text === 'string' ? msg.text.trim() : '';
      const botToken = resolveTelegramBotToken() ?? undefined;

      // /start command: record chatId and reply with brief welcome message + Play Buna Bolt button
      if (
        trimmedText &&
        /^\/start(?:@[a-zA-Z0-9_]+)?(?:\s|$)/i.test(trimmedText) &&
        fromId &&
        chatId &&
        msg.chat?.type === 'private'
      ) {
        recordBotChatStart({ chatId, telegramId: fromId, startedAt: msgStartedAt });

        const liveMiniAppUrl = resolveLiveMiniAppUrl(
          req.headers['x-forwarded-host'] || req.headers.host,
          req.headers['x-forwarded-proto'],
        );
        const playButton = liveMiniAppUrl
          ? { text: '☕ Play Buna Bolt', web_app: { url: liveMiniAppUrl } }
          : { text: '☕ Play Buna Bolt', url: TELEGRAM_BOT_URL };

        await sendTelegramBotMessage({
          chatId,
          text: '☕ Welcome to Buna Bolt! Tap below to open the game and start running.',
          replyMarkup: {
            inline_keyboard: [[playButton]],
          },
          botToken,
        });
      }
    }
  } catch (err) {
    console.error('Telegram webhook processing error:', err);
  }

  res.json({ ok: true });
});

async function startServer() {
  const port = Number(process.env['PORT'] || 3000);
  if (process.env['NODE_ENV'] !== 'production') {
    const vite = await createViteServer({ server: { middlewareMode: true }, appType: 'spa' });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve('dist');
    app.use(
      express.static(distPath, {
        setHeaders: (res, filePath) => {
          const normalized = filePath.replace(/\\/g, '/');
          if (normalized.endsWith('/index.html') || normalized.endsWith('/sw.js')) {
            res.setHeader('Cache-Control', 'no-cache');
          } else if (normalized.includes('/assets/') && /-[a-zA-Z0-9_-]{6,}\./.test(normalized)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else if (/\.(png|jpg|jpeg|webp|svg|woff2|webmanifest)$/i.test(normalized)) {
            res.setHeader('Cache-Control', 'public, max-age=86400, stale-while-revalidate=604800');
          }
        },
      }),
    );
    app.get(/.*/, (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }
  app.listen(port, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${port}`);

    // Lightweight hourly inactivity reminder sweep when bot token is configured.
    if (resolveTelegramBotToken()) {
      let sweepRunning = false;
      const runScheduledSweep = () => {
        if (sweepRunning) return;
        sweepRunning = true;
        const appUrl = (process.env['APP_URL'] || '').trim() || null;
        void runInactivityReminderSweep({ miniAppUrl: appUrl })
          .then((summary) => {
            if (summary.scanned > 0) {
              console.log(
                `[inactivity-reminders] scanned=${summary.scanned} sent=${summary.sent} blocked=${summary.blocked} rateLimited=${summary.rateLimited} failed=${summary.failed}`,
              );
            }
          })
          .catch((err) => {
            console.error('[inactivity-reminders] Scheduled sweep error:', err);
          })
          .finally(() => {
            sweepRunning = false;
          });
      };
      setInterval(runScheduledSweep, REMINDER_SWEEP_INTERVAL_MS).unref();
    }
  });
}

startServer();

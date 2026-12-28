import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import cookieParser from 'cookie-parser';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import {
  SESSION_COOKIE_NAME,
  consumePendingRegistration,
  createPendingRegistration,
  deletePendingRegistration,
  deleteSessionUser,
  getExpectedOrigin,
  getPendingRegistrationEntry,
  getRedirectUri,
  getSessionUser,
  isAllowedRequestOrigin,
  resolveLiveMiniAppUrl,
  saveSessionUser,
  type TelegramSessionUser,
} from './server/oauthHelpers.ts';
import {
  createServerUserAccount,
  createShopOrder,
  deleteServerAccountCompletely,
  findServerUserByPhoneNumber,
  findServerUserByTelegramId,
  findServerUserByUsername,
  fulfillShopOrder,
  getOrInitServerProfile,
  getShopOrder,
  hasProcessedWebhookUpdate,
  hashPasswordScrypt,
  listServerLeaderboard,
  markShopOrderFailed,
  markWebhookUpdateProcessed,
  mergeLeaderboardEntries,
  NameChangeCooldownError,
  PhoneConflictError,
  PhoneInvalidError,
  PhoneRequiredError,
  recordBotChatStart,
  resetServerProfileAndScore,
  saveServerProfile,
  setShopOrderInvoiceUrl,
  submitServerLeaderboardRun,
  toPublicServerUserRecord,
  updateServerUserAccount,
  UsernameConflictError,
  UsernameInvalidError,
  UsernameRequiredError,
  verifyPasswordScrypt,
} from './server/store.ts';
import { getShopPackageById, SHOP_PACKAGES } from './src/game/shop.ts';
import type { LeaderboardEntry, RunnerId } from './src/game/types.ts';
import {
  getUtcWeekStartMs,
  isTimestampInUtcWeek,
  LEADERBOARD_TOP_LIMIT,
  sanitizeAvatarOrPresetUrl,
  TELEGRAM_BOT_URL,
  validateOnboardingCountry,
  validateOptionalAuthPassword,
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
import {
  answerTelegramPreCheckoutQuery,
  createTelegramStarsInvoiceLink,
  getTelegramWebhookSecret,
  isTelegramStarsConfigured,
  verifyWebhookSecretHeader,
} from './server/telegramStars.ts';

const app = express();
// CRITICAL: Nginx terminates TLS and forwards X-Forwarded-Proto: https.
app.set('trust proxy', 1);
app.use((_req, res, next) => {
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  next();
});
app.use(express.json({ limit: '64kb' }));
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
    res.status(403).json({
      ok: false,
      error: 'TELEGRAM_BOT_REQUIRED',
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

const BASE_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: true,
  sameSite: 'none' as const,
  partitioned: true,
  path: '/',
};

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

  const sessionUser = {
    ...user,
    displayName: existingAccount.displayName,
    username: existingAccount.username ?? user.username,
    photoUrl: existingAccount.photoUrl ?? user.photoUrl,
    ...(existingAccount.country ? { country: existingAccount.country } : {}),
  };
  const sessionId = crypto.randomBytes(32).toString('hex');
  saveSessionUser(sessionId, sessionUser);
  res.cookie(SESSION_COOKIE_NAME, sessionId, {
    ...BASE_COOKIE_OPTIONS,
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
  res.json({
    ok: true,
    accountExists: true,
    user: sessionUser,
    account: toPublicServerUserRecord(existingAccount),
  });
});

// OTP routes and passwordless phone sign-in removed; accounts sign in via username + password or Telegram OAuth.

app.post('/api/auth/signin-password', requireTelegramMiniApp, async (req, res) => {
  const hasOriginHeader = typeof req.headers.origin === 'string' && req.headers.origin.trim().length > 0;
  if (
    hasOriginHeader &&
    !isAllowedRequestOrigin(req.headers.origin, req.headers['x-forwarded-host'] || req.headers.host)
  ) {
    res.status(403).json({ ok: false, error: 'Forbidden origin' });
    return;
  }

  const body = (req.body ?? {}) as { username?: unknown; password?: unknown };
  const rawUsername = typeof body.username === 'string' ? body.username.trim() : '';
  const rawPassword = typeof body.password === 'string' ? body.password : '';

  if (!rawUsername || !rawPassword) {
    res.status(400).json({
      ok: false,
      code: 'CREDENTIALS_REQUIRED',
      error: 'Please enter your username and password.',
    });
    return;
  }

  const usernameValidation = validateStrictAuthUsername(rawUsername);
  if (!usernameValidation.valid) {
    res.status(400).json({
      ok: false,
      code: 'INVALID_USERNAME',
      error: usernameValidation.error,
    });
    return;
  }

  const existing = findServerUserByUsername(usernameValidation.username);
  if (!existing) {
    res.status(401).json({
      ok: false,
      code: 'INVALID_CREDENTIALS',
      error: 'Wrong password, try again!',
    });
    return;
  }

  if (!existing.passwordHash) {
    res.status(403).json({
      ok: false,
      code: 'PASSWORD_NOT_SET',
      error:
        'This account does not have a password yet. Use Forgot password? to set one.',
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

  const sessionUser = {
    uid: existing.uid,
    telegramId: existing.telegramId,
    displayName: existing.displayName,
    username: existing.username,
    photoUrl: existing.photoUrl,
    ...(existing.phoneNumber ? { phoneNumber: existing.phoneNumber } : {}),
    ...(existing.country ? { country: existing.country } : {}),
    ...(existing.language ? { language: existing.language } : {}),
  };
  const sessionId = crypto.randomBytes(32).toString('hex');
  saveSessionUser(sessionId, sessionUser);
  res.cookie(SESSION_COOKIE_NAME, sessionId, {
    ...BASE_COOKIE_OPTIONS,
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });

  const profile = getOrInitServerProfile(existing.uid, existing.displayName);
  res.json({
    ok: true,
    user: sessionUser,
    account: toPublicServerUserRecord(existing),
    profile,
  });
});

app.post('/api/auth/set-password', requireTelegramMiniApp, async (req, res) => {
  if (!isAllowedRequestOrigin(req.headers.origin, req.headers['x-forwarded-host'] || req.headers.host)) {
    res.status(403).json({ ok: false, error: 'Forbidden origin' });
    return;
  }
  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  const sessionUser = getSessionUser(sid);
  if (!sid || !sessionUser) {
    res.status(401).json({ ok: false, error: 'Not signed in.' });
    return;
  }

  const body = (req.body ?? {}) as { password?: unknown; newPassword?: unknown };
  const passwordCheck = validateStrictAuthPassword(body.password ?? body.newPassword);
  if (!passwordCheck.valid) {
    res.status(400).json({
      ok: false,
      code: 'WEAK_PASSWORD',
      error: passwordCheck.error,
    });
    return;
  }

  const existing = findServerUserByTelegramId(sessionUser.telegramId);
  if (!existing) {
    res.status(404).json({ ok: false, error: 'Account not found.' });
    return;
  }

  const passwordHash = await hashPasswordScrypt(passwordCheck.password);
  try {
    const updated = updateServerUserAccount({
      telegramId: existing.telegramId,
      displayName: existing.displayName,
      photoUrl: existing.photoUrl,
      passwordHash,
    });
    res.json({
      ok: true,
      account: toPublicServerUserRecord(updated),
    });
  } catch (err) {
    res.status(400).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to update password.',
    });
  }
});

const handleForgotPasswordReset: express.RequestHandler = async (req, res) => {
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
    newPassword?: unknown;
    password?: unknown;
  };

  const usernameCheck = validateStrictAuthUsername(body.username);
  if (!usernameCheck.valid) {
    res.status(400).json({
      ok: false,
      code: 'INVALID_USERNAME',
      error: usernameCheck.error,
    });
    return;
  }

  const cleanPhone = normalizePhoneToE164(body.phoneNumber);
  if (!cleanPhone) {
    res.status(400).json({
      ok: false,
      code: 'INVALID_FORMAT',
      error: PHONE_AUTH_ERRORS.INVALID_FORMAT,
    });
    return;
  }

  const passwordCheck = validateStrictAuthPassword(body.newPassword ?? body.password);
  if (!passwordCheck.valid) {
    res.status(400).json({
      ok: false,
      code: 'WEAK_PASSWORD',
      error: passwordCheck.error,
    });
    return;
  }

  const user = findServerUserByUsername(usernameCheck.username);
  const storedPhone = user?.phoneNumber ? sanitizeE164Phone(user.phoneNumber) : null;
  if (!user || !storedPhone || storedPhone !== cleanPhone) {
    res.status(401).json({
      ok: false,
      code: 'INVALID_RECOVERY_DETAILS',
      error: 'Username and registered phone number do not match any account.',
    });
    return;
  }

  const passwordHash = await hashPasswordScrypt(passwordCheck.password);
  const updated = updateServerUserAccount({
    telegramId: user.telegramId,
    displayName: user.displayName,
    photoUrl: user.photoUrl,
    passwordHash,
  });

  const sessionUser = {
    uid: updated.uid,
    telegramId: updated.telegramId,
    displayName: updated.displayName,
    username: updated.username,
    photoUrl: updated.photoUrl,
    ...(updated.phoneNumber ? { phoneNumber: updated.phoneNumber } : {}),
    ...(updated.country ? { country: updated.country } : {}),
    ...(updated.language ? { language: updated.language } : {}),
  };
  const sessionId = crypto.randomBytes(32).toString('hex');
  saveSessionUser(sessionId, sessionUser);
  res.cookie(SESSION_COOKIE_NAME, sessionId, {
    ...BASE_COOKIE_OPTIONS,
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });

  const profile = getOrInitServerProfile(updated.uid, updated.displayName);
  res.json({
    ok: true,
    user: sessionUser,
    account: toPublicServerUserRecord(updated),
    profile,
  });
};

app.post('/api/auth/forgot-password/reset', requireTelegramMiniApp, handleForgotPasswordReset);
app.post('/api/auth/forgot-password', requireTelegramMiniApp, handleForgotPasswordReset);

app.post('/api/auth/check-availability', requireTelegramMiniApp, (req, res) => {
  if (!isAllowedRequestOrigin(req.headers.origin, req.headers['x-forwarded-host'] || req.headers.host)) {
    res.status(403).json({ ok: false, error: 'Forbidden origin' });
    return;
  }

  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  const sessionUser = getSessionUser(sid);
  const excludeTelegramId = sessionUser?.telegramId;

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

  try {
    const account = createServerUserAccount({
      telegramId: miniAppUser.telegramId,
      displayName: cleanDisplayName,
      username: usernameCheck.username,
      phoneNumber: cleanPhone,
      passwordHash,
      photoUrl:
        body.photoUrl === null
          ? null
          : typeof body.photoUrl === 'string'
            ? body.photoUrl
            : miniAppUser.photoUrl,
      ...(body.age !== undefined ? { age: body.age as number | string } : {}),
      ...(body.gender !== undefined ? { gender: body.gender } : {}),
      ...(body.country !== undefined ? { country: body.country } : {}),
      ...(body.language !== undefined ? { language: body.language } : {}),
    });

    const sessionUser = {
      ...miniAppUser,
      displayName: account.displayName,
      username: account.username,
      photoUrl: account.photoUrl,
      ...(account.phoneNumber ? { phoneNumber: account.phoneNumber } : {}),
      ...(account.country ? { country: account.country } : {}),
      ...(account.language ? { language: account.language } : {}),
    };
    const sessionId = crypto.randomBytes(32).toString('hex');
    saveSessionUser(sessionId, sessionUser);
    res.cookie(SESSION_COOKIE_NAME, sessionId, {
      ...BASE_COOKIE_OPTIONS,
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    res.json({
      ok: true,
      user: sessionUser,
      account: toPublicServerUserRecord(account),
      redirectTo: 'profile_adjust',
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

  try {
    const account = createServerUserAccount({
      telegramId: verifiedTelegramUser.telegramId,
      displayName: cleanDisplayName,
      username: usernameCheck.username,
      passwordHash,
      photoUrl:
        body.photoUrl === null
          ? null
          : typeof body.photoUrl === 'string'
            ? body.photoUrl
            : verifiedTelegramUser.photoUrl,
      phoneNumber: candidatePhone,
      ...(body.age !== undefined ? { age: body.age as number | string } : {}),
      ...(body.gender !== undefined ? { gender: body.gender } : {}),
      ...(body.country !== undefined ? { country: body.country } : {}),
      ...(body.language !== undefined ? { language: body.language } : {}),
    });
    const sessionUser = {
      ...verifiedTelegramUser,
      displayName: account.displayName,
      username: account.username,
      photoUrl: account.photoUrl,
      ...(account.phoneNumber ? { phoneNumber: account.phoneNumber } : {}),
      ...(account.country ? { country: account.country } : {}),
      ...(account.language ? { language: account.language } : {}),
    };
    const sessionId = crypto.randomBytes(32).toString('hex');
    saveSessionUser(sessionId, sessionUser);
    res.cookie(SESSION_COOKIE_NAME, sessionId, {
      ...BASE_COOKIE_OPTIONS,
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });
    res.json({ ok: true, user: sessionUser, account: toPublicServerUserRecord(account) });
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

const handleProfileUpdate: express.RequestHandler = async (req, res) => {
  const hasOriginHeader = typeof req.headers.origin === 'string' && req.headers.origin.trim().length > 0;
  if (
    hasOriginHeader &&
    !isAllowedRequestOrigin(req.headers.origin, req.headers['x-forwarded-host'] || req.headers.host)
  ) {
    res.status(403).json({ ok: false, error: 'Forbidden origin' });
    return;
  }
  let sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  let sessionUser = getSessionUser(sid);

  // Recover gracefully if the cookie was dropped, strictly scoped to the HMAC-verified Mini App user.
  if (!sessionUser) {
    const miniAppUser = (req as TelegramMiniAppRequest).telegramMiniAppUser;
    if (miniAppUser) {
      const persistedAccount = findServerUserByTelegramId(miniAppUser.telegramId);
      if (persistedAccount) {
        sessionUser = {
          uid: persistedAccount.uid,
          telegramId: persistedAccount.telegramId,
          displayName: persistedAccount.displayName,
          username: persistedAccount.username,
          photoUrl: persistedAccount.photoUrl,
          ...(persistedAccount.phoneNumber ? { phoneNumber: persistedAccount.phoneNumber } : {}),
          ...(persistedAccount.country ? { country: persistedAccount.country } : {}),
          ...(persistedAccount.language ? { language: persistedAccount.language } : {}),
        };
        sid = crypto.randomBytes(32).toString('hex');
        saveSessionUser(sid, sessionUser);
        res.cookie(SESSION_COOKIE_NAME, sid, {
          ...BASE_COOKIE_OPTIONS,
          maxAge: 7 * 24 * 60 * 60 * 1000,
        });
      }
    }
  }

  if (!sid || !sessionUser) {
    res.status(401).json({ ok: false, error: 'Not signed in with Telegram' });
    return;
  }

  const body = (req.body ?? {}) as {
    name?: unknown;
    displayName?: unknown;
    username?: unknown;
    password?: unknown;
    photoUrl?: unknown;
    age?: unknown;
    gender?: unknown;
    country?: unknown;
    language?: unknown;
  };

  const rawDisplayName =
    typeof body.name === 'string' && body.name.trim()
      ? body.name
      : typeof body.displayName === 'string'
        ? body.displayName
        : '';

  let nextUsername: string | undefined = undefined;
  if (body.username !== undefined) {
    const usernameCheck = validateStrictAuthUsername(body.username);
    if (!usernameCheck.valid) {
      res.status(400).json({ ok: false, code: usernameCheck.code, error: usernameCheck.error });
      return;
    }
    nextUsername = usernameCheck.username;
  }

  let nextPasswordHash: string | undefined;
  if (body.password !== undefined && body.password !== null && String(body.password) !== '') {
    const passwordCheck = validateOptionalAuthPassword(body.password);
    if (!passwordCheck.valid) {
      res.status(400).json({ ok: false, code: 'WEAK_PASSWORD', error: passwordCheck.error });
      return;
    }
    if (passwordCheck.password) {
      nextPasswordHash = await hashPasswordScrypt(passwordCheck.password);
    }
  }

  try {
    const account = updateServerUserAccount({
      telegramId: sessionUser.telegramId,
      displayName: rawDisplayName,
      ...(nextUsername !== undefined ? { username: nextUsername } : {}),
      ...(nextPasswordHash ? { passwordHash: nextPasswordHash } : {}),
      photoUrl: body.photoUrl === null ? null : typeof body.photoUrl === 'string' ? body.photoUrl : null,
      ...(body.age !== undefined ? { age: body.age as number | string } : {}),
      ...(body.gender !== undefined ? { gender: body.gender } : {}),
      ...(body.country !== undefined ? { country: body.country } : {}),
      ...(body.language !== undefined ? { language: body.language } : {}),
    });

    const updatedSessionUser = {
      ...sessionUser,
      displayName: account.displayName,
      username: account.username,
      photoUrl: account.photoUrl,
      ...(account.phoneNumber ? { phoneNumber: account.phoneNumber } : {}),
      ...(account.country ? { country: account.country } : {}),
      ...(account.language ? { language: account.language } : {}),
    };
    saveSessionUser(sid, updatedSessionUser);
    res.json({ ok: true, user: updatedSessionUser, account: toPublicServerUserRecord(account) });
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

app.put('/api/auth/telegram/profile', requireTelegramMiniApp, handleProfileUpdate);
app.post('/api/profile/update', requireTelegramMiniApp, handleProfileUpdate);

app.get('/api/auth/status', requireTelegramMiniApp, (req, res) => {
  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  const user = getSessionUser(sid);
  const config = resolveTelegramConfig();
  const clientId = getPublicTelegramClientId(config);
  res.json({
    connected: Boolean(user),
    user,
    configured: Boolean(clientId),
    clientId,
    mode: config.mode,
    callbackUrl: getRedirectUri('/auth/callback'),
    origin: getExpectedOrigin(),
  });
});

app.post('/api/auth/logout', requireTelegramMiniApp, (req, res) => {
  const hasOriginHeader = typeof req.headers.origin === 'string' && req.headers.origin.trim().length > 0;
  if (
    hasOriginHeader &&
    !isAllowedRequestOrigin(req.headers.origin, req.headers['x-forwarded-host'] || req.headers.host)
  ) {
    res.status(403).json({ error: 'Forbidden origin' });
    return;
  }
  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  deleteSessionUser(sid);
  res.clearCookie(SESSION_COOKIE_NAME, BASE_COOKIE_OPTIONS);
  res.json({ ok: true });
});

app.delete('/api/auth/telegram/account', requireTelegramMiniApp, (req, res) => {
  if (!isAllowedRequestOrigin(req.headers.origin, req.headers['x-forwarded-host'] || req.headers.host)) {
    res.status(403).json({ error: 'Forbidden origin' });
    return;
  }
  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  const sessionUser = getSessionUser(sid);
  if (!sid || !sessionUser) {
    res.status(401).json({ error: 'Not signed in with Telegram' });
    return;
  }
  deleteServerAccountCompletely(sessionUser.telegramId, sessionUser.uid);
  deleteSessionUser(sid);
  res.clearCookie(SESSION_COOKIE_NAME, BASE_COOKIE_OPTIONS);
  res.json({ ok: true });
});

app.get('/api/profile', requireTelegramMiniApp, (req, res) => {
  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  let user = getSessionUser(sid);
  if (!user) {
    const miniAppUser = (req as TelegramMiniAppRequest).telegramMiniAppUser;
    if (miniAppUser) {
      const persistedAccount = findServerUserByTelegramId(miniAppUser.telegramId);
      if (persistedAccount) {
        user = {
          uid: persistedAccount.uid,
          telegramId: persistedAccount.telegramId,
          displayName: persistedAccount.displayName,
          username: persistedAccount.username,
          photoUrl: persistedAccount.photoUrl,
          ...(persistedAccount.phoneNumber ? { phoneNumber: persistedAccount.phoneNumber } : {}),
          ...(persistedAccount.country ? { country: persistedAccount.country } : {}),
          ...(persistedAccount.language ? { language: persistedAccount.language } : {}),
        };
        const newSessionId = crypto.randomBytes(32).toString('hex');
        saveSessionUser(newSessionId, user);
        res.cookie(SESSION_COOKIE_NAME, newSessionId, {
          ...BASE_COOKIE_OPTIONS,
          maxAge: 7 * 24 * 60 * 60 * 1000,
        });
      }
    }
  }
  if (!user) {
    res.status(401).json({ error: 'Not signed in with Telegram' });
    return;
  }
  try {
    const profile = getOrInitServerProfile(user.uid, user.displayName);
    res.json({ profile });
  } catch (err) {
    console.error('[profile:get] Failed to persist default profile:', err);
    res.status(500).json({ error: 'Unable to load profile from database.' });
  }
});

app.put('/api/profile', requireTelegramMiniApp, (req, res) => {
  const hasOriginHeader = typeof req.headers.origin === 'string' && req.headers.origin.trim().length > 0;
  if (
    hasOriginHeader &&
    !isAllowedRequestOrigin(req.headers.origin, req.headers['x-forwarded-host'] || req.headers.host)
  ) {
    res.status(403).json({ error: 'Forbidden origin' });
    return;
  }
  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  let user = getSessionUser(sid);
  if (!user) {
    const miniAppUser = (req as TelegramMiniAppRequest).telegramMiniAppUser;
    if (miniAppUser) {
      const persistedAccount = findServerUserByTelegramId(miniAppUser.telegramId);
      if (persistedAccount) {
        user = {
          uid: persistedAccount.uid,
          telegramId: persistedAccount.telegramId,
          displayName: persistedAccount.displayName,
          username: persistedAccount.username,
          photoUrl: persistedAccount.photoUrl,
          ...(persistedAccount.phoneNumber ? { phoneNumber: persistedAccount.phoneNumber } : {}),
          ...(persistedAccount.country ? { country: persistedAccount.country } : {}),
          ...(persistedAccount.language ? { language: persistedAccount.language } : {}),
        };
        const newSessionId = crypto.randomBytes(32).toString('hex');
        saveSessionUser(newSessionId, user);
        res.cookie(SESSION_COOKIE_NAME, newSessionId, {
          ...BASE_COOKIE_OPTIONS,
          maxAge: 7 * 24 * 60 * 60 * 1000,
        });
      }
    }
  }
  if (!user) {
    res.status(401).json({ error: 'Not signed in with Telegram' });
    return;
  }
  const body = (req.body ?? {}) as Record<string, unknown>;
  try {
    const saved = saveServerProfile(user.uid, user.displayName, body);
    res.json({ profile: saved });
  } catch (err) {
    console.error('[profile:put] Failed to persist profile update:', err);
    res.status(500).json({ error: 'Unable to save profile to database.' });
  }
});

app.post('/api/profile/reset', requireTelegramMiniApp, (req, res) => {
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
    return;
  }

  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  let user = getSessionUser(sid);

  // Recover gracefully when the in-memory session cookie was lost (e.g. server restart
  // or WebView cookie drop), strictly scoped to the HMAC-verified Telegram Mini App user.
  if (!user) {
    const miniAppUser = (req as TelegramMiniAppRequest).telegramMiniAppUser;
    if (miniAppUser) {
      const persistedAccount = findServerUserByTelegramId(miniAppUser.telegramId);
      if (persistedAccount) {
        user = {
          uid: persistedAccount.uid,
          telegramId: persistedAccount.telegramId,
          displayName: persistedAccount.displayName,
          username: persistedAccount.username,
          photoUrl: persistedAccount.photoUrl,
          ...(persistedAccount.phoneNumber ? { phoneNumber: persistedAccount.phoneNumber } : {}),
          ...(persistedAccount.country ? { country: persistedAccount.country } : {}),
        };
        const newSessionId = crypto.randomBytes(32).toString('hex');
        saveSessionUser(newSessionId, user);
        res.cookie(SESSION_COOKIE_NAME, newSessionId, {
          ...BASE_COOKIE_OPTIONS,
          maxAge: 7 * 24 * 60 * 60 * 1000,
        });
      }
    }
  }

  if (!user) {
    console.warn('[reset-progress] Rejected unauthenticated reset request (401 NOT_SIGNED_IN)');
    res.status(401).json({
      ok: false,
      code: 'NOT_SIGNED_IN',
      error: 'Not signed in with Telegram',
    });
    return;
  }

  try {
    const fresh = resetServerProfileAndScore(user.uid, user.displayName);
    res.status(200).json({ ok: true, profile: fresh });
  } catch (err) {
    console.error('[reset-progress] Failed to reset progress for user:', user.uid, err);
    res.status(500).json({
      ok: false,
      code: 'RESET_PERSIST_FAILED',
      error: 'Unable to save reset progress on the server.',
    });
  }
});

let firestoreLeaderboardCache: { entries: LeaderboardEntry[]; fetchedAtMs: number } | null = null;
const FIRESTORE_LEADERBOARD_TTL_MS = 30_000;

function readFirestoreConfig(): { projectId?: string; firestoreDatabaseId?: string } {
  try {
    const raw = fs.readFileSync(path.resolve('firebase-applet-config.json'), 'utf8');
    return JSON.parse(raw) as { projectId?: string; firestoreDatabaseId?: string };
  } catch {
    return {};
  }
}

async function fetchPublicFirestoreLeaderboard(): Promise<LeaderboardEntry[]> {
  if (
    firestoreLeaderboardCache &&
    Date.now() - firestoreLeaderboardCache.fetchedAtMs < FIRESTORE_LEADERBOARD_TTL_MS
  ) {
    return firestoreLeaderboardCache.entries;
  }

  const cfg = readFirestoreConfig();
  if (!cfg.projectId || !cfg.firestoreDatabaseId) {
    return [];
  }

  try {
    const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      cfg.projectId,
    )}/databases/${encodeURIComponent(cfg.firestoreDatabaseId)}/documents:runQuery`;
    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(1200),
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: 'leaderboard' }],
          orderBy: [{ field: { fieldPath: 'score' }, direction: 'DESCENDING' }],
          limit: 25,
        },
      }),
    });
    if (!resp.ok) {
      return firestoreLeaderboardCache?.entries ?? [];
    }

    const rows = (await resp.json()) as Array<{
      document?: {
        name?: string;
        updateTime?: string;
        fields?: Record<string, { stringValue?: string; integerValue?: string; doubleValue?: number }>;
      };
    }>;

    const validRunners = new Set<RunnerId>(['abebe', 'selam', 'dawit']);
    const weekStartMs = getUtcWeekStartMs();
    const parsed: LeaderboardEntry[] = [];
    for (const row of rows) {
      const fields = row.document?.fields;
      if (!fields) continue;
      const docId = row.document?.name?.split('/').pop() || '';
      const rawChar = fields['characterId']?.stringValue || 'abebe';
      const numField = (key: string, fallback = 0): number => {
        const f = fields[key];
        if (!f) return fallback;
        const val = f.integerValue ?? f.doubleValue ?? fallback;
        const parsedNum = Number(val);
        return Number.isFinite(parsedNum) ? Math.max(0, Math.floor(parsedNum)) : fallback;
      };
      const updatedFromField = numField('updatedAtMs', 0);
      const updatedFromDoc = row.document?.updateTime ? Date.parse(row.document.updateTime) : 0;
      const updatedAtMs =
        updatedFromField > 0
          ? updatedFromField
          : Number.isFinite(updatedFromDoc) && updatedFromDoc > 0
            ? updatedFromDoc
            : 0;
      if (!isTimestampInUtcWeek(updatedAtMs, weekStartMs)) {
        continue;
      }
      parsed.push({
        userId: fields['userId']?.stringValue || docId,
        runnerName: fields['runnerName']?.stringValue || 'Runner',
        photoUrl: sanitizeAvatarOrPresetUrl(fields['photoUrl']?.stringValue ?? null),
        country: validateOnboardingCountry(fields['country']?.stringValue ?? null),
        score: numField('score', 0),
        distance: numField('distance', 0),
        multiplier: Math.max(1, numField('multiplier', 1)),
        sini: numField('sini', 0),
        powerups: numField('powerups', 0),
        rekebots: numField('rekebots', 0),
        characterId: validRunners.has(rawChar as RunnerId) ? (rawChar as RunnerId) : 'abebe',
        updatedAtMs,
      });
    }

    firestoreLeaderboardCache = { entries: parsed, fetchedAtMs: Date.now() };
    return parsed;
  } catch {
    return firestoreLeaderboardCache?.entries ?? [];
  }
}

app.get('/api/leaderboard', requireTelegramMiniApp, async (_req, res) => {
  const nowMs = Date.now();
  const localEntries = listServerLeaderboard(LEADERBOARD_TOP_LIMIT, nowMs);
  const publicEntries = await fetchPublicFirestoreLeaderboard();
  const merged = mergeLeaderboardEntries(localEntries, publicEntries, LEADERBOARD_TOP_LIMIT, nowMs);
  res.json({
    entries: merged.map((entry) => ({
      userId: entry.userId,
      runnerName: entry.runnerName,
      photoUrl: entry.photoUrl ?? null,
      country: entry.country ?? null,
      score: entry.score,
      updatedAtMs: entry.updatedAtMs,
    })),
  });
});

app.post('/api/leaderboard', requireTelegramMiniApp, async (req, res) => {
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
    return;
  }

  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  let user = getSessionUser(sid);

  if (!user) {
    const miniAppUser = (req as TelegramMiniAppRequest).telegramMiniAppUser;
    if (miniAppUser) {
      const persistedAccount = findServerUserByTelegramId(miniAppUser.telegramId);
      if (persistedAccount) {
        user = {
          uid: persistedAccount.uid,
          telegramId: persistedAccount.telegramId,
          displayName: persistedAccount.displayName,
          username: persistedAccount.username,
          photoUrl: persistedAccount.photoUrl,
          ...(persistedAccount.phoneNumber ? { phoneNumber: persistedAccount.phoneNumber } : {}),
          ...(persistedAccount.country ? { country: persistedAccount.country } : {}),
        };
        const newSessionId = crypto.randomBytes(32).toString('hex');
        saveSessionUser(newSessionId, user);
        res.cookie(SESSION_COOKIE_NAME, newSessionId, {
          ...BASE_COOKIE_OPTIONS,
          maxAge: 7 * 24 * 60 * 60 * 1000,
        });
      }
    }
  }

  if (!user) {
    res.status(401).json({
      ok: false,
      code: 'NOT_SIGNED_IN',
      error: 'Not signed in with Telegram',
    });
    return;
  }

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
  };
  const storedUser = findServerUserByTelegramId(user.telegramId);
  try {
    const nowMs = Date.now();
    const result = submitServerLeaderboardRun(
      user.uid,
      typeof body.runnerName === 'string' && body.runnerName.trim() ? body.runnerName : user.displayName,
      {
        ...body,
        photoUrl: storedUser?.photoUrl ?? user.photoUrl ?? null,
        country: storedUser?.country ?? user.country ?? null,
      },
      nowMs,
    );
    if (result.submitted) {
      firestoreLeaderboardCache = null;
    }
    const localEntries = listServerLeaderboard(LEADERBOARD_TOP_LIMIT, nowMs);
    const publicEntries = result.submitted ? await fetchPublicFirestoreLeaderboard() : (firestoreLeaderboardCache?.entries ?? []);
    const merged = mergeLeaderboardEntries(localEntries, publicEntries, LEADERBOARD_TOP_LIMIT, nowMs);
    const entries = merged.map((entry) => ({
      userId: entry.userId,
      runnerName: entry.runnerName,
      photoUrl: entry.photoUrl ?? null,
      country: entry.country ?? null,
      score: entry.score,
      updatedAtMs: entry.updatedAtMs,
    }));
    res.status(200).json({ ok: true, ...result, entries });
  } catch (err) {
    console.error('[leaderboard:post] Failed to persist run score:', err);
    res.status(500).json({
      ok: false,
      code: 'LEADERBOARD_PERSIST_FAILED',
      error: 'Unable to save run score on the server.',
    });
  }
});

app.get('/api/shop/status', requireTelegramMiniApp, (_req, res) => {
  res.json({
    configured: isTelegramStarsConfigured(),
    webhookSecretConfigured: getTelegramWebhookSecret().length > 0,
    webhookUrl: getRedirectUri('/api/telegram/webhook'),
    packages: SHOP_PACKAGES,
  });
});

app.post('/api/shop/create-invoice', requireTelegramMiniApp, async (req, res) => {
  if (!isAllowedRequestOrigin(req.headers.origin, req.headers['x-forwarded-host'] || req.headers.host)) {
    res.status(403).json({ error: 'Forbidden origin' });
    return;
  }
  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  const user = getSessionUser(sid);
  if (!user) {
    res.status(401).json({
      authRequired: true,
      error: 'Please sign in with Telegram to purchase with Telegram Stars.',
    });
    return;
  }

  if (!isTelegramStarsConfigured()) {
    res.status(503).json({
      setupRequired: true,
      webhookUrl: getRedirectUri('/api/telegram/webhook'),
      error:
        'Telegram Stars payments require TELEGRAM_BOT_TOKEN in Settings > Secrets.',
    });
    return;
  }

  const body = (req.body ?? {}) as { packageId?: unknown };
  const packageId = typeof body.packageId === 'string' ? body.packageId.trim() : '';
  const pkg = getShopPackageById(packageId);
  if (!pkg) {
    res.status(400).json({ error: 'Invalid shop package selected.' });
    return;
  }

  const orderId = `bb_${crypto.randomBytes(12).toString('hex')}`;
  createShopOrder({
    orderId,
    uid: user.uid,
    packageId: pkg.id,
    starsAmount: pkg.starsPrice,
    grantType: pkg.kind,
    grantAmount: pkg.amount,
  });

  try {
    const invoiceUrl = await createTelegramStarsInvoiceLink({ orderId, pkg });
    setShopOrderInvoiceUrl(orderId, invoiceUrl);
    res.json({
      orderId,
      invoiceUrl,
      package: pkg,
    });
  } catch (err) {
    markShopOrderFailed(orderId);
    console.error('Telegram Stars invoice error:', err);
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Unable to create Telegram Stars invoice.',
    });
  }
});

app.get('/api/shop/orders/:orderId', requireTelegramMiniApp, (req, res) => {
  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  const user = getSessionUser(sid);
  if (!user) {
    res.status(401).json({ error: 'Not signed in with Telegram' });
    return;
  }
  const orderId = typeof req.params.orderId === 'string' ? req.params.orderId.trim() : '';
  if (!orderId || orderId.length > 80) {
    res.status(400).json({ error: 'Invalid order ID' });
    return;
  }
  const order = getShopOrder(orderId);
  if (!order || order.uid !== user.uid) {
    res.status(404).json({ error: 'Order not found' });
    return;
  }
  const profile = getOrInitServerProfile(user.uid, user.displayName);
  res.json({
    order: {
      orderId: order.orderId,
      packageId: order.packageId,
      status: order.status,
      grantType: order.grantType,
      grantAmount: order.grantAmount,
      starsAmount: order.starsAmount,
    },
    profile,
  });
});

app.post('/api/telegram/webhook', async (req, res) => {
  if (!verifyWebhookSecretHeader(req.headers['x-telegram-bot-api-secret-token'])) {
    res.status(401).json({ ok: false, error: 'Invalid webhook secret' });
    return;
  }

  const update = (req.body ?? {}) as {
    update_id?: number;
    pre_checkout_query?: {
      id?: string;
      currency?: string;
      total_amount?: number;
      invoice_payload?: string;
    };
    message?: {
      text?: string;
      date?: number;
      chat?: { id?: number | string; type?: string };
      from?: { id?: number | string; username?: string };
      successful_payment?: {
        currency?: string;
        total_amount?: number;
        invoice_payload?: string;
        telegram_payment_charge_id?: string;
      };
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
    if (update.pre_checkout_query?.id) {
      const pcq = update.pre_checkout_query;
      const preCheckoutQueryId = pcq.id;
      if (typeof preCheckoutQueryId !== 'string') {
        res.status(200).json({ ok: true });
        return;
      }
      const orderId = typeof pcq.invoice_payload === 'string' ? pcq.invoice_payload : '';
      const order = getShopOrder(orderId);
      const valid =
        Boolean(order) &&
        order!.status === 'pending' &&
        pcq.currency === 'XTR' &&
        pcq.total_amount === order!.starsAmount;

      await answerTelegramPreCheckoutQuery({
        preCheckoutQueryId,
        ok: valid,
        errorMessage: valid ? undefined : 'This Buna Bolt order is no longer valid.',
      });
      res.status(200).json({ ok: true });
      return;
    }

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

      // 1. /start command: record chatId and reply with brief welcome message + Play Buna Bolt button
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

      // 2. Telegram Stars payment fulfillment
      const payment = msg.successful_payment;
      if (payment) {
        const orderId = typeof payment.invoice_payload === 'string' ? payment.invoice_payload : '';
        const chargeId =
          typeof payment.telegram_payment_charge_id === 'string'
            ? payment.telegram_payment_charge_id
            : '';
        const result = fulfillShopOrder({
          orderId,
          telegramChargeId: chargeId,
          currency: typeof payment.currency === 'string' ? payment.currency : '',
          totalAmount: typeof payment.total_amount === 'number' ? payment.total_amount : -1,
        });
        if (!result.ok) {
          console.error('Telegram Stars fulfillment rejected:', result.reason);
        }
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
  });
}

startServer();

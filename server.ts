import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import cookieParser from 'cookie-parser';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import {
  SESSION_COOKIE_NAME,
  STATE_COOKIE_NAME,
  consumeOAuthState,
  consumePendingRegistration,
  createOAuthState,
  createPendingRegistration,
  deletePendingRegistration,
  deleteSessionUser,
  findPendingRegistrationByTelegramId,
  getActivePendingSignupCodeMeta,
  getExpectedOrigin,
  getPendingRegistrationEntry,
  getRedirectUri,
  getSessionUser,
  getSignupCodeCooldownStatus,
  isAllowedRequestOrigin,
  issuePendingSignupCode,
  markPendingRegistrationCodeVerified,
  renderOAuthCallbackHtml,
  saveSessionUser,
  updatePendingRegistrationPhone,
  updatePendingRegistrationTarget,
  verifyPendingSignupCode,
} from './server/oauthHelpers.ts';
import {
  createServerUserAccount,
  createShopOrder,
  deleteServerAccountCompletely,
  findServerUserByPhoneNumber,
  findServerUserByTelegramId,
  fulfillShopOrder,
  getBotChatStart,
  getOrInitServerProfile,
  getOtpCodeRecord,
  getPhoneToChatMapping,
  getPhoneToChatMappingByTelegramId,
  getShopOrder,
  getTelegramPhoneVerification,
  hasProcessedWebhookUpdate,
  linkPhoneToTelegramChat,
  listServerLeaderboard,
  markShopOrderFailed,
  markWebhookUpdateProcessed,
  mergeLeaderboardEntries,
  NameChangeCooldownError,
  recordBotChatStart,
  resetServerProfileAndScore,
  saveServerProfile,
  setShopOrderInvoiceUrl,
  submitServerLeaderboardRun,
  updateServerUserAccount,
  upsertTelegramPhoneVerification,
} from './server/store.ts';
import {
  getActiveOtpMeta,
  issueAndSendOtp,
  looksLikePhoneNumber,
  normalizePhoneToE164,
  OTP_RESEND_COOLDOWN_SECONDS,
  verifyStoredOtp,
  type OtpIssueReason,
} from './server/telegram/phoneVerification.ts';
import { getShopPackageById, SHOP_PACKAGES } from './src/game/shop.ts';
import type { LeaderboardEntry, RunnerId } from './src/game/types.ts';
import {
  BOT_NOT_STARTED_MESSAGE,
  BOT_SHARE_PHONE_DM_TEXT,
  CONTACT_PROMPT_MESSAGE,
  getUtcWeekStartMs,
  isTimestampInUtcWeek,
  LEADERBOARD_TOP_LIMIT,
  PHONE_CHAT_MISMATCH_MESSAGE,
  PHONE_SHARED_MISMATCH_MESSAGE,
  sanitizeAvatarOrPresetUrl,
  SIGNUP_CODE_COOLDOWN_SECONDS,
  SIGNUP_CODE_EXPIRED_MESSAGE,
  SIGNUP_CODE_MISMATCH_MESSAGE,
  TELEGRAM_BOT_VERIFY_URL,
  validateOnboardingCountry,
} from './src/services/profileHelpers.ts';
import { PHONE_AUTH_ERRORS, sanitizeE164Phone } from './src/services/phoneFormat.ts';
import {
  decodeTgAuthResultBase64,
  generateSignupVerificationCode,
  getPublicTelegramClientId,
  normalizeTelegramContactPhone,
  parseUnsafeTelegramWebAppInitData,
  resolveTelegramBotToken,
  resolveTelegramConfig,
  sendTelegramBotMessage,
  sendTelegramBotVerificationCode,
  verifyTelegramBotAuthPayload,
  verifyTelegramIdToken,
  verifyTelegramWebAppInitData,
} from './server/telegramAuth.ts';
import {
  answerTelegramPreCheckoutQuery,
  createTelegramStarsInvoiceLink,
  getTelegramWebhookSecret,
  isTelegramStarsConfigured,
  verifyWebhookSecretHeader,
} from './server/telegramStars.ts';

const TELEGRAM_TOKEN_URL = 'https://oauth.telegram.org/token';

const app = express();
// CRITICAL: Nginx terminates TLS and forwards X-Forwarded-Proto: https.
app.set('trust proxy', 1);
app.use((_req, res, next) => {
  // Allow popup communication (window.opener / postMessage) for Telegram Login SDK popups
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  next();
});
app.use(express.json({ limit: '64kb' }));
app.use(cookieParser());

const BASE_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: true,
  sameSite: 'none' as const,
  path: '/',
};

const STATE_COOKIE_BASE = {
  httpOnly: true,
  secure: true,
  sameSite: 'none' as const,
  path: '/',
};

app.get('/api/auth/url', (_req, res) => {
  const config = resolveTelegramConfig();
  const clientId = getPublicTelegramClientId(config);
  if (!clientId) {
    res.status(500).json({
      setupRequired: true,
      configured: false,
      error:
        'Telegram Sign-In requires VITE_TELEGRAM_CLIENT_ID (or TELEGRAM_CLIENT_ID / TELEGRAM_BOT_TOKEN) in environment settings.',
      callbackUrl: getRedirectUri('/auth/callback'),
      origin: getExpectedOrigin(),
    });
    return;
  }

  const { state, nonce } = createOAuthState(config.mode === 'bot' ? 'bot' : 'oidc');
  res.cookie(STATE_COOKIE_NAME, nonce, {
    ...STATE_COOKIE_BASE,
    maxAge: 10 * 60 * 1000,
  });

  // Never hand-construct https://oauth.telegram.org/auth URLs; client uses official
  // https://oauth.telegram.org/js/telegram-login.js?6 with clientId.
  res.json({
    configured: true,
    clientId,
    mode: config.mode,
    state,
    origin: getExpectedOrigin(),
  });
});

app.get(['/auth/callback', '/auth/callback/'], async (req, res) => {
  const config = resolveTelegramConfig();
  const error = typeof req.query['error'] === 'string' ? req.query['error'] : undefined;
  const code = typeof req.query['code'] === 'string' ? req.query['code'] : undefined;
  const state = typeof req.query['state'] === 'string' ? req.query['state'] : undefined;
  const stateNonce = req.cookies?.[STATE_COOKIE_NAME] as string | undefined;

  res.clearCookie(STATE_COOKIE_NAME, STATE_COOKIE_BASE);

  if (error) {
    res.status(400).type('html').send(renderOAuthCallbackHtml(false, error));
    return;
  }

  if (config.mode !== 'oidc' || !config.clientSecret) {
    res.redirect('/');
    return;
  }

  const stateCheck = consumeOAuthState(state, stateNonce, 'oidc');
  if (!code || !stateCheck.valid || !stateCheck.codeVerifier) {
    res.status(400).type('html').send(renderOAuthCallbackHtml(false, 'Invalid or expired OAuth state'));
    return;
  }

  try {
    const tokenResp = await fetch(TELEGRAM_TOKEN_URL, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        client_id: config.clientId,
        client_secret: config.clientSecret,
        redirect_uri: getRedirectUri('/auth/callback'),
        code_verifier: stateCheck.codeVerifier,
      }),
    });

    const rawText = await tokenResp.text();
    let tokenData: { id_token?: string; error?: string; error_description?: string };
    try {
      tokenData = JSON.parse(rawText) as {
        id_token?: string;
        error?: string;
        error_description?: string;
      };
    } catch {
      throw new Error('Invalid response from Telegram token endpoint');
    }

    if (!tokenResp.ok || !tokenData.id_token) {
      throw new Error(tokenData.error_description || tokenData.error || 'Telegram token exchange failed');
    }

    const user = await verifyTelegramIdToken(tokenData.id_token, config.clientId);
    const sessionId = crypto.randomBytes(32).toString('hex');
    saveSessionUser(sessionId, user);
    res.cookie(SESSION_COOKIE_NAME, sessionId, {
      ...BASE_COOKIE_OPTIONS,
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });
    res.type('html').send(renderOAuthCallbackHtml(true));
  } catch (err) {
    console.error('Telegram OAuth callback error:', err);
    res
      .status(500)
      .type('html')
      .send(
        renderOAuthCallbackHtml(
          false,
          err instanceof Error ? err.message : 'Telegram token exchange failed',
        ),
      );
  }
});

app.post('/api/auth/telegram/verify', async (req, res) => {
  if (!isAllowedRequestOrigin(req.headers.origin, req.headers['x-forwarded-host'] || req.headers.host)) {
    res.status(403).json({ error: 'Forbidden origin' });
    return;
  }

  const config = resolveTelegramConfig();
  const clientId = getPublicTelegramClientId(config);
  const botToken = resolveTelegramBotToken();

  const body = req.body as {
    initData?: unknown;
    initDataUnsafeUser?: unknown;
    id_token?: unknown;
    idToken?: unknown;
    state?: unknown;
    tgAuthResult?: unknown;
    queryAuth?: unknown;
    user?: unknown;
    id?: unknown;
    intent?: unknown;
  };
  const intent =
    body?.intent === 'signin' || body?.intent === 'signup' ? body.intent : undefined;

  try {
    const rawInitData = typeof body?.initData === 'string' ? body.initData.trim() : '';
    const hasUnsafeMiniAppUser = Boolean(
      body?.initDataUnsafeUser &&
        typeof body.initDataUnsafeUser === 'object' &&
        !Array.isArray(body.initDataUnsafeUser),
    );
    const isMiniAppPayload = Boolean(rawInitData || hasUnsafeMiniAppUser);

    const rawIdToken =
      typeof body?.id_token === 'string'
        ? body.id_token.trim()
        : typeof body?.idToken === 'string'
          ? body.idToken.trim()
          : '';

    let user;
    if (isMiniAppPayload) {
      if (botToken) {
        if (!rawInitData) {
          res.status(400).json({
            setupRequired: true,
            error:
              'Unable to verify Telegram Mini App session because signed initData is missing. Please reopen Buna Bolt from the Telegram bot.',
            origin: getExpectedOrigin(),
          });
          return;
        }
        user = verifyTelegramWebAppInitData(rawInitData, botToken);
      } else {
        // Preview/staging fallback when TELEGRAM_BOT_TOKEN / BOT_TOKEN is not set yet:
        // read user profile safely from initData or initDataUnsafe.user without blocking Sign-In / Sign-Up.
        user = parseUnsafeTelegramWebAppInitData(rawInitData, body?.initDataUnsafeUser);
      }
    } else {
      if (config.mode === 'unconfigured' || !clientId) {
        res.status(500).json({
          setupRequired: true,
          error:
            'Telegram Sign-In requires TELEGRAM_CLIENT_ID / VITE_TELEGRAM_CLIENT_ID (or TELEGRAM_BOT_TOKEN) on the backend to verify sign-in tokens.',
          origin: getExpectedOrigin(),
        });
        return;
      }

      if (rawIdToken) {
        user = await verifyTelegramIdToken(rawIdToken, clientId);
      } else {
        let payload: Record<string, unknown> | null = null;
        if (typeof body?.tgAuthResult === 'string' && body.tgAuthResult.trim().length > 0) {
          payload = decodeTgAuthResultBase64(body.tgAuthResult);
        } else if (
          body?.queryAuth &&
          typeof body.queryAuth === 'object' &&
          !Array.isArray(body.queryAuth)
        ) {
          payload = body.queryAuth as Record<string, unknown>;
        } else if (body?.user && typeof body.user === 'object' && !Array.isArray(body.user)) {
          payload = body.user as Record<string, unknown>;
        } else if (body?.id !== undefined) {
          payload = body as unknown as Record<string, unknown>;
        }

        if (!payload) {
          res.status(400).json({ error: 'Missing Telegram authentication payload' });
          return;
        }

        if (!botToken) {
          const keys = Object.keys(payload).join(', ') || 'none';
          res.status(400).json({
            setupRequired: true,
            error: `Telegram returned a user auth payload (received keys: ${keys}). Configure TELEGRAM_BOT_TOKEN in backend Secrets so the server can verify its HMAC signature.`,
            origin: getExpectedOrigin(),
          });
          return;
        }

        if (typeof body?.state === 'string' && body.state.length > 0) {
          const stateNonce = req.cookies?.[STATE_COOKIE_NAME] as string | undefined;
          res.clearCookie(STATE_COOKIE_NAME, STATE_COOKIE_BASE);
          const stateCheck = consumeOAuthState(body.state, stateNonce);
          if (!stateCheck.valid) {
            res.status(400).json({ error: 'Invalid or expired Telegram login state' });
            return;
          }
        }

        user = verifyTelegramBotAuthPayload(payload, botToken);
      }
    }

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
      // Hold verified identity briefly until user completes Sign-Up / "Create Account"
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
      // Do NOT issue a session cookie when the account already exists during Sign-Up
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
      account: existingAccount,
    });
  } catch (err) {
    res.status(401).json({
      error: err instanceof Error ? err.message : 'Telegram verification failed',
    });
  }
});

function verifyPhoneToBotChatMatch(params: {
  phoneNumber: unknown;
  telegramId: string;
}):
  | { ok: true; phoneE164: string; chatId: string; telegramId: string }
  | { ok: false; status: number; code: string; error: string; botUrl?: string } {
  const cleanPhone = sanitizeE164Phone(params.phoneNumber);
  if (!cleanPhone) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_FORMAT',
      error: PHONE_AUTH_ERRORS.INVALID_FORMAT,
    };
  }

  const mapping = getPhoneToChatMapping(cleanPhone);
  if (!mapping) {
    return {
      ok: false,
      status: 403,
      code: 'BOT_NOT_STARTED',
      error: BOT_NOT_STARTED_MESSAGE,
      botUrl: TELEGRAM_BOT_VERIFY_URL,
    };
  }

  const cleanTgId = String(params.telegramId ?? '').trim();
  if (!cleanTgId || mapping.telegramId !== cleanTgId) {
    return {
      ok: false,
      status: 403,
      code: 'PHONE_CHAT_MISMATCH',
      error: PHONE_CHAT_MISMATCH_MESSAGE,
      botUrl: TELEGRAM_BOT_VERIFY_URL,
    };
  }

  return {
    ok: true,
    phoneE164: mapping.phoneE164,
    chatId: mapping.chatId,
    telegramId: mapping.telegramId,
  };
}

async function deliverStrictSignupCode(params: {
  pendingRegistrationToken: string;
  phoneE164: string;
  telegramId: string;
  botToken: string;
  reason?: OtpIssueReason;
}): Promise<
  | {
      ok: true;
      sentAt: number;
      expiresAt: number;
      cooldownSeconds: number;
    }
  | {
      ok: false;
      status: number;
      code: string;
      error: string;
      botUrl?: string;
      rateLimited?: boolean;
      retryAfterSeconds?: number;
    }
> {
  const match = verifyPhoneToBotChatMatch({
    phoneNumber: params.phoneE164,
    telegramId: params.telegramId,
  });
  if (!match.ok) {
    return match;
  }

  const delivery = await issueAndSendOtp({
    telegramUserId: params.telegramId,
    chatId: match.chatId,
    phoneE164: params.phoneE164,
    reason: params.reason ?? 'initial_request',
    botToken: params.botToken,
  });

  if (!delivery.ok) {
    if (delivery.reason === 'BOT_NOT_STARTED') {
      return {
        ok: false,
        status: 403,
        code: 'BOT_NOT_STARTED',
        error: BOT_NOT_STARTED_MESSAGE,
        botUrl: TELEGRAM_BOT_VERIFY_URL,
      };
    }
    if (delivery.reason === 'RATE_LIMITED') {
      return {
        ok: false,
        status: 429,
        code: 'COOLDOWN_ACTIVE',
        rateLimited: true,
        retryAfterSeconds: delivery.retryAfter ?? OTP_RESEND_COOLDOWN_SECONDS,
        error:
          delivery.error ||
          `Please wait ${delivery.retryAfter ?? OTP_RESEND_COOLDOWN_SECONDS}s before requesting another code.`,
      };
    }
    return {
      ok: false,
      status: 502,
      code: delivery.reason,
      error:
        delivery.error ||
        'Unable to send verification code via Telegram right now. Please try again.',
    };
  }

  return {
    ok: true,
    sentAt: delivery.sentAt,
    expiresAt: delivery.expiresAt,
    cooldownSeconds: delivery.cooldownSec,
  };
}

app.post('/api/telegram/send-signup-code', async (req, res) => {
  if (!isAllowedRequestOrigin(req.headers.origin, req.headers['x-forwarded-host'] || req.headers.host)) {
    res.status(403).json({ error: 'Forbidden origin' });
    return;
  }

  const botToken = resolveTelegramBotToken();
  if (!botToken) {
    res.status(503).json({
      ok: false,
      code: 'BOT_NOT_CONFIGURED',
      botUrl: TELEGRAM_BOT_VERIFY_URL,
      error:
        'Telegram bot verification is unavailable because TELEGRAM_BOT_TOKEN is not configured on the server.',
    });
    return;
  }

  const body = (req.body ?? {}) as {
    pendingRegistrationToken?: unknown;
    initData?: unknown;
    phoneNumber?: unknown;
  };
  const rawInitData = typeof body.initData === 'string' ? body.initData.trim() : '';
  if (!rawInitData) {
    res.status(401).json({
      ok: false,
      code: 'INIT_DATA_REQUIRED',
      error:
        'Verified Telegram Mini App session is required. Please reopen Buna Bolt from @bunaboltgame.',
      botUrl: TELEGRAM_BOT_VERIFY_URL,
    });
    return;
  }

  let verifiedUser;
  try {
    verifiedUser = verifyTelegramWebAppInitData(rawInitData, botToken);
  } catch (err) {
    res.status(401).json({
      ok: false,
      code: 'INVALID_INIT_DATA',
      error:
        err instanceof Error
          ? err.message
          : 'Unable to verify Telegram Mini App session.',
    });
    return;
  }

  const token =
    typeof body.pendingRegistrationToken === 'string' ? body.pendingRegistrationToken.trim() : '';
  const pendingEntry = getPendingRegistrationEntry(token);
  if (!pendingEntry) {
    res.status(401).json({
      ok: false,
      code: 'REGISTRATION_EXPIRED',
      error: 'Telegram verification expired. Please restart Sign-Up.',
    });
    return;
  }

  if (pendingEntry.telegramUser.telegramId !== verifiedUser.telegramId) {
    res.status(403).json({
      ok: false,
      code: 'PHONE_CHAT_MISMATCH',
      error: PHONE_CHAT_MISMATCH_MESSAGE,
      botUrl: TELEGRAM_BOT_VERIFY_URL,
    });
    return;
  }

  const resolvedPhone = sanitizeE164Phone(pendingEntry.phoneNumber ?? body.phoneNumber);
  if (!resolvedPhone) {
    res.status(403).json({
      ok: false,
      code: 'BOT_NOT_STARTED',
      error: BOT_NOT_STARTED_MESSAGE,
      botUrl: TELEGRAM_BOT_VERIFY_URL,
    });
    return;
  }

  const existingOtp = getOtpCodeRecord(verifiedUser.telegramId);
  const nowMs = Date.now();
  if (existingOtp && nowMs - existingOtp.lastSentAt < OTP_RESEND_COOLDOWN_SECONDS * 1000) {
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((OTP_RESEND_COOLDOWN_SECONDS * 1000 - (nowMs - existingOtp.lastSentAt)) / 1000),
    );
    res.status(429).json({
      ok: false,
      rateLimited: true,
      retryAfterSeconds,
      sentAt: existingOtp.lastSentAt,
      expiresAt: existingOtp.expiresAt,
      error: `Please wait ${retryAfterSeconds}s before requesting another 6-digit code.`,
    });
    return;
  }

  const sent = await deliverStrictSignupCode({
    pendingRegistrationToken: token,
    phoneE164: resolvedPhone,
    telegramId: verifiedUser.telegramId,
    botToken,
    reason: 'resend',
  });

  if (!sent.ok) {
    res.status(sent.status).json({
      ok: false,
      code: sent.code,
      ...(sent.rateLimited ? { rateLimited: true } : {}),
      ...(sent.retryAfterSeconds ? { retryAfterSeconds: sent.retryAfterSeconds } : {}),
      error: sent.error,
      ...(sent.botUrl ? { botUrl: sent.botUrl } : {}),
    });
    return;
  }

  res.json({
    ok: true,
    delivered: true,
    fallback: false,
    sentAt: sent.sentAt,
    expiresAt: sent.expiresAt,
    cooldownSeconds: sent.cooldownSeconds,
  });
});

const handleTelegramRequestCode: express.RequestHandler = async (req, res) => {
  if (!isAllowedRequestOrigin(req.headers.origin, req.headers['x-forwarded-host'] || req.headers.host)) {
    res.status(403).json({ ok: false, error: 'Forbidden origin' });
    return;
  }

  const botToken = resolveTelegramBotToken();
  if (!botToken) {
    res.status(503).json({
      ok: false,
      code: 'BOT_NOT_CONFIGURED',
      error:
        'Telegram bot verification is unavailable right now because TELEGRAM_BOT_TOKEN is not configured.',
    });
    return;
  }

  const body = (req.body ?? {}) as {
    phoneE164?: unknown;
    phoneNumber?: unknown;
    telegramId?: unknown;
    initData?: unknown;
    mode?: unknown;
  };
  const mode: 'signin' | 'signup' = body.mode === 'signin' ? 'signin' : 'signup';

  const rawInitData = typeof body.initData === 'string' ? body.initData.trim() : '';
  if (!rawInitData) {
    res.status(401).json({
      ok: false,
      code: 'INIT_DATA_REQUIRED',
      error: 'Please open Buna Bolt inside Telegram to verify your account.',
    });
    return;
  }

  let verifiedUser;
  try {
    verifiedUser = verifyTelegramWebAppInitData(rawInitData, botToken);
  } catch (err) {
    res.status(401).json({
      ok: false,
      code: 'INVALID_INIT_DATA',
      error:
        err instanceof Error
          ? err.message
          : 'Unable to verify your Telegram Mini App session.',
    });
    return;
  }

  const suppliedTgId =
    body.telegramId !== undefined && body.telegramId !== null ? String(body.telegramId).trim() : '';
  if (suppliedTgId && suppliedTgId !== verifiedUser.telegramId) {
    res.status(403).json({
      ok: false,
      code: 'TELEGRAM_ID_MISMATCH',
      error: 'Telegram account verification mismatch. Please reopen Buna Bolt in Telegram.',
    });
    return;
  }

  const cleanPhone = normalizePhoneToE164(body.phoneE164 ?? body.phoneNumber);
  if (!cleanPhone) {
    res.status(400).json({
      ok: false,
      code: 'INVALID_FORMAT',
      error: PHONE_AUTH_ERRORS.INVALID_FORMAT,
    });
    return;
  }

  // Flow-specific account checks BEFORE prompting contact sharing or sending a 6-digit code
  if (mode === 'signin') {
    const existingByPhone = findServerUserByPhoneNumber(cleanPhone);
    if (!existingByPhone) {
      res.status(404).json({
        ok: false,
        code: 'NO_ACCOUNT',
        error: PHONE_AUTH_ERRORS.NO_ACCOUNT,
      });
      return;
    }
    if (existingByPhone.telegramId !== verifiedUser.telegramId) {
      res.status(403).json({
        ok: false,
        status: 'PHONE_MISMATCH',
        code: 'PHONE_MISMATCH',
        error: PHONE_SHARED_MISMATCH_MESSAGE,
        botUrl: TELEGRAM_BOT_VERIFY_URL,
      });
      return;
    }
  } else {
    if (findServerUserByTelegramId(verifiedUser.telegramId)) {
      res.status(409).json({
        ok: false,
        code: 'ACCOUNT_EXISTS',
        error: 'An account already exists with this Telegram account.',
      });
      return;
    }

    if (findServerUserByPhoneNumber(cleanPhone)) {
      res.status(409).json({
        ok: false,
        code: 'DUPLICATE_ACCOUNT',
        error: PHONE_AUTH_ERRORS.DUPLICATE_ACCOUNT,
      });
      return;
    }
  }

  // Persist pending flow + phone on telegram_phone_verifications and clear stale mismatch flags
  const existingVerification = getTelegramPhoneVerification(verifiedUser.telegramId);
  const knownChatId =
    existingVerification?.chatId ||
    getBotChatStart(verifiedUser.telegramId)?.chatId ||
    verifiedUser.telegramId;
  upsertTelegramPhoneVerification({
    telegramUserId: verifiedUser.telegramId,
    chatId: knownChatId,
    username: verifiedUser.username,
    pendingFlow: mode,
    pendingPhoneE164: cleanPhone,
    mismatchWarning: null,
    mismatchSharedLast4: null,
    mismatchEnteredE164: null,
  });

  // Ensure a pending verification token exists and is tied to this exact phoneE164 and flow mode
  const pending = findPendingRegistrationByTelegramId(verifiedUser.telegramId);
  let pendingToken: string;
  if (pending) {
    pendingToken = pending.token;
    if (pending.entry.phoneNumber !== cleanPhone || pending.entry.purpose !== mode) {
      updatePendingRegistrationTarget(pendingToken, {
        phoneNumber: cleanPhone,
        purpose: mode,
      });
    }
  } else {
    pendingToken = createPendingRegistration(verifiedUser, {
      phoneNumber: cleanPhone,
      purpose: mode,
    });
  }

  const phoneMapping = getPhoneToChatMapping(cleanPhone);
  const userVerification = getTelegramPhoneVerification(verifiedUser.telegramId);
  const userMapping = getPhoneToChatMappingByTelegramId(verifiedUser.telegramId);
  const verifiedSelfPhone =
    userVerification?.isVerifiedSelfShare && userVerification.phoneE164
      ? userVerification.phoneE164
      : userMapping?.phoneE164 ?? null;

  // CASE A (match): Already verified self-shared phone matches entered phoneE164
  if (verifiedSelfPhone === cleanPhone) {
    const activeOtp = getActiveOtpMeta(verifiedUser.telegramId, cleanPhone);
    if (activeOtp.active && activeOtp.sentAt !== null && activeOtp.expiresAt !== null) {
      res.json({
        ok: true,
        status: 'CODE_SENT',
        mode,
        reusedCode: true,
        delivered: true,
        fallback: false,
        pendingRegistrationToken: pendingToken,
        phoneNumber: cleanPhone,
        telegramUser: verifiedUser,
        sentAt: activeOtp.sentAt,
        expiresAt: activeOtp.expiresAt,
        cooldownSec: OTP_RESEND_COOLDOWN_SECONDS,
        cooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
      });
      return;
    }

    const sent = await deliverStrictSignupCode({
      pendingRegistrationToken: pendingToken,
      phoneE164: cleanPhone,
      telegramId: verifiedUser.telegramId,
      botToken,
      reason: 'initial_request',
    });
    if (!sent.ok) {
      res.status(sent.status).json({
        ok: false,
        ...(sent.code === 'BOT_NOT_STARTED' ? { status: 'BOT_NOT_STARTED' } : {}),
        ...(sent.code === 'PHONE_CHAT_MISMATCH' ? { status: 'PHONE_MISMATCH' } : {}),
        code: sent.code,
        ...(sent.rateLimited ? { rateLimited: true } : {}),
        ...(sent.retryAfterSeconds ? { retryAfterSeconds: sent.retryAfterSeconds } : {}),
        error: sent.error,
        ...(sent.botUrl ? { botUrl: sent.botUrl } : {}),
      });
      return;
    }

    res.json({
      ok: true,
      status: 'CODE_SENT',
      mode,
      reusedCode: false,
      delivered: true,
      fallback: false,
      pendingRegistrationToken: pendingToken,
      phoneNumber: cleanPhone,
      telegramUser: verifiedUser,
      sentAt: sent.sentAt,
      expiresAt: sent.expiresAt,
      cooldownSec: sent.cooldownSeconds,
      cooldownSeconds: sent.cooldownSeconds,
    });
    return;
  }

  // CASE A (mismatch): User already self-shared a different phone number with the bot
  if (verifiedSelfPhone && verifiedSelfPhone !== cleanPhone) {
    const expectedLast4 = verifiedSelfPhone.slice(-4);
    res.status(403).json({
      ok: false,
      status: 'PHONE_MISMATCH',
      code: 'PHONE_MISMATCH',
      expectedLast4,
      error: `${PHONE_SHARED_MISMATCH_MESSAGE} (Ending in ••${expectedLast4}).`,
      botUrl: TELEGRAM_BOT_VERIFY_URL,
    });
    return;
  }

  // CASE A (cross-account mismatch): Entered phone number is already verified by a different Telegram user
  if (phoneMapping && phoneMapping.telegramId !== verifiedUser.telegramId) {
    res.status(403).json({
      ok: false,
      status: 'PHONE_MISMATCH',
      code: 'PHONE_MISMATCH',
      error: PHONE_SHARED_MISMATCH_MESSAGE,
      botUrl: TELEGRAM_BOT_VERIFY_URL,
    });
    return;
  }

  // CASE B: Not verified yet — attempt to send the Share Phone Number keyboard DM
  const promptSent = await sendTelegramBotMessage({
    chatId: knownChatId,
    text: BOT_SHARE_PHONE_DM_TEXT,
    replyMarkup: {
      keyboard: [[{ text: 'Share Phone Number', request_contact: true }]],
      resize_keyboard: true,
      one_time_keyboard: true,
    },
    botToken,
  });
  if (!promptSent.ok && promptSent.botNotStarted) {
    res.status(403).json({
      ok: false,
      status: 'BOT_NOT_STARTED',
      code: 'BOT_NOT_STARTED',
      error: BOT_NOT_STARTED_MESSAGE,
      botUrl: TELEGRAM_BOT_VERIFY_URL,
    });
    return;
  }

  res.json({
    ok: true,
    status: 'NEEDS_CONTACT',
    botStarted: promptSent.ok,
    mode,
    message: CONTACT_PROMPT_MESSAGE,
    botUrl: TELEGRAM_BOT_VERIFY_URL,
    pendingRegistrationToken: pendingToken,
    phoneNumber: cleanPhone,
    telegramUser: verifiedUser,
  });
};

app.post('/api/telegram/request-code', handleTelegramRequestCode);
app.post('/api/telegram/request-contact-or-code', handleTelegramRequestCode);

// Authenticated polling endpoint — strictly requires signed Telegram initData (via header or body)
const handleTelegramVerificationStatus: express.RequestHandler = (req, res) => {
  if (!isAllowedRequestOrigin(req.headers.origin, req.headers['x-forwarded-host'] || req.headers.host)) {
    res.status(403).json({ ok: false, error: 'Forbidden origin' });
    return;
  }

  const botToken = resolveTelegramBotToken();
  if (!botToken) {
    res.status(503).json({
      ok: false,
      code: 'BOT_NOT_CONFIGURED',
      error: 'Telegram bot verification is unavailable right now.',
    });
    return;
  }

  const headerInitData = req.headers['x-telegram-init-data'];
  const bodyInitData = (req.body as { initData?: unknown } | undefined)?.initData;
  const rawInitData =
    typeof headerInitData === 'string' && headerInitData.trim()
      ? headerInitData.trim()
      : typeof bodyInitData === 'string'
        ? bodyInitData.trim()
        : '';

  if (!rawInitData) {
    res.status(401).json({
      ok: false,
      code: 'INIT_DATA_REQUIRED',
      error: 'Signed Telegram initData is required.',
    });
    return;
  }

  let verifiedUser;
  try {
    verifiedUser = verifyTelegramWebAppInitData(rawInitData, botToken);
  } catch {
    res.status(401).json({
      ok: false,
      code: 'INVALID_INIT_DATA',
      error: 'Unable to verify your Telegram Mini App session.',
    });
    return;
  }

  const rec = getTelegramPhoneVerification(verifiedUser.telegramId);
  const pending = findPendingRegistrationByTelegramId(verifiedUser.telegramId);
  const pendingPhone = rec?.pendingPhoneE164 || pending?.entry.phoneNumber || null;
  const mode: 'signin' | 'signup' = rec?.pendingFlow || pending?.entry.purpose || 'signup';

  if (rec?.mismatchWarning) {
    res.json({
      ok: true,
      status: 'PHONE_MISMATCH',
      mode,
      error: rec.mismatchWarning,
      expectedLast4: rec.mismatchSharedLast4 ?? undefined,
      botUrl: TELEGRAM_BOT_VERIFY_URL,
    });
    return;
  }

  if (rec?.isVerifiedSelfShare && rec.phoneE164) {
    if (pendingPhone && rec.phoneE164 !== pendingPhone) {
      const expectedLast4 = rec.phoneE164.slice(-4);
      res.json({
        ok: true,
        status: 'PHONE_MISMATCH',
        mode,
        expectedLast4,
        error: `${PHONE_SHARED_MISMATCH_MESSAGE} (Ending in ••${expectedLast4}).`,
        botUrl: TELEGRAM_BOT_VERIFY_URL,
      });
      return;
    }

    const activeOtp = getActiveOtpMeta(verifiedUser.telegramId, rec.phoneE164);
    if (activeOtp.active && activeOtp.sentAt !== null && activeOtp.expiresAt !== null) {
      res.json({
        ok: true,
        status: 'CODE_SENT',
        mode,
        delivered: true,
        fallback: false,
        pendingRegistrationToken: pending?.token ?? null,
        phoneNumber: rec.phoneE164,
        telegramUser: verifiedUser,
        sentAt: activeOtp.sentAt,
        expiresAt: activeOtp.expiresAt,
        cooldownSec: OTP_RESEND_COOLDOWN_SECONDS,
        cooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
      });
      return;
    }
  }

  res.json({
    ok: true,
    status: 'NEEDS_CONTACT',
    mode,
    isVerifiedSelfShare: Boolean(rec?.isVerifiedSelfShare),
    pendingPhoneE164: pendingPhone,
    botUrl: TELEGRAM_BOT_VERIFY_URL,
  });
};

app.get('/api/telegram/verification-status', handleTelegramVerificationStatus);
app.post('/api/telegram/verification-status', handleTelegramVerificationStatus);

app.post('/api/auth/phone/signin', (req, res) => {
  if (!isAllowedRequestOrigin(req.headers.origin, req.headers['x-forwarded-host'] || req.headers.host)) {
    res.status(403).json({ error: 'Forbidden origin' });
    return;
  }

  const body = (req.body ?? {}) as { phoneNumber?: unknown };
  const cleanPhone = sanitizeE164Phone(body.phoneNumber);
  if (!cleanPhone) {
    res.status(400).json({ ok: false, error: PHONE_AUTH_ERRORS.INVALID_FORMAT });
    return;
  }

  const existing = findServerUserByPhoneNumber(cleanPhone);
  if (!existing) {
    res.json({
      ok: true,
      found: false,
      error: PHONE_AUTH_ERRORS.NO_ACCOUNT,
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
  };
  const sessionId = crypto.randomBytes(32).toString('hex');
  saveSessionUser(sessionId, sessionUser);
  res.cookie(SESSION_COOKIE_NAME, sessionId, {
    ...BASE_COOKIE_OPTIONS,
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
  res.json({
    ok: true,
    found: true,
    user: sessionUser,
    account: existing,
  });
});

app.post('/api/auth/phone/start-signup', async (req, res) => {
  if (!isAllowedRequestOrigin(req.headers.origin, req.headers['x-forwarded-host'] || req.headers.host)) {
    res.status(403).json({ error: 'Forbidden origin' });
    return;
  }

  const body = (req.body ?? {}) as {
    phoneNumber?: unknown;
    initData?: unknown;
    initDataUnsafeUser?: unknown;
  };
  const cleanPhone = sanitizeE164Phone(body.phoneNumber);
  if (!cleanPhone) {
    res.status(400).json({ ok: false, error: PHONE_AUTH_ERRORS.INVALID_FORMAT });
    return;
  }

  const existingPhoneOwner = findServerUserByPhoneNumber(cleanPhone);
  if (existingPhoneOwner) {
    res.status(409).json({
      ok: false,
      duplicate: true,
      error: PHONE_AUTH_ERRORS.DUPLICATE_ACCOUNT,
    });
    return;
  }

  const botToken = resolveTelegramBotToken();
  if (!botToken) {
    res.status(503).json({
      ok: false,
      code: 'BOT_NOT_CONFIGURED',
      botUrl: TELEGRAM_BOT_VERIFY_URL,
      error:
        'Telegram bot verification is unavailable because TELEGRAM_BOT_TOKEN is not configured on the server.',
    });
    return;
  }

  const rawInitData = typeof body.initData === 'string' ? body.initData.trim() : '';
  if (!rawInitData) {
    res.status(401).json({
      ok: false,
      code: 'INIT_DATA_REQUIRED',
      error:
        'Verified Telegram Mini App session is required. Please reopen Buna Bolt from @bunaboltgame.',
      botUrl: TELEGRAM_BOT_VERIFY_URL,
    });
    return;
  }

  let user;
  try {
    user = verifyTelegramWebAppInitData(rawInitData, botToken);
  } catch (err) {
    res.status(401).json({
      ok: false,
      code: 'INVALID_INIT_DATA',
      error: err instanceof Error ? err.message : 'Telegram verification failed',
    });
    return;
  }

  const existingTelegramOwner = findServerUserByTelegramId(user.telegramId);
  if (existingTelegramOwner) {
    res.status(409).json({
      ok: false,
      duplicate: true,
      error:
        existingTelegramOwner.phoneNumber === cleanPhone
          ? PHONE_AUTH_ERRORS.DUPLICATE_ACCOUNT
          : 'An account already exists with this Telegram account. Please Sign-In.',
    });
    return;
  }

  const phoneMatch = verifyPhoneToBotChatMatch({
    phoneNumber: cleanPhone,
    telegramId: user.telegramId,
  });
  if (!phoneMatch.ok) {
    res.status(phoneMatch.status).json({
      ok: false,
      code: phoneMatch.code,
      error: phoneMatch.error,
      ...(phoneMatch.botUrl ? { botUrl: phoneMatch.botUrl } : {}),
    });
    return;
  }

  const pendingRegistrationToken = createPendingRegistration(user, {
    phoneNumber: phoneMatch.phoneE164,
  });

  const cooldown = getSignupCodeCooldownStatus(user.telegramId);
  if (cooldown.active) {
    res.json({
      ok: true,
      pendingRegistrationToken,
      phoneNumber: phoneMatch.phoneE164,
      telegramUser: user,
      rateLimited: true,
      retryAfterSeconds: cooldown.remainingSeconds,
      sentAt: cooldown.sentAtMs,
      expiresAt: cooldown.expiresAtMs,
      delivered: false,
      fallback: false,
    });
    return;
  }

  const sent = await deliverStrictSignupCode({
    pendingRegistrationToken,
    phoneE164: phoneMatch.phoneE164,
    telegramId: user.telegramId,
    botToken,
  });

  if (!sent.ok) {
    deletePendingRegistration(pendingRegistrationToken);
    res.status(sent.status).json({
      ok: false,
      code: sent.code,
      error: sent.error,
      ...(sent.botUrl ? { botUrl: sent.botUrl } : {}),
    });
    return;
  }

  res.json({
    ok: true,
    pendingRegistrationToken,
    phoneNumber: phoneMatch.phoneE164,
    telegramUser: user,
    delivered: true,
    fallback: false,
    sentAt: sent.sentAt,
    expiresAt: sent.expiresAt,
    cooldownSeconds: sent.cooldownSeconds,
  });
});

const handleVerifyOtpCode: express.RequestHandler = (req, res) => {
  if (!isAllowedRequestOrigin(req.headers.origin, req.headers['x-forwarded-host'] || req.headers.host)) {
    res.status(403).json({ error: 'Forbidden origin' });
    return;
  }

  const body = (req.body ?? {}) as {
    pendingRegistrationToken?: unknown;
    verificationCode?: unknown;
    code?: unknown;
    phoneE164?: unknown;
  };
  const token =
    typeof body.pendingRegistrationToken === 'string' ? body.pendingRegistrationToken.trim() : '';
  const entry = getPendingRegistrationEntry(token);
  if (!entry) {
    res.status(401).json({
      ok: false,
      error: 'Verification session expired. Please restart verification.',
    });
    return;
  }

  const submittedCode =
    typeof body.verificationCode === 'string'
      ? body.verificationCode.trim()
      : typeof body.code === 'string'
        ? body.code.trim()
        : '';
  const targetPhone = entry.phoneNumber || (typeof body.phoneE164 === 'string' ? body.phoneE164 : null);

  const codeCheck = verifyStoredOtp({
    telegramUserId: entry.telegramUser.telegramId,
    phoneE164: targetPhone,
    submittedCode,
  });
  if (!codeCheck.ok) {
    const reasonMessages = {
      missing: SIGNUP_CODE_MISMATCH_MESSAGE,
      consumed: SIGNUP_CODE_EXPIRED_MESSAGE,
      expired: SIGNUP_CODE_EXPIRED_MESSAGE,
      too_many_attempts: 'Too many incorrect attempts. Please tap Resend 6-Digit Code.',
      mismatch: SIGNUP_CODE_MISMATCH_MESSAGE,
    } as const;
    res.status(400).json({
      ok: false,
      error: reasonMessages[codeCheck.reason],
      codeReason: codeCheck.reason,
      ...(typeof codeCheck.attemptsRemaining === 'number'
        ? { attemptsRemaining: codeCheck.attemptsRemaining }
        : {}),
    });
    return;
  }

  // Clear pending flow markers once OTP succeeds
  upsertTelegramPhoneVerification({
    telegramUserId: entry.telegramUser.telegramId,
    pendingFlow: null,
    pendingPhoneE164: null,
    mismatchWarning: null,
    mismatchSharedLast4: null,
    mismatchEnteredE164: null,
  });

  if (entry.purpose === 'signin') {
    const existing = codeCheck.phoneE164
      ? findServerUserByPhoneNumber(codeCheck.phoneE164)
      : findServerUserByTelegramId(entry.telegramUser.telegramId);
    if (!existing) {
      consumePendingRegistration(token);
      res.status(404).json({
        ok: false,
        error: PHONE_AUTH_ERRORS.NO_ACCOUNT,
      });
      return;
    }
    if (existing.telegramId !== entry.telegramUser.telegramId) {
      consumePendingRegistration(token);
      res.status(403).json({
        ok: false,
        error: PHONE_SHARED_MISMATCH_MESSAGE,
      });
      return;
    }

    consumePendingRegistration(token);
    const sessionUser = {
      uid: existing.uid,
      telegramId: existing.telegramId,
      displayName: existing.displayName,
      username: existing.username,
      photoUrl: existing.photoUrl,
      ...(existing.phoneNumber ? { phoneNumber: existing.phoneNumber } : {}),
      ...(existing.country ? { country: existing.country } : {}),
    };
    const sessionId = crypto.randomBytes(32).toString('hex');
    saveSessionUser(sessionId, sessionUser);
    res.cookie(SESSION_COOKIE_NAME, sessionId, {
      ...BASE_COOKIE_OPTIONS,
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });
    res.json({
      ok: true,
      verified: true,
      mode: 'signin',
      user: sessionUser,
      account: existing,
      ...(existing.phoneNumber ? { phoneNumber: existing.phoneNumber } : {}),
    });
    return;
  }

  markPendingRegistrationCodeVerified(token);
  res.json({
    ok: true,
    verified: true,
    mode: 'signup',
    ...(entry.phoneNumber ? { phoneNumber: entry.phoneNumber } : {}),
  });
};

app.post('/api/telegram/verify-code', handleVerifyOtpCode);
app.post('/api/telegram/verify-signup-code', handleVerifyOtpCode);

app.post('/api/auth/telegram/register', (req, res) => {
  if (!isAllowedRequestOrigin(req.headers.origin, req.headers['x-forwarded-host'] || req.headers.host)) {
    res.status(403).json({ error: 'Forbidden origin' });
    return;
  }

  const body = req.body as {
    pendingRegistrationToken?: unknown;
    verificationCode?: unknown;
    phoneNumber?: unknown;
    displayName?: unknown;
    name?: unknown;
    photoUrl?: unknown;
    age?: unknown;
    gender?: unknown;
    country?: unknown;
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
    res.status(400).json({ error: 'Please enter a display name.' });
    return;
  }

  const pendingEntry = getPendingRegistrationEntry(token);
  if (!pendingEntry || pendingEntry.purpose === 'signin') {
    res.status(401).json({
      error: 'Telegram verification expired. Please try again.',
    });
    return;
  }

  if (!pendingEntry.codeVerified) {
    const submittedCode =
      typeof body?.verificationCode === 'string' ? body.verificationCode.trim() : '';
    if (submittedCode || body?.verificationCode !== undefined) {
      const codeCheck = verifyPendingSignupCode(token, submittedCode);
      if (!codeCheck.ok) {
        const reasonMessages = {
          missing: SIGNUP_CODE_MISMATCH_MESSAGE,
          expired: SIGNUP_CODE_EXPIRED_MESSAGE,
          too_many_attempts: 'Too many incorrect attempts. Please tap Resend 6-Digit Code.',
          mismatch: SIGNUP_CODE_MISMATCH_MESSAGE,
        } as const;
        res.status(400).json({
          error: reasonMessages[codeCheck.reason],
          codeReason: codeCheck.reason,
        });
        return;
      }
    } else {
      res.status(400).json({
        error: SIGNUP_CODE_MISMATCH_MESSAGE,
        codeReason: 'missing',
      });
      return;
    }
  }

  const verifiedTelegramUser = consumePendingRegistration(token);
  if (!verifiedTelegramUser) {
    res.status(401).json({
      error: 'Telegram verification expired. Please try again.',
    });
    return;
  }

  try {
    const phoneFromBody = body.phoneNumber !== undefined ? sanitizeE164Phone(body.phoneNumber) : null;
    const resolvedPhone = verifiedTelegramUser.phoneNumber ?? phoneFromBody ?? undefined;

    if (resolvedPhone) {
      const phoneOwner = findServerUserByPhoneNumber(resolvedPhone);
      if (phoneOwner) {
        res.status(409).json({
          error: PHONE_AUTH_ERRORS.DUPLICATE_ACCOUNT,
        });
        return;
      }
    }

    const existing = findServerUserByTelegramId(verifiedTelegramUser.telegramId);
    if (existing) {
      res.status(409).json({
        error: 'An account already exists with this Telegram account.',
      });
      return;
    }

    const account = createServerUserAccount({
      telegramId: verifiedTelegramUser.telegramId,
      displayName: cleanDisplayName,
      username: verifiedTelegramUser.username,
      photoUrl:
        body.photoUrl === null
          ? null
          : typeof body.photoUrl === 'string'
            ? body.photoUrl
            : verifiedTelegramUser.photoUrl,
      ...(resolvedPhone ? { phoneNumber: resolvedPhone } : {}),
      ...(body.age !== undefined ? { age: body.age as number | string } : {}),
      ...(body.gender !== undefined ? { gender: body.gender } : {}),
      ...(body.country !== undefined ? { country: body.country } : {}),
    });
    const sessionUser = {
      ...verifiedTelegramUser,
      displayName: account.displayName,
      photoUrl: account.photoUrl,
      ...(account.phoneNumber ? { phoneNumber: account.phoneNumber } : {}),
      ...(account.country ? { country: account.country } : {}),
    };
    const sessionId = crypto.randomBytes(32).toString('hex');
    saveSessionUser(sessionId, sessionUser);
    res.cookie(SESSION_COOKIE_NAME, sessionId, {
      ...BASE_COOKIE_OPTIONS,
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });
    res.json({ ok: true, user: sessionUser, account });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Unable to create Buna Bolt account.',
    });
  }
});

app.post('/api/auth/telegram/register/cancel', (req, res) => {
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

app.put('/api/auth/telegram/profile', (req, res) => {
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

  const body = (req.body ?? {}) as {
    name?: unknown;
    displayName?: unknown;
    photoUrl?: unknown;
    age?: unknown;
    gender?: unknown;
    country?: unknown;
  };

  const rawDisplayName =
    typeof body.name === 'string' && body.name.trim()
      ? body.name
      : typeof body.displayName === 'string'
        ? body.displayName
        : '';

  try {
    const account = updateServerUserAccount({
      telegramId: sessionUser.telegramId,
      displayName: rawDisplayName,
      username: sessionUser.username,
      photoUrl: body.photoUrl === null ? null : typeof body.photoUrl === 'string' ? body.photoUrl : null,
      ...(body.age !== undefined ? { age: body.age as number | string } : {}),
      ...(body.gender !== undefined ? { gender: body.gender } : {}),
      ...(body.country !== undefined ? { country: body.country } : {}),
    });

    const updatedSessionUser = {
      ...sessionUser,
      displayName: account.displayName,
      photoUrl: account.photoUrl,
      ...(account.country ? { country: account.country } : {}),
    };
    saveSessionUser(sid, updatedSessionUser);
    res.json({ ok: true, user: updatedSessionUser, account });
  } catch (err) {
    if (err instanceof NameChangeCooldownError) {
      res.status(429).json({
        error: err.message,
        code: 'NAME_CHANGE_COOLDOWN',
        nextAvailableAtIso: err.nextAvailableAtIso,
        remainingDays: err.remainingDays,
      });
      return;
    }
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Unable to update Buna Bolt profile.',
    });
  }
});

app.get('/api/auth/status', (req, res) => {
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

app.post('/api/auth/logout', (req, res) => {
  if (!isAllowedRequestOrigin(req.headers.origin, req.headers['x-forwarded-host'] || req.headers.host)) {
    res.status(403).json({ error: 'Forbidden origin' });
    return;
  }
  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  deleteSessionUser(sid);
  res.clearCookie(SESSION_COOKIE_NAME, BASE_COOKIE_OPTIONS);
  res.json({ ok: true });
});

app.delete('/api/auth/telegram/account', (req, res) => {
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

app.get('/api/profile', (req, res) => {
  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  const user = getSessionUser(sid);
  if (!user) {
    res.status(401).json({ error: 'Not signed in with Telegram' });
    return;
  }
  const profile = getOrInitServerProfile(user.uid, user.displayName);
  res.json({ profile });
});

app.put('/api/profile', (req, res) => {
  if (!isAllowedRequestOrigin(req.headers.origin, req.headers['x-forwarded-host'] || req.headers.host)) {
    res.status(403).json({ error: 'Forbidden origin' });
    return;
  }
  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  const user = getSessionUser(sid);
  if (!user) {
    res.status(401).json({ error: 'Not signed in with Telegram' });
    return;
  }
  const body = (req.body ?? {}) as Record<string, unknown>;
  const saved = saveServerProfile(user.uid, user.displayName, body);
  res.json({ profile: saved });
});

app.post('/api/profile/reset', (req, res) => {
  if (!isAllowedRequestOrigin(req.headers.origin, req.headers['x-forwarded-host'] || req.headers.host)) {
    res.status(403).json({ error: 'Forbidden origin' });
    return;
  }
  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  const user = getSessionUser(sid);
  if (!user) {
    res.status(401).json({ error: 'Not signed in with Telegram' });
    return;
  }
  const fresh = resetServerProfileAndScore(user.uid, user.displayName);
  res.json({ profile: fresh });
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

app.get('/api/leaderboard', async (_req, res) => {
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

app.post('/api/leaderboard', (req, res) => {
  if (!isAllowedRequestOrigin(req.headers.origin, req.headers['x-forwarded-host'] || req.headers.host)) {
    res.status(403).json({ error: 'Forbidden origin' });
    return;
  }
  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  const user = getSessionUser(sid);
  if (!user) {
    res.status(401).json({ error: 'Not signed in with Telegram' });
    return;
  }
  const body = (req.body ?? {}) as {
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
  const result = submitServerLeaderboardRun(
    user.uid,
    typeof body.runnerName === 'string' && body.runnerName.trim() ? body.runnerName : user.displayName,
    {
      ...body,
      photoUrl: storedUser?.photoUrl ?? user.photoUrl ?? null,
      country: storedUser?.country ?? user.country ?? null,
    },
  );
  res.json(result);
});

app.get('/api/shop/status', (_req, res) => {
  res.json({
    configured: isTelegramStarsConfigured(),
    webhookSecretConfigured: getTelegramWebhookSecret().length > 0,
    webhookUrl: getRedirectUri('/api/telegram/webhook'),
    packages: SHOP_PACKAGES,
  });
});

app.post('/api/shop/create-invoice', async (req, res) => {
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

app.get('/api/shop/orders/:orderId', (req, res) => {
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
      contact?: {
        phone_number?: string;
        user_id?: number | string;
      };
      successful_payment?: {
        currency?: string;
        total_amount?: number;
        invoice_payload?: string;
        telegram_payment_charge_id?: string;
      };
    };
  };

  // Deduplicate Telegram webhook retries so OTPs are never double-sent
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
      const fromUsername =
        typeof msg.from?.username === 'string' && msg.from.username.trim()
          ? msg.from.username.trim()
          : undefined;
      const chatId = msg.chat?.id !== undefined ? String(msg.chat.id).trim() : '';
      const msgStartedAt =
        typeof msg.date === 'number' && Number.isFinite(msg.date) && msg.date > 0
          ? new Date(msg.date * 1000).toISOString()
          : new Date().toISOString();
      const trimmedText = typeof msg.text === 'string' ? msg.text.trim() : '';
      const botToken = resolveTelegramBotToken() ?? undefined;

      // CASE A: Contact share (user tapped "Share Phone Number")
      if (msg.contact && fromId && chatId && msg.chat?.type === 'private') {
        const contactOwnerId =
          msg.contact.user_id !== undefined ? String(msg.contact.user_id).trim() : '';
        if (!contactOwnerId || contactOwnerId !== fromId) {
          await sendTelegramBotMessage({
            chatId,
            text: "⚠️ Please tap 'Share Phone Number' to share your own contact (forwarded contacts are not accepted).",
            botToken,
          });
        } else {
          const normalizedPhone = normalizePhoneToE164(msg.contact.phone_number);
          if (!normalizedPhone) {
            await sendTelegramBotMessage({
              chatId,
              text: 'We could not read a valid international phone number from that contact. Please try again.',
              botToken,
            });
          } else {
            const existingAccountOwner = findServerUserByPhoneNumber(normalizedPhone);
            if (existingAccountOwner && existingAccountOwner.telegramId !== fromId) {
              await sendTelegramBotMessage({
                chatId,
                text: 'An account already exists with this phone number.',
                replyMarkup: { remove_keyboard: true },
                botToken,
              });
            } else {
              const existingVer = getTelegramPhoneVerification(fromId);
              const pendingReg = findPendingRegistrationByTelegramId(fromId);
              const pendingPhone =
                existingVer?.pendingPhoneE164 || pendingReg?.entry.phoneNumber || null;

              const isMismatch = Boolean(pendingPhone && pendingPhone !== normalizedPhone);
              const mismatchMsg = isMismatch
                ? `The number you shared (${normalizedPhone}) does not match the number entered in Buna Bolt (${pendingPhone}). Please re-enter matching numbers in the app.`
                : null;

              upsertTelegramPhoneVerification({
                telegramUserId: fromId,
                chatId,
                username: fromUsername,
                phoneE164: normalizedPhone,
                source: 'contact_share',
                isVerifiedSelfShare: true,
                verifiedAt: msgStartedAt,
                mismatchWarning: mismatchMsg,
                mismatchSharedLast4: isMismatch ? normalizedPhone.slice(-4) : null,
                mismatchEnteredE164: isMismatch ? pendingPhone : null,
              });

              if (isMismatch && mismatchMsg) {
                await sendTelegramBotMessage({
                  chatId,
                  text: mismatchMsg,
                  replyMarkup: { remove_keyboard: true },
                  botToken,
                });
              } else {
                // Match OR no prior pending number -> immediately issue and send 6-digit OTP
                const otpRes = await issueAndSendOtp({
                  telegramUserId: fromId,
                  chatId,
                  phoneE164: normalizedPhone,
                  reason: 'auto_after_contact',
                  botToken,
                });
                if (!otpRes.ok) {
                  await sendTelegramBotMessage({
                    chatId,
                    text: 'Your phone number is verified! Please return to Buna Bolt to request your 6-digit verification code.',
                    replyMarkup: { remove_keyboard: true },
                    botToken,
                  });
                }
              }
            }
          }
        }
      }
      // CASE B: /start verify (or /start)
      else if (
        trimmedText &&
        /^\/start(?:@[a-zA-Z0-9_]+)?(?:\s|$)/i.test(trimmedText) &&
        fromId &&
        chatId &&
        msg.chat?.type === 'private'
      ) {
        recordBotChatStart({ chatId, telegramId: fromId, startedAt: msgStartedAt });
        const existingVer = upsertTelegramPhoneVerification({
          telegramUserId: fromId,
          chatId,
          username: fromUsername,
        });
        const pendingReg = findPendingRegistrationByTelegramId(fromId);
        const pendingPhone =
          existingVer?.pendingPhoneE164 || pendingReg?.entry.phoneNumber || null;

        if (
          existingVer?.isVerifiedSelfShare &&
          existingVer.phoneE164 &&
          pendingPhone &&
          existingVer.phoneE164 === pendingPhone
        ) {
          const otpRes = await issueAndSendOtp({
            telegramUserId: fromId,
            chatId,
            phoneE164: existingVer.phoneE164,
            reason: 'start_command',
            botToken,
          });
          if (otpRes.ok) {
            await sendTelegramBotMessage({
              chatId,
              text: 'Your verification code has been sent above.',
              replyMarkup: { remove_keyboard: true },
              botToken,
            });
          }
        } else {
          await sendTelegramBotMessage({
            chatId,
            text: BOT_SHARE_PHONE_DM_TEXT,
            replyMarkup: {
              keyboard: [[{ text: 'Share Phone Number', request_contact: true }]],
              resize_keyboard: true,
              one_time_keyboard: true,
            },
            botToken,
          });
        }
      }
      // CASE C: Direct phone number typed in DM (fallback safety net)
      else if (
        trimmedText &&
        looksLikePhoneNumber(trimmedText) &&
        fromId &&
        chatId &&
        msg.chat?.type === 'private'
      ) {
        const normalizedTyped = normalizePhoneToE164(trimmedText);
        if (normalizedTyped) {
          const existingVer = upsertTelegramPhoneVerification({
            telegramUserId: fromId,
            chatId,
            username: fromUsername,
            source: 'dm_text',
          });
          if (existingVer?.isVerifiedSelfShare && existingVer.phoneE164 === normalizedTyped) {
            await issueAndSendOtp({
              telegramUserId: fromId,
              chatId,
              phoneE164: normalizedTyped,
              reason: 'dm_text',
              botToken,
            });
          } else {
            await sendTelegramBotMessage({
              chatId,
              text: 'Tap below to share your phone number with Buna Bolt so we can cryptographically verify your account and send your code.',
              replyMarkup: {
                keyboard: [[{ text: 'Share Phone Number', request_contact: true }]],
                resize_keyboard: true,
                one_time_keyboard: true,
              },
              botToken,
            });
          }
        }
      }

      // 3. Telegram Stars payment fulfillment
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

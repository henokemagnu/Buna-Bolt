import crypto from 'node:crypto';
import {
  getOtpCodeRecord,
  saveOtpCodeRecord,
  type OtpCodeRecord,
} from '../store.ts';
import { isTelegramBotNotStartedError, resolveTelegramBotToken } from '../telegramAuth.ts';

export const OTP_TTL_SECONDS = 60;
export const OTP_TTL_MS = OTP_TTL_SECONDS * 1000;
export const OTP_RESEND_COOLDOWN_SECONDS = 60;
export const OTP_RESEND_COOLDOWN_MS = OTP_RESEND_COOLDOWN_SECONDS * 1000;
export const OTP_MAX_ATTEMPTS = 5;

const FALLBACK_OTP_SALT_KEY = '__bunaBoltFallbackOtpSalt';

function getOtpSecret(): string {
  const configured =
    process.env['OTP_SECRET'] ||
    process.env['TELEGRAM_WEBHOOK_SECRET'] ||
    process.env['TELEGRAM_BOT_TOKEN'] ||
    process.env['BOT_TOKEN'] ||
    '';
  if (configured.trim()) return configured.trim();
  const g = globalThis as typeof globalThis & { [FALLBACK_OTP_SALT_KEY]?: string };
  if (!g[FALLBACK_OTP_SALT_KEY]) {
    g[FALLBACK_OTP_SALT_KEY] = crypto.randomBytes(32).toString('hex');
  }
  return g[FALLBACK_OTP_SALT_KEY]!;
}

/**
 * Normalizes raw phone input into strict E.164 format (+ followed by 8–15 digits).
 * Defaults to Ethiopia (+251) and converts local 09XXXXXXXX / 07XXXXXXXX numbers.
 */
export function normalizePhoneToE164(
  rawPhone: unknown,
  defaultDialCode = '+251',
): string | null {
  if (typeof rawPhone !== 'string') return null;
  let cleaned = rawPhone.trim();
  if (!cleaned) return null;

  // Remove spaces, dashes, parentheses, and dots
  cleaned = cleaned.replace(/[\s\-().]/g, '');
  if (!cleaned) return null;

  // Convert international 00 prefix to +
  if (cleaned.startsWith('00')) {
    cleaned = `+${cleaned.slice(2)}`;
  }

  let candidate: string;
  if (cleaned.startsWith('+')) {
    const digitsOnly = cleaned.slice(1).replace(/\D/g, '');
    candidate = `+${digitsOnly}`;
  } else {
    const digitsOnly = cleaned.replace(/\D/g, '');
    if (!digitsOnly) return null;

    const dialDigits = defaultDialCode.replace(/\D/g, '') || '251';

    // Ethiopian local mobile formats: 09XXXXXXXX or 07XXXXXXXX
    if (/^0[79]\d{8}$/.test(digitsOnly)) {
      candidate = `+251${digitsOnly.slice(1)}`;
    } else if (dialDigits === '251' && /^[79]\d{8}$/.test(digitsOnly)) {
      candidate = `+251${digitsOnly}`;
    } else if (digitsOnly.startsWith(dialDigits) && digitsOnly.length >= 9 && digitsOnly.length <= 15) {
      candidate = `+${digitsOnly}`;
    } else if (digitsOnly.startsWith('0')) {
      candidate = `+${dialDigits}${digitsOnly.slice(1)}`;
    } else if (digitsOnly.length >= 8 && digitsOnly.length <= 15) {
      candidate = `+${digitsOnly}`;
    } else {
      return null;
    }
  }

  // E.164: '+' followed by 8 to 15 digits, first digit non-zero
  if (!/^\+[1-9]\d{7,14}$/.test(candidate)) {
    return null;
  }
  return candidate;
}

/**
 * Returns true if arbitrary DM text appears to be a phone number (not a command or sentence).
 */
export function looksLikePhoneNumber(text: unknown): boolean {
  if (typeof text !== 'string') return false;
  const trimmed = text.trim();
  if (!trimmed || trimmed.startsWith('/')) return false;
  if (!/^[+\d\s\-().]+$/.test(trimmed)) return false;
  return normalizePhoneToE164(trimmed) !== null;
}

export function hashOtpCode(telegramUserId: string, phoneE164: string, code: string): string {
  const payload = `${String(telegramUserId).trim()}:${phoneE164.trim()}:${code.trim()}`;
  return crypto.createHmac('sha256', getOtpSecret()).update(payload, 'utf8').digest('hex');
}

export function generateSixDigitOtpCode(): string {
  return String(crypto.randomInt(100000, 1000000));
}

export function formatOtpDmMessage(code: string): string {
  return `☕ Buna Bolt Verification Code: ${code}\n\nValid for ${OTP_TTL_SECONDS} seconds. Do not share this code with anyone.`;
}

export type OtpIssueReason =
  | 'auto_after_contact'
  | 'initial_request'
  | 'resend'
  | 'start_command'
  | 'dm_text';

export type IssueAndSendOtpResult =
  | {
      ok: true;
      sentAt: number;
      expiresAt: number;
      cooldownSec: number;
      messageId: number | null;
    }
  | {
      ok: false;
      reason: 'BOT_NOT_CONFIGURED' | 'BOT_NOT_STARTED' | 'RATE_LIMITED' | 'BOT_API_ERROR';
      retryAfter?: number;
      error?: string;
    };

export async function issueAndSendOtp(params: {
  telegramUserId: string | number;
  chatId: string | number;
  phoneE164: string;
  reason: OtpIssueReason;
  botToken?: string;
  fetchImpl?: typeof fetch;
  nowMs?: number;
}): Promise<IssueAndSendOtpResult> {
  const telegramUserId = String(params.telegramUserId ?? '').trim();
  const chatId = String(params.chatId ?? '').trim();
  const normalizedPhone = normalizePhoneToE164(params.phoneE164);
  const nowMs = params.nowMs ?? Date.now();

  if (!telegramUserId || !chatId || !normalizedPhone) {
    return { ok: false, reason: 'BOT_API_ERROR', error: 'Invalid OTP recipient details.' };
  }

  // Enforce 60-second cooldown ONLY for manual Resend requests.
  if (params.reason === 'resend') {
    const existing = getOtpCodeRecord(telegramUserId);
    if (existing && existing.lastSentAt > 0) {
      const elapsed = nowMs - existing.lastSentAt;
      if (elapsed < OTP_RESEND_COOLDOWN_MS) {
        const retryAfter = Math.max(1, Math.ceil((OTP_RESEND_COOLDOWN_MS - elapsed) / 1000));
        return {
          ok: false,
          reason: 'RATE_LIMITED',
          retryAfter,
          error: `Please wait ${retryAfter}s before requesting another code.`,
        };
      }
    }
  }

  const botToken = (params.botToken ?? resolveTelegramBotToken() ?? '').trim();
  if (!botToken) {
    return {
      ok: false,
      reason: 'BOT_NOT_CONFIGURED',
      error: 'TELEGRAM_BOT_TOKEN is not configured on the server.',
    };
  }

  const code = generateSixDigitOtpCode();
  const text = formatOtpDmMessage(code);
  const fetchFn = params.fetchImpl ?? fetch;

  let resp: Response;
  try {
    resp = await fetchFn(
      `https://api.telegram.org/bot${encodeURIComponent(botToken)}/sendMessage`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(8000),
        body: JSON.stringify({
          chat_id: chatId,
          text,
          reply_markup: { remove_keyboard: true },
        }),
      },
    );
  } catch (err) {
    return {
      ok: false,
      reason: 'BOT_API_ERROR',
      error: err instanceof Error ? err.message : 'Network error reaching Telegram Bot API.',
    };
  }

  const payload = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    description?: string;
    parameters?: { retry_after?: number };
    result?: { message_id?: number };
  };

  if (resp.status === 429) {
    const retryAfter =
      typeof payload.parameters?.retry_after === 'number' && payload.parameters.retry_after > 0
        ? Math.ceil(payload.parameters.retry_after)
        : 60;
    return {
      ok: false,
      reason: 'RATE_LIMITED',
      retryAfter,
      error: payload.description || 'Too many requests to Telegram. Please wait a moment.',
    };
  }

  if (isTelegramBotNotStartedError(resp.status, payload.description)) {
    return {
      ok: false,
      reason: 'BOT_NOT_STARTED',
      error: payload.description || 'User has not started @bunaboltgame.',
    };
  }

  if (!resp.ok || !payload.ok) {
    return {
      ok: false,
      reason: 'BOT_API_ERROR',
      error: payload.description || 'Telegram Bot API rejected sendMessage.',
    };
  }

  const expiresAt = nowMs + OTP_TTL_MS;
  const record: OtpCodeRecord = {
    telegramUserId,
    codeHash: hashOtpCode(telegramUserId, normalizedPhone, code),
    phoneE164: normalizedPhone,
    expiresAt,
    lastSentAt: nowMs,
    attempts: 0,
    consumedAt: null,
  };
  saveOtpCodeRecord(record);

  const messageId =
    typeof payload.result?.message_id === 'number' ? payload.result.message_id : null;
  if (messageId !== null) {
    console.log(`[otp] sent message_id=${messageId} reason=${params.reason}`);
  }

  return {
    ok: true,
    sentAt: nowMs,
    expiresAt,
    cooldownSec: OTP_RESEND_COOLDOWN_SECONDS,
    messageId,
  };
}

export function getActiveOtpMeta(
  telegramUserId: string | number,
  expectedPhoneE164?: string | null,
  nowMs = Date.now(),
): {
  active: boolean;
  sentAt: number | null;
  expiresAt: number | null;
  cooldownSec: number;
  phoneE164: string | null;
} {
  const cleanId = String(telegramUserId ?? '').trim();
  if (!cleanId) {
    return { active: false, sentAt: null, expiresAt: null, cooldownSec: 0, phoneE164: null };
  }
  const record = getOtpCodeRecord(cleanId);
  if (!record || record.consumedAt !== null || record.expiresAt <= nowMs) {
    return { active: false, sentAt: null, expiresAt: null, cooldownSec: 0, phoneE164: null };
  }
  if (expectedPhoneE164) {
    const cleanPhone = normalizePhoneToE164(expectedPhoneE164);
    if (!cleanPhone || record.phoneE164 !== cleanPhone) {
      return { active: false, sentAt: null, expiresAt: null, cooldownSec: 0, phoneE164: null };
    }
  }
  const cooldownSec = Math.max(0, Math.ceil((record.expiresAt - nowMs) / 1000));
  return {
    active: true,
    sentAt: record.lastSentAt,
    expiresAt: record.expiresAt,
    cooldownSec,
    phoneE164: record.phoneE164,
  };
}

export type VerifyStoredOtpResult =
  | { ok: true; phoneE164: string }
  | {
      ok: false;
      reason: 'missing' | 'expired' | 'consumed' | 'too_many_attempts' | 'mismatch';
      attemptsRemaining?: number;
    };

export function verifyStoredOtp(params: {
  telegramUserId: string | number;
  phoneE164?: string | null;
  submittedCode: string;
  nowMs?: number;
}): VerifyStoredOtpResult {
  const telegramUserId = String(params.telegramUserId ?? '').trim();
  const submittedCode = String(params.submittedCode ?? '').trim();
  const nowMs = params.nowMs ?? Date.now();

  if (!telegramUserId) return { ok: false, reason: 'missing' };

  const record = getOtpCodeRecord(telegramUserId);
  if (!record) return { ok: false, reason: 'missing' };
  if (record.consumedAt !== null) return { ok: false, reason: 'consumed' };
  if (nowMs >= record.expiresAt) return { ok: false, reason: 'expired' };
  if (record.attempts >= OTP_MAX_ATTEMPTS) return { ok: false, reason: 'too_many_attempts' };

  if (params.phoneE164) {
    const normalizedPhone = normalizePhoneToE164(params.phoneE164);
    if (!normalizedPhone || record.phoneE164 !== normalizedPhone) {
      return { ok: false, reason: 'mismatch' };
    }
  }

  if (!/^\d{6}$/.test(submittedCode)) {
    const nextAttempts = record.attempts + 1;
    saveOtpCodeRecord({ ...record, attempts: nextAttempts });
    return nextAttempts >= OTP_MAX_ATTEMPTS
      ? { ok: false, reason: 'too_many_attempts', attemptsRemaining: 0 }
      : { ok: false, reason: 'mismatch', attemptsRemaining: OTP_MAX_ATTEMPTS - nextAttempts };
  }

  const expectedBuf = Buffer.from(record.codeHash, 'utf8');
  const actualBuf = Buffer.from(
    hashOtpCode(telegramUserId, record.phoneE164, submittedCode),
    'utf8',
  );
  const valid =
    expectedBuf.length === actualBuf.length && crypto.timingSafeEqual(expectedBuf, actualBuf);

  if (!valid) {
    const nextAttempts = record.attempts + 1;
    saveOtpCodeRecord({ ...record, attempts: nextAttempts });
    return nextAttempts >= OTP_MAX_ATTEMPTS
      ? { ok: false, reason: 'too_many_attempts', attemptsRemaining: 0 }
      : { ok: false, reason: 'mismatch', attemptsRemaining: OTP_MAX_ATTEMPTS - nextAttempts };
  }

  saveOtpCodeRecord({ ...record, consumedAt: nowMs });
  return { ok: true, phoneE164: record.phoneE164 };
}

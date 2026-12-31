import {
  listInactivityReminderCandidates,
  markInactivityReminderResult,
} from './store.ts';
import {
  resolveTelegramBotToken,
  sendTelegramBotMessage,
} from './telegramAuth.ts';
import { TELEGRAM_BOT_URL } from '../src/services/profileHelpers.ts';

export const INACTIVITY_THRESHOLD_DAYS = 90;
export const INACTIVITY_THRESHOLD_MS = INACTIVITY_THRESHOLD_DAYS * 24 * 60 * 60 * 1000;
export const REMINDER_RATE_LIMIT_DELAY_MS = 50;
export const REMINDER_BATCH_LIMIT = 50;
export const REMINDER_SWEEP_INTERVAL_MS = 60 * 60 * 1000; // Hourly sweep
const MAX_INLINE_RETRY_AFTER_SEC = 10;

export interface InactivityReminderSweepSummary {
  skippedNoToken: boolean;
  scanned: number;
  sent: number;
  blocked: number;
  rateLimited: number;
  failed: number;
}

export function buildInactivityReminderMessage(displayName?: string | null): string {
  const cleaned = typeof displayName === 'string' ? displayName.trim().replace(/\s+/g, ' ').slice(0, 40) : '';
  const greeting = cleaned ? `Hi ${cleaned},` : 'Hey runner,';
  return `${greeting} it's been 3 months since your last dash on Buna Bolt! ☕ Your account and high score are still waiting—hop back in and beat your best run.`;
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function resolveLaunchButton(miniAppUrl?: string | null): {
  text: string;
  web_app?: { url: string };
  url?: string;
} {
  const trimmed = typeof miniAppUrl === 'string' ? miniAppUrl.trim() : '';
  if (trimmed && /^https:\/\//i.test(trimmed)) {
    return { text: '☕ Play Buna Bolt', web_app: { url: trimmed } };
  }
  return { text: '☕ Play Buna Bolt', url: TELEGRAM_BOT_URL };
}

export async function runInactivityReminderSweep(options?: {
  nowMs?: number;
  botToken?: string | null;
  miniAppUrl?: string | null;
  thresholdMs?: number;
  batchLimit?: number;
  rateLimitDelayMs?: number;
  fetchImpl?: typeof fetch;
  sleepImpl?: (ms: number) => Promise<void>;
}): Promise<InactivityReminderSweepSummary> {
  const botToken = (options?.botToken ?? resolveTelegramBotToken())?.trim() || null;
  if (!botToken) {
    return {
      skippedNoToken: true,
      scanned: 0,
      sent: 0,
      blocked: 0,
      rateLimited: 0,
      failed: 0,
    };
  }

  const nowMs = options?.nowMs ?? Date.now();
  const thresholdMs = options?.thresholdMs ?? INACTIVITY_THRESHOLD_MS;
  const batchLimit = Math.max(1, options?.batchLimit ?? REMINDER_BATCH_LIMIT);
  const rateLimitDelayMs = Math.max(0, options?.rateLimitDelayMs ?? REMINDER_RATE_LIMIT_DELAY_MS);
  const sleep = options?.sleepImpl ?? defaultSleep;
  const replyMarkup = {
    inline_keyboard: [[resolveLaunchButton(options?.miniAppUrl)]],
  };

  const candidates = listInactivityReminderCandidates(nowMs, thresholdMs).slice(0, batchLimit);
  const summary: InactivityReminderSweepSummary = {
    skippedNoToken: false,
    scanned: candidates.length,
    sent: 0,
    blocked: 0,
    rateLimited: 0,
    failed: 0,
  };

  for (let i = 0; i < candidates.length; i += 1) {
    const candidate = candidates[i]!;
    const text = buildInactivityReminderMessage(candidate.displayName);

    let result = await sendTelegramBotMessage({
      chatId: candidate.chatId,
      text,
      replyMarkup,
      botToken,
      fetchImpl: options?.fetchImpl,
    });

    if (!result.ok && result.httpStatus === 429) {
      const retryAfterSec = result.retryAfterSec ?? 0;
      if (retryAfterSec > 0 && retryAfterSec <= MAX_INLINE_RETRY_AFTER_SEC) {
        await sleep(retryAfterSec * 1000);
        result = await sendTelegramBotMessage({
          chatId: candidate.chatId,
          text,
          replyMarkup,
          botToken,
          fetchImpl: options?.fetchImpl,
        });
      }
      if (!result.ok && result.httpStatus === 429) {
        summary.rateLimited += 1;
        // Stop this sweep to honor Telegram rate limits; remaining users stay eligible next pass.
        break;
      }
    }

    if (result.ok) {
      markInactivityReminderResult(candidate.telegramId, { status: 'sent', nowMs });
      summary.sent += 1;
    } else if (result.botNotStarted || result.httpStatus === 403) {
      // Never delete the account if the user blocked the bot or never opened a DM chat.
      markInactivityReminderResult(candidate.telegramId, { status: 'blocked', nowMs });
      summary.blocked += 1;
    } else {
      summary.failed += 1;
    }

    if (i < candidates.length - 1 && rateLimitDelayMs > 0) {
      await sleep(rateLimitDelayMs);
    }
  }

  return summary;
}

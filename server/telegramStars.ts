import crypto from 'node:crypto';
import type { ShopPackage } from '../src/game/shop.ts';
import { isValidTelegramInvoiceUrl } from '../src/game/shop.ts';

export function getTelegramBotToken(): string {
  return (process.env['TELEGRAM_BOT_TOKEN'] || process.env['BOT_TOKEN'] || '').trim();
}

export function getTelegramWebhookSecret(): string {
  return (process.env['TELEGRAM_WEBHOOK_SECRET'] || '').trim();
}

export function isTelegramStarsConfigured(): boolean {
  return getTelegramBotToken().length > 0;
}

export function verifyWebhookSecretHeader(headerValue: unknown): boolean {
  const expected = getTelegramWebhookSecret();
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

export async function createTelegramStarsInvoiceLink(params: {
  orderId: string;
  pkg: ShopPackage;
}): Promise<string> {
  const token = getTelegramBotToken();
  if (!token) {
    throw new Error('TELEGRAM_BOT_TOKEN is not configured');
  }

  const endpoint = `https://api.telegram.org/bot${encodeURIComponent(token)}/createInvoiceLink`;
  const resp = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(8000),
    body: JSON.stringify({
      title: `Buna Bolt — ${params.pkg.title}`,
      description:
        params.pkg.kind === 'sini'
          ? `Add ${params.pkg.amount.toLocaleString()} Sini cups to your Buna Bolt profile.`
          : `Add ${params.pkg.amount} Rekebots to your Buna Bolt profile.`,
      payload: params.orderId,
      provider_token: '',
      currency: 'XTR',
      prices: [{ label: params.pkg.title, amount: params.pkg.starsPrice }],
    }),
  });

  const data = (await resp.json()) as {
    ok?: boolean;
    result?: string;
    description?: string;
  };
  if (!resp.ok || !data.ok || !data.result) {
    throw new Error(data.description || 'Telegram could not create Stars invoice');
  }
  if (!isValidTelegramInvoiceUrl(data.result)) {
    throw new Error('Telegram returned an unexpected invoice link');
  }
  return data.result;
}

export async function answerTelegramPreCheckoutQuery(params: {
  preCheckoutQueryId: string;
  ok: boolean;
  errorMessage?: string;
}): Promise<void> {
  const token = getTelegramBotToken();
  if (!token) return;

  const endpoint = `https://api.telegram.org/bot${encodeURIComponent(token)}/answerPreCheckoutQuery`;
  await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(7000),
    body: JSON.stringify({
      pre_checkout_query_id: params.preCheckoutQueryId,
      ok: params.ok,
      ...(params.ok ? {} : { error_message: params.errorMessage || 'Order validation failed.' }),
    }),
  });
}

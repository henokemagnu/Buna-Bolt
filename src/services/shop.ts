import type { PlayerProfile } from '../game/types';
import type { ShopPackage } from '../game/shop';
import { fetchWithTimeout } from './network';

export interface ShopStatusResponse {
  configured: boolean;
  webhookSecretConfigured: boolean;
  webhookUrl: string;
}

export interface CreateInvoiceResponse {
  ok: boolean;
  orderId?: string;
  invoiceUrl?: string;
  package?: ShopPackage;
  setupRequired?: boolean;
  authRequired?: boolean;
  webhookUrl?: string;
  error?: string;
}

export interface OrderStatusResponse {
  order?: {
    orderId: string;
    packageId: string;
    status: 'pending' | 'paid' | 'failed';
    grantType: 'sini' | 'rekebot';
    grantAmount: number;
    starsAmount: number;
  };
  profile?: PlayerProfile;
  error?: string;
}

let cachedShopStatus: { value: ShopStatusResponse; fetchedAt: number } | null = null;
const SHOP_STATUS_CACHE_TTL_MS = 60_000;

export async function fetchShopStatus(): Promise<ShopStatusResponse> {
  const now = Date.now();
  if (cachedShopStatus && now - cachedShopStatus.fetchedAt < SHOP_STATUS_CACHE_TTL_MS) {
    return cachedShopStatus.value;
  }

  try {
    const resp = await fetchWithTimeout('/api/shop/status', { credentials: 'include' }, 4000);
    if (!resp.ok) {
      return {
        configured: false,
        webhookSecretConfigured: false,
        webhookUrl: `${window.location.origin}/api/telegram/webhook`,
      };
    }
    const status = (await resp.json()) as ShopStatusResponse;
    cachedShopStatus = { value: status, fetchedAt: now };
    return status;
  } catch {
    return (
      cachedShopStatus?.value ?? {
        configured: false,
        webhookSecretConfigured: false,
        webhookUrl: `${window.location.origin}/api/telegram/webhook`,
      }
    );
  }
}

export async function createStarsInvoice(packageId: string): Promise<CreateInvoiceResponse> {
  let resp: Response;
  try {
    resp = await fetchWithTimeout(
      '/api/shop/create-invoice',
      {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ packageId }),
      },
      10_000,
    );
  } catch {
    return {
      ok: false,
      error: 'Connection timed out while contacting Telegram Stars. Please try again.',
    };
  }

  const data = (await resp.json().catch(() => ({}))) as CreateInvoiceResponse;
  if (resp.status === 401) {
    return {
      ok: false,
      authRequired: true,
      error: data.error || 'Please sign in with Telegram to buy with Telegram Stars.',
    };
  }
  if (!resp.ok) {
    return {
      ok: false,
      setupRequired: data.setupRequired,
      webhookUrl: data.webhookUrl,
      error: data.error || 'Unable to start Telegram Stars checkout.',
    };
  }
  return { ...data, ok: true };
}

export async function fetchShopOrderStatus(orderId: string): Promise<OrderStatusResponse> {
  try {
    const resp = await fetchWithTimeout(
      `/api/shop/orders/${encodeURIComponent(orderId)}`,
      { credentials: 'include' },
      4500,
    );
    if (!resp.ok) {
      return { error: 'Unable to check order status.' };
    }
    return (await resp.json()) as OrderStatusResponse;
  } catch {
    return { error: 'Unable to check order status right now.' };
  }
}

interface TelegramMiniAppWebApp {
  openInvoice?: (url: string, callback?: (status: 'paid' | 'cancelled' | 'failed' | 'pending') => void) => void;
}

export function tryOpenTelegramNativeInvoice(
  invoiceUrl: string,
  onStatus: (status: 'paid' | 'cancelled' | 'failed' | 'pending') => void,
): boolean {
  const tg = (window as unknown as { Telegram?: { WebApp?: TelegramMiniAppWebApp } }).Telegram;
  if (typeof tg?.WebApp?.openInvoice === 'function') {
    tg.WebApp.openInvoice(invoiceUrl, onStatus);
    return true;
  }
  return false;
}

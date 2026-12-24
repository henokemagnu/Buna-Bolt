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

export type TelegramInvoiceStatus = 'paid' | 'cancelled' | 'failed' | 'pending';

interface TelegramInvoiceClosedEvent {
  url?: string;
  status?: TelegramInvoiceStatus;
}

interface TelegramMiniAppWebApp {
  openInvoice?: (url: string, callback?: (status: TelegramInvoiceStatus) => void) => void;
  onEvent?: (
    eventType: 'invoiceClosed',
    callback: (event: TelegramInvoiceClosedEvent) => void,
  ) => void;
  offEvent?: (
    eventType: 'invoiceClosed',
    callback: (event: TelegramInvoiceClosedEvent) => void,
  ) => void;
}

export function tryOpenTelegramNativeInvoice(
  invoiceUrl: string,
  onStatus: (status: TelegramInvoiceStatus) => void,
  options?: {
    win?: { Telegram?: { WebApp?: TelegramMiniAppWebApp } };
    onCleanup?: (cleanup: () => void) => void;
  },
): boolean {
  const hostWindow =
    options?.win ??
    (typeof window !== 'undefined'
      ? (window as unknown as { Telegram?: { WebApp?: TelegramMiniAppWebApp } })
      : undefined);
  const webApp = hostWindow?.Telegram?.WebApp;
  if (typeof webApp?.openInvoice !== 'function') {
    return false;
  }

  let settled = false;

  const cleanup = () => {
    if (typeof webApp.offEvent === 'function') {
      try {
        webApp.offEvent('invoiceClosed', handleInvoiceClosed);
      } catch {
        // Ignore cleanup errors from older WebApp clients
      }
    }
  };

  const emitStatus = (rawStatus: unknown) => {
    if (settled) return;
    if (
      rawStatus !== 'paid' &&
      rawStatus !== 'cancelled' &&
      rawStatus !== 'failed' &&
      rawStatus !== 'pending'
    ) {
      return;
    }
    if (rawStatus !== 'pending') {
      settled = true;
      cleanup();
    }
    onStatus(rawStatus);
  };

  function handleInvoiceClosed(event?: TelegramInvoiceClosedEvent) {
    if (!event) return;
    if (event.url && event.url !== invoiceUrl) return;
    emitStatus(event.status);
  }

  options?.onCleanup?.(cleanup);

  if (typeof webApp.onEvent === 'function') {
    try {
      webApp.onEvent('invoiceClosed', handleInvoiceClosed);
    } catch {
      // Fallback safely to openInvoice callback alone
    }
  }

  try {
    webApp.openInvoice(invoiceUrl, (status) => {
      emitStatus(status);
    });
  } catch (err) {
    cleanup();
    throw err;
  }
  return true;
}

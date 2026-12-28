export interface TimeoutRequestInit extends RequestInit {
  timeoutMs?: number;
}

export const TELEGRAM_BOT_REQUIRED_EVENT = 'buna:telegram-bot-required';

function isInternalApiRequest(input: RequestInfo | URL): boolean {
  if (typeof input === 'string') {
    return input.startsWith('/api/');
  }
  if (input instanceof URL) {
    if (typeof window !== 'undefined' && input.origin !== window.location.origin) {
      return false;
    }
    return input.pathname.startsWith('/api/');
  }
  return false;
}

let activeAuthTokenMemory: string | null = null;

export function setActiveAuthToken(token: string | null | undefined): void {
  const clean = typeof token === 'string' ? token.trim() : '';
  activeAuthTokenMemory = clean.length >= 16 && clean.length <= 2048 ? clean : null;
}

export function getActiveAuthToken(): string | null {
  return activeAuthTokenMemory;
}

export function clearActiveAuthToken(): void {
  activeAuthTokenMemory = null;
}

function readWindowTelegramInitData(): string {
  if (typeof window === 'undefined') return '';
  const win = window as unknown as {
    Telegram?: { WebApp?: { initData?: unknown } };
  };
  const raw = win.Telegram?.WebApp?.initData;
  return typeof raw === 'string' ? raw.trim() : '';
}

function buildApiInit(input: RequestInfo | URL, fetchInit: RequestInit): RequestInit {
  if (!isInternalApiRequest(input)) {
    return fetchInit;
  }
  const initData = readWindowTelegramInitData();
  const method = (fetchInit.method || 'GET').toUpperCase();
  const headers = new Headers(fetchInit.headers);
  if (initData && !headers.has('X-Telegram-Init-Data')) {
    headers.set('X-Telegram-Init-Data', initData);
  }
  if (activeAuthTokenMemory && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${activeAuthTokenMemory}`);
  }
  let signedOutFlag = false;
  try {
    signedOutFlag =
      typeof sessionStorage !== 'undefined' &&
      sessionStorage.getItem('buna_bolt_tg_signed_out') === '1';
  } catch {
    signedOutFlag = false;
  }
  if (signedOutFlag && !headers.has('X-Buna-Signed-Out')) {
    headers.set('X-Buna-Signed-Out', '1');
  }
  if (
    (method === 'POST' || method === 'PUT' || method === 'PATCH' || method === 'DELETE') &&
    !headers.has('X-Requested-With')
  ) {
    headers.set('X-Requested-With', 'BunaBolt');
  }
  return {
    ...fetchInit,
    credentials: fetchInit.credentials ?? 'include',
    headers,
  };
}

async function inspectGateRejection(
  input: RequestInfo | URL,
  response: Response,
): Promise<Response> {
  if (
    response.status === 403 &&
    isInternalApiRequest(input) &&
    typeof window !== 'undefined' &&
    typeof response.clone === 'function'
  ) {
    try {
      const payload = (await response.clone().json()) as { error?: unknown } | null;
      if (payload?.error === 'TELEGRAM_BOT_REQUIRED') {
        window.dispatchEvent(new CustomEvent(TELEGRAM_BOT_REQUIRED_EVENT));
      }
    } catch {
      // Ignore non-JSON 403 responses
    }
  }
  return response;
}

export async function fetchWithTimeout(
  input: RequestInfo | URL,
  init: TimeoutRequestInit = {},
  defaultTimeoutMs = 4500,
): Promise<Response> {
  const { timeoutMs = defaultTimeoutMs, signal: externalSignal, ...rawFetchInit } = init;
  const fetchInit = buildApiInit(input, rawFetchInit);

  if (typeof AbortController !== 'function' || timeoutMs <= 0) {
    const resp = await fetch(input, { ...fetchInit, signal: externalSignal });
    return await inspectGateRejection(input, resp);
  }

  const controller = new AbortController();
  let timedOut = false;

  const onExternalAbort = () => {
    controller.abort(externalSignal?.reason);
  };

  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort(externalSignal.reason);
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  const timer = globalThis.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    const resp = await fetch(input, {
      ...fetchInit,
      signal: controller.signal,
    });
    return await inspectGateRejection(input, resp);
  } catch (err) {
    if (timedOut) {
      throw new Error(`Request timed out after ${timeoutMs}ms`);
    }
    throw err;
  } finally {
    globalThis.clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}

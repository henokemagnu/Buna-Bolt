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
  if (!initData) {
    return fetchInit;
  }
  const headers = new Headers(fetchInit.headers);
  if (!headers.has('X-Telegram-Init-Data')) {
    headers.set('X-Telegram-Init-Data', initData);
  }
  return {
    ...fetchInit,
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

export interface CopyResult {
  ok: boolean;
  method: 'clipboard-api' | 'exec-command' | 'none';
}

/**
 * WebView-safe clipboard helper for Telegram Mini Apps (iOS/Android/Desktop).
 * Attempts navigator.clipboard.writeText first, falling back to an offscreen textarea.
 */
export async function copyTextSafely(text: string): Promise<CopyResult> {
  const clean = typeof text === 'string' ? text : String(text ?? '');
  if (!clean) {
    return { ok: false, method: 'none' };
  }

  try {
    if (
      typeof navigator !== 'undefined' &&
      navigator.clipboard &&
      typeof navigator.clipboard.writeText === 'function'
    ) {
      await navigator.clipboard.writeText(clean);
      return { ok: true, method: 'clipboard-api' };
    }
  } catch {
    // Fall through to legacy textarea selection copy inside restricted WebViews
  }

  try {
    if (typeof document !== 'undefined' && document.body && typeof document.createElement === 'function') {
      const textarea = document.createElement('textarea');
      textarea.value = clean;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.top = '-9999px';
      textarea.style.left = '-9999px';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.focus?.();
      textarea.select?.();
      textarea.setSelectionRange?.(0, clean.length);
      const copied = typeof document.execCommand === 'function' ? document.execCommand('copy') : false;
      document.body.removeChild(textarea);
      if (copied) {
        return { ok: true, method: 'exec-command' };
      }
    }
  } catch {
    // Ignore clipboard fallback failures
  }

  return { ok: false, method: 'none' };
}

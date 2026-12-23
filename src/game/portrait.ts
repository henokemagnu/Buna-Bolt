export const PORTRAIT_MAX_ASPECT = 9 / 16;
export const MIN_PORTRAIT_LAYOUT_WIDTH = 360;
export const MIN_PORTRAIT_LAYOUT_HEIGHT = 640;

export interface PortraitFrame {
  displayW: number;
  displayH: number;
  layoutW: number;
  layoutH: number;
  scale: number;
  isLetterboxed: boolean;
}

/**
 * Keeps the application strictly in upright portrait proportions (aspect <= 9/16)
 * across mobile, tablet, and desktop viewports—even if a device rotates to landscape.
 */
export function computePortraitFrame(viewportW: number, viewportH: number): PortraitFrame {
  const safeVw = Math.max(1, viewportW);
  const safeVh = Math.max(1, viewportH);

  const displayH = safeVh;
  const displayW = Math.min(safeVw, safeVh * PORTRAIT_MAX_ASPECT);

  const scale = Math.min(
    1,
    displayW / MIN_PORTRAIT_LAYOUT_WIDTH,
    displayH / MIN_PORTRAIT_LAYOUT_HEIGHT,
  );

  const layoutW = Math.max(MIN_PORTRAIT_LAYOUT_WIDTH, Math.round(displayW / scale));
  const layoutH = Math.max(MIN_PORTRAIT_LAYOUT_HEIGHT, Math.round(displayH / scale));

  return {
    displayW,
    displayH,
    layoutW,
    layoutH,
    scale,
    isLetterboxed: displayW < safeVw - 1,
  };
}

export async function lockPortraitOrientation(): Promise<void> {
  try {
    const orientation = window.screen?.orientation as
      | (ScreenOrientation & { lock?: (mode: string) => Promise<void> })
      | undefined;
    if (orientation?.lock) {
      await orientation.lock('portrait-primary');
    }
  } catch {
    // Desktop, iframe, and iOS browsers ignore lock(); the portrait frame shell enforces layout.
  }
}

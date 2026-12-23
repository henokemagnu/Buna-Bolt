export const MIN_LOADING_DURATION_MS = 0;
export const MAX_LOADING_DURATION_MS = 30_000;

export interface GameplayHint {
  id: string;
  title: string;
  body: string;
}

export const GAMEPLAY_HINTS: GameplayHint[] = [
  {
    id: 'lanes',
    title: 'Switch Lanes',
    body: 'Swipe Left / Right (or press A / D / Arrow Keys) to dodge market carts, Bajajs, and burlap stacks.',
  },
  {
    id: 'jump_slide',
    title: 'Jump & Slide',
    body: 'Swipe Up (or W / Space / ↑) to jump over carts, and Swipe Down (or S / ↓) to slide under woven arches.',
  },
  {
    id: 'auntie',
    title: 'Outrun Auntie',
    body: 'Keep a clean streak to leave Auntie behind! Hitting an obstacle without a shield brings her surging back with her ማማሰያ.',
  },
  {
    id: 'pickups',
    title: 'Collect ሲኒ & Power-Ups',
    body: 'Grab golden ሲኒ cups to unlock runners in "Me", plus Jebena Nitro, Gasha Shield, and Magnet Tena Adam boosts.',
  },
  {
    id: 'missions',
    title: 'Missions & Lobby Secrets',
    body: 'Complete Missions to increase your permanent Score Multiplier—and tap your runner in the lobby for blushing emotes!',
  },
];

export interface ConnectionSpeedMetrics {
  online?: boolean;
  effectiveType?: string;
  downlinkMbps?: number;
  rttMs?: number;
  measuredMbps?: number;
  probeLatencyMs?: number;
}

function clampDuration(ms: number): number {
  return Math.round(Math.max(MIN_LOADING_DURATION_MS, Math.min(MAX_LOADING_DURATION_MS, ms)));
}

/**
 * Computes loading screen duration with no artificial long floor so fast devices
 * finish almost immediately while slower connections scale naturally up to 30s.
 */
export function computeLoadingDurationMs(metrics: ConnectionSpeedMetrics): number {
  if (metrics.online === false) {
    return MAX_LOADING_DURATION_MS;
  }

  // Normalized slowness score in [0, 1] where 0 = fastest (~0.45s) and 1 = slowest (30s)
  let slowness = 0.04;
  let signals = 0;
  let totalSlowness = 0;

  const eff = metrics.effectiveType?.toLowerCase();
  if (eff === 'slow-2g') {
    totalSlowness += 1.0;
    signals += 1;
  } else if (eff === '2g') {
    totalSlowness += 0.85;
    signals += 1;
  } else if (eff === '3g') {
    totalSlowness += 0.45;
    signals += 1;
  } else if (eff === '4g') {
    totalSlowness += 0.03;
    signals += 1;
  }

  const effectiveMbps =
    typeof metrics.measuredMbps === 'number' && Number.isFinite(metrics.measuredMbps) && metrics.measuredMbps > 0
      ? metrics.measuredMbps
      : typeof metrics.downlinkMbps === 'number' && Number.isFinite(metrics.downlinkMbps) && metrics.downlinkMbps > 0
        ? metrics.downlinkMbps
        : null;

  if (effectiveMbps !== null) {
    // 12+ Mbps => 0 (instant/fast), ~2 Mbps => 0.40, <= 0.35 Mbps => 1.0 (slow)
    const bandwidthSlow = Math.max(0, Math.min(1, 1 - Math.log10(effectiveMbps / 0.35) / Math.log10(12 / 0.35)));
    totalSlowness += bandwidthSlow;
    signals += 1;
  }

  const effectiveRtt =
    typeof metrics.probeLatencyMs === 'number' && Number.isFinite(metrics.probeLatencyMs) && metrics.probeLatencyMs >= 0
      ? metrics.probeLatencyMs
      : typeof metrics.rttMs === 'number' && Number.isFinite(metrics.rttMs) && metrics.rttMs >= 0
        ? metrics.rttMs
        : null;

  if (effectiveRtt !== null) {
    // <= 80ms => 0 (fast), 350ms => ~0.33, >= 900ms => 1.0 (slow)
    const rttSlow = Math.max(0, Math.min(1, (effectiveRtt - 80) / 820));
    totalSlowness += rttSlow;
    signals += 1;
  }

  if (signals > 0) {
    slowness = Math.max(0, Math.min(1, totalSlowness / signals));
  }

  // Quadratic curve keeps fast/good connections blazingly quick while scaling slow links accurately
  const scaledSlowness = Math.pow(slowness, 1.45);
  return clampDuration(450 + scaledSlowness * (MAX_LOADING_DURATION_MS - 450));
}

interface NavigatorConnectionLike {
  effectiveType?: string;
  downlink?: number;
  rtt?: number;
}

export async function measureConnectionLoadingDurationMs(): Promise<{
  durationMs: number;
  label: string;
}> {
  const nav = typeof navigator !== 'undefined' ? navigator : undefined;
  const conn = (nav as (Navigator & { connection?: NavigatorConnectionLike }) | undefined)?.connection;
  const online = nav ? nav.onLine : true;

  let probeLatencyMs: number | undefined;
  let measuredMbps: number | undefined;

  if (online && typeof fetch === 'function') {
    const started = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    const timeoutId = controller
      ? globalThis.setTimeout(() => controller.abort(), 1800)
      : null;
    try {
      const resp = await fetch(`/assets/loading-screen.png?ping=${Date.now()}`, {
        cache: 'no-store',
        signal: controller?.signal,
      });
      const buf = await resp.arrayBuffer();
      const elapsedMs = Math.max(
        1,
        (typeof performance !== 'undefined' ? performance.now() : Date.now()) - started,
      );
      probeLatencyMs = elapsedMs;
      if (buf.byteLength > 0) {
        measuredMbps = (buf.byteLength * 8) / (elapsedMs / 1000) / 1_000_000;
      }
    } catch {
      probeLatencyMs = 950;
    } finally {
      if (timeoutId !== null) {
        globalThis.clearTimeout(timeoutId);
      }
    }
  }

  const durationMs = computeLoadingDurationMs({
    online,
    effectiveType: conn?.effectiveType,
    downlinkMbps: conn?.downlink,
    rttMs: conn?.rtt,
    measuredMbps,
    probeLatencyMs,
  });

  const label = !online
    ? 'Preparing Addis offline track...'
    : durationMs <= 2_500
      ? 'Warming up Addis Ababa streets...'
      : durationMs <= 12_000
        ? 'Roasting fresh Yirgacheffe beans...'
        : 'Loading Ethiopian street scenery...';

  return { durationMs, label };
}

export const LOADING_BEAN_COUNT = 16;
export const SINI_EVAPORATION_MS = 100;

export interface LoadingBeanSlot {
  index: number;
  leftPct: number;
  thresholdPct: number;
  visible: boolean;
  roastRatio: number;
  scale: number;
  rotationDeg: number;
  fillColor: string;
  creaseColor: string;
  rimColor: string;
}

export interface SiniHeadPose {
  headPct: number;
  tiltDeg: number;
  dropOffsetPx: number;
}

interface RoastStop {
  t: number;
  fill: [number, number, number];
  crease: [number, number, number];
  rim: [number, number, number];
}

const ROAST_STOPS: readonly RoastStop[] = [
  // 0.00: Fresh unroasted green bean
  { t: 0, fill: [130, 169, 102], crease: [74, 107, 56], rim: [173, 206, 146] },
  // 0.34: Drying yellow-tan
  { t: 0.34, fill: [208, 161, 84], crease: [136, 92, 34], rim: [232, 194, 125] },
  // 0.67: Medium cinnamon-chestnut roast
  { t: 0.67, fill: [139, 71, 34], crease: [75, 34, 12], rim: [184, 108, 62] },
  // 1.00: Deep espresso dark roast
  { t: 1, fill: [45, 22, 12], crease: [17, 7, 3], rim: [115, 65, 38] },
];

function lerpRgb(
  a: [number, number, number],
  b: [number, number, number],
  t: number,
): string {
  const clamped = Math.max(0, Math.min(1, t));
  const r = Math.round(a[0] + (b[0] - a[0]) * clamped);
  const g = Math.round(a[1] + (b[1] - a[1]) * clamped);
  const bl = Math.round(a[2] + (b[2] - a[2]) * clamped);
  return `rgb(${r}, ${g}, ${bl})`;
}

export function getRoastPaletteForRatio(roastRatio: number): {
  fillColor: string;
  creaseColor: string;
  rimColor: string;
} {
  const clamped = Math.max(0, Math.min(1, roastRatio));
  let prev = ROAST_STOPS[0];
  let next = ROAST_STOPS[ROAST_STOPS.length - 1];
  for (let i = 0; i < ROAST_STOPS.length - 1; i++) {
    if (clamped >= ROAST_STOPS[i].t && clamped <= ROAST_STOPS[i + 1].t) {
      prev = ROAST_STOPS[i];
      next = ROAST_STOPS[i + 1];
      break;
    }
  }
  const span = Math.max(0.0001, next.t - prev.t);
  const localT = (clamped - prev.t) / span;
  return {
    fillColor: lerpRgb(prev.fill, next.fill, localT),
    creaseColor: lerpRgb(prev.crease, next.crease, localT),
    rimColor: lerpRgb(prev.rim, next.rim, localT),
  };
}

export function getSiniHeadPose(progress: number): SiniHeadPose {
  const pct = Math.max(0, Math.min(100, progress));
  // Keep Sini cup head cleanly bounded within the bar from left start to right finish
  const headPct = 7 + (pct / 100) * 86;
  // Tilted backward-left (-18deg) while pouring beans, subtly settling toward -8deg at 100%
  const settle = pct >= 92 ? (pct - 92) / 8 : 0;
  const tiltDeg = -18 + settle * 10 + Math.sin((pct / 100) * Math.PI * 10) * (1 - settle) * 2.2;
  const dropOffsetPx = Math.sin((pct / 100) * Math.PI * 10) * (1 - settle) * 1.5;
  return { headPct, tiltDeg, dropOffsetPx };
}

/**
 * Computes the trail of coffee beans left behind the moving Sini head.
 * Fresh beans drop behind the cup as raw green and gradually roast darker
 * as distance behind the cup (and overall loading completion) increases.
 */
export function computeLoadingBeans(
  progress: number,
  beanCount: number = LOADING_BEAN_COUNT,
): LoadingBeanSlot[] {
  const pct = Math.max(0, Math.min(100, progress));
  const { headPct } = getSiniHeadPose(pct);
  const completionBoost = pct > 80 ? (pct - 80) / 20 : 0;
  const slots: LoadingBeanSlot[] = [];

  for (let index = 0; index < beanCount; index++) {
    const ratio = beanCount > 1 ? index / (beanCount - 1) : 0;
    const leftPct = 4.5 + ratio * 83.5;
    const thresholdPct = leftPct;
    // Always reveal the first bean once progress >= 2% so trail begins immediately
    const visible = index === 0 ? pct >= 2 : headPct >= leftPct + 2.2;
    const distanceBehind = Math.max(0, headPct - leftPct);
    const roastRatio = visible
      ? Math.max(0, Math.min(1, Math.max(distanceBehind / 46, completionBoost)))
      : 0;
    const scale = visible ? Math.min(1, 0.58 + (distanceBehind / 7) * 0.42) : 0.4;
    const rotationDeg = ((index * 37) % 36) - 18;
    const palette = getRoastPaletteForRatio(roastRatio);

    slots.push({
      index,
      leftPct,
      thresholdPct,
      visible,
      roastRatio,
      scale,
      rotationDeg,
      ...palette,
    });
  }

  return slots;
}


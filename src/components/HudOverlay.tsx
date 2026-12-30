import React from 'react';
import { CheckCircle2, Pause, Zap } from 'lucide-react';
import { formatText } from '../game/i18n';
import { buildHudDrainBars, MAX_ACTIVE_POWERUPS } from '../game/rules';
import type { ActivePowerUpSlot, PowerUpType, RunStats } from '../game/types';
import { AgelgelSvgIcon, PowerUpSvgIcon, SiniSvgIcon } from './BunaIcons';
import { useLanguage } from './LanguageContext';

export interface MissionToastItem {
  id: string;
  title: string;
}

export interface MilestoneToastItem {
  tier: number;
  distanceMeters: number;
  speedBonusPct: number;
}

interface HudOverlayProps {
  stats: RunStats;
  missionToast?: MissionToastItem | null;
  milestoneToast?: MilestoneToastItem | null;
  isPaused?: boolean;
  canPause?: boolean;
  siniPunchSeq?: number;
  onSiniTargetMeasure?: (x: number, y: number) => void;
  onPause: () => void;
  entryOpacity?: number;
  entryOffsetY?: number;
}

export function HudOverlay({
  stats,
  missionToast = null,
  milestoneToast = null,
  isPaused = false,
  canPause = true,
  siniPunchSeq = 0,
  onSiniTargetMeasure,
  onPause,
  entryOpacity = 1,
  entryOffsetY = 0,
}: HudOverlayProps) {
  const { t, languageMeta } = useLanguage();
  const hudRootRef = React.useRef<HTMLDivElement | null>(null);
  const siniIconRef = React.useRef<HTMLSpanElement | null>(null);

  React.useLayoutEffect(() => {
    if (!onSiniTargetMeasure) return;
    const measure = () => {
      const rootEl = hudRootRef.current;
      const iconEl = siniIconRef.current;
      if (!rootEl || !iconEl) return;
      const rootRect = rootEl.getBoundingClientRect();
      const iconRect = iconEl.getBoundingClientRect();
      if (rootRect.width <= 0 || iconRect.width <= 0) return;
      const x = iconRect.left + iconRect.width / 2 - rootRect.left;
      const y = iconRect.top + iconRect.height / 2 - rootRect.top;
      onSiniTargetMeasure(x, y);
    };
    measure();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    if (ro && hudRootRef.current) ro.observe(hudRootRef.current);
    window.addEventListener('resize', measure);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [onSiniTargetMeasure]);

  // Normalize active slots with fallback for legacy single-slot RunStats snapshots
  const rawSlots: ActivePowerUpSlot[] =
    stats.activePowerUps !== undefined
      ? stats.activePowerUps
      : stats.activePowerUp.type &&
          stats.activePowerUp.remaining > 0 &&
          stats.activePowerUp.duration > 0
        ? [
            {
              type: stats.activePowerUp.type,
              remaining: stats.activePowerUp.remaining,
              duration: stats.activePowerUp.duration,
              sequence: 1,
            },
          ]
        : [];

  const drainBars = buildHudDrainBars(rawSlots, MAX_ACTIVE_POWERUPS);

  const labelForType = (type: PowerUpType) => {
    if (type === 'buna_magnet') return t.powerUpMagnet;
    if (type === 'jebena_boost') return t.powerUpNitro;
    return t.powerUpShield;
  };

  return (
    <div
      ref={hudRootRef}
      dir={languageMeta.dir}
      style={{
        paddingTop: 'calc(0.75rem + var(--hud-safe-top, 0px))',
        paddingBottom: 'calc(0.75rem + var(--hud-safe-bottom, 0px))',
        opacity: entryOpacity,
        transform: entryOffsetY > 0.01 ? `translate3d(0, ${entryOffsetY}px, 0)` : undefined,
      }}
      className="absolute inset-0 z-10 pointer-events-none flex flex-col justify-between px-3"
    >
      {/* Top Perimeter Clusters — Score/Multiplier + Sini on start side, Pause on end side */}
      <div className="flex flex-col gap-2">
        <div className="flex items-start justify-between gap-2">
          {/* Logical Start: Integrated Score + Multiplier card & Sini counter */}
          <div className="flex flex-col items-start gap-1.5 min-w-0">
            <div className="bg-[#231208]/90 border border-[#d97706]/65 rounded-xl px-2.5 py-1.5 shadow-lg flex items-center gap-2">
              <div className="min-w-0">
                <div className="text-[10px] uppercase tracking-wider font-bold text-[#fcd34d] leading-snug">
                  {t.score}
                </div>
                <div
                  data-testid="hud-score"
                  className="text-xl font-extrabold tracking-tight tabular-nums text-[#fff8eb] leading-tight"
                >
                  {Math.round(stats.score)}
                </div>
              </div>
              <div
                data-testid="hud-multiplier"
                aria-label={`${t.multiplier} x${stats.multiplierLevel}`}
                className="px-2 py-0.5 rounded-md bg-[#15803d] border border-[#4ade80]/50 text-[11px] font-extrabold tabular-nums text-[#f0fdf4] shrink-0"
              >
                x{stats.multiplierLevel}
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <div className="bg-[#231208]/90 border border-[#f59e0b]/60 rounded-lg px-2 py-1 flex items-center gap-1 shadow">
                <span ref={siniIconRef} className="inline-flex items-center justify-center shrink-0">
                  <span
                    key={`icon-${siniPunchSeq}`}
                    className={`inline-flex ${siniPunchSeq > 0 ? 'animate-sini-counter-punch' : ''}`}
                  >
                    <SiniSvgIcon className="w-4 h-4" />
                  </span>
                </span>
                <span data-testid="hud-sini" className="text-xs font-bold tabular-nums text-[#fef3c7] leading-none">
                  <span
                    key={`num-${siniPunchSeq}`}
                    className={`inline-block ${siniPunchSeq > 0 ? 'animate-sini-counter-punch' : ''}`}
                  >
                    {stats.coinsCollected}
                  </span>
                </span>
              </div>
              {(stats.surpriseBoxesCollected ?? 0) > 0 && (
                <div
                  data-testid="hud-surprise-boxes"
                  aria-label="Agelgel"
                  className="bg-[#231208]/90 border border-[#fbbf24]/70 rounded-lg px-2 py-1 flex items-center gap-1 shadow text-xs font-bold tabular-nums text-[#fde047] leading-none"
                >
                  <AgelgelSvgIcon className="w-4 h-4 shrink-0" />
                  <span>{stats.surpriseBoxesCollected}</span>
                </div>
              )}
            </div>
          </div>

          {/* Logical End: Accessible Pause [P] */}
          <div className={`${!canPause || entryOpacity < 0.99 ? 'pointer-events-none opacity-65' : 'pointer-events-auto'} flex items-center shrink-0`}>
            <button
              type="button"
              tabIndex={-1}
              disabled={!canPause || entryOpacity < 0.99}
              aria-label={t.pauseGame}
              onClick={(e) => {
                e.currentTarget.blur();
                if (!canPause) return;
                onPause();
              }}
              className="w-11 h-11 rounded-xl bg-[#f59e0b] hover:bg-[#fbbf24] active:scale-95 transition-transform border-2 border-[#fef08a] flex items-center justify-center text-[#231208] shadow-lg cursor-pointer disabled:cursor-default"
            >
              <Pause className="w-5 h-5 fill-current" />
            </button>
          </div>
        </div>

        {/* Dedicated non-colliding Mission Completion & 1000m Milestone slots below top perimeter row */}
        {missionToast && (
          <div className="flex justify-center pt-0.5">
            <div
              key={missionToast.id}
              data-testid="mission-complete-banner"
              role="status"
              aria-live="polite"
              style={isPaused ? { animationPlayState: 'paused' } : undefined}
              className="animate-mission-banner flex items-center gap-2 rounded-2xl bg-[#14271a]/95 border border-[#4ade80]/85 px-3 py-1.5 shadow-[0_8px_24px_rgba(0,0,0,0.45)] max-w-[272px]"
            >
              <CheckCircle2 className="w-4 h-4 text-[#4ade80] shrink-0" />
              <div className="min-w-0 leading-snug">
                <div className="text-[10px] uppercase tracking-wider font-extrabold text-[#86efac] leading-snug">
                  {t.missionComplete}
                </div>
                <div className="text-xs font-bold text-[#fff8eb] truncate leading-snug">
                  {missionToast.title}
                </div>
              </div>
            </div>
          </div>
        )}

        {milestoneToast && (
          <div className="flex justify-center">
            <div
              key={`milestone-${milestoneToast.tier}`}
              data-testid="milestone-banner"
              role="status"
              aria-live="polite"
              style={isPaused ? { animationPlayState: 'paused' } : undefined}
              className="animate-milestone-banner flex items-center gap-1.5 rounded-xl bg-[#231208]/92 border border-[#f59e0b]/80 px-2.5 py-1 shadow-[0_6px_18px_rgba(0,0,0,0.45)]"
            >
              <Zap className="w-3.5 h-3.5 text-[#fbbf24] shrink-0" />
              <span className="text-xs font-extrabold tabular-nums text-[#fef08a] leading-none">
                {milestoneToast.distanceMeters.toLocaleString()}m
              </span>
              <span className="text-[11px] font-bold text-[#fff8eb]/90 leading-none">
                · {formatText(t.milestoneSpeedUp, { pct: milestoneToast.speedBonusPct })}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Lower-Left Peripheral Power-Up Drain-Bar Stack (up to 3 simultaneous, zero countdown text) */}
      {drainBars.length > 0 ? (
        <div
          data-testid="hud-powerup"
          dir="ltr"
          style={{
            marginBottom: 'max(4.75rem, 14vh)',
            alignSelf: 'flex-start',
          }}
          className="flex flex-col items-start gap-1.5"
        >
          {drainBars.map((bar) => (
            <div
              key={bar.type}
              data-testid={`hud-powerup-${bar.type}`}
              role="progressbar"
              aria-label={labelForType(bar.type)}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(bar.progress * 100)}
              className="w-[116px] h-8 rounded-xl bg-[#231208]/92 border border-[#78350f]/85 px-2 flex items-center gap-2 shadow-[0_6px_16px_rgba(0,0,0,0.45)]"
            >
              <span
                key={`${bar.type}-${bar.sequence}`}
                className={`inline-flex shrink-0 ${!isPaused ? 'animate-powerup-slot-pop' : ''}`}
              >
                <PowerUpSvgIcon type={bar.type} className="w-5 h-5" />
              </span>

              <div className="flex-1 h-2.5 rounded-full bg-[#120804] border border-white/10 overflow-hidden">
                <div
                  data-testid={`hud-powerup-bar-${bar.type}`}
                  className={`w-full h-full rounded-full ${
                    bar.isUrgent && !isPaused ? 'animate-powerup-bar-urgency' : ''
                  }`}
                  style={{
                    backgroundColor: bar.barColor,
                    transformOrigin: 'left center',
                    transform: `scaleX(${bar.progress})`,
                    transition: isPaused
                      ? 'none'
                      : 'transform 95ms linear, background-color 180ms linear',
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div />
      )}
    </div>
  );
}

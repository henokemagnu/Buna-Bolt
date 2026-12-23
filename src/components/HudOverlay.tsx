import React from 'react';
import { CheckCircle2, Pause, Volume2, VolumeX } from 'lucide-react';
import { POWERUP_LABELS } from '../game/rules';
import type { RunStats } from '../game/types';
import { PowerUpSvgIcon, SiniSvgIcon } from './BunaIcons';
import { useLanguage } from './LanguageContext';

export interface MissionToastItem {
  id: string;
  title: string;
}

interface HudOverlayProps {
  stats: RunStats;
  muted: boolean;
  missionToast?: MissionToastItem | null;
  isPaused?: boolean;
  siniPunchSeq?: number;
  onSiniTargetMeasure?: (x: number, y: number) => void;
  onPause: () => void;
  onToggleMute: () => void;
}

export function HudOverlay({
  stats,
  muted,
  missionToast = null,
  isPaused = false,
  siniPunchSeq = 0,
  onSiniTargetMeasure,
  onPause,
  onToggleMute,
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

  const activeType = stats.activePowerUp.type;
  const pct =
    activeType && stats.activePowerUp.duration > 0
      ? Math.max(0, Math.min(100, (stats.activePowerUp.remaining / stats.activePowerUp.duration) * 100))
      : 0;

  return (
    <div ref={hudRootRef} className="absolute inset-0 z-10 pointer-events-none flex flex-col justify-between p-3">
      {/* Top Perimeter Clusters — compact portrait layout */}
      <div className="flex flex-col gap-2">
        <div className="flex items-start justify-between gap-2">
          {/* Top-Left: Score, Multiplier, Sini icon */}
          <div className="flex flex-col gap-1.5">
            <div className="bg-[#231208]/88 border border-[#d97706]/65 rounded-xl px-2.5 py-1.5 shadow-lg flex items-center gap-2">
              <div dir={languageMeta.dir}>
                <div className="text-[9px] uppercase tracking-wider font-bold text-[#fcd34d]">{t.score}</div>
                <div
                  data-testid="hud-score"
                  className="text-xl font-extrabold tracking-tight tabular-nums text-[#fff8eb] leading-none"
                >
                  {Math.round(stats.score)}
                </div>
              </div>
              <div
                data-testid="hud-multiplier"
                className="px-2 py-0.5 rounded-md bg-[#15803d] border border-[#4ade80]/50 text-[11px] font-extrabold tabular-nums text-[#f0fdf4]"
              >
                x{stats.multiplierLevel}
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <div className="bg-[#231208]/88 border border-[#f59e0b]/60 rounded-lg px-2 py-1 flex items-center gap-1 shadow">
                <span ref={siniIconRef} className="inline-flex items-center justify-center">
                  <span
                    key={`icon-${siniPunchSeq}`}
                    className={`inline-flex ${siniPunchSeq > 0 ? 'animate-sini-counter-punch' : ''}`}
                  >
                    <SiniSvgIcon className="w-4 h-4" />
                  </span>
                </span>
                <span data-testid="hud-sini" className="text-xs font-bold tabular-nums text-[#fef3c7]">
                  <span
                    key={`num-${siniPunchSeq}`}
                    className={`inline-block ${siniPunchSeq > 0 ? 'animate-sini-counter-punch' : ''}`}
                  >
                    {stats.coinsCollected}
                  </span>
                </span>
              </div>
            </div>
          </div>

          {/* Top-Center: Active Power-Up Indicator */}
          <div className="flex flex-col items-center gap-1.5">
            {activeType && (
              <div
                data-testid="hud-powerup"
                className="bg-[#1e1b4b]/92 border-2 border-[#38bdf8] rounded-xl px-2.5 py-1.5 shadow-xl flex items-center gap-2 min-w-[140px]"
              >
                <PowerUpSvgIcon type={activeType} className="w-5 h-5 shrink-0" />
                <div className="flex-1">
                  <div className="flex items-center justify-between gap-1.5 text-[11px] font-bold text-[#e0f2fe]">
                    <span>{POWERUP_LABELS[activeType].title}</span>
                    <span className="tabular-nums text-[#7dd3fc]">{stats.activePowerUp.remaining.toFixed(1)}s</span>
                  </div>
                  <div className="w-full h-1.5 bg-[#0f172a] rounded-full overflow-hidden mt-1">
                    <div
                      className="h-full bg-[#38bdf8]"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Top-Right: Mute [M] and Pause [P] */}
          <div className="pointer-events-auto flex items-center gap-1.5">
            <button
              type="button"
              tabIndex={-1}
              aria-label={muted ? t.unmuteAudio : t.muteAudio}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              className="w-9 h-9 rounded-lg bg-[#231208]/90 hover:bg-[#3a1d0d] border border-[#d97706]/65 flex items-center justify-center text-[#fef3c7] shadow-lg cursor-pointer"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>

            <button
              type="button"
              tabIndex={-1}
              aria-label={t.pauseGame}
              onClick={(e) => {
                e.currentTarget.blur();
                onPause();
              }}
              className="w-9 h-9 rounded-lg bg-[#f59e0b] hover:bg-[#fbbf24] border-2 border-[#fef08a] flex items-center justify-center text-[#231208] shadow-lg cursor-pointer"
            >
              <Pause className="w-4 h-4 fill-current" />
            </button>
          </div>
        </div>

        {/* Dedicated top-center mission completion banner row — never overrides HUD indicators */}
        {missionToast && (
          <div className="flex justify-center">
            <div
              key={missionToast.id}
              data-testid="mission-complete-banner"
              role="status"
              aria-live="polite"
              dir={languageMeta.dir}
              style={isPaused ? { animationPlayState: 'paused' } : undefined}
              className="animate-mission-banner flex items-center gap-2 rounded-2xl bg-[#14271a]/95 border border-[#4ade80]/85 px-3 py-1.5 shadow-[0_8px_24px_rgba(0,0,0,0.45)] max-w-[260px]"
            >
              <CheckCircle2 className="w-4 h-4 text-[#4ade80] shrink-0" />
              <div className="min-w-0 leading-tight">
                <div className="text-[9px] uppercase tracking-wider font-extrabold text-[#86efac]">
                  {t.missionComplete}
                </div>
                <div className="text-xs font-bold text-[#fff8eb] truncate">
                  {missionToast.title}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom area completely unobstructed for swipe gestures and runner visibility */}
      <div />
    </div>
  );
}

import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Loader2, Sparkles, Trophy } from 'lucide-react';
import { useLanguage } from './LanguageContext';
import { audioManager } from '../game/audio';

export interface HighScoreCelebrationOverlayProps {
  finalScore: number;
  previousBestScore: number;
  highScoreDelta: number;
  leaderboardSyncStatus: 'idle' | 'saving' | 'saved' | 'queued' | 'guest' | 'error';
  isSignedIn: boolean;
  onDismiss: () => void;
  /** Auto-dismiss duration in milliseconds. Defaults to 1800ms (1.8s, within 1.4s-2.2s range). */
  durationMs?: number;
}

export function HighScoreCelebrationOverlay({
  finalScore,
  previousBestScore,
  highScoreDelta,
  leaderboardSyncStatus,
  isSignedIn,
  onDismiss,
  durationMs = 1800,
}: HighScoreCelebrationOverlayProps) {
  const { t, languageMeta } = useLanguage();
  const [isDismissing, setIsDismissing] = useState(false);
  const dismissTimerRef = useRef<number | null>(null);
  const exitTimerRef = useRef<number | null>(null);

  useEffect(() => {
    try {
      audioManager.playIntroCelebrate();
    } catch {
      // Audio might be muted or unavailable
    }

    dismissTimerRef.current = window.setTimeout(() => {
      setIsDismissing(true);
      exitTimerRef.current = window.setTimeout(() => {
        onDismiss();
      }, 150);
    }, Math.max(1200, durationMs - 150));

    return () => {
      if (dismissTimerRef.current !== null) {
        window.clearTimeout(dismissTimerRef.current);
        dismissTimerRef.current = null;
      }
      if (exitTimerRef.current !== null) {
        window.clearTimeout(exitTimerRef.current);
        exitTimerRef.current = null;
      }
    };
  }, [durationMs, onDismiss]);

  const handleTapToDismiss = () => {
    if (dismissTimerRef.current !== null) {
      window.clearTimeout(dismissTimerRef.current);
      dismissTimerRef.current = null;
    }
    if (exitTimerRef.current !== null) {
      window.clearTimeout(exitTimerRef.current);
      exitTimerRef.current = null;
    }
    onDismiss();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="New High Score"
      dir={languageMeta.dir}
      data-testid="high-score-celebration-overlay"
      onClick={handleTapToDismiss}
      className={`fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#140802]/65 backdrop-blur-md transition-opacity duration-150 cursor-pointer select-none ${
        isDismissing ? 'opacity-0' : 'opacity-100'
      } motion-reduce:transition-none`}
    >
      <div
        data-testid="celebration-prize-card"
        onClick={(e) => {
          e.stopPropagation();
          handleTapToDismiss();
        }}
        className={`w-full max-w-[320px] rounded-3xl bg-gradient-to-b from-[#2a1306] via-[#1d0e04] to-[#120702] border-2 border-[#f59e0b] p-6 text-center shadow-[0_0_50px_rgba(245,158,11,0.45)] ring-1 ring-[#fbbf24]/50 flex flex-col items-center gap-3 transition-transform duration-150 ${
          isDismissing ? 'scale-95 opacity-0' : 'scale-100 opacity-100'
        } motion-reduce:transition-none`}
      >
        {/* Trophy / Buna Badge */}
        <div className="relative">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-[#f59e0b] via-[#d97706] to-[#78350f] p-0.5 shadow-[0_0_24px_rgba(245,158,11,0.6)] flex items-center justify-center">
            <div className="w-full h-full rounded-[14px] bg-[#1a0d05] flex items-center justify-center">
              <Trophy className="w-8 h-8 text-[#fde047] drop-shadow-[0_0_8px_rgba(253,224,71,0.85)]" />
            </div>
          </div>
          <Sparkles className="w-5 h-5 text-[#fde047] absolute -top-1 -right-1 animate-pulse" />
        </div>

        {/* Title & Score */}
        <div className="space-y-0.5">
          <div className="text-[11px] font-black uppercase tracking-widest text-[#fde68a]/90 drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]">
            {t.newPersonalBest || 'NEW HIGH SCORE'}
          </div>
          <div
            data-testid="celebration-high-score"
            className="font-laser text-4xl sm:text-5xl font-black text-[#fff8eb] tracking-tight tabular-nums drop-shadow-[0_2px_12px_rgba(0,0,0,0.9)]"
          >
            {finalScore}
          </div>
        </div>

        {/* Delta */}
        <div
          data-testid="celebration-score-delta"
          className="px-3 py-1 rounded-full bg-[#14532d]/90 border border-[#4ade80]/60 text-xs font-black text-[#86efac] tabular-nums flex items-center gap-1.5 shadow-inner"
        >
          <span className="text-sm">+{highScoreDelta}</span>
          <span className="text-[10px] font-semibold text-[#86efac]/90 uppercase tracking-wider">
            {previousBestScore > 0 ? `over HS (${previousBestScore})` : 'First Run HS'}
          </span>
        </div>

        {/* Sync Confirmation Status */}
        <div
          data-testid="celebration-sync-status"
          className="text-xs font-semibold flex items-center justify-center gap-1.5 min-h-[20px]"
        >
          {isSignedIn ? (
            leaderboardSyncStatus === 'saved' ? (
              <span className="text-[#86efac] flex items-center gap-1 font-bold">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#4ade80] shrink-0" />
                <span>{t.newHighScoreSynced || 'New High Score synced!'}</span>
              </span>
            ) : leaderboardSyncStatus === 'saving' ? (
              <span className="text-[#fde68a]/90 flex items-center gap-1 font-medium">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#f59e0b] shrink-0" />
                <span>{t.syncSaving || 'Syncing run...'}</span>
              </span>
            ) : leaderboardSyncStatus === 'queued' ? (
              <span className="text-[#fbbf24] flex items-center gap-1 font-semibold text-[11px]">
                <span>{t.syncQueued || 'Saved locally (syncing when online)'}</span>
              </span>
            ) : leaderboardSyncStatus === 'error' ? (
              <span className="text-[#fca5a5] text-[11px]">
                {t.syncError || 'Saved locally (sync retrying later)'}
              </span>
            ) : (
              <span className="text-[#86efac] font-bold">
                ✓ {t.syncSaved || 'Synced'}
              </span>
            )
          ) : (
            <span className="text-[#93c5fd] text-[11px] font-medium">
              Saved locally · Sign in on Game Over to rank
            </span>
          )}
        </div>

        {/* Skip guidance */}
        <div className="text-[10px] uppercase font-bold tracking-widest text-[#d97706]/80 mt-1">
          Tap anywhere to continue
        </div>
      </div>
    </div>
  );
}

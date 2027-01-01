import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Globe,
  Home,
  Loader2,
  Lock,
  LogOut,
  Music,
  Play,
  RefreshCw,
  RotateCcw,
  Save,
  Settings,
  Sparkles,
  Trash2,
  Trophy,
  Upload,
  User,
  X,
  Zap,
} from 'lucide-react';
import {
  getActiveMissionSet,
  getCompletedMissionsGrouped,
  getMissionStatValue,
  getMultiplierForCompletedMissions,
  MISSION_BATCH_SIZE,
} from '../game/missions';
import { localizeMission, localizeSetTheme } from '../game/missionI18n';
import { formatText, LANGUAGE_OPTIONS } from '../game/i18n';
import { audioManager, type MusicSlotStatus } from '../game/audio';
import type {
  DevicePerformanceTier,
  GraphicsQualityPreference,
} from '../game/performance';
import {
  clampUpgradeTier,
  getMultiplierSiniRule,
  getPowerUpDuration,
  getPowerUpSpawnChance,
  getPowerUpUpgradeCost,
  getSurpriseBoxIntervalMeters,
  getUpgradeCost,
  POWERUP_MAX_LEVEL,
  POWERUP_STEP_BONUS,
  SURPRISE_BOX_COST_SINI,
  UPGRADE_MAX_TIER,
} from '../game/rules';
import {
  compareLeaderboardEntriesClient,
  ResetProgressError,
  type UpgradeTrackKey,
} from '../services/progression';
import {
  clampWardrobeHeadLabelPosition,
  getEquippedOutfitId,
  getOutfitDefinition,
  getRunnerOutfits,
  isOutfitUnlocked,
} from '../game/outfits';
import {
  getOutfitThumbnailDataUrl,
  prewarmOutfitThumbnails,
} from '../game/outfitThumbnails';
import {
  RUNNER_CHARACTERS,
  type LeaderboardEntry,
  type MissionDefinition,
  type PlayerProfile,
  type PowerUpType,
  type ProfileImageMode,
  type RunnerId,
  type RunnerOutfitId,
  type RunStats,
  type SurpriseBoxRarity,
  type SurpriseBoxReward,
  type WardrobeHeadProjection,
} from '../game/types';
import { AvatarCropModal } from './AvatarCropModal';
import { HighScoreCelebrationOverlay } from './HighScoreCelebrationOverlay';
import {
  AgelgelSvgIcon,
  MissionSetSvgIcon,
  MultiplierSiniSvgIcon,
  PowerUpAbundanceSvgIcon,
  PowerUpSvgIcon,
  RekebotSvgIcon,
  SiniSvgIcon,
  SurpriseBoxCadenceSvgIcon,
  TelegramSvgIcon,
  UpgradesTabSvgIcon,
} from './BunaIcons';
import { CountryFlagIcon } from './CountryFlagIcon';
import {
  CountryDialCodeOverlay,
  InternationalPhoneField,
  type PhoneAvailabilityState,
} from './InternationalPhoneField';
import { PasswordRuleChecklist } from './PasswordRuleChecklist';
import {
  formatSubscriberDigits,
  getPhoneCountryTemplate,
  hydratePhoneFieldFromE164,
  normalizeToE164Phone,
  PHONE_AUTH_ERRORS,
  type PhoneCountryTemplate,
} from '../services/phoneFormat';
import {
  checkAuthAvailability,
  TelegramAuthError,
  type PendingTelegramRegistration,
  type TelegramUser,
} from '../services/telegramAuth';
import {
  getLocalUserByTelegramId,
  sanitizeAccountDisplayName,
  type BunaBoltSessionRecord,
} from '../services/userStore';
import {
  COUNTRY_OPTIONS,
  DEFAULT_COUNTRY_NAME,
  DEFAULT_PROFILE_ICON_URL,
  GENDER_OPTIONS,
  generateDeleteAccountCaptchaCode,
  getCountryFlagEmoji,
  getCountryIsoCode,
  getNameChangeCooldownStatus,
  LEADERBOARD_TOP_LIMIT,
  ONBOARDING_MAX_AGE,
  ONBOARDING_MIN_AGE,
  PRESET_AVATARS,
  resolveInGameAvatar,
  resolveInGameAvatarDisplayUrl,
  sanitizeAvatarId,
  sanitizeAvatarUpdatedAt,
  validateDeleteAccountCaptchaInput,
  validateOnboardingAge,
  validateOnboardingCountry,
  validateOnboardingGender,
  type CeremonyAvatarId,
  type OnboardingGender,
} from '../services/profileHelpers';
import { validateAvatarImageFile } from '../services/avatarUpload';
import { useLanguage } from './LanguageContext';

export type PauseExitConfirmAction = 'restart' | 'main_menu';

interface PauseModalProps {
  stats: RunStats;
  isSubDialogOpen?: boolean;
  onResume: () => void;
  onRestart: () => void;
  onMainMenu: () => void;
}

export function PauseModal({
  stats,
  isSubDialogOpen = false,
  onResume,
  onRestart,
  onMainMenu,
}: PauseModalProps) {
  const { t, languageMeta } = useLanguage();
  return (
    <div
      aria-hidden={isSubDialogOpen}
      className="absolute inset-0 z-30 flex items-center justify-center bg-black/55 p-3.5"
    >
      <div
        role="dialog"
        aria-modal={!isSubDialogOpen}
        aria-label={t.paused}
        dir={languageMeta.dir}
        className="w-full max-w-sm rounded-3xl bg-[#261409] border-2 border-[#f59e0b] p-6 shadow-2xl text-center"
      >
        <h2 className="font-laser uppercase text-3xl text-[#fde047] mb-1">{t.paused}</h2>
        <p className="text-xs font-semibold text-[#fde68a]/80 mb-5">
          {t.pausedSub}
        </p>

        <div className="grid grid-cols-3 gap-2 mb-6 bg-[#1a0d05] border border-[#78350f] rounded-2xl p-3">
          <div>
            <div className="text-[10px] uppercase text-[#fcd34d]/75 font-bold">{t.score}</div>
            <div className="text-lg font-bold tabular-nums text-[#fff8eb]">{stats.score}</div>
          </div>
          <div>
            <div className="text-[10px] uppercase text-[#fcd34d]/75 font-bold">{t.distance}</div>
            <div className="text-lg font-bold tabular-nums text-[#fff8eb]">{stats.distance}m</div>
          </div>
          <div>
            <div className="text-[10px] uppercase text-[#fcd34d]/75 font-bold">{t.sini}</div>
            <div className="text-lg font-bold tabular-nums text-[#facc15]">{stats.coinsCollected}</div>
          </div>
        </div>

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            disabled={isSubDialogOpen}
            onClick={onResume}
            className="w-full py-3 rounded-xl bg-[#f59e0b] hover:bg-[#fbbf24] disabled:pointer-events-none text-[#231208] font-laser uppercase text-lg leading-none flex items-center justify-center gap-2 cursor-pointer"
          >
            <Play className="w-5 h-5 fill-current" />
            {t.resumeRun}
          </button>
          <button
            type="button"
            data-testid="pause-restart-btn"
            disabled={isSubDialogOpen}
            onClick={onRestart}
            className="w-full py-2.5 rounded-xl bg-[#381d0e] hover:bg-[#4a2612] disabled:pointer-events-none border border-[#d97706]/50 text-[#fef3c7] font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            {t.restart}
          </button>
          <button
            type="button"
            data-testid="pause-main-menu-btn"
            disabled={isSubDialogOpen}
            onClick={onMainMenu}
            className="w-full py-2.5 rounded-xl bg-[#1a0d05] hover:bg-[#2b1609] disabled:pointer-events-none border border-[#78350f] text-[#fde68a] font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            <Home className="w-4 h-4" />
            {t.mainMenu}
          </button>
        </div>
      </div>
    </div>
  );
}

interface PauseExitConfirmModalProps {
  action: PauseExitConfirmAction;
  isProcessing?: boolean;
  onCancel: () => void;
  onProceed: () => void;
}

export function PauseExitConfirmModal({
  action,
  isProcessing = false,
  onCancel,
  onProceed,
}: PauseExitConfirmModalProps) {
  const { t, languageMeta } = useLanguage();
  const title =
    action === 'restart' ? t.pauseConfirmRestartTitle : t.pauseConfirmMenuTitle;

  return (
    <div
      data-testid="pause-confirm-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isProcessing) {
          onCancel();
        }
      }}
      style={{
        backdropFilter: 'blur(4px)',
        WebkitBackdropFilter: 'blur(4px)',
      }}
      className="animate-modal-backdrop-in absolute inset-0 z-40 flex items-center justify-center bg-black/70 p-4"
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="pause-confirm-title"
        aria-describedby="pause-confirm-desc"
        dir={languageMeta.dir}
        data-testid="pause-confirm-dialog"
        className="animate-modal-pop-in w-full max-w-[330px] rounded-2xl bg-[#261409] border-2 border-[#f59e0b] p-5 shadow-[0_20px_50px_rgba(0,0,0,0.85),0_0_26px_rgba(245,158,11,0.24)] space-y-4 text-center"
      >
        <div className="flex flex-col items-center gap-2.5">
          <div className="w-14 h-14 rounded-2xl bg-[#3d180c] border-2 border-[#f59e0b]/90 flex items-center justify-center shadow-[0_0_18px_rgba(245,158,11,0.28)]">
            <AlertTriangle className="w-8 h-8 text-[#fde047]" />
          </div>
          <h3
            id="pause-confirm-title"
            className="font-laser uppercase text-xl leading-tight text-[#fde047]"
          >
            {title}
          </h3>
        </div>

        <div className="rounded-xl bg-[#1a0d05] border border-[#78350f] p-3.5">
          <p
            id="pause-confirm-desc"
            className="text-xs font-semibold text-[#fef3c7]/90 leading-relaxed"
          >
            {t.pauseConfirmWarningBody}
          </p>
        </div>

        <div dir="ltr" className="flex gap-2.5">
          <button
            type="button"
            data-testid="pause-confirm-proceed"
            disabled={isProcessing}
            onClick={onProceed}
            className="flex-1 py-2.5 px-3 rounded-xl bg-[#dc2626] hover:bg-[#ef4444] disabled:opacity-60 border border-[#fbbf24]/80 text-sm font-extrabold text-[#fffbeb] cursor-pointer shadow-md"
          >
            {t.pauseConfirmProceed}
          </button>
          <button
            type="button"
            data-testid="pause-confirm-cancel"
            disabled={isProcessing}
            onClick={onCancel}
            className="flex-1 py-2.5 px-3 rounded-xl bg-[#2b170b] hover:bg-[#3d2110] disabled:opacity-60 border border-[#78350f] text-sm font-bold text-[#fde68a] cursor-pointer"
          >
            {t.cancel}
          </button>
        </div>
      </div>
    </div>
  );
}

interface ResumeCountdownOverlayProps {
  count: number;
}

export function ResumeCountdownOverlay({ count }: ResumeCountdownOverlayProps) {
  return (
    <div
      data-testid="resume-countdown-overlay"
      aria-live="assertive"
      aria-label={`Resuming in ${count}`}
      className="absolute inset-0 z-30 pointer-events-auto flex items-center justify-center select-none"
    >
      <div
        key={count}
        data-testid="resume-countdown-number"
        className="animate-countdown-pop font-laser text-[118px] leading-none px-4"
        style={{
          color: '#f59e0b',
          paintOrder: 'stroke fill',
          WebkitTextStroke: '1.3px #fde047',
          textShadow:
            '0 0 6px #1c0a03, 0 0 14px #2a1004, 0 0 28px rgba(24, 8, 2, 0.96), 0 0 44px rgba(15, 5, 1, 0.9)',
          filter: 'drop-shadow(0 0 10px rgba(28, 10, 3, 0.95))',
        }}
      >
        {count}
      </div>
    </div>
  );
}

interface SaveMeModalProps {
  cost: number;
  availableRekebots: number;
  revivesUsed: number;
  maxRevives: number;
  countdownSeconds: number;
  onSaveMe: () => void;
  onSkip: () => void;
}

export function SaveMeModal({
  cost,
  availableRekebots,
  revivesUsed,
  maxRevives,
  countdownSeconds,
  onSaveMe,
  onSkip,
}: SaveMeModalProps) {
  const { t, languageMeta } = useLanguage();
  const isRtl = languageMeta.dir === 'rtl';
  const totalMs = Math.max(1000, Math.round(countdownSeconds * 1000));
  const [remainingMs, setRemainingMs] = useState(totalMs);
  const [isExiting, setIsExiting] = useState(false);
  const doneRef = useRef(false);
  const exitTimerRef = useRef<number | null>(null);
  const onSkipRef = useRef(onSkip);
  onSkipRef.current = onSkip;

  const canAfford = availableRekebots >= cost && revivesUsed < maxRevives;
  const reviveSlotNumber = Math.min(maxRevives, revivesUsed + 1);
  const progressRatio = Math.max(0, Math.min(1, remainingMs / totalMs));
  const isUrgent = remainingMs <= 1000;
  const secondsDisplay = Math.max(0, Math.ceil(remainingMs / 1000));

  const triggerExit = (immediate = false) => {
    if (doneRef.current) return;
    doneRef.current = true;
    if (immediate) {
      onSkipRef.current();
      return;
    }
    setIsExiting(true);
    exitTimerRef.current = window.setTimeout(() => {
      exitTimerRef.current = null;
      onSkipRef.current();
    }, 500);
  };

  useEffect(() => {
    doneRef.current = false;
    setIsExiting(false);
    setRemainingMs(totalMs);
    const startTime = performance.now();
    let rafId = 0;

    const step = (now: number) => {
      if (doneRef.current) return;
      const elapsed = now - startTime;
      const nextRemaining = Math.max(0, totalMs - elapsed);
      setRemainingMs(nextRemaining);
      if (nextRemaining <= 0) {
        triggerExit(false);
        return;
      }
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(rafId);
      if (exitTimerRef.current !== null) {
        window.clearTimeout(exitTimerRef.current);
        exitTimerRef.current = null;
      }
    };
  }, [totalMs]);

  const handleConfirm = () => {
    if (!canAfford || doneRef.current) return;
    doneRef.current = true;
    if (exitTimerRef.current !== null) {
      window.clearTimeout(exitTimerRef.current);
      exitTimerRef.current = null;
    }
    onSaveMe();
  };

  const handleSkip = () => {
    triggerExit(false);
  };

  // Circle clock geometry
  const clockRadius = 42;
  const clockCircumference = 2 * Math.PI * clockRadius;
  const dashOffset = clockCircumference * (1 - progressRatio);
  const handAngleDeg = progressRatio * 360;

  return (
    <div
      data-testid="saveme-overlay"
      className={`absolute inset-0 z-30 flex items-center justify-center bg-black/25 p-4 ${
        isExiting ? 'animate-saveme-backdrop-out pointer-events-none' : 'animate-saveme-backdrop-in'
      }`}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t.saveMeTitle}
        dir={languageMeta.dir}
        data-testid="saveme-modal"
        className={`relative w-full max-w-sm rounded-3xl bg-[#261409] border-2 p-6 shadow-2xl transition-colors duration-200 ${
          isUrgent ? 'border-[#ef4444]' : 'border-[#f59e0b]'
        } ${isExiting ? 'animate-saveme-out' : 'animate-saveme-in'}`}
      >
        <button
          type="button"
          onClick={handleSkip}
          disabled={isExiting}
          aria-label={t.saveMeSkip}
          data-testid="saveme-close-btn"
          className={`absolute top-4 ${isRtl ? 'left-4' : 'right-4'} w-9 h-9 rounded-full bg-[#1a0d05] border border-[#92400e]/70 text-[#fde68a]/80 hover:text-[#fff8eb] hover:border-[#f59e0b] flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f59e0b]`}
        >
          <X className="w-4 h-4" />
        </button>

        <div className="text-center mb-3">
          <h2 className="font-laser uppercase text-3xl text-[#fde047] tracking-wider">
            {t.saveMeTitle}
          </h2>
          <p className="mt-1 text-xs font-semibold text-[#fde68a]/80 tabular-nums">
            {formatText(t.saveMeSubtitle, { used: reviveSlotNumber, max: maxRevives })}
          </p>
        </div>

        {/* Circular countdown clock with tick marks, sweeping hand, and urgent final-second glow */}
        <div className="flex flex-col items-center justify-center mb-5 gap-2.5">
          <div
            data-testid="saveme-countdown-clock"
            className={`relative w-28 h-28 rounded-full bg-[#1a0d05] border-2 flex items-center justify-center transition-colors duration-200 ${
              isUrgent ? 'border-[#ef4444]/90 animate-saveme-urgent' : 'border-[#92400e]/85'
            }`}
          >
            <svg viewBox="0 0 100 100" className="w-full h-full" aria-hidden="true">
              {/* 12 subtle analog clock ticks */}
              {Array.from({ length: 12 }).map((_, idx) => (
                <line
                  key={idx}
                  x1="50"
                  y1="10"
                  x2="50"
                  y2={idx % 3 === 0 ? '15.5' : '13.5'}
                  stroke={isUrgent ? '#f87171' : '#b45309'}
                  strokeOpacity={idx % 3 === 0 ? 0.85 : 0.45}
                  strokeWidth={idx % 3 === 0 ? 2.2 : 1.4}
                  strokeLinecap="round"
                  transform={`rotate(${idx * 30} 50 50)`}
                />
              ))}

              {/* Background dial track */}
              <circle
                cx="50"
                cy="50"
                r={clockRadius}
                fill="none"
                stroke="#3b1d0c"
                strokeWidth="7"
              />

              {/* Shrinking circular progress arc starting at 12 o'clock */}
              <circle
                cx="50"
                cy="50"
                r={clockRadius}
                fill="none"
                stroke={isUrgent ? '#ef4444' : '#f59e0b'}
                strokeWidth="7"
                strokeLinecap="round"
                strokeDasharray={clockCircumference}
                strokeDashoffset={dashOffset}
                transform="rotate(-90 50 50)"
              />

              {/* Sweeping clock hand */}
              <line
                x1="50"
                y1="50"
                x2="50"
                y2="18"
                stroke={isUrgent ? '#fca5a5' : '#fde047'}
                strokeOpacity={0.38}
                strokeWidth="2.5"
                strokeLinecap="round"
                transform={`rotate(${handAngleDeg} 50 50)`}
              />
              <circle
                cx="50"
                cy="50"
                r="2.8"
                fill={isUrgent ? '#fca5a5' : '#fde047'}
                fillOpacity={0.45}
              />
            </svg>

            <span
              data-testid="saveme-countdown-text"
              className={`absolute inset-0 flex items-center justify-center font-laser text-4xl leading-none tabular-nums select-none ${
                isUrgent ? 'text-[#f87171]' : 'text-[#fde047]'
              }`}
            >
              {secondsDisplay}
            </span>
          </div>

          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#1a0d05]/90 border border-[#92400e]/70 text-xs font-bold text-[#fde68a]/90 tabular-nums">
            <RekebotSvgIcon className="w-3.5 h-3.5 shrink-0" />
            <span>{formatText(t.saveMeBalance, { count: availableRekebots })}</span>
          </div>
        </div>

        {/* Primary Save Me! action (NO buy/shop/top-up offers when unaffordable) */}
        <div className="space-y-2.5">
          <button
            type="button"
            disabled={!canAfford || isExiting}
            onClick={handleConfirm}
            data-testid="saveme-confirm-btn"
            className={
              canAfford
                ? 'w-full min-h-[52px] px-5 py-3 rounded-2xl bg-gradient-to-b from-[#fde047] via-[#f59e0b] to-[#d97706] border border-[#fef08a] text-[#1a0d05] font-extrabold text-base shadow-[0_6px_20px_rgba(245,158,11,0.35)] hover:brightness-105 active:scale-[0.98] transition-all flex items-center justify-center gap-2.5 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#fde047] cursor-pointer'
                : 'w-full min-h-[52px] px-4 py-3 rounded-2xl bg-[#1a0d05] border border-[#78350f]/80 text-[#d6bfa3]/65 font-bold text-sm flex items-center justify-center gap-2 cursor-not-allowed'
            }
          >
            <RekebotSvgIcon className={`w-5 h-5 shrink-0 ${canAfford ? '' : 'opacity-50'}`} />
            <span className="tabular-nums">
              {canAfford
                ? `${formatText(t.saveMeBtn, { cost })} · ${reviveSlotNumber}/${maxRevives}`
                : `${t.saveMeNotEnough} (${cost})`}
            </span>
          </button>

          <button
            type="button"
            disabled={isExiting}
            onClick={handleSkip}
            data-testid="saveme-skip-btn"
            className="w-full min-h-[44px] px-4 py-2.5 rounded-2xl bg-[#1a0d05]/80 border border-[#92400e]/60 text-[#fde68a]/85 hover:text-[#fff8eb] hover:border-[#f59e0b]/80 font-bold text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f59e0b] cursor-pointer"
          >
            {t.saveMeSkip}
          </button>
        </div>
      </div>
    </div>
  );
}

interface GameOverModalProps {
  finalStats: RunStats;
  profile: PlayerProfile;
  newlyCompleted: MissionDefinition[];
  bonusRekebots: number;
  bonusAgelgels?: number;
  runUnopenedAgelgels?: number;
  isSignedIn: boolean;
  leaderboardSyncStatus: 'idle' | 'saving' | 'saved' | 'queued' | 'guest' | 'error';
  isNewHighScore?: boolean;
  previousBestScore?: number;
  highScoreDelta?: number;
  onOpenRunAgelgel?: () => { reward: SurpriseBoxReward; remaining: number } | null;
  onOpenFreeSurpriseBox?: () => SurpriseBoxReward | null;
  onRestart: () => void;
  onMainMenu: () => void;
  onSignInAndSubmit: () => void;
}

export function GameOverModal({
  finalStats,
  profile,
  newlyCompleted,
  bonusRekebots,
  bonusAgelgels = 0,
  runUnopenedAgelgels,
  isSignedIn,
  leaderboardSyncStatus,
  isNewHighScore = false,
  previousBestScore = 0,
  highScoreDelta = 0,
  onOpenRunAgelgel,
  onOpenFreeSurpriseBox,
  onRestart,
  onMainMenu,
  onSignInAndSubmit,
}: GameOverModalProps) {
  const { t, language, languageMeta } = useLanguage();
  const [showCelebrationOverlay, setShowCelebrationOverlay] = useState(isNewHighScore);
  const [freeBoxState, setFreeBoxState] = useState<'idle' | 'opening' | 'reward'>('idle');
  const [freeBoxReward, setFreeBoxReward] = useState<SurpriseBoxReward | null>(null);
  const [isExiting, setIsExiting] = useState(false);
  const exitLockRef = useRef(false);
  const collectedBoxesThisRun = Math.max(0, Math.floor(finalStats.surpriseBoxesCollected ?? 0));
  const remainingRunAgelgels = Math.max(
    0,
    Math.floor(runUnopenedAgelgels ?? collectedBoxesThisRun),
  );

  const freeBoxTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setShowCelebrationOverlay(isNewHighScore);
  }, [isNewHighScore]);

  useEffect(() => {
    exitLockRef.current = false;
    setIsExiting(false);
    return () => {
      exitLockRef.current = true;
      setShowCelebrationOverlay(false);
      if (freeBoxTimerRef.current !== null) {
        window.clearTimeout(freeBoxTimerRef.current);
        freeBoxTimerRef.current = null;
      }
    };
  }, []);

  const handleOpenGameOverFreeBox = () => {
    if (
      exitLockRef.current ||
      remainingRunAgelgels <= 0 ||
      freeBoxState === 'opening' ||
      (!onOpenRunAgelgel && !onOpenFreeSurpriseBox)
    ) {
      return;
    }
    audioManager.playMenuClick();
    setFreeBoxState('opening');
    setFreeBoxReward(null);
    if (freeBoxTimerRef.current !== null) window.clearTimeout(freeBoxTimerRef.current);
    freeBoxTimerRef.current = window.setTimeout(() => {
      freeBoxTimerRef.current = null;
      if (exitLockRef.current) return;
      const reward = onOpenRunAgelgel
        ? (onOpenRunAgelgel()?.reward ?? null)
        : (onOpenFreeSurpriseBox?.() ?? null);
      if (exitLockRef.current) return;
      if (reward) {
        setFreeBoxReward(reward);
        setFreeBoxState('reward');
        audioManager.playIntroCelebrate();
      } else {
        setFreeBoxState('idle');
      }
    }, 500);
  };

  const handleExitWithDiscardGuard = (exitAction: () => void) => {
    if (exitLockRef.current) return;
    exitLockRef.current = true;
    setIsExiting(true);
    setShowCelebrationOverlay(false);
    if (freeBoxTimerRef.current !== null) {
      window.clearTimeout(freeBoxTimerRef.current);
      freeBoxTimerRef.current = null;
    }
    setFreeBoxState('idle');
    setFreeBoxReward(null);
    exitAction();
  };

  return (
    <>
      <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/35 p-3.5 overflow-y-auto">
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t.runEnded}
          dir={languageMeta.dir}
          className="w-full max-w-md rounded-3xl bg-[#261409] border-2 border-[#f59e0b] p-6 shadow-2xl"
        >
          <div className="text-center mb-4">
            <div className="text-xs uppercase tracking-widest font-bold text-[#f87171]">{t.runEnded}</div>
            <h2 className="font-laser uppercase text-2xl sm:text-3xl text-[#fde047] mt-0.5">
              {isNewHighScore ? t.newPersonalBest : t.bunaSpilled}
            </h2>
          </div>

        {/* Confirmed Scoring Formula Breakdown */}
        <div className="rounded-2xl bg-[#1a0d05] border border-[#92400e]/70 p-4 mb-4">
          <div className="text-center mb-3">
            <div className="text-[11px] uppercase tracking-wider font-bold text-[#fcd34d]/80">
              {t.finalScore}
            </div>
            <div data-testid="results-final-score" className="text-4xl font-extrabold tracking-tight tabular-nums text-[#fff8eb]">
              {finalStats.score}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 pt-3 border-t border-[#78350f]/60 text-center">
            <div>
              <div className="text-[10px] uppercase text-[#fde68a]/70 font-bold">{t.distance}</div>
              <div className="text-base font-bold tabular-nums text-[#fef3c7]">{finalStats.distance}m</div>
            </div>
            <div>
              <div className="text-[10px] uppercase text-[#fde68a]/70 font-bold flex items-center justify-center gap-1">
                <SiniSvgIcon className="w-3.5 h-3.5" /> {t.sini}
              </div>
              <div className="text-base font-bold tabular-nums text-[#facc15]">{finalStats.coinsCollected}</div>
            </div>
            <div>
              <div className="text-[10px] uppercase text-[#6ee7b7]/80 font-bold flex items-center justify-center gap-1">
                <RekebotSvgIcon className="w-3.5 h-3.5" /> {t.rekebots}
              </div>
              <div className="text-base font-bold tabular-nums text-[#6ee7b7]">{finalStats.rekebotsCollected}</div>
            </div>
          </div>
        </div>

        {/* Newly Completed Missions */}
        {(newlyCompleted.length > 0 || bonusRekebots > 0 || bonusAgelgels > 0) && (
          <div className="rounded-2xl bg-[#14532d]/60 border border-[#4ade80]/50 p-3 mb-4">
            <div className="text-xs font-bold text-[#86efac] flex items-center gap-1.5 mb-1">
              <CheckCircle2 className="w-4 h-4" />
              {t.missionsCompleted}
            </div>
            {newlyCompleted.map((m) => {
              const loc = localizeMission(m, language);
              return (
                <div key={m.id} className="flex items-center justify-between text-xs text-[#dcfce7]">
                  <span>{loc.title}</span>
                  <span className="font-bold text-[#4ade80]">{t.completed}</span>
                </div>
              );
            })}
            {(bonusRekebots > 0 || bonusAgelgels > 0) && (
              <div
                data-testid="results-set-reward"
                className="mt-2 pt-2 border-t border-[#4ade80]/30 flex items-center justify-between gap-2 text-xs font-bold text-[#fde047]"
              >
                <span className="flex items-center gap-1.5">
                  <RekebotSvgIcon className="w-4 h-4 shrink-0 drop-shadow-[0_0_5px_rgba(251,191,36,0.7)]" />
                  {t.setComplete}
                </span>
                <span className="tabular-nums text-right">
                  {bonusRekebots > 0 ? `+${bonusRekebots} ${t.rekebots}` : ''}
                  {bonusAgelgels > 0
                    ? `${bonusRekebots > 0 ? ' · ' : ''}+${bonusAgelgels} ${t.missionRewardAgelgel}`
                    : ''}
                  {` · +1x ${t.multiplier}`}
                </span>
              </div>
            )}
          </div>
        )}

        {/* Run-Collected Unopened Agelgels (Open or Discard on Exit) */}
        {(remainingRunAgelgels > 0 || freeBoxReward !== null) && (
          <div
            data-testid="gameover-free-box-card"
            className="rounded-2xl bg-[#331807] border border-[#f59e0b]/80 p-3 mb-4 space-y-2 text-center"
          >
            <div className="flex items-center justify-between gap-2 text-xs font-bold text-[#fde047]">
              <span className="inline-flex items-center gap-1.5">
                <AgelgelSvgIcon
                  isOpen={freeBoxState === 'opening' || freeBoxState === 'reward'}
                  className="w-5 h-5 shrink-0"
                />
                <span>
                  {remainingRunAgelgels > 0
                    ? formatText(t.freeSurpriseBoxesAvailable, { count: remainingRunAgelgels })
                    : t.agelgelFullTitle}
                </span>
              </span>
              {collectedBoxesThisRun > 0 && (
                <span className="px-2 py-0.5 rounded-md bg-[#1a0d05] border border-[#f59e0b]/50 text-[10px] text-[#fde68a] tabular-nums">
                  {formatText(t.freeSurpriseBoxEarned, { count: collectedBoxesThisRun })}
                </span>
              )}
            </div>

            {freeBoxState === 'opening' && (
              <div className="py-2 flex items-center justify-center gap-2 text-xs font-bold text-[#fde047]">
                <Sparkles className="w-4 h-4 animate-spin" />
                <span>{t.opening}</span>
              </div>
            )}

            {freeBoxState === 'reward' && freeBoxReward && (() => {
              const rarityMeta = getRarityStyle(freeBoxReward.rarity);
              return (
                <div
                  data-testid="gameover-free-box-reward"
                  className={`rounded-xl bg-[#1a0d05] p-2.5 flex items-center justify-center gap-3 ${rarityMeta.cardBorder}`}
                >
                  {freeBoxReward.type === 'sini' ? (
                    <SiniSvgIcon className="w-7 h-7 shrink-0" />
                  ) : (
                    <RekebotSvgIcon className="w-7 h-7 shrink-0" />
                  )}
                  <div className="text-left">
                    <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#fde68a]/80">
                      {rarityMeta.label}
                    </div>
                    <div className={`font-laser text-base leading-none tabular-nums ${rarityMeta.glowText}`}>
                      {freeBoxReward.type === 'sini'
                        ? `+${freeBoxReward.amount} ${t.sini.toUpperCase()}`
                        : `+${freeBoxReward.amount} ${freeBoxReward.amount > 1 ? t.rekebots.toUpperCase() : t.rekebot.toUpperCase()}`}
                    </div>
                  </div>
                </div>
              );
            })()}

            {remainingRunAgelgels > 0 && (onOpenRunAgelgel || onOpenFreeSurpriseBox) && (
              <>
                <button
                  type="button"
                  data-testid="gameover-open-free-box-btn"
                  disabled={freeBoxState === 'opening' || isExiting}
                  onClick={handleOpenGameOverFreeBox}
                  className="w-full py-2 px-3 rounded-xl bg-gradient-to-r from-[#d97706] via-[#f59e0b] to-[#fbbf24] hover:from-[#b45309] hover:to-[#f59e0b] disabled:opacity-60 text-[#231208] font-extrabold text-xs flex items-center justify-center gap-1.5 shadow-md cursor-pointer"
                >
                  <AgelgelSvgIcon isOpen={freeBoxState === 'opening'} className="w-4 h-4 shrink-0" />
                  <span>
                    {freeBoxState === 'opening'
                      ? t.opening
                      : formatText(t.openRunAgelgels, { count: remainingRunAgelgels })}
                  </span>
                </button>
                <p
                  data-testid="gameover-agelgel-discard-warning"
                  className="text-[11px] font-semibold text-[#fbbf24]/95 leading-snug"
                >
                  {t.unopenedAgelgelsLostWarning}
                </p>
              </>
            )}
          </div>
        )}

        {/* Competitive Status */}
        <div className="text-center text-xs mb-4">
          {isSignedIn ? (
            <span
              data-testid="gameover-sync-status"
              className="text-[#86efac] font-semibold"
            >
              {isNewHighScore && leaderboardSyncStatus === 'saved'
                ? t.newHighScoreSynced
                : isNewHighScore && leaderboardSyncStatus === 'queued'
                  ? t.syncQueued
                  : leaderboardSyncStatus === 'error'
                    ? t.syncError
                    : `${t.personalBest}: ${profile.bestScore}`}
            </span>
          ) : (
            <button
              type="button"
              onClick={onSignInAndSubmit}
              className="inline-flex items-center gap-1.5 text-[#38bdf8] hover:underline font-bold cursor-pointer"
            >
              <TelegramSvgIcon className="w-4 h-4 shrink-0" />
              {t.signInToPostScore}
            </button>
          )}
        </div>

        <div className="flex gap-2.5">
          <button
            type="button"
            data-start="true"
            disabled={isExiting}
            onClick={() => handleExitWithDiscardGuard(onRestart)}
            className="flex-1 py-3 rounded-xl bg-[#f59e0b] hover:bg-[#fbbf24] disabled:opacity-60 text-[#231208] font-laser uppercase text-lg leading-none flex items-center justify-center gap-2 cursor-pointer"
          >
            <RotateCcw className="w-5 h-5" />
            {t.runAgain}
          </button>
          <button
            type="button"
            disabled={isExiting}
            onClick={() => handleExitWithDiscardGuard(onMainMenu)}
            className="px-4 py-3 rounded-xl bg-[#1a0d05] hover:bg-[#2b1609] disabled:opacity-60 border border-[#78350f] text-[#fde68a] font-bold text-sm flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Home className="w-4 h-4" />
            {t.menu}
          </button>
        </div>
        {remainingRunAgelgels > 0 && (
          <div
            data-testid="gameover-exit-discard-note"
            className="mt-2 text-center text-[11px] font-semibold text-[#fca5a5]"
          >
            {formatText(t.leaveDiscardsAgelgelsSub, { count: remainingRunAgelgels })}
          </div>
        )}
      </div>
    </div>

    {showCelebrationOverlay && isNewHighScore && (
      <HighScoreCelebrationOverlay
        finalScore={finalStats.score}
        previousBestScore={previousBestScore}
        highScoreDelta={highScoreDelta}
        leaderboardSyncStatus={leaderboardSyncStatus}
        isSignedIn={isSignedIn}
        onDismiss={() => setShowCelebrationOverlay(false)}
      />
    )}
  </>
  );
}

interface MissionsModalProps {
  profile: PlayerProfile;
  onClose: () => void;
}

export function MissionsModal({ profile, onClose }: MissionsModalProps) {
  const { t, language, languageMeta } = useLanguage();
  const isRtl = languageMeta.dir === 'rtl';
  const [view, setView] = useState<'active' | 'completed'>('active');
  const mult = getMultiplierForCompletedMissions(profile.completedMissionIds);
  const completedCount = profile.completedMissionIds.length;
  const completedSetsCount = Math.floor(completedCount / MISSION_BATCH_SIZE);
  const activeSet = getActiveMissionSet(profile.completedMissionIds);
  const activeTheme = localizeSetTheme(activeSet.themeKey, activeSet.district, language);
  const completedGroups = getCompletedMissionsGrouped(profile.completedMissionIds);

  return (
    <div
      data-testid="missions-modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="absolute inset-0 z-30 flex items-center justify-center bg-black/65 p-3.5"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={view === 'completed' ? t.completedMissionsTitle : t.missions}
        dir={languageMeta.dir}
        className="w-full max-w-lg max-h-[88%] min-h-[380px] flex flex-col rounded-3xl bg-[#261409] border-2 border-[#f59e0b] p-5 shadow-2xl"
      >
        {view === 'active' ? (
          <>
            <div className="flex items-center justify-between mb-3 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <Award className="w-6 h-6 text-[#facc15] shrink-0" />
                <div className="min-w-0">
                  <h2 className="font-laser uppercase text-2xl text-[#fde047] leading-tight truncate">{t.missionsTitle}</h2>
                  <p data-testid="missions-subtitle" className="text-xs text-[#fde68a]/80 truncate">
                    <span>{t.setLabel} {activeSet.setNumber}</span>
                    {activeTheme ? <span className="text-[#fcd34d]"> · {activeTheme}</span> : null}
                    <span> · {t.multiplierLevel}: <strong className="text-[#4ade80]">x{mult}</strong></span>
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label={t.close}
                onClick={onClose}
                className="w-9 h-9 rounded-xl bg-[#1a0d05] border border-[#78350f] flex items-center justify-center text-[#fde68a] hover:text-[#fff8eb] hover:border-[#f59e0b] cursor-pointer transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div
              data-testid="missions-set-reward-banner"
              className="mb-3 rounded-2xl bg-[#1a0d05] border border-[#f59e0b]/45 px-3.5 py-2.5 flex items-center justify-between gap-3 shrink-0"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-[#261409] border border-[#f59e0b]/45 flex items-center justify-center shrink-0">
                  <RekebotSvgIcon className="w-5 h-5 drop-shadow-[0_0_6px_rgba(251,191,36,0.75)]" />
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] uppercase tracking-wider font-bold text-[#fcd34d]">
                    {t.setReward}
                  </div>
                  <p className="text-xs text-[#fde68a]/80 truncate">
                    {t.finishAllMissions}
                  </p>
                </div>
              </div>
              <div className="shrink-0 text-right tabular-nums text-xs font-extrabold text-[#fde047] flex flex-col items-end">
                <span className="inline-flex items-center gap-1">
                  +{activeSet.reward.rekebots} {t.rekebots} · +1x
                </span>
                {activeSet.reward.agelgels > 0 && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#fbbf24]">
                    <AgelgelSvgIcon className="w-3.5 h-3.5 shrink-0" />
                    +{activeSet.reward.agelgels} {t.missionRewardAgelgel}
                  </span>
                )}
              </div>
            </div>

            <div data-testid="missions-list" className="overflow-y-auto space-y-2.5 pr-1 flex-1">
              {activeSet.missions.map((m) => {
                const done = profile.completedMissionIds.includes(m.id);
                const val = done ? m.target : getMissionStatValue(profile.missionStats, m.statKey);
                const pct = Math.min(100, Math.round((val / m.target) * 100));
                const loc = localizeMission(m, language);
                const scopeLabel =
                  m.scope === 'single_run' ? t.missionScopeSingleRun : t.missionScopeCumulative;
                return (
                  <div
                    key={m.id}
                    data-testid={`mission-card-${m.id}`}
                    className={`rounded-2xl p-3.5 border ${
                      done ? 'bg-[#14532d]/45 border-[#4ade80]/60' : 'bg-[#1a0d05] border-[#78350f]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <div className="font-bold text-sm text-[#fff8eb] flex items-center gap-1.5 min-w-0">
                        {done && <CheckCircle2 className="w-4 h-4 text-[#4ade80] shrink-0" />}
                        <span className="truncate">{loc.title}</span>
                      </div>
                      <div
                        className={`text-[11px] font-bold tabular-nums shrink-0 ${
                          done ? 'text-[#4ade80]' : 'text-[#fde68a]/70'
                        }`}
                      >
                        <span className="text-[#fcd34d]/80 font-semibold">{scopeLabel}</span>
                        {' · '}
                        <span>{done ? t.completed : `${pct}%`}</span>
                      </div>
                    </div>
                    <p className="text-xs text-[#fde68a]/75 mb-2">{loc.description}</p>
                    <div className="flex items-center gap-2">
                      <div className="flex-1 h-2 rounded-full bg-[#0f0703] overflow-hidden">
                        <div
                          className={`h-full ${done ? 'bg-[#4ade80]' : 'bg-[#f59e0b]'}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="text-[11px] font-bold tabular-nums text-[#fef3c7]">
                        {Math.min(val, m.target)}/{m.target}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            <div
              data-testid="missions-footer"
              className="pt-3 mt-3 border-t border-[#78350f] flex items-center justify-center text-xs text-[#fde68a] shrink-0"
            >
              <button
                type="button"
                data-testid="missions-sets-completed"
                aria-label={`${t.setLabel}: ${completedSetsCount} - ${t.viewCompletedMissions}`}
                onClick={() => {
                  audioManager.playMenuClick();
                  setView('completed');
                }}
                className="group inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#1a0d05] border border-[#f59e0b]/60 text-[#fde047] hover:border-[#fde047] hover:bg-[#261409] active:scale-[0.98] transition-all cursor-pointer shadow-sm"
              >
                <MissionSetSvgIcon className="w-5 h-5 shrink-0 group-hover:scale-110 transition-transform" />
                <span className="font-extrabold tabular-nums text-sm">
                  {completedSetsCount}
                </span>
                <span className="text-xs font-medium text-[#fde68a]/80 group-hover:text-[#fff8eb]">
                  · {t.viewCompletedMissions}
                </span>
                <ChevronRight className={`w-3.5 h-3.5 text-[#fde68a]/70 group-hover:text-[#fde047] group-hover:translate-x-0.5 transition-all ${isRtl ? 'rotate-180 group-hover:-translate-x-0.5' : ''}`} />
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="flex items-center justify-between mb-3 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <button
                  type="button"
                  data-testid="missions-back-btn"
                  aria-label={t.backToActiveMissions}
                  onClick={() => {
                    audioManager.playMenuClick();
                    setView('active');
                  }}
                  className="w-9 h-9 rounded-xl bg-[#1a0d05] border border-[#78350f] flex items-center justify-center text-[#fde68a] hover:text-[#fff8eb] hover:border-[#f59e0b] cursor-pointer transition-colors shrink-0"
                >
                  <ArrowLeft className={`w-4 h-4 ${isRtl ? 'rotate-180' : ''}`} />
                </button>
                <div className="min-w-0">
                  <h2 className="font-laser uppercase text-xl sm:text-2xl text-[#fde047] leading-tight truncate">
                    {t.completedMissionsTitle}
                  </h2>
                  <p className="text-xs text-[#fde68a]/80 truncate">
                    {t.completedLabel}: <strong className="text-[#4ade80]">{completedCount}</strong> · {t.setLabel}: <strong className="text-[#fde047]">{completedSetsCount}</strong>
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label={t.close}
                onClick={onClose}
                className="w-9 h-9 rounded-xl bg-[#1a0d05] border border-[#78350f] flex items-center justify-center text-[#fde68a] hover:text-[#fff8eb] hover:border-[#f59e0b] cursor-pointer transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {completedGroups.length === 0 ? (
              <div
                data-testid="completed-missions-empty"
                className="flex-1 flex flex-col items-center justify-center text-center p-6 rounded-2xl bg-[#1a0d05] border border-[#78350f]/60 my-auto"
              >
                <div className="w-14 h-14 rounded-2xl bg-[#261409] border border-[#f59e0b]/50 flex items-center justify-center mb-3 text-[#facc15] shadow-[0_0_15px_rgba(245,158,11,0.2)]">
                  <MissionSetSvgIcon className="w-8 h-8" />
                </div>
                <h3 className="font-laser uppercase text-lg text-[#fde047] mb-1.5">
                  {t.noCompletedSetsYet}
                </h3>
                <p className="text-xs text-[#fde68a]/75 max-w-xs leading-relaxed mb-4">
                  {t.noCompletedSetsDesc}
                </p>
                <button
                  type="button"
                  data-testid="completed-missions-empty-back-btn"
                  onClick={() => {
                    audioManager.playMenuClick();
                    setView('active');
                  }}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#d97706] to-[#f59e0b] text-[#1a0d05] font-extrabold text-xs uppercase tracking-wider shadow-md hover:brightness-105 active:scale-95 transition-all cursor-pointer"
                >
                  {t.backToActiveMissions}
                </button>
              </div>
            ) : (
              <div data-testid="completed-missions-list" className="overflow-y-auto space-y-3.5 pr-1 flex-1">
                {completedGroups.map((group) => {
                  const groupTheme = localizeSetTheme(group.themeKey, group.district, language);
                  return (
                    <div
                      key={`set-${group.setNumber}`}
                      data-testid={`completed-set-group-${group.setNumber}`}
                      className="rounded-2xl bg-[#1a0d05] border border-[#78350f]/80 p-3"
                    >
                      <div className="flex items-center justify-between gap-2 pb-2 mb-2.5 border-b border-[#78350f]/60">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-6 h-6 rounded-lg bg-[#261409] border border-[#f59e0b]/50 flex items-center justify-center text-xs font-laser text-[#fde047] shrink-0">
                            {group.setNumber}
                          </span>
                          <div className="min-w-0">
                            <div className="font-bold text-sm text-[#fde047] truncate">
                              {formatText(
                                group.isFullyCompleted ? t.setCompletedBadge : t.setInProgressBadge,
                                { number: group.setNumber },
                              )}
                            </div>
                            {groupTheme ? (
                              <div className="text-[10px] text-[#fde68a]/65 truncate">{groupTheme}</div>
                            ) : null}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 text-xs font-bold tabular-nums shrink-0">
                          <span className={group.isFullyCompleted ? 'text-[#4ade80]' : 'text-[#fde68a]/80'}>
                            {group.completedCount}/{group.totalCount}
                          </span>
                          {group.isFullyCompleted && (
                            <span className="inline-flex items-center gap-1.5 text-[11px] text-[#fbbf24]">
                              <span className="inline-flex items-center gap-0.5">
                                <RekebotSvgIcon className="w-3 h-3" /> +{group.reward.rekebots}
                              </span>
                              {group.reward.agelgels > 0 && (
                                <span className="inline-flex items-center gap-0.5">
                                  <AgelgelSvgIcon className="w-3 h-3" /> +{group.reward.agelgels}
                                </span>
                              )}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="space-y-2">
                        {group.missions.map((m) => {
                          const loc = localizeMission(m, language);
                          return (
                            <div
                              key={m.id}
                              data-testid={`completed-mission-card-${m.id}`}
                              className="rounded-xl p-2.5 border bg-[#14532d]/40 border-[#4ade80]/60"
                            >
                              <div className="flex items-center justify-between gap-2 mb-1">
                                <div className="font-bold text-xs sm:text-sm text-[#fff8eb] flex items-center gap-1.5 min-w-0">
                                  <CheckCircle2 className="w-3.5 h-3.5 text-[#4ade80] shrink-0" />
                                  <span className="truncate">{loc.title}</span>
                                </div>
                                <span className="text-[11px] font-bold text-[#4ade80] tabular-nums shrink-0">
                                  {t.completedLabel}
                                </span>
                              </div>
                              <p className="text-[11px] text-[#fde68a]/75 mb-1.5">{loc.description}</p>
                              <div className="flex items-center gap-2">
                                <div className="flex-1 h-1.5 rounded-full bg-[#0f0703] overflow-hidden">
                                  <div className="h-full bg-[#4ade80] w-full" />
                                </div>
                                <span className="text-[10px] font-bold tabular-nums text-[#fef3c7]">
                                  {m.target}/{m.target}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div
              data-testid="completed-missions-footer"
              className="pt-3 mt-3 border-t border-[#78350f] flex items-center justify-between shrink-0 text-xs"
            >
              <button
                type="button"
                onClick={() => {
                  audioManager.playMenuClick();
                  setView('active');
                }}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-[#fde68a] hover:text-[#fff8eb] transition-colors cursor-pointer"
              >
                <ArrowLeft className={`w-3.5 h-3.5 ${isRtl ? 'rotate-180' : ''}`} />
                <span>{t.backToActiveMissions}</span>
              </button>
              <span className="text-xs font-bold text-[#fde047] tabular-nums">
                {completedSetsCount} {t.setLabel}
              </span>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function LeaderboardAvatar({
  profileImageMode,
  avatarId,
  customAvatarUrl,
  photoUrl,
  name,
  ringClass,
}: {
  profileImageMode?: ProfileImageMode;
  avatarId?: string | null;
  customAvatarUrl?: string | null;
  photoUrl?: string | null;
  name: string;
  ringClass: string;
}) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [profileImageMode, avatarId, customAvatarUrl, photoUrl]);

  const sanitizedSrc = resolveInGameAvatarDisplayUrl({
    profileImageMode,
    avatarId,
    customAvatarUrl,
    photoUrl,
  });
  const resolvedSrc = !imgFailed && sanitizedSrc ? sanitizedSrc : DEFAULT_PROFILE_ICON_URL;
  const isDefaultIcon = resolvedSrc === DEFAULT_PROFILE_ICON_URL;

  return (
    <span
      data-testid="leaderboard-player-avatar"
      className={`w-10 h-10 sm:w-11 sm:h-11 rounded-full overflow-hidden shrink-0 border-2 ${ringClass} bg-[#1a0d05] shadow-[0_2px_8px_rgba(0,0,0,0.45)] flex items-center justify-center`}
    >
      <img
        src={resolvedSrc}
        alt={name}
        onError={() => setImgFailed(true)}
        referrerPolicy="no-referrer"
        className={`w-full h-full object-cover object-center ${isDefaultIcon ? 'scale-115' : ''}`}
      />
    </span>
  );
}

function LeaderboardCountryFlag({ country }: { country?: string | null }) {
  const iso = getCountryIsoCode(country);
  const flagEmoji = getCountryFlagEmoji(country);
  const label = country?.trim() || 'Country flag';

  return (
    <CountryFlagIcon
      isoCode={iso}
      fallbackEmoji={flagEmoji}
      label={label}
      testId="leaderboard-country-flag"
      className="w-5 h-3.5 rounded-[3px] object-cover ring-1 ring-white/35 shadow-sm shrink-0"
      emojiClassName="text-sm leading-none shrink-0 drop-shadow-[0_1px_1px_rgba(0,0,0,0.5)]"
    />
  );
}

export type LeaderboardModalSyncStatus = 'live' | 'syncing' | 'offline' | 'error';

interface LeaderboardModalProps {
  entries: LeaderboardEntry[];
  loading: boolean;
  error: string | null;
  errorCode?: string | null;
  modalSyncStatus?: LeaderboardModalSyncStatus;
  lastSyncedAtMs?: number | null;
  profile: PlayerProfile;
  isSignedIn: boolean;
  currentUserPhotoUrl?: string | null;
  currentUserCountry?: string | null;
  currentUserAvatarId?: CeremonyAvatarId | string | null;
  currentUserProfileImageMode?: ProfileImageMode;
  currentUserCustomAvatarUrl?: string | null;
  onSignIn: () => void;
  onRefresh: () => void;
  onClose: () => void;
}

export function LeaderboardModal({
  entries,
  loading,
  error,
  errorCode = null,
  modalSyncStatus = 'live',
  profile,
  isSignedIn,
  currentUserPhotoUrl,
  currentUserCountry,
  currentUserAvatarId,
  currentUserProfileImageMode,
  currentUserCustomAvatarUrl,
  onSignIn,
  onRefresh,
  onClose,
}: LeaderboardModalProps) {
  const { t, languageMeta } = useLanguage();
  const topEntries = [...entries]
    .sort(compareLeaderboardEntriesClient)
    .slice(0, LEADERBOARD_TOP_LIMIT);
  const hasSyncError =
    Boolean(error) ||
    Boolean(errorCode) ||
    modalSyncStatus === 'error' ||
    modalSyncStatus === 'offline';
  const showEmptyState = !loading && !hasSyncError && topEntries.length === 0;
  const showBlockingError = hasSyncError && topEntries.length === 0;
  const formattedErrorLabel = errorCode
    ? `${errorCode}${error && !error.includes(errorCode) ? `: ${error}` : ''}`
    : error || (modalSyncStatus === 'offline' ? t.syncOffline : t.retry);

  const isSelfInTop10 = topEntries.some((e) => e.userId === profile.uid);
  const hasCompletedAtLeastOneRun = (profile.runsCompleted ?? 0) >= 1 && profile.bestScore > 0;
  const showPinnedOutsideCard = isSignedIn && hasCompletedAtLeastOneRun && !isSelfInTop10;

  return (
    <div
      data-testid="leaderboard-modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="absolute inset-0 z-30 flex items-center justify-center bg-black/65 p-2.5 sm:p-3.5"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t.leaderboardTitle}
        dir={languageMeta.dir}
        className="w-full max-w-lg max-h-[88%] flex flex-col rounded-3xl bg-[#261409] border-2 border-[#16a34a] p-3.5 sm:p-5 shadow-2xl"
      >
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <Trophy className="w-5 h-5 sm:w-6 sm:h-6 text-[#4ade80] shrink-0" />
            <div className="min-w-0 flex-1">
              <h2
                data-testid="leaderboard-title"
                className="font-laser uppercase text-[clamp(0.76rem,3.2vw,1.35rem)] tracking-wide text-[#fef3c7] leading-tight whitespace-nowrap"
              >
                {t.leaderboardTitle}
              </h2>
              <p className="text-xs text-[#86efac]" data-testid="leaderboard-subtitle">
                {t.leaderboardSub}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              aria-label={t.close}
              onClick={onClose}
              className="w-9 h-9 rounded-xl bg-[#1a0d05] border border-[#78350f] flex items-center justify-center text-[#fde68a] cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {!isSignedIn && (
          <div className="mb-3 p-3 rounded-2xl bg-[#1a0d05] border border-[#38bdf8]/60 flex items-center justify-between gap-3">
            <span className="text-xs text-[#e0f2fe]">
              {t.signInToSync}
            </span>
            <button
              type="button"
              onClick={onSignIn}
              className="px-3 py-1.5 rounded-lg bg-[#229ED9] hover:bg-[#38bdf8] text-white text-xs font-bold shrink-0 flex items-center gap-1.5 cursor-pointer"
            >
              <TelegramSvgIcon className="w-3.5 h-3.5" />
              <span>{t.signIn}</span>
            </button>
          </div>
        )}

        {hasSyncError && topEntries.length > 0 && (
          <div
            data-testid="leaderboard-inline-error"
            className="mb-2.5 px-3 py-2 rounded-xl bg-[#451a03]/80 border border-[#f97316]/60 flex items-center justify-between gap-2 text-[11px] text-[#fed7aa]"
          >
            <span className="min-w-0 break-words font-mono">{formattedErrorLabel}</span>
            <button
              type="button"
              data-testid="leaderboard-retry-btn"
              onClick={onRefresh}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#78350f] hover:bg-[#92400e] text-[#fef3c7] font-bold shrink-0 cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" />
              <span>{t.retry}</span>
            </button>
          </div>
        )}

        <div className="overflow-y-auto flex-1 space-y-2 pr-1">
          {showBlockingError ? (
            <div
              data-testid="leaderboard-error-state"
              className="py-8 px-3 text-center text-xs text-[#fca5a5]"
            >
              {errorCode && (
                <p
                  data-testid="leaderboard-error-code"
                  className="mb-1.5 inline-block px-2.5 py-1 rounded-lg bg-[#450a0a] border border-[#f87171]/40 font-mono text-[11px] font-bold text-[#fecaca]"
                >
                  {errorCode}
                </p>
              )}
              <p className="mb-3 break-words">{error || (modalSyncStatus === 'offline' ? t.syncOffline : t.retry)}</p>
              <button
                type="button"
                data-testid="leaderboard-retry-btn"
                onClick={onRefresh}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#381d0e] hover:bg-[#4a2613] border border-[#f97316]/60 text-[#fde68a] font-bold cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>{t.retry}</span>
              </button>
            </div>
          ) : showEmptyState ? (
            <div
              data-testid="leaderboard-empty-state"
              className="py-10 text-center text-sm text-[#fde68a]/80 px-3"
            >
              {t.noOnlineRuns}
            </div>
          ) : topEntries.length === 0 ? (
            <div
              data-testid="leaderboard-empty-state"
              className="py-10 text-center text-sm text-[#fde68a]/80 px-3"
            >
              {t.noOnlineRuns}
            </div>
          ) : (
            topEntries.map((entry, idx) => {
              const isMe = entry.userId === profile.uid;
              const resolvedAvatarId = entry.avatarId ?? null;
              const resolvedPhotoUrl =
                entry.photoUrl || (isMe ? (currentUserPhotoUrl ?? null) : null);
              const resolvedCountry =
                entry.country || (isMe ? (currentUserCountry ?? null) : null);

              const rowBannerClass =
                idx === 0
                  ? isMe
                    ? 'bg-gradient-to-r from-[#784b06] via-[#b47409] to-[#4e3004] border-[#38bdf8] shadow-[0_0_16px_rgba(56,189,248,0.45)] ring-1 ring-[#38bdf8]'
                    : 'bg-gradient-to-r from-[#784b06] via-[#b47409] to-[#4e3004] border-[#fde047] shadow-[0_4px_16px_rgba(250,204,21,0.28)]'
                  : idx === 1
                    ? isMe
                      ? 'bg-gradient-to-r from-[#334155] via-[#475569] to-[#1e293b] border-[#38bdf8] shadow-[0_0_16px_rgba(56,189,248,0.45)] ring-1 ring-[#38bdf8]'
                      : 'bg-gradient-to-r from-[#334155] via-[#475569] to-[#1e293b] border-[#e2e8f0] shadow-[0_4px_14px_rgba(226,232,240,0.2)]'
                    : idx === 2
                      ? isMe
                        ? 'bg-gradient-to-r from-[#6c2e12] via-[#9a3412] to-[#4a1d0b] border-[#38bdf8] shadow-[0_0_16px_rgba(56,189,248,0.45)] ring-1 ring-[#38bdf8]'
                        : 'bg-gradient-to-r from-[#6c2e12] via-[#9a3412] to-[#4a1d0b] border-[#fb923c] shadow-[0_4px_14px_rgba(251,146,60,0.22)]'
                      : isMe
                        ? 'bg-[#0c2438]/85 border-[#38bdf8] shadow-[0_0_14px_rgba(56,189,248,0.32)] ring-1 ring-[#38bdf8]/70'
                        : 'bg-[#1a0d05] border-[#78350f]/70';

              const medalBadgeClass =
                idx === 0
                  ? 'bg-gradient-to-b from-[#fef08a] to-[#eab308] text-[#231208] border border-[#fef9c3] shadow-sm'
                  : idx === 1
                    ? 'bg-gradient-to-b from-[#f8fafc] to-[#cbd5e1] text-[#0f172a] border border-white shadow-sm'
                    : idx === 2
                      ? 'bg-gradient-to-b from-[#fed7aa] to-[#ea580c] text-[#231208] border border-[#ffedd5] shadow-sm'
                      : isMe
                        ? 'bg-[#1e293b] text-[#38bdf8] border border-[#38bdf8]/60'
                        : 'bg-[#2c180b] text-[#fde68a] border border-[#78350f]/60';

              const avatarRingClass =
                isMe
                  ? 'border-[#38bdf8]'
                  : idx === 0
                    ? 'border-[#fde047]'
                    : idx === 1
                      ? 'border-[#e2e8f0]'
                      : idx === 2
                        ? 'border-[#fb923c]'
                        : 'border-[#78350f]';

              const scoreColorClass =
                idx === 0
                  ? 'text-[#fef08a]'
                  : idx === 1
                    ? 'text-[#f8fafc]'
                    : idx === 2
                      ? 'text-[#fed7aa]'
                      : isMe
                        ? 'text-[#38bdf8]'
                        : 'text-[#fde047]';

              return (
                  <div
                    key={entry.userId}
                    data-testid="leaderboard-row"
                    data-rank={idx + 1}
                    className={`flex items-center justify-between gap-2 sm:gap-2.5 px-2.5 sm:px-3 py-2 sm:py-2.5 rounded-2xl border ${rowBannerClass}`}
                  >
                    <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 flex-1">
                      <span
                        data-testid="leaderboard-rank-number"
                        aria-label={`Rank ${idx + 1}`}
                        className={`w-7 h-7 sm:w-8 sm:h-8 rounded-xl flex items-center justify-center shrink-0 font-laser tracking-normal text-base sm:text-lg font-bold leading-none tabular-nums ${medalBadgeClass}`}
                      >
                        {idx + 1}
                      </span>

                      <LeaderboardAvatar
                        profileImageMode={entry.profileImageMode}
                        avatarId={resolvedAvatarId}
                        customAvatarUrl={entry.customAvatarUrl}
                        photoUrl={resolvedPhotoUrl}
                        name={entry.runnerName}
                        ringClass={avatarRingClass}
                      />

                      <div className="flex flex-col justify-center min-w-0 flex-1 gap-0.5">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            className="text-[14px] sm:text-[15px] font-extrabold text-[#fffbeb] leading-tight drop-shadow-[0_1px_2px_rgba(0,0,0,0.65)] truncate"
                            data-testid="leaderboard-player-name"
                          >
                            {entry.runnerName}
                          </span>
                          {isMe && (
                            <span
                              data-testid="leaderboard-self-badge"
                              className="px-1.5 py-0.5 rounded-md bg-[#0284c7] text-[10px] font-black text-white tracking-wider uppercase shrink-0 leading-none shadow-sm"
                            >
                              YOU
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 min-w-0">
                          <LeaderboardCountryFlag country={resolvedCountry} />
                          {resolvedCountry && (
                            <span className="text-[11px] font-semibold text-[#fef3c7]/85 leading-none truncate">
                              {resolvedCountry}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div
                      data-testid="leaderboard-player-score"
                      className={`text-lg sm:text-xl font-black tracking-tight tabular-nums shrink-0 pl-1 drop-shadow-[0_1px_2px_rgba(0,0,0,0.6)] ${scoreColorClass}`}
                    >
                      {entry.score}
                    </div>
                  </div>
              );
            })
          )}
        </div>

        {/* Footer unranked notice for 0-run players */}
        {isSignedIn && (profile.runsCompleted ?? 0) < 1 && topEntries.length > 0 && (
          <div
            data-testid="leaderboard-unranked-notice"
            className="mt-3 px-3 py-2 rounded-xl bg-[#1a0d05]/95 border border-[#78350f] text-center text-[11px] text-[#fde68a] shadow-inner shrink-0"
          >
            {t.finishRunToRank}
          </div>
        )}

        {/* Footer pinned card for qualified players ranked outside Top 10 */}
        {showPinnedOutsideCard && (
          <div
            data-testid="leaderboard-pinned-self-row"
            className="mt-3 pt-2.5 border-t border-[#78350f]/80 flex flex-col gap-1.5 shrink-0"
          >
            <div className="flex items-center justify-between text-[11px] font-bold text-[#94a3b8] px-1">
              <span>YOUR STANDING</span>
              <span className="font-mono text-[#38bdf8]">Rank #11+</span>
            </div>
            <div className="flex items-center justify-between gap-2 sm:gap-2.5 px-2.5 sm:px-3 py-2 rounded-2xl border bg-[#0c2438]/85 border-[#38bdf8] shadow-[0_0_14px_rgba(56,189,248,0.25)] ring-1 ring-[#38bdf8]/60">
              <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 flex-1">
                <span
                  data-testid="leaderboard-pinned-rank-number"
                  aria-label="Rank 11+"
                  className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl flex items-center justify-center shrink-0 font-laser tracking-normal text-xs sm:text-sm font-bold leading-none tabular-nums bg-[#1e293b] text-[#38bdf8] border border-[#38bdf8]/60"
                >
                  11+
                </span>
                <LeaderboardAvatar
                  profileImageMode={currentUserProfileImageMode ?? 'preset'}
                  avatarId={currentUserAvatarId ?? null}
                  customAvatarUrl={currentUserCustomAvatarUrl ?? null}
                  photoUrl={currentUserPhotoUrl ?? null}
                  name={profile.displayName}
                  ringClass="border-[#38bdf8]"
                />
                <div className="flex flex-col justify-center min-w-0 flex-1 gap-0.5">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-[14px] sm:text-[15px] font-extrabold text-[#fffbeb] leading-tight truncate">
                      {profile.displayName}
                    </span>
                    <span className="px-1.5 py-0.5 rounded-md bg-[#0284c7] text-[10px] font-black text-white tracking-wider uppercase shrink-0 leading-none shadow-sm">
                      YOU
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 min-w-0">
                    <LeaderboardCountryFlag country={currentUserCountry ?? null} />
                    {currentUserCountry && (
                      <span className="text-[11px] font-semibold text-[#fef3c7]/85 leading-none truncate">
                        {currentUserCountry}
                      </span>
                    )}
                  </div>
                </div>
              </div>
              <div
                data-testid="leaderboard-pinned-player-score"
                className="text-lg sm:text-xl font-black tracking-tight tabular-nums shrink-0 pl-1 text-[#38bdf8] drop-shadow-[0_1px_2px_rgba(0,0,0,0.6)]"
              >
                {profile.bestScore}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}


interface SettingsModalProps {
  muted: boolean;
  sfxVolume: number;
  musicStatus: MusicSlotStatus;
  graphicsQuality?: GraphicsQualityPreference;
  activeGraphicsTier?: DevicePerformanceTier;
  isSignedIn?: boolean;
  accountLabel?: string | null;
  onToggleMute: () => void;
  onSfxVolumeChange: (v: number) => void;
  onMusicVolumeChange: (v: number) => void;
  onGraphicsQualityChange?: (pref: GraphicsQualityPreference) => void;
  onLoadMusicFile: (file: File) => void;
  onLoadMusicUrl: (url: string) => void;
  onClearMusic: () => void;
  onResetProgress: () => Promise<void>;
  onSignOut?: () => Promise<void>;
  onClose: () => void;
}

export function SettingsModal({
  muted,
  sfxVolume,
  musicStatus,
  graphicsQuality = 'auto',
  activeGraphicsTier = 'high',
  isSignedIn = false,
  accountLabel = null,
  onToggleMute,
  onSfxVolumeChange,
  onMusicVolumeChange,
  onGraphicsQualityChange,
  onResetProgress,
  onSignOut,
  onClose,
}: SettingsModalProps) {
  const { language, languageMeta, t, setLanguage } = useLanguage();
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetBusy, setResetBusy] = useState(false);
  const [resetMessage, setResetMessage] = useState<'success' | 'error' | null>(null);
  const [resetErrorDetail, setResetErrorDetail] = useState<string | null>(null);
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const [signOutBusy, setSignOutBusy] = useState(false);

  const handleCloseResetDialog = () => {
    if (resetBusy) return;
    audioManager.playMenuClick();
    setConfirmReset(false);
  };

  const handleCloseSignOutDialog = () => {
    if (signOutBusy) return;
    audioManager.playMenuClick();
    setConfirmSignOut(false);
  };

  const handleConfirmSignOut = async () => {
    if (!onSignOut || signOutBusy) return;
    setSignOutBusy(true);
    try {
      await onSignOut();
      setConfirmSignOut(false);
    } finally {
      setSignOutBusy(false);
    }
  };

  useEffect(() => {
    if (!confirmReset && !confirmSignOut) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        if (confirmSignOut && !signOutBusy) {
          e.preventDefault();
          e.stopPropagation();
          setConfirmSignOut(false);
        } else if (confirmReset && !resetBusy) {
          e.preventDefault();
          e.stopPropagation();
          setConfirmReset(false);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [confirmReset, resetBusy, confirmSignOut, signOutBusy]);

  const handleConfirmReset = async () => {
    if (resetBusy) return;
    setResetBusy(true);
    setResetMessage(null);
    setResetErrorDetail(null);
    try {
      await onResetProgress();
      setConfirmReset(false);
      setResetMessage('success');
    } catch (err) {
      console.error('[settings] Reset progress failed:', err);
      let detail: string | null = null;
      if (err instanceof ResetProgressError) {
        const parts = [
          err.status ? `HTTP ${err.status}` : null,
          err.code && err.code !== `HTTP ${err.status}` ? err.code : null,
        ].filter(Boolean);
        detail = parts.length > 0 ? parts.join(' · ') : err.message || null;
      } else if (err instanceof Error && err.message.trim()) {
        detail = err.message.trim();
      }
      setResetErrorDetail(detail);
      setResetMessage('error');
    } finally {
      setResetBusy(false);
    }
  };

  return (
    <div
      data-testid="settings-modal-backdrop"
      onClick={(e) => {
        if (
          e.target === e.currentTarget &&
          !confirmReset &&
          !confirmSignOut &&
          !resetBusy &&
          !signOutBusy
        ) {
          onClose();
        }
      }}
      className="absolute inset-0 z-30 flex items-center justify-center bg-black/65 p-3.5"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t.settings}
        dir={languageMeta.dir}
        className="w-full max-w-md max-h-[88%] overflow-y-auto rounded-3xl bg-[#261409] border-2 border-[#f59e0b] p-5 shadow-2xl"
      >
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Settings className="w-5 h-5 text-[#facc15]" />
            <h2 className="font-laser uppercase text-2xl text-[#fde047]">{t.settingsTitle}</h2>
          </div>
          <button
            type="button"
            aria-label={t.close}
            onClick={onClose}
            className="w-9 h-9 rounded-xl bg-[#1a0d05] border border-[#78350f] flex items-center justify-center text-[#fde68a] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-4">
          {/* Language Selection */}
          <div
            data-testid="language-picker"
            className="bg-[#1a0d05] border border-[#78350f] rounded-2xl p-3 space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-bold text-[#fef3c7] flex items-center gap-1.5">
                <Globe className="w-4 h-4 text-[#facc15] shrink-0" />
                <span>{t.languageLabel}</span>
              </span>
              <span className="text-xs font-semibold text-[#fde68a]/85 flex items-center gap-1.5">
                <CountryFlagIcon
                  isoCode={languageMeta.isoCode}
                  fallbackEmoji={languageMeta.flag}
                  label={languageMeta.englishName}
                  className="w-4 h-3 rounded-[2px] object-cover ring-1 ring-white/25 shrink-0"
                  emojiClassName="text-sm leading-none shrink-0"
                />
                <span>{languageMeta.label}</span>
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {LANGUAGE_OPTIONS.map((opt, idx) => {
                const isSelected = language === opt.code;
                const isOddLast =
                  LANGUAGE_OPTIONS.length % 2 === 1 && idx === LANGUAGE_OPTIONS.length - 1;
                return (
                  <button
                    key={opt.code}
                    type="button"
                    data-testid={`language-option-${opt.code}`}
                    aria-pressed={isSelected}
                    onClick={() => setLanguage(opt.code)}
                    className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                      isOddLast ? 'col-span-2 justify-center' : ''
                    } ${
                      isSelected
                        ? 'bg-[#3a1d0d] border-[#facc15] text-[#fde047] shadow-[0_0_0_1px_rgba(250,204,21,0.35)]'
                        : 'bg-[#261409] hover:bg-[#331a0c] border-[#78350f] text-[#fef3c7]'
                    }`}
                  >
                    <CountryFlagIcon
                      isoCode={opt.isoCode}
                      fallbackEmoji={opt.flag}
                      label={opt.englishName}
                      className="w-5 h-3.5 rounded-[3px] object-cover ring-1 ring-white/30 shadow-sm shrink-0"
                      emojiClassName="text-base leading-none shrink-0"
                    />
                    <span className="truncate">{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between bg-[#1a0d05] border border-[#78350f] rounded-2xl p-3">
            <span className="text-sm font-bold text-[#fef3c7]">{t.masterAudio}</span>
            <button
              type="button"
              onClick={onToggleMute}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                muted ? 'bg-[#991b1b] text-white' : 'bg-[#15803d] text-white'
              }`}
            >
              {muted ? t.muted : t.active}
            </button>
          </div>

          <div className="bg-[#1a0d05] border border-[#78350f] rounded-2xl p-3">
            <label htmlFor="sfx-vol" className="flex justify-between text-xs font-bold text-[#fde68a] mb-1.5">
              <span>{t.spatialSfxVolume}</span>
              <span className="tabular-nums">{Math.round(sfxVolume * 100)}%</span>
            </label>
            <input
              id="sfx-vol"
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={sfxVolume}
              onChange={(e) => onSfxVolumeChange(Number(e.target.value))}
              className="w-full accent-[#f59e0b]"
            />
          </div>

          {/* Game Soundtrack Volume */}
          <div
            data-testid="settings-soundtrack-section"
            className="bg-[#1a0d05] border border-[#92400e] rounded-2xl p-3.5 space-y-2.5"
          >
            <div className="text-xs font-bold text-[#fde047] flex items-center gap-1.5">
              <Music className="w-3.5 h-3.5" />
              <span>{t.soundtrackSlotTitle}</span>
            </div>

            <div>
              <label htmlFor="music-vol" className="flex justify-between text-xs font-bold text-[#fde68a] mb-1">
                <span>{t.musicVolume}</span>
                <span className="tabular-nums">{Math.round(musicStatus.volume * 100)}%</span>
              </label>
              <input
                id="music-vol"
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={musicStatus.volume}
                onChange={(e) => onMusicVolumeChange(Number(e.target.value))}
                className="w-full accent-[#16a34a]"
              />
            </div>
          </div>

          {/* Adaptive Graphics Quality Selector */}
          {onGraphicsQualityChange && (
            <div
              data-testid="settings-graphics-section"
              className="bg-[#1a0d05] border border-[#78350f] rounded-2xl p-3 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-bold text-[#fef3c7] flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-[#facc15] shrink-0" />
                  <span>{t.graphicsQualityLabel}</span>
                </span>
                {graphicsQuality === 'auto' && (
                  <span className="text-[11px] font-semibold text-[#fde68a]/80">
                    {activeGraphicsTier === 'low'
                      ? t.graphicsLow
                      : activeGraphicsTier === 'mid'
                        ? t.graphicsMid
                        : t.graphicsHigh}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {(
                  [
                    { id: 'auto', label: t.graphicsAuto },
                    { id: 'low', label: t.graphicsLow },
                    { id: 'mid', label: t.graphicsMid },
                    { id: 'high', label: t.graphicsHigh },
                  ] as const
                ).map((opt) => {
                  const selected = graphicsQuality === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      data-testid={`graphics-option-${opt.id}`}
                      aria-pressed={selected}
                      onClick={() => {
                        audioManager.playMenuClick();
                        onGraphicsQualityChange(opt.id);
                      }}
                      className={`py-2 px-1.5 rounded-xl border text-[11px] font-bold transition-colors cursor-pointer truncate ${
                        selected
                          ? 'bg-[#3a1d0d] border-[#facc15] text-[#fde047] shadow-[0_0_0_1px_rgba(250,204,21,0.35)]'
                          : 'bg-[#261409] hover:bg-[#331a0c] border-[#78350f] text-[#fef3c7]/90'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-[#fde68a]/75">
                {graphicsQuality === 'auto'
                  ? t.graphicsHintAuto
                  : graphicsQuality === 'low'
                    ? t.graphicsHintLow
                    : graphicsQuality === 'mid'
                      ? t.graphicsHintMid
                      : t.graphicsHintHigh}
              </p>
            </div>
          )}

          {/* Progress & Data Reset */}
          <div className="bg-[#1a0d05] border border-[#991b1b]/70 rounded-2xl p-3.5 space-y-2.5">
            <div className="text-xs font-bold text-[#fca5a5]">{t.progressAndData}</div>
            <p className="text-[11px] text-[#fde68a]/75">
              {t.resetWarningBody}
            </p>

            {resetMessage && !confirmReset && (
              <div
                data-testid="reset-progress-status"
                className={`text-xs font-bold ${
                  resetMessage === 'success' ? 'text-[#86efac]' : 'text-[#fca5a5]'
                }`}
              >
                {resetMessage === 'success' ? t.resetSuccess : t.resetFailed}
              </div>
            )}

            <button
              type="button"
              data-testid="reset-progress-trigger"
              onClick={() => {
                audioManager.playMenuClick();
                setResetMessage(null);
                setResetErrorDetail(null);
                setConfirmReset(true);
              }}
              className="w-full py-2 px-3 rounded-xl bg-[#7f1d1d]/80 hover:bg-[#991b1b] border border-[#ef4444]/60 text-xs font-bold text-[#fee2e2] flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{t.resetAllProgress}</span>
            </button>
          </div>

          {/* Account Sign-Out (shown only when buna_bolt_session exists) */}
          {isSignedIn && onSignOut && (
            <div
              data-testid="settings-signout-section"
              className="bg-[#1a0d05] border border-[#991b1b]/80 rounded-2xl p-3.5 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#fca5a5]">Account</span>
                {accountLabel && (
                  <span className="text-[11px] font-semibold text-[#fde68a]/80 truncate max-w-[65%]">
                    {accountLabel}
                  </span>
                )}
              </div>
              <button
                type="button"
                data-testid="settings-signout-trigger"
                onClick={() => {
                  audioManager.playMenuClick();
                  setConfirmSignOut(true);
                }}
                className="w-full min-h-[42px] py-2.5 px-3 rounded-xl bg-[#dc2626] hover:bg-[#ef4444] active:scale-[0.98] border border-[#fca5a5]/60 text-xs font-extrabold uppercase tracking-wide text-white flex items-center justify-center gap-1.5 cursor-pointer shadow-md"
              >
                <LogOut className="w-4 h-4 shrink-0" />
                <span>Sign-Out</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Warning Pop-up Dialog for Reset All Progress */}
      {confirmReset && (
        <div
          data-testid="reset-warning-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              handleCloseResetDialog();
            }
          }}
          className="animate-modal-backdrop-in absolute inset-0 z-40 flex items-center justify-center bg-black/75 p-4"
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="reset-warning-title"
            aria-describedby="reset-warning-desc"
            dir={languageMeta.dir}
            data-testid="reset-warning-dialog"
            className="animate-modal-pop-in w-full max-w-[320px] rounded-2xl bg-[#220e0b] border-2 border-[#ef4444] p-5 shadow-[0_20px_50px_rgba(0,0,0,0.8),0_0_26px_rgba(239,68,68,0.28)] space-y-4 text-center"
          >
            <div className="flex flex-col items-center gap-2.5">
              <div className="w-14 h-14 rounded-2xl bg-[#450a0a]/90 border-2 border-[#f59e0b]/90 flex items-center justify-center shadow-[0_0_18px_rgba(245,158,11,0.3)]">
                <AlertTriangle className="w-8 h-8 text-[#facc15]" />
              </div>
              <h3
                id="reset-warning-title"
                className="font-laser uppercase text-xl leading-tight text-[#fca5a5]"
              >
                {t.resetAllProgress}
              </h3>
            </div>

            <div className="rounded-xl bg-[#140705] border border-[#991b1b]/75 p-3 space-y-1.5">
              <p id="reset-warning-desc" className="text-xs font-semibold text-[#fecaca] leading-snug">
                {t.resetConfirmPrompt}
              </p>
              <p className="text-[11px] text-[#fde68a]/80 leading-snug">
                {t.resetWarningBody}
              </p>
              {resetMessage === 'error' && (
                <p
                  data-testid="reset-progress-error-detail"
                  className="text-[11px] font-bold text-[#f87171] pt-1"
                >
                  {t.resetFailed}
                  {resetErrorDetail ? ` (${resetErrorDetail})` : ''}
                </p>
              )}
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                data-testid="reset-progress-cancel"
                disabled={resetBusy}
                onClick={handleCloseResetDialog}
                className="flex-1 py-2.5 px-3 rounded-xl bg-[#2b170b] hover:bg-[#3d2110] disabled:opacity-60 border border-[#78350f] text-xs font-bold text-[#fde68a] cursor-pointer"
              >
                {t.cancel}
              </button>
              <button
                type="button"
                data-testid="reset-progress-confirm"
                disabled={resetBusy}
                onClick={handleConfirmReset}
                className="flex-1 py-2.5 px-3 rounded-xl bg-[#dc2626] hover:bg-[#ef4444] disabled:opacity-60 border border-[#fca5a5]/50 text-xs font-extrabold text-white flex items-center justify-center gap-1.5 cursor-pointer shadow-md"
              >
                {resetBusy ? (
                  <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin" />
                ) : (
                  <Trash2 className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>{resetBusy ? t.resetting : t.confirmReset}</span>
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Confirmation Pop-up Box for Sign-Out */}
      {confirmSignOut && (
        <div
          data-testid="signout-confirm-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              handleCloseSignOutDialog();
            }
          }}
          className="animate-modal-backdrop-in absolute inset-0 z-40 flex items-center justify-center bg-black/75 p-4"
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="signout-confirm-title"
            aria-describedby="signout-confirm-desc"
            dir={languageMeta.dir}
            data-testid="signout-confirm-dialog"
            className="animate-modal-pop-in w-full max-w-[320px] rounded-2xl bg-[#220e0b] border-2 border-[#ef4444] p-5 shadow-[0_20px_50px_rgba(0,0,0,0.8),0_0_26px_rgba(239,68,68,0.28)] space-y-4 text-center"
          >
            <div className="flex flex-col items-center gap-2.5">
              <div className="w-14 h-14 rounded-2xl bg-[#450a0a]/90 border-2 border-[#ef4444]/85 flex items-center justify-center shadow-[0_0_18px_rgba(239,68,68,0.3)]">
                <LogOut className="w-7 h-7 text-[#fca5a5]" />
              </div>
              <h3
                id="signout-confirm-title"
                className="font-laser uppercase text-xl leading-tight text-[#fca5a5]"
              >
                Sign Out?
              </h3>
            </div>

            <div className="rounded-xl bg-[#140705] border border-[#991b1b]/75 p-3">
              <p id="signout-confirm-desc" className="text-xs font-semibold text-[#fecaca] leading-relaxed">
                Are you sure you want to sign out of your Buna Bolt account? You can sign back in anytime using your Telegram account.
              </p>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                data-testid="signout-confirm-cancel"
                disabled={signOutBusy}
                onClick={handleCloseSignOutDialog}
                className="flex-1 min-h-[42px] py-2.5 px-3 rounded-xl bg-[#2b170b] hover:bg-[#3d2110] disabled:opacity-60 border border-[#78350f] text-xs font-bold text-[#fde68a] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                data-testid="signout-confirm-btn"
                disabled={signOutBusy}
                onClick={handleConfirmSignOut}
                className="flex-1 min-h-[42px] py-2.5 px-3 rounded-xl bg-[#dc2626] hover:bg-[#ef4444] disabled:opacity-60 border border-[#fca5a5]/50 text-xs font-extrabold text-white flex items-center justify-center gap-1.5 cursor-pointer shadow-md"
              >
                <LogOut className="w-3.5 h-3.5 shrink-0" />
                <span>{signOutBusy ? 'Signing Out...' : 'Sign Out'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

interface MeModalProps {
  profile: PlayerProfile;
  subscribeWardrobeHead?: (listener: (projection: WardrobeHeadProjection | null) => void) => () => void;
  onSelectRunner: (id: RunnerId) => void;
  onPreviewRunner: (id: RunnerId, outfitId?: RunnerOutfitId) => void;
  onUnlockOutfit: (runnerId: RunnerId, outfitId: RunnerOutfitId) => boolean;
  onEquipOutfit: (runnerId: RunnerId, outfitId: RunnerOutfitId) => boolean;
  onUpgradePowerUp: (type: PowerUpType) => void;
  onPurchaseUpgrade: (key: UpgradeTrackKey) => void;
  onPurchaseSurpriseBox: () => SurpriseBoxReward | null;
  onOpenFreeSurpriseBox: () => SurpriseBoxReward | null;
  onClose: () => void;
}

type MeTab = 'characters' | 'powerups' | 'upgrades' | 'surprise_box';

type PurchasePromptTarget =
  | {
      kind: 'character';
      runnerId: RunnerId;
      name: string;
      amharicTag: string;
      shirtColor: number;
      pantsColor: number;
      accentColor: number;
    }
  | {
      kind: 'powerup';
      type: PowerUpType;
      name: string;
      amharic: string;
      nextLevel: number;
      currentDuration: number;
      nextDuration: number;
    }
  | {
      kind: 'upgrade';
      key: UpgradeTrackKey;
      name: string;
      nextTier: number;
      ruleLabel: string;
    }
  | {
      kind: 'surprise_box';
      name: string;
    };

interface PurchasePromptState {
  mode: 'confirm' | 'insufficient';
  currency: 'sini' | 'rekebot';
  cost: number;
  currentBalance: number;
  missing: number;
  target: PurchasePromptTarget;
}

function toHexColor(num: number): string {
  return `#${num.toString(16).padStart(6, '0')}`;
}

const POWERUPS_CONFIG: readonly {
  type: PowerUpType;
  name: string;
  amharic: string;
  tagline: string;
}[] = [
  {
    type: 'buna_magnet',
    name: 'Magnet Tena Adam',
    amharic: 'ማግኔት ጤና አዳም',
    tagline: 'Draws all Sini cups across all 3 lanes automatically',
  },
  {
    type: 'jebena_boost',
    name: 'Jebena Nitro',
    amharic: 'ጀበና ናይትሮ',
    tagline: 'Invincible transparent sprint phasing through obstacles',
  },
  {
    type: 'teff_shield',
    name: 'Sefed',
    amharic: 'ሰፌድ',
    tagline: 'Blocks 1 obstacle crash without spilling your hot coffee',
  },
];

function getRarityStyle(rarity: SurpriseBoxRarity) {
  switch (rarity) {
    case 'legendary':
      return {
        cardBorder: 'border-2 border-[#f59e0b] shadow-[0_0_35px_rgba(245,158,11,0.6)] ring-2 ring-[#fde047]/60',
        badgeBg: 'bg-gradient-to-r from-[#b45309] to-[#d97706] text-[#fff8eb]',
        glowText: 'text-[#fde047]',
        label: 'LEGENDARY',
      };
    case 'epic':
      return {
        cardBorder: 'border-2 border-[#ec4899] shadow-[0_0_28px_rgba(236,72,153,0.5)]',
        badgeBg: 'bg-[#be185d] text-white',
        glowText: 'text-[#f472b6]',
        label: 'EPIC',
      };
    case 'rare':
      return {
        cardBorder: 'border-2 border-[#a855f7] shadow-[0_0_24px_rgba(168,85,247,0.45)]',
        badgeBg: 'bg-[#7e22ce] text-white',
        glowText: 'text-[#c084fc]',
        label: 'RARE',
      };
    case 'uncommon':
      return {
        cardBorder: 'border-2 border-[#38bdf8] shadow-[0_0_20px_rgba(56,189,248,0.35)]',
        badgeBg: 'bg-[#0369a1] text-white',
        glowText: 'text-[#7dd3fc]',
        label: 'UNCOMMON',
      };
    default:
      return {
        cardBorder: 'border-2 border-[#d97706] shadow-[0_0_15px_rgba(217,119,6,0.25)]',
        badgeBg: 'bg-[#78350f] text-[#fef3c7]',
        glowText: 'text-[#fcd34d]',
        label: 'COMMON',
      };
  }
}

const SURPRISE_BOX_TEASERS: readonly string[] = [
  "Dare to untie the Agelgel? Even Auntie won't spoil this!",
  "Lift the raw-hide straps and see what's tucked inside.",
  'One stitched Agelgel stands between you and pure buna glory.',
  "Spend 300 Sini on an Agelgel. Pretend you're totally responsible.",
];

function OutfitThumbnailPreview({
  runnerId,
  outfit,
  className,
}: {
  runnerId: RunnerId;
  outfit: ReturnType<typeof getOutfitDefinition>;
  className: string;
}) {
  const thumbnailUrl = React.useMemo(
    () => getOutfitThumbnailDataUrl(runnerId, outfit.id),
    [runnerId, outfit.id],
  );
  const backdropClass =
    outfit.thumbnailBackdrop === 'warm_cream' ? 'bg-[#ebd9bc]' : 'bg-[#1f1008]';

  return (
    <div
      className={`relative overflow-hidden flex items-center justify-center p-0.5 ${backdropClass} ${className}`}
    >
      {thumbnailUrl ? (
        <img
          src={thumbnailUrl}
          alt=""
          aria-hidden="true"
          draggable={false}
          className="w-full h-full object-contain pointer-events-none select-none"
        />
      ) : (
        <svg
          viewBox="0 0 36 36"
          aria-hidden="true"
          className="w-full h-full pointer-events-none select-none"
        >
          {/* Fallback garment silhouette when Canvas 2D is unavailable */}
          <path
            d="M12 20h12l1.5 11H20l-2-7-2 7h-5.5L12 20Z"
            fill={toHexColor(outfit.pantsColor)}
            stroke="#1a0d05"
            strokeWidth="1.2"
          />
          <path
            d="M13 6h10l5 6-3 3-2-2v8H13v-8l-2 2-3-3 5-6Z"
            fill={toHexColor(outfit.shirtColor)}
            stroke="#1a0d05"
            strokeWidth="1.2"
          />
          <path
            d="M14 9l8 9"
            stroke={toHexColor(outfit.accentColor)}
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <rect x="10.5" y="31.5" width="6" height="2.6" rx="1" fill={toHexColor(outfit.accentColor)} />
          <rect x="19.5" y="31.5" width="6" height="2.6" rx="1" fill={toHexColor(outfit.accentColor)} />
        </svg>
      )}
    </div>
  );
}

export function MeModal({
  profile,
  subscribeWardrobeHead,
  onSelectRunner,
  onPreviewRunner,
  onUnlockOutfit,
  onEquipOutfit,
  onUpgradePowerUp,
  onPurchaseUpgrade,
  onPurchaseSurpriseBox,
  onOpenFreeSurpriseBox,
  onClose,
}: MeModalProps) {
  const { t, languageMeta } = useLanguage();
  const [activeTab, setActiveTab] = useState<MeTab>('characters');

  const initialIndex = Math.max(
    0,
    RUNNER_CHARACTERS.findIndex((c) => c.id === profile.selectedRunner),
  );
  const [previewIndex, setPreviewIndex] = useState(initialIndex);
  const initialChar = RUNNER_CHARACTERS[initialIndex] ?? RUNNER_CHARACTERS[0];
  const [previewOutfitId, setPreviewOutfitId] = useState<RunnerOutfitId>(() =>
    getEquippedOutfitId(profile, initialChar.id),
  );
  const [purchasePrompt, setPurchasePrompt] = useState<PurchasePromptState | null>(null);
  const [promptClosing, setPromptClosing] = useState(false);
  const promptCloseTimerRef = useRef<number | null>(null);
  const swipeStartX = useRef<number | null>(null);
  const swipeStartY = useRef<number | null>(null);
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const floatingNameRef = useRef<HTMLDivElement | null>(null);
  const latestHeadProjRef = useRef<WardrobeHeadProjection | null>(null);
  const stageMetricsRef = useRef({
    stageLeft: 0,
    stageTop: 0,
    stageWidth: 360,
    stageHeight: 360,
  });
  const labelSizeRef = useRef({ width: 132, height: 30 });

  // Surprise Box interaction state
  const [boxState, setBoxState] = useState<'idle' | 'opening' | 'reward'>('idle');
  const [lastReward, setLastReward] = useState<SurpriseBoxReward | null>(null);
  const [teaserIndex, setTeaserIndex] = useState(0);
  const visitedSurpriseBoxRef = useRef(false);

  const boxOpenTimerRef = useRef<number | null>(null);
  const clearPromptTimer = () => {
    if (promptCloseTimerRef.current !== null) {
      window.clearTimeout(promptCloseTimerRef.current);
      promptCloseTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      clearPromptTimer();
      if (boxOpenTimerRef.current !== null) {
        window.clearTimeout(boxOpenTimerRef.current);
        boxOpenTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (activeTab === 'characters') {
      prewarmOutfitThumbnails();
    }
  }, [activeTab]);

  const openPrompt = (prompt: PurchasePromptState) => {
    clearPromptTimer();
    setPromptClosing(false);
    setPurchasePrompt(prompt);
  };

  const closePrompt = () => {
    if (!purchasePrompt || promptClosing) return;
    setPromptClosing(true);
    clearPromptTimer();
    promptCloseTimerRef.current = window.setTimeout(() => {
      setPurchasePrompt(null);
      setPromptClosing(false);
      promptCloseTimerRef.current = null;
    }, 140);
  };

  const rotateSurpriseBoxTeaser = () => {
    if (!visitedSurpriseBoxRef.current) {
      visitedSurpriseBoxRef.current = true;
      setTeaserIndex(0);
      return;
    }
    setTeaserIndex((prev) => {
      const offset = 1 + Math.floor(Math.random() * (SURPRISE_BOX_TEASERS.length - 1));
      return (prev + offset) % SURPRISE_BOX_TEASERS.length;
    });
  };

  const char = RUNNER_CHARACTERS[previewIndex] ?? RUNNER_CHARACTERS[0];
  const unlocked = profile.unlockedRunners.includes(char.id);
  const selected = profile.selectedRunner === char.id;
  const canAffordRunner = profile.totalSini >= char.costSini;
  const missingSini = Math.max(0, char.costSini - profile.totalSini);
  const charOutfits = getRunnerOutfits(char.id);
  const equippedOutfitId = getEquippedOutfitId(profile, char.id);
  const previewOutfit = getOutfitDefinition(char.id, previewOutfitId);
  const previewOutfitOwned = isOutfitUnlocked(profile, char.id, previewOutfit.id);
  const canAffordOutfit = profile.totalRekebots >= previewOutfit.costRekebots;
  const missingRekebots = Math.max(0, previewOutfit.costRekebots - profile.totalRekebots);

  const stepCharacter = (delta: -1 | 1) => {
    clearPromptTimer();
    setPurchasePrompt(null);
    setPromptClosing(false);
    const nextIdx = (previewIndex + delta + RUNNER_CHARACTERS.length) % RUNNER_CHARACTERS.length;
    const nextChar = RUNNER_CHARACTERS[nextIdx] ?? RUNNER_CHARACTERS[0];
    setPreviewIndex(nextIdx);
    setPreviewOutfitId(getEquippedOutfitId(profile, nextChar.id));
  };

  const applyFloatingHeadPosition = useCallback((proj: WardrobeHeadProjection | null) => {
    const labelEl = floatingNameRef.current;
    if (!labelEl) return;
    if (proj && !proj.visible) {
      labelEl.style.opacity = '0';
      return;
    }
    const stageMetrics = stageMetricsRef.current;
    const labelSize = labelSizeRef.current;
    if (stageMetrics.stageWidth <= 0 || stageMetrics.stageHeight <= 0) return;

    const targetX = proj ? proj.x : stageMetrics.stageLeft + stageMetrics.stageWidth * 0.5;
    const targetY = proj
      ? proj.y
      : stageMetrics.stageTop + Math.max(labelSize.height + 10, stageMetrics.stageHeight * 0.16);
    const clamped = clampWardrobeHeadLabelPosition(targetX, targetY, {
      stageLeft: stageMetrics.stageLeft,
      stageTop: stageMetrics.stageTop,
      stageWidth: stageMetrics.stageWidth,
      stageHeight: stageMetrics.stageHeight,
      labelWidth: labelSize.width,
      labelHeight: labelSize.height,
    });
    labelEl.style.opacity = '1';
    labelEl.style.transform = `translate3d(${clamped.x.toFixed(1)}px, ${clamped.y.toFixed(1)}px, 0) translate(-50%, -100%)`;
  }, []);

  useLayoutEffect(() => {
    if (activeTab !== 'characters') return;
    const stageEl = stageRef.current;
    const overlayEl = overlayRef.current;
    if (!stageEl || !overlayEl) return;

    const measureStage = () => {
      const overlayRect = overlayEl.getBoundingClientRect();
      const stageRect = stageEl.getBoundingClientRect();
      stageMetricsRef.current = {
        stageLeft: stageRect.left - overlayRect.left,
        stageTop: stageRect.top - overlayRect.top,
        stageWidth: stageRect.width || stageEl.clientWidth || 360,
        stageHeight: stageRect.height || stageEl.clientHeight || 360,
      };
      applyFloatingHeadPosition(latestHeadProjRef.current);
    };

    measureStage();
    const ro = new ResizeObserver(measureStage);
    ro.observe(stageEl);
    ro.observe(overlayEl);
    window.addEventListener('resize', measureStage);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measureStage);
    };
  }, [activeTab, applyFloatingHeadPosition]);

  useLayoutEffect(() => {
    if (activeTab !== 'characters') return;
    const labelEl = floatingNameRef.current;
    if (!labelEl) return;
    labelSizeRef.current = {
      width: labelEl.offsetWidth || 132,
      height: labelEl.offsetHeight || 30,
    };
    applyFloatingHeadPosition(latestHeadProjRef.current);
  }, [activeTab, char.id, previewOutfit.id, previewOutfitOwned, unlocked, equippedOutfitId, applyFloatingHeadPosition]);

  useEffect(() => {
    if (activeTab !== 'characters') {
      latestHeadProjRef.current = null;
      return;
    }
    if (!subscribeWardrobeHead) {
      applyFloatingHeadPosition(null);
      return;
    }
    return subscribeWardrobeHead((proj) => {
      latestHeadProjRef.current = proj;
      applyFloatingHeadPosition(proj);
    });
  }, [activeTab, subscribeWardrobeHead, applyFloatingHeadPosition]);

  useEffect(() => {
    if (activeTab === 'characters') {
      onPreviewRunner(char.id, previewOutfit.id);
    }
  }, [activeTab, char.id, previewOutfit.id, onPreviewRunner]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (purchasePrompt) {
        if (e.code === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          closePrompt();
        }
        return;
      }
      if (activeTab !== 'characters') return;
      if (e.code === 'ArrowLeft') {
        e.preventDefault();
        stepCharacter(-1);
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        stepCharacter(1);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [activeTab, purchasePrompt, promptClosing]);

  const freeSurpriseBoxes = profile.freeSurpriseBoxes ?? 0;

  const handleOpenBox = () => {
    if (boxState === 'opening') return;
    const isFreeOpen = freeSurpriseBoxes > 0;
    if (!isFreeOpen && profile.totalSini < SURPRISE_BOX_COST_SINI) {
      audioManager.playMenuClick();
      openPrompt({
        mode: 'insufficient',
        currency: 'sini',
        cost: SURPRISE_BOX_COST_SINI,
        currentBalance: profile.totalSini,
        missing: Math.max(0, SURPRISE_BOX_COST_SINI - profile.totalSini),
        target: {
          kind: 'surprise_box',
          name: t.agelgelFullTitle,
        },
      });
      return;
    }
    audioManager.playMenuClick();
    setBoxState('opening');
    setLastReward(null);

    if (boxOpenTimerRef.current !== null) window.clearTimeout(boxOpenTimerRef.current);
    boxOpenTimerRef.current = window.setTimeout(() => {
      boxOpenTimerRef.current = null;
      const reward = isFreeOpen ? onOpenFreeSurpriseBox() : onPurchaseSurpriseBox();
      if (reward) {
        setLastReward(reward);
        setBoxState('reward');
        audioManager.playIntroCelebrate();
      } else {
        setBoxState('idle');
      }
    }, 700);
  };

  return (
    <div
      ref={overlayRef}
      role="dialog"
      aria-modal="true"
      aria-label={t.me}
      data-testid="me-wardrobe-overlay"
      onPointerDown={(e) => {
        if (activeTab !== 'characters') return;
        const target = e.target as HTMLElement | null;
        if (target?.closest('button')) return;
        swipeStartX.current = e.clientX;
        swipeStartY.current = e.clientY;
      }}
      onPointerUp={(e) => {
        if (activeTab !== 'characters') return;
        if (swipeStartX.current === null || swipeStartY.current === null) return;
        const dx = e.clientX - swipeStartX.current;
        const dy = e.clientY - swipeStartY.current;
        swipeStartX.current = null;
        swipeStartY.current = null;
        if (Math.abs(dx) >= 30 && Math.abs(dx) > Math.abs(dy)) {
          stepCharacter(dx < 0 ? 1 : -1);
        }
      }}
      onPointerCancel={() => {
        swipeStartX.current = null;
        swipeStartY.current = null;
      }}
      className="absolute inset-0 z-30 flex flex-col justify-between p-3 select-none"
    >
      {/* Top Header & Tab Submenu Bar */}
      <div
        dir={languageMeta.dir}
        className="rounded-2xl bg-[#261409]/95 border-2 border-[#f59e0b]/85 p-2.5 sm:p-3 shadow-xl space-y-2 shrink-0"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <User className="w-5 h-5 text-[#facc15] shrink-0" />
            <h2 className="font-laser uppercase text-xl text-[#fde047] leading-none">{t.meTitle}</h2>
          </div>

          <div className="flex items-center gap-2">
            {/* Balance chips */}
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[#1a0d05] border border-[#78350f] text-xs font-bold text-[#fde047] tabular-nums">
              <SiniSvgIcon className="w-3.5 h-3.5 shrink-0" />
              <span data-testid="me-sini-count">{profile.totalSini}</span>
            </div>
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[#1a0d05] border border-[#78350f] text-xs font-bold text-[#fbbf24] tabular-nums">
              <RekebotSvgIcon className="w-3.5 h-3.5 shrink-0" />
              <span data-testid="me-rekebot-count">{profile.totalRekebots}</span>
            </div>

            <button
              type="button"
              aria-label={t.close}
              onClick={onClose}
              className="w-8 h-8 rounded-xl bg-[#1a0d05] border border-[#78350f] flex items-center justify-center text-[#fde68a] hover:text-white shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Submenu Navigation Tabs */}
        <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-[#1a0d05]/90 border border-[#78350f]/80">
          <button
            type="button"
            data-testid="me-tab-characters"
            onClick={() => {
              audioManager.playMenuClick();
              setActiveTab('characters');
            }}
            className={`py-1.5 px-0.5 rounded-lg text-[10px] leading-tight font-bold flex flex-col items-center justify-center gap-0.5 text-center transition-all cursor-pointer ${
              activeTab === 'characters'
                ? 'bg-[#f59e0b] text-[#231208] shadow-md'
                : 'text-[#fde68a]/75 hover:text-[#fde68a] hover:bg-[#2c1507]'
            }`}
          >
            <User className="w-3.5 h-3.5 shrink-0" />
            <span className="whitespace-nowrap truncate max-w-full">{t.tabCharacters}</span>
          </button>

          <button
            type="button"
            data-testid="me-tab-powerups"
            onClick={() => {
              audioManager.playMenuClick();
              setActiveTab('powerups');
            }}
            className={`py-1.5 px-0.5 rounded-lg text-[10px] leading-tight font-bold flex flex-col items-center justify-center gap-0.5 text-center transition-all cursor-pointer ${
              activeTab === 'powerups'
                ? 'bg-[#f59e0b] text-[#231208] shadow-md'
                : 'text-[#fde68a]/75 hover:text-[#fde68a] hover:bg-[#2c1507]'
            }`}
          >
            <Zap className="w-3.5 h-3.5 shrink-0" />
            <span className="whitespace-nowrap truncate max-w-full">{t.tabPowerUps}</span>
          </button>

          <button
            type="button"
            data-testid="me-tab-upgrades"
            onClick={() => {
              audioManager.playMenuClick();
              setActiveTab('upgrades');
            }}
            className={`py-1.5 px-0.5 rounded-lg text-[10px] leading-tight font-bold flex flex-col items-center justify-center gap-0.5 text-center transition-all cursor-pointer ${
              activeTab === 'upgrades'
                ? 'bg-[#f59e0b] text-[#231208] shadow-md'
                : 'text-[#fde68a]/75 hover:text-[#fde68a] hover:bg-[#2c1507]'
            }`}
          >
            <UpgradesTabSvgIcon className="w-3.5 h-3.5 shrink-0" />
            <span className="whitespace-nowrap truncate max-w-full">{t.tabUpgrades}</span>
          </button>

          <button
            type="button"
            data-testid="me-tab-surprise-box"
            onClick={() => {
              audioManager.playMenuClick();
              if (activeTab !== 'surprise_box') {
                rotateSurpriseBoxTeaser();
              }
              setActiveTab('surprise_box');
            }}
            className={`py-1.5 px-0.5 rounded-lg text-[10px] leading-tight font-bold flex flex-col items-center justify-center gap-0.5 text-center transition-all cursor-pointer ${
              activeTab === 'surprise_box'
                ? 'bg-[#f59e0b] text-[#231208] shadow-md'
                : 'text-[#fde68a]/75 hover:text-[#fde68a] hover:bg-[#2c1507]'
            }`}
          >
            <AgelgelSvgIcon className="w-4 h-4 shrink-0" />
            <span className="whitespace-nowrap truncate max-w-full">{t.tabSurpriseBox}</span>
          </button>
        </div>
      </div>

      {/* SUBMENU 1: CHARACTERS (WARDROBE) */}
      {activeTab === 'characters' && (
        <>
          {/* Center 3D Runner Stage: Head-Anchored Outfit Label, Vertical Outfit Rail, and Lower Prev/Next Arrows */}
          <div
            ref={stageRef}
            data-testid="me-swipe-stage"
            className="relative flex-1 min-h-0 flex items-end justify-between pointer-events-none px-0.5 pb-2"
          >
            {/* Floating Outfit Name Projected Above Character Head */}
            <div
              ref={floatingNameRef}
              data-testid={`outfit-floating-name-${char.id}`}
              aria-live="polite"
              className="pointer-events-none absolute left-0 top-0 z-10 inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-[#261409]/92 border border-[#f59e0b]/90 shadow-[0_6px_18px_rgba(0,0,0,0.45)] text-[#fde047] font-extrabold text-xs tracking-wide whitespace-nowrap will-change-transform"
            >
              <span>{previewOutfit.name}</span>
              {!previewOutfitOwned && (
                <Lock className="w-3 h-3 text-[#fbbf24] shrink-0" />
              )}
              {unlocked && previewOutfit.id === equippedOutfitId && (
                <CheckCircle2 className="w-3 h-3 text-[#4ade80] shrink-0" />
              )}
            </div>

            {/* Compact Vertical Outfit Icon Rail (Right Flank, Clear of Carousel Arrows) */}
            <div
              dir="ltr"
              role="group"
              aria-label={t.outfitsLabel}
              data-testid={`outfit-vertical-rail-${char.id}`}
              className="pointer-events-auto absolute right-0.5 top-[calc(50%-24px)] -translate-y-1/2 z-10 flex flex-col items-center gap-3"
            >
              {charOutfits.map((outfit) => {
                const isPreview = outfit.id === previewOutfit.id;
                const isOwned = isOutfitUnlocked(profile, char.id, outfit.id);
                const isEquipped = unlocked && outfit.id === equippedOutfitId;

                return (
                  <button
                    key={outfit.id}
                    type="button"
                    data-testid={`outfit-pill-${char.id}-${outfit.id}`}
                    aria-label={outfit.name}
                    title={outfit.name}
                    aria-pressed={isPreview}
                    onClick={() => {
                      audioManager.playMenuClick();
                      setPreviewOutfitId(outfit.id);
                    }}
                    className={`relative w-12 h-12 rounded-2xl p-1 border-2 transition-all flex items-center justify-center cursor-pointer active:scale-95 ${
                      isPreview
                        ? 'bg-[#3a1d0e]/95 border-[#facc15] ring-2 ring-[#facc15]/45 shadow-[0_0_14px_rgba(250,204,21,0.35)] scale-105'
                        : 'bg-[#1a0d05]/92 border-[#78350f]/85 hover:border-[#d97706] shadow-md'
                    }`}
                  >
                    <OutfitThumbnailPreview
                      runnerId={char.id}
                      outfit={outfit}
                      className="w-9 h-9 rounded-xl shrink-0 border border-[#78350f]/80"
                    />

                    {/* Subtle Corner Status Badge */}
                    {isEquipped ? (
                      <span
                        aria-hidden="true"
                        className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-[#facc15] border border-[#231208] flex items-center justify-center shadow"
                      >
                        <CheckCircle2 className="w-2.5 h-2.5 text-[#231208]" />
                      </span>
                    ) : !isOwned ? (
                      <span
                        aria-hidden="true"
                        className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-[#261409] border border-[#f59e0b]/80 flex items-center justify-center shadow"
                      >
                        <Lock className="w-2.5 h-2.5 text-[#fde68a]" />
                      </span>
                    ) : (
                      <span
                        aria-hidden="true"
                        className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-[#22c55e] border border-[#14532d] shadow"
                      />
                    )}

                    {/* Micro Rekebot Cost Tag When Locked */}
                    {!isOwned && (
                      <span
                        aria-hidden="true"
                        className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 px-1.5 py-0.5 rounded-full bg-[#1a0d05] border border-[#f59e0b]/80 inline-flex items-center gap-0.5 text-[9px] font-extrabold text-[#fbbf24] leading-none tabular-nums shadow"
                      >
                        <RekebotSvgIcon className="w-2.5 h-2.5 shrink-0" />
                        <span>{outfit.costRekebots}</span>
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Lower-Left & Lower-Right Carousel Arrows */}
            <div dir="ltr" className="w-full flex items-center justify-between">
              <button
                type="button"
                data-testid="prev-runner-btn"
                aria-label="Previous Character"
                onClick={() => stepCharacter(-1)}
                className="pointer-events-auto w-10 h-10 rounded-full bg-[#261409]/85 hover:bg-[#3a1d0d] border border-[#f59e0b]/70 flex items-center justify-center text-[#fde047] shadow-lg cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>

              <button
                type="button"
                data-testid="next-runner-btn"
                aria-label="Next Character"
                onClick={() => stepCharacter(1)}
                className="pointer-events-auto w-10 h-10 rounded-full bg-[#261409]/85 hover:bg-[#3a1d0d] border border-[#f59e0b]/70 flex items-center justify-center text-[#fde047] shadow-lg cursor-pointer"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Bottom Runner Selector Card */}
          <div
            dir={languageMeta.dir}
            className="rounded-2xl bg-[#261409]/95 border-2 border-[#f59e0b] p-3.5 shadow-2xl space-y-2 shrink-0"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                {RUNNER_CHARACTERS.map((c, idx) => (
                  <button
                    key={c.id}
                    type="button"
                    aria-label={`Preview ${c.name}`}
                    data-testid={`runner-dot-${c.id}`}
                    onClick={() => {
                      clearPromptTimer();
                      setPurchasePrompt(null);
                      setPromptClosing(false);
                      setPreviewIndex(idx);
                      setPreviewOutfitId(getEquippedOutfitId(profile, c.id));
                    }}
                    className={`h-2 rounded-full transition-all cursor-pointer ${
                      idx === previewIndex ? 'w-6 bg-[#facc15]' : 'w-2 bg-[#78350f] hover:bg-[#b45309]'
                    }`}
                  />
                ))}
              </div>
              <span
                dir="ltr"
                className="text-[10px] font-semibold tabular-nums text-[#fde68a]/75"
              >
                {previewIndex + 1}/{RUNNER_CHARACTERS.length}
              </span>
            </div>

            <div
              data-testid={`runner-card-${char.id}`}
              className="flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <OutfitThumbnailPreview
                  runnerId={char.id}
                  outfit={previewOutfit}
                  className="w-10 h-10 rounded-xl shrink-0 border border-[#78350f]"
                />

                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span
                      data-testid="me-preview-name"
                      className="font-laser text-xl text-[#fff8eb] leading-tight"
                    >
                      {char.name}
                    </span>
                    <span className="text-xs font-bold text-[#fde68a]/85">{char.amharicTag}</span>
                  </div>
                  <p className="text-[11px] text-[#fde68a]/80 leading-snug line-clamp-2">
                    {char.tagline}
                  </p>
                </div>
              </div>

              {!unlocked ? (
                <button
                  type="button"
                  data-testid={`unlock-runner-${char.id}`}
                  onClick={() => {
                    audioManager.playMenuClick();
                    openPrompt({
                      mode: canAffordRunner ? 'confirm' : 'insufficient',
                      currency: 'sini',
                      cost: char.costSini,
                      currentBalance: profile.totalSini,
                      missing: missingSini,
                      target: {
                        kind: 'character',
                        runnerId: char.id,
                        name: char.name,
                        amharicTag: char.amharicTag,
                        shirtColor: char.shirtColor,
                        pantsColor: char.pantsColor,
                        accentColor: char.accentColor,
                      },
                    });
                  }}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold shrink-0 flex items-center gap-1 cursor-pointer transition-colors ${
                    canAffordRunner
                      ? 'bg-[#15803d] hover:bg-[#16a34a] border border-[#4ade80]/60 text-white'
                      : 'bg-[#292524] hover:bg-[#3a3432] border border-[#78350f]/80 text-[#fde68a]/85'
                  }`}
                >
                  <Lock className="w-3 h-3" />
                  <span>{char.costSini} {t.sini}</span>
                </button>
              ) : previewOutfit.id !== equippedOutfitId ? (
                previewOutfitOwned ? (
                  <button
                    type="button"
                    data-testid={`outfit-equip-${char.id}-${previewOutfit.id}`}
                    onClick={() => {
                      audioManager.playMenuClick();
                      onEquipOutfit(char.id, previewOutfit.id);
                    }}
                    className="px-3.5 py-2 rounded-xl bg-[#381d0e] hover:bg-[#4a2612] border border-[#f59e0b] text-xs font-extrabold text-[#fde047] shrink-0 cursor-pointer active:scale-95 transition-all"
                  >
                    {t.equip}
                  </button>
                ) : (
                  <button
                    type="button"
                    data-testid={`outfit-unlock-${char.id}-${previewOutfit.id}`}
                    disabled={!canAffordOutfit}
                    onClick={() => {
                      audioManager.playMenuClick();
                      onUnlockOutfit(char.id, previewOutfit.id);
                    }}
                    className={`px-3.5 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 shrink-0 transition-all tabular-nums ${
                      canAffordOutfit
                        ? 'bg-[#15803d] hover:bg-[#16a34a] border border-[#4ade80]/60 text-white shadow-md cursor-pointer active:scale-95'
                        : 'bg-[#292524] border border-[#78350f]/60 text-[#a8a29e] opacity-75 cursor-not-allowed'
                    }`}
                  >
                    <Lock className="w-3 h-3 shrink-0" />
                    <span>{t.unlockOutfit}</span>
                    <RekebotSvgIcon className="w-3.5 h-3.5 shrink-0" />
                    <span>{previewOutfit.costRekebots}</span>
                  </button>
                )
              ) : selected ? (
                <span
                  data-testid={`runner-status-${char.id}`}
                  className="px-3.5 py-2 rounded-xl bg-[#f59e0b] text-[#231208] text-xs font-extrabold shrink-0"
                >
                  {t.active}
                </span>
              ) : (
                <button
                  type="button"
                  data-testid={`select-runner-${char.id}`}
                  onClick={() => {
                    clearPromptTimer();
                    setPurchasePrompt(null);
                    setPromptClosing(false);
                    onSelectRunner(char.id);
                  }}
                  className="px-3.5 py-2 rounded-xl bg-[#381d0e] hover:bg-[#4a2612] border border-[#d97706]/80 text-xs font-bold text-[#fef3c7] shrink-0 cursor-pointer"
                >
                  {t.select}
                </button>
              )}
            </div>

            {!unlocked && previewOutfit.id !== 'default' && (
              <div
                data-testid={`outfit-locked-char-${char.id}`}
                className="flex items-center gap-1.5 pt-1 text-[11px] font-semibold text-[#fde68a]/80"
              >
                <Lock className="w-3 h-3 text-[#fbbf24] shrink-0" />
                <span>{formatText(t.unlockCharacterFirst, { name: char.name })}</span>
              </div>
            )}

            {unlocked && previewOutfit.id !== equippedOutfitId && !previewOutfitOwned && !canAffordOutfit && (
              <div
                data-testid={`outfit-insufficient-${char.id}-${previewOutfit.id}`}
                className="pt-1 text-[11px] font-semibold text-[#fbbf24]/90"
              >
                {formatText(t.needMoreCurrency, {
                  count: missingRekebots,
                  currency: missingRekebots === 1 ? t.rekebot : t.rekebots,
                })}
              </div>
            )}
          </div>
        </>
      )}

      {/* SUBMENU 2: POWER-UP UPGRADES */}
      {activeTab === 'powerups' && (
        <div
          dir={languageMeta.dir}
          className="flex-1 my-2 overflow-y-auto rounded-2xl bg-[#261409]/95 border-2 border-[#f59e0b]/85 p-3 shadow-2xl flex flex-col justify-between gap-2.5"
        >
          <div className="space-y-1">
            <h3 className="font-laser uppercase text-base text-[#fde047] leading-none">
              {t.tabPowerUps}
            </h3>
            <p className="text-[11px] text-[#fde68a]/75 leading-tight">
              Upgrade durations to maximize your survival and Sini harvesting across Addis.
            </p>
          </div>

          <div className="space-y-2.5 flex-1 overflow-y-auto pr-0.5">
            {POWERUPS_CONFIG.map((item) => {
              const currentLvl = profile.powerUpLevels?.[item.type] ?? 0;
              const currentDur = getPowerUpDuration(item.type, currentLvl);
              const isMax = currentLvl >= POWERUP_MAX_LEVEL;
              const cost = getPowerUpUpgradeCost(currentLvl);
              const canAfford = cost !== null && profile.totalSini >= cost;
              const bonusStep = POWERUP_STEP_BONUS[item.type];

              return (
                <div
                  key={item.type}
                  data-testid={`powerup-card-${item.type}`}
                  className="rounded-xl bg-[#1a0d05] border border-[#78350f] p-3 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-[#261409] border border-[#d97706]/70 flex items-center justify-center shrink-0">
                        <PowerUpSvgIcon type={item.type} className="w-6 h-6" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-laser text-sm text-[#fff8eb]">{item.name}</span>
                          <span className="text-[11px] font-bold text-[#fde68a]/75">{item.amharic}</span>
                        </div>
                        <p className="text-[10px] text-[#fde68a]/70 line-clamp-1">{item.tagline}</p>
                      </div>
                    </div>

                    <span className="hidden text-xs font-extrabold text-[#fde047] tabular-nums shrink-0">
                      {isMax ? t.maxLevel : formatText(t.levelLabel, { lvl: currentLvl })}
                    </span>
                  </div>

                  {/* Level Pips */}
                  <div className="space-y-1">
                    <div className="flex items-center gap-1">
                      {Array.from({ length: POWERUP_MAX_LEVEL }, (_, i) => (
                        <div
                          key={i}
                          className={`h-2 rounded-full flex-1 transition-all ${
                            i < currentLvl
                              ? 'bg-[#facc15] shadow-[0_0_6px_rgba(250,204,21,0.6)]'
                              : 'bg-[#3b1c0b] border border-[#78350f]/60'
                          }`}
                        />
                      ))}
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-[#fde68a]/80 tabular-nums">
                      <span className="font-baltime text-[12.1px] leading-tight text-[#fde047]">
                        Duration: {Math.round(currentDur)}s
                      </span>
                      {!isMax && (
                        <span className="text-[#4ade80] font-semibold">
                          +{bonusStep}s
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Upgrade Action */}
                  <div className="pt-0.5 flex justify-end">
                    {isMax ? (
                      <span className="px-3.5 py-1.5 rounded-xl bg-[#292524] border border-[#57534e]/50 text-xs font-bold text-[#a8a29e]">
                        {t.maxLevel}
                      </span>
                    ) : (
                      <button
                        type="button"
                        data-testid={`upgrade-powerup-${item.type}`}
                        onClick={() => {
                          if (cost === null) return;
                          audioManager.playMenuClick();
                          const nextDuration = getPowerUpDuration(item.type, currentLvl + 1);
                          openPrompt({
                            mode: canAfford ? 'confirm' : 'insufficient',
                            currency: 'sini',
                            cost,
                            currentBalance: profile.totalSini,
                            missing: Math.max(0, cost - profile.totalSini),
                            target: {
                              kind: 'powerup',
                              type: item.type,
                              name: item.name,
                              amharic: item.amharic,
                              nextLevel: currentLvl + 1,
                              currentDuration: currentDur,
                              nextDuration,
                            },
                          });
                        }}
                        className={`px-3.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                          canAfford
                            ? 'bg-[#15803d] hover:bg-[#16a34a] border border-[#4ade80]/60 text-white shadow-md'
                            : 'bg-[#292524] hover:bg-[#3a3432] border border-[#78350f]/80 text-[#fde68a]/85'
                        }`}
                      >
                        <Zap className="w-3 h-3 text-[#fde047]" />
                        <span>{t.upgrade}</span>
                        <span className="inline-flex items-center gap-1 font-extrabold text-[#fde047] tabular-nums">
                          <SiniSvgIcon className="w-3.5 h-3.5" />
                          <span>{cost}</span>
                        </span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* SUBMENU 3: PERMANENT UPGRADES */}
      {activeTab === 'upgrades' && (() => {
        const multTier = clampUpgradeTier(profile.upgrades?.multiplierSiniTier ?? 0);
        const multNextRule = multTier < UPGRADE_MAX_TIER ? getMultiplierSiniRule(multTier + 1) : null;
        const multCost = getUpgradeCost(multTier);
        const multMaxed = multTier >= UPGRADE_MAX_TIER || multCost === null;
        const multCanAfford = multCost !== null && profile.totalSini >= multCost;

        const formatMultiplierRule = (tierVal: number): string => {
          const r = getMultiplierSiniRule(tierVal);
          if (r.maxMultiplier === 1 || r.primaryThresholdMeters === null) return '';
          if (r.maxMultiplier === 2) return `2x Red after ${r.primaryThresholdMeters}m`;
          if (r.redThresholdMeters !== null && r.blueThresholdMeters !== null) {
            if (r.blueThresholdMeters === r.redThresholdMeters) {
              return `3x Blue & 2x Red after ${r.blueThresholdMeters}m`;
            }
            if (r.blueThresholdMeters > r.redThresholdMeters) {
              return `3x Blue after ${r.blueThresholdMeters}m (2x Red @ ${r.redThresholdMeters}m)`;
            }
          }
          return `3x Blue after ${r.primaryThresholdMeters}m`;
        };
        const multCurrentLabel = multTier > 0 ? formatMultiplierRule(multTier) : null;

        const boxTier = clampUpgradeTier(profile.upgrades?.surpriseBoxCadenceTier ?? 0);
        const boxNextInterval =
          boxTier < UPGRADE_MAX_TIER ? getSurpriseBoxIntervalMeters(boxTier + 1) : null;
        const boxCost = getUpgradeCost(boxTier);
        const boxMaxed = boxTier >= UPGRADE_MAX_TIER || boxCost === null;
        const boxCanAfford = boxCost !== null && profile.totalSini >= boxCost;

        const abundanceTier = clampUpgradeTier(profile.upgrades?.powerUpAbundanceTier ?? 0);
        const abundanceNextChancePct =
          abundanceTier < UPGRADE_MAX_TIER
            ? Math.round(getPowerUpSpawnChance(abundanceTier + 1) * 100)
            : null;
        const abundanceCost = getUpgradeCost(abundanceTier);
        const abundanceMaxed = abundanceTier >= UPGRADE_MAX_TIER || abundanceCost === null;
        const abundanceCanAfford = abundanceCost !== null && profile.totalSini >= abundanceCost;
        const abundanceNextLabel =
          abundanceTier < UPGRADE_MAX_TIER && abundanceNextChancePct !== null
            ? `+${(abundanceTier + 1) * 5}% (${abundanceNextChancePct}%)`
            : null;

        return (
          <div
            dir={languageMeta.dir}
            className="flex-1 my-2 overflow-y-auto rounded-2xl bg-[#261409]/95 border-2 border-[#f59e0b]/85 p-3 shadow-2xl flex flex-col justify-between gap-2.5"
          >
            <div className="space-y-1">
              <h3 className="font-laser uppercase text-base text-[#fde047] leading-none">
                {t.upgradesTitle}
              </h3>
              <p className="text-[11px] text-[#fde68a]/75 leading-tight">
                {t.upgradesSubtitle}
              </p>
            </div>

            <div className="space-y-2.5 flex-1 overflow-y-auto pr-0.5">
              {/* Upgrade #1: Multiplier Sini */}
              <div
                data-testid="upgrade-card-multiplierSiniTier"
                className="rounded-xl bg-[#1a0d05] border border-[#78350f] p-3 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-11 h-11 rounded-xl bg-[#261409] border border-[#d97706]/70 flex items-center justify-center shrink-0">
                      <MultiplierSiniSvgIcon className="w-9 h-9" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-laser text-sm text-[#fff8eb]">
                          {t.upgradeMultiplierTitle}
                        </span>
                        <span className="text-[10px] font-bold text-[#fde047] tabular-nums">
                          {multTier}/{UPGRADE_MAX_TIER}
                        </span>
                      </div>
                      <p className="text-[10px] text-[#fde68a]/70 leading-snug">
                        {t.upgradeMultiplierTagline}
                      </p>
                    </div>
                  </div>
                </div>

                {/* 3-Rim Color Legend */}
                <div className="flex items-center gap-1.5 flex-wrap text-[10px] font-bold">
                  <span className="px-1.5 py-0.5 rounded-md bg-[#451a03] border border-[#facc15] text-[#fef08a]">
                    1x Yellow
                  </span>
                  <span className="px-1.5 py-0.5 rounded-md bg-[#450a0a] border border-[#ef4444] text-[#fecaca]">
                    2x Red
                  </span>
                  <span className="px-1.5 py-0.5 rounded-md bg-[#172554] border border-[#3b82f6] text-[#bfdbfe]">
                    3x Blue
                  </span>
                </div>

                {/* 5-Segment Progress Bar */}
                <div className="space-y-1">
                  <div className="flex items-center gap-1" aria-label={`Tier ${multTier} of ${UPGRADE_MAX_TIER}`}>
                    {Array.from({ length: UPGRADE_MAX_TIER }, (_, i) => (
                      <div
                        key={i}
                        className={`h-2 rounded-full flex-1 transition-all ${
                          i < multTier
                            ? 'bg-[#facc15] shadow-[0_0_6px_rgba(250,204,21,0.6)]'
                            : 'bg-[#3b1c0b] border border-[#78350f]/60'
                        }`}
                      />
                    ))}
                  </div>

                  <div
                    className={`flex items-center gap-2 text-[11px] tabular-nums ${
                      multCurrentLabel && multNextRule ? 'justify-between' : multNextRule ? 'justify-end' : 'justify-start'
                    }`}
                  >
                    {multCurrentLabel && (
                      <span className="font-semibold text-[#fde047]">
                        {multCurrentLabel}
                      </span>
                    )}
                    {multNextRule && (
                      <span className="text-[#4ade80] font-semibold text-right">
                        → {formatMultiplierRule(multTier + 1)}
                      </span>
                    )}
                  </div>
                </div>

                {/* Upgrade Action */}
                <div className="pt-0.5 flex flex-col items-end gap-1">
                  {multMaxed ? (
                    <span
                      data-testid="upgrade-maxed-multiplierSiniTier"
                      className="px-3.5 py-1.5 rounded-xl bg-[#292524] border border-[#57534e]/50 text-xs font-extrabold text-[#fde047]"
                    >
                      {t.upgradeMaxedBadge}
                    </span>
                  ) : (
                    <button
                      type="button"
                      data-testid="upgrade-btn-multiplierSiniTier"
                      onClick={() => {
                        if (multCost === null) return;
                        audioManager.playMenuClick();
                        openPrompt({
                          mode: multCanAfford ? 'confirm' : 'insufficient',
                          currency: 'sini',
                          cost: multCost,
                          currentBalance: profile.totalSini,
                          missing: Math.max(0, multCost - profile.totalSini),
                          target: {
                            kind: 'upgrade',
                            key: 'multiplierSiniTier',
                            name: t.upgradeMultiplierTitle,
                            nextTier: multTier + 1,
                            ruleLabel: formatMultiplierRule(multTier + 1),
                          },
                        });
                      }}
                      className={`px-3.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                        multCanAfford
                          ? 'bg-[#15803d] hover:bg-[#16a34a] border border-[#4ade80]/60 text-white shadow-md'
                          : 'bg-[#292524] hover:bg-[#3a3432] border border-[#78350f]/80 text-[#fde68a]/85'
                      }`}
                    >
                      <UpgradesTabSvgIcon className="w-3.5 h-3.5 text-[#fde047]" />
                      <span>{t.upgrade}</span>
                      <span className="inline-flex items-center gap-1 font-extrabold text-[#fde047] tabular-nums">
                        <SiniSvgIcon className="w-3.5 h-3.5" />
                        <span>{multCost}</span>
                      </span>
                    </button>
                  )}
                </div>
              </div>

              {/* Upgrade #2: Surprise Box Cadence */}
              <div
                data-testid="upgrade-card-surpriseBoxCadenceTier"
                className="rounded-xl bg-[#1a0d05] border border-[#78350f] p-3 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-11 h-11 rounded-xl bg-[#261409] border border-[#d97706]/70 flex items-center justify-center shrink-0">
                      <SurpriseBoxCadenceSvgIcon className="w-9 h-9" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-laser text-sm text-[#fff8eb]">
                          {t.upgradeSurpriseTitle}
                        </span>
                        <span className="text-[10px] font-bold text-[#fde047] tabular-nums">
                          {boxTier}/{UPGRADE_MAX_TIER}
                        </span>
                      </div>
                      <p className="text-[10px] text-[#fde68a]/70 leading-snug">
                        {t.upgradeSurpriseTagline}
                      </p>
                    </div>
                  </div>
                </div>

                {/* 5-Segment Progress Bar */}
                <div className="space-y-1">
                  <div className="flex items-center gap-1" aria-label={`Tier ${boxTier} of ${UPGRADE_MAX_TIER}`}>
                    {Array.from({ length: UPGRADE_MAX_TIER }, (_, i) => (
                      <div
                        key={i}
                        className={`h-2 rounded-full flex-1 transition-all ${
                          i < boxTier
                            ? 'bg-[#facc15] shadow-[0_0_6px_rgba(250,204,21,0.6)]'
                            : 'bg-[#3b1c0b] border border-[#78350f]/60'
                        }`}
                      />
                    ))}
                  </div>

                  {boxNextInterval !== null && (
                    <div className="flex items-center justify-end gap-2 text-[11px] tabular-nums">
                      <span className="text-[#4ade80] font-semibold text-right">
                        → Every {boxNextInterval}m
                      </span>
                    </div>
                  )}
                </div>

                {/* Upgrade Action */}
                <div className="pt-0.5 flex flex-col items-end gap-1">
                  {boxMaxed ? (
                    <span
                      data-testid="upgrade-maxed-surpriseBoxCadenceTier"
                      className="px-3.5 py-1.5 rounded-xl bg-[#292524] border border-[#57534e]/50 text-xs font-extrabold text-[#fde047]"
                    >
                      {t.upgradeMaxedBadge}
                    </span>
                  ) : (
                    <button
                      type="button"
                      data-testid="upgrade-btn-surpriseBoxCadenceTier"
                      onClick={() => {
                        if (boxCost === null) return;
                        audioManager.playMenuClick();
                        const nextInt = getSurpriseBoxIntervalMeters(boxTier + 1);
                        openPrompt({
                          mode: boxCanAfford ? 'confirm' : 'insufficient',
                          currency: 'sini',
                          cost: boxCost,
                          currentBalance: profile.totalSini,
                          missing: Math.max(0, boxCost - profile.totalSini),
                          target: {
                            kind: 'upgrade',
                            key: 'surpriseBoxCadenceTier',
                            name: t.upgradeSurpriseTitle,
                            nextTier: boxTier + 1,
                            ruleLabel: `Every ${nextInt}m`,
                          },
                        });
                      }}
                      className={`px-3.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                        boxCanAfford
                          ? 'bg-[#15803d] hover:bg-[#16a34a] border border-[#4ade80]/60 text-white shadow-md'
                          : 'bg-[#292524] hover:bg-[#3a3432] border border-[#78350f]/80 text-[#fde68a]/85'
                      }`}
                    >
                      <UpgradesTabSvgIcon className="w-3.5 h-3.5 text-[#fde047]" />
                      <span>{t.upgrade}</span>
                      <span className="inline-flex items-center gap-1 font-extrabold text-[#fde047] tabular-nums">
                        <SiniSvgIcon className="w-3.5 h-3.5" />
                        <span>{boxCost}</span>
                      </span>
                    </button>
                  )}
                </div>
              </div>

              {/* Upgrade #3: Power-Up Abundance */}
              <div
                data-testid="upgrade-card-powerUpAbundanceTier"
                className="rounded-xl bg-[#1a0d05] border border-[#78350f] p-3 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-11 h-11 rounded-xl bg-[#261409] border border-[#d97706]/70 flex items-center justify-center shrink-0">
                      <PowerUpAbundanceSvgIcon className="w-9 h-9" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-laser text-sm text-[#fff8eb]">
                          {t.upgradeAbundanceTitle}
                        </span>
                        <span className="text-[10px] font-bold text-[#fde047] tabular-nums">
                          {abundanceTier}/{UPGRADE_MAX_TIER}
                        </span>
                      </div>
                      <p className="text-[10px] text-[#fde68a]/70 leading-snug">
                        {t.upgradeAbundanceTagline}
                      </p>
                    </div>
                  </div>
                </div>

                {/* 5-Segment Progress Bar */}
                <div className="space-y-1">
                  <div className="flex items-center gap-1" aria-label={`Tier ${abundanceTier} of ${UPGRADE_MAX_TIER}`}>
                    {Array.from({ length: UPGRADE_MAX_TIER }, (_, i) => (
                      <div
                        key={i}
                        className={`h-2 rounded-full flex-1 transition-all ${
                          i < abundanceTier
                            ? 'bg-[#facc15] shadow-[0_0_6px_rgba(250,204,21,0.6)]'
                            : 'bg-[#3b1c0b] border border-[#78350f]/60'
                        }`}
                      />
                    ))}
                  </div>

                  {abundanceNextLabel && (
                    <div className="flex items-center justify-end gap-2 text-[11px] tabular-nums">
                      <span className="text-[#4ade80] font-semibold text-right">
                        → {abundanceNextLabel}
                      </span>
                    </div>
                  )}
                </div>

                {/* Upgrade Action */}
                <div className="pt-0.5 flex flex-col items-end gap-1">
                  {abundanceMaxed ? (
                    <span
                      data-testid="upgrade-maxed-powerUpAbundanceTier"
                      className="px-3.5 py-1.5 rounded-xl bg-[#292524] border border-[#57534e]/50 text-xs font-extrabold text-[#fde047]"
                    >
                      {t.upgradeMaxedBadge}
                    </span>
                  ) : (
                    <button
                      type="button"
                      data-testid="upgrade-btn-powerUpAbundanceTier"
                      onClick={() => {
                        if (abundanceCost === null) return;
                        audioManager.playMenuClick();
                        const nextPct = Math.round(getPowerUpSpawnChance(abundanceTier + 1) * 100);
                        openPrompt({
                          mode: abundanceCanAfford ? 'confirm' : 'insufficient',
                          currency: 'sini',
                          cost: abundanceCost,
                          currentBalance: profile.totalSini,
                          missing: Math.max(0, abundanceCost - profile.totalSini),
                          target: {
                            kind: 'upgrade',
                            key: 'powerUpAbundanceTier',
                            name: t.upgradeAbundanceTitle,
                            nextTier: abundanceTier + 1,
                            ruleLabel: `+${(abundanceTier + 1) * 5}% · ${nextPct}% rate`,
                          },
                        });
                      }}
                      className={`px-3.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                        abundanceCanAfford
                          ? 'bg-[#15803d] hover:bg-[#16a34a] border border-[#4ade80]/60 text-white shadow-md'
                          : 'bg-[#292524] hover:bg-[#3a3432] border border-[#78350f]/80 text-[#fde68a]/85'
                      }`}
                    >
                      <UpgradesTabSvgIcon className="w-3.5 h-3.5 text-[#fde047]" />
                      <span>{t.upgrade}</span>
                      <span className="inline-flex items-center gap-1 font-extrabold text-[#fde047] tabular-nums">
                        <SiniSvgIcon className="w-3.5 h-3.5" />
                        <span>{abundanceCost}</span>
                      </span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* SUBMENU 4: አገልግል (AGELGEL) (FREE TOKENS OR 300 SINI) */}
      {activeTab === 'surprise_box' && (
        <div
          dir={languageMeta.dir}
          className="flex-1 my-2 rounded-2xl bg-[#261409]/95 border-2 border-[#f59e0b]/85 p-3.5 shadow-2xl flex flex-col items-center justify-between gap-3 text-center"
        >
          {/* Header & Loot Teaser */}
          <div className="space-y-1 w-full">
            <div className="flex items-center justify-center gap-2">
              <AgelgelSvgIcon className="w-6 h-6 shrink-0" />
              <h3 className="font-laser uppercase text-lg text-[#fde047] leading-none">
                {t.agelgelFullTitle}
              </h3>
            </div>
            <p className="text-xs text-[#fde68a]/90 font-medium">{t.surpriseBoxHint}</p>
            {freeSurpriseBoxes > 0 && (
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#14532d]/70 border border-[#4ade80]/60 text-xs font-extrabold text-[#86efac] tabular-nums">
                <AgelgelSvgIcon className="w-4 h-4 shrink-0" />
                <span>{formatText(t.freeSurpriseBoxesAvailable, { count: freeSurpriseBoxes })}</span>
              </div>
            )}
            <div
              data-testid="surprise-box-teaser"
              className="inline-flex items-center justify-center font-baltime text-[14px] leading-snug text-[#fde68a] px-3 py-1.5 rounded-lg bg-[#1a0d05] border border-[#78350f]"
            >
              {SURPRISE_BOX_TEASERS[teaserIndex]}
            </div>
          </div>

          {/* Central Agelgel Display */}
          <div className="flex-1 flex flex-col items-center justify-center w-full px-2 py-1 min-h-[160px]">
            {boxState === 'idle' && (
              <div className="flex flex-col items-center gap-3">
                {/* Glowing traditional Ethiopian Agelgel */}
                <div className="relative">
                  <div className="absolute -inset-4 bg-gradient-to-r from-[#f59e0b]/20 via-[#ec4899]/20 to-[#a855f7]/20 rounded-full blur-xl animate-pulse" />
                  <div className="relative w-28 h-28 rounded-2xl bg-gradient-to-br from-[#451a03] via-[#261409] to-[#1a0d05] border-2 border-[#f59e0b] shadow-[0_0_25px_rgba(245,158,11,0.4)] flex flex-col items-center justify-center p-2">
                    <AgelgelSvgIcon className="w-16 h-16 drop-shadow-md" />
                    <span className="font-laser text-[10px] text-[#fde047] uppercase mt-0.5">
                      Agelgel
                    </span>
                  </div>
                </div>

                <div className="text-[11px] text-[#fde68a]/85 font-semibold">
                  {freeSurpriseBoxes > 0 ? (
                    <span className="font-bold text-[#4ade80] tabular-nums">
                      {formatText(t.freeSurpriseBoxesAvailable, { count: freeSurpriseBoxes })}
                    </span>
                  ) : (
                    <>
                      Costs <span className="font-bold text-[#facc15] tabular-nums">300 {t.sini}</span>
                    </>
                  )}
                </div>
              </div>
            )}

            {boxState === 'opening' && (
              <div className="flex flex-col items-center gap-3 animate-pulse">
                <div className="relative">
                  <div className="absolute -inset-6 bg-[#f59e0b]/30 rounded-full blur-2xl animate-ping" />
                  <div className="relative w-28 h-28 rounded-2xl bg-[#451a03] border-2 border-[#facc15] shadow-[0_0_35px_rgba(250,204,21,0.8)] flex flex-col items-center justify-center p-2.5 animate-bounce">
                    <AgelgelSvgIcon isOpen className="w-16 h-16 drop-shadow-[0_0_12px_rgba(253,224,71,0.75)]" />
                  </div>
                </div>
                <p className="font-laser uppercase text-sm text-[#fde047]">{t.opening}</p>
              </div>
            )}

            {boxState === 'reward' && lastReward && (() => {
              const rarityMeta = getRarityStyle(lastReward.rarity);
              return (
                <div
                  data-testid="surprise-reward-card"
                  className={`w-full max-w-[280px] p-4 rounded-2xl bg-[#1a0d05] ${rarityMeta.cardBorder} flex flex-col items-center gap-2.5 animate-in fade-in zoom-in duration-200`}
                >
                  <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wide ${rarityMeta.badgeBg}`}>
                    {rarityMeta.label}
                  </span>

                  <div className="w-16 h-16 rounded-xl bg-[#261409] border border-[#78350f] flex items-center justify-center p-2">
                    {lastReward.type === 'sini' ? (
                      <SiniSvgIcon className="w-12 h-12" />
                    ) : (
                      <RekebotSvgIcon className="w-12 h-12" />
                    )}
                  </div>

                  <div className="space-y-0.5">
                    <div className={`font-laser text-2xl ${rarityMeta.glowText} tabular-nums leading-none`}>
                      {lastReward.type === 'sini'
                        ? `+${lastReward.amount} ${t.sini.toUpperCase()}`
                        : `+${lastReward.amount} ${lastReward.amount > 1 ? t.rekebots.toUpperCase() : t.rekebot.toUpperCase()}`}
                    </div>
                    <p className="text-[10px] text-[#fde68a]/70">Reward deposited to your account</p>
                  </div>
                </div>
              );
            })()}
          </div>

          {/* Action Buttons */}
          <div className="w-full space-y-2 pt-1">
            {boxState === 'reward' ? (
              <div className="flex w-full">
                <button
                  type="button"
                  data-testid="open-another-box-btn"
                  onClick={handleOpenBox}
                  className={`w-full py-3 px-4 rounded-xl text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                    freeSurpriseBoxes > 0 || profile.totalSini >= SURPRISE_BOX_COST_SINI
                      ? 'bg-[#15803d] hover:bg-[#16a34a] border border-[#4ade80]/60 text-white shadow-md'
                      : 'bg-[#292524] hover:bg-[#3a3432] border border-[#78350f]/80 text-[#fde68a]/85'
                  }`}
                >
                  <AgelgelSvgIcon className="w-5 h-5 shrink-0" />
                  <span>
                    {freeSurpriseBoxes > 0
                      ? formatText(t.openFreeSurpriseBox, { count: freeSurpriseBoxes })
                      : t.openAnother}
                  </span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                data-testid="open-surprise-box-btn"
                disabled={boxState === 'opening'}
                onClick={handleOpenBox}
                className={`w-full py-3 px-4 rounded-xl text-sm font-extrabold flex items-center justify-center gap-2 transition-all ${
                  boxState === 'opening'
                    ? 'bg-[#292524] border border-[#57534e]/60 text-[#a8a29e] opacity-80 cursor-not-allowed'
                    : freeSurpriseBoxes > 0 || profile.totalSini >= SURPRISE_BOX_COST_SINI
                      ? 'bg-gradient-to-r from-[#d97706] via-[#f59e0b] to-[#fbbf24] hover:from-[#b45309] hover:to-[#f59e0b] text-[#231208] shadow-[0_0_20px_rgba(245,158,11,0.5)] cursor-pointer'
                      : 'bg-[#292524] hover:bg-[#3a3432] border border-[#78350f]/80 text-[#fde68a]/85 cursor-pointer'
                }`}
              >
                <AgelgelSvgIcon isOpen={boxState === 'opening'} className="w-5 h-5 shrink-0" />
                <span>
                  {boxState === 'opening'
                    ? t.opening
                    : freeSurpriseBoxes > 0
                      ? formatText(t.openFreeSurpriseBox, { count: freeSurpriseBoxes })
                      : t.openSurpriseBox}
                </span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Centered Animated Purchase Confirmation & Insufficient-Balance Pop-up */}
      {purchasePrompt && (() => {
        const isConfirm = purchasePrompt.mode === 'confirm';
        const isRekebot = purchasePrompt.currency === 'rekebot';
        const currencyLabel = isRekebot
          ? purchasePrompt.cost === 1
            ? t.rekebot
            : t.rekebots
          : t.sini;
        const missingCurrencyLabel = isRekebot
          ? purchasePrompt.missing === 1
            ? t.rekebot
            : t.rekebots
          : t.sini;
        const itemLabel =
          purchasePrompt.target.kind === 'character'
            ? `${purchasePrompt.target.name} (${purchasePrompt.target.amharicTag})`
            : purchasePrompt.target.name;

        const handleConfirm = () => {
          audioManager.playMenuClick();
          if (purchasePrompt.target.kind === 'character') {
            onSelectRunner(purchasePrompt.target.runnerId);
          } else if (purchasePrompt.target.kind === 'powerup') {
            onUpgradePowerUp(purchasePrompt.target.type);
          } else if (purchasePrompt.target.kind === 'upgrade') {
            onPurchaseUpgrade(purchasePrompt.target.key);
          }
          closePrompt();
        };

        const handleCancel = () => {
          audioManager.playMenuClick();
          closePrompt();
        };

        return (
          <div
            data-testid={
              isConfirm ? 'purchase-confirm-backdrop' : 'insufficient-funds-backdrop'
            }
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                handleCancel();
              }
            }}
            className={`absolute inset-0 z-40 flex items-center justify-center bg-black/75 p-4 ${
              promptClosing ? 'animate-modal-backdrop-out' : 'animate-modal-backdrop-in'
            }`}
          >
            <div
              role="dialog"
              aria-modal="true"
              dir={languageMeta.dir}
              data-testid={
                isConfirm ? 'purchase-confirm-dialog' : 'insufficient-funds-dialog'
              }
              className={`w-full max-w-[310px] rounded-2xl bg-[#261409] border-2 ${
                isConfirm ? 'border-[#f59e0b]' : 'border-[#fb923c]'
              } p-4 shadow-[0_18px_45px_rgba(0,0,0,0.7)] space-y-3.5 text-center ${
                promptClosing ? 'animate-modal-pop-out' : 'animate-modal-pop-in'
              }`}
            >
              {/* Icon Badge */}
              <div className="flex flex-col items-center gap-2">
                <div
                  className={`w-14 h-14 rounded-2xl bg-[#1a0d05] border-2 flex items-center justify-center shadow-inner ${
                    isConfirm ? 'border-[#f59e0b]/80' : 'border-[#fb923c]/80'
                  }`}
                >
                  {isConfirm ? (
                    purchasePrompt.target.kind === 'character' ? (
                      <OutfitThumbnailPreview
                        runnerId={purchasePrompt.target.runnerId}
                        outfit={getOutfitDefinition(purchasePrompt.target.runnerId, 'default')}
                        className="w-10 h-10 rounded-xl shrink-0 border border-[#78350f]"
                      />
                    ) : purchasePrompt.target.kind === 'powerup' ? (
                      <PowerUpSvgIcon type={purchasePrompt.target.type} className="w-9 h-9" />
                    ) : purchasePrompt.target.kind === 'upgrade' ? (
                      purchasePrompt.target.key === 'multiplierSiniTier' ? (
                        <MultiplierSiniSvgIcon className="w-10 h-10" />
                      ) : purchasePrompt.target.key === 'powerUpAbundanceTier' ? (
                        <PowerUpAbundanceSvgIcon className="w-10 h-10" />
                      ) : (
                        <SurpriseBoxCadenceSvgIcon className="w-10 h-10" />
                      )
                    ) : (
                      <AgelgelSvgIcon className="w-10 h-10" />
                    )
                  ) : isRekebot ? (
                    <RekebotSvgIcon className="w-9 h-9" />
                  ) : (
                    <SiniSvgIcon className="w-9 h-9" />
                  )}
                </div>

                <h3 className="font-laser uppercase text-xl leading-none text-[#fde047]">
                  {isConfirm
                    ? t.confirmPurchase
                    : formatText(t.notEnoughCurrencyTitle, { currency: currencyLabel })}
                </h3>
              </div>

              {/* Body Copy & Balance Summary */}
              <div className="rounded-xl bg-[#1a0d05] border border-[#78350f] p-3 space-y-2">
                {isConfirm ? (
                  <>
                    <p className="text-xs font-bold text-[#fef3c7] leading-snug">
                      {purchasePrompt.target.kind === 'character'
                        ? formatText(t.unlockPrompt, {
                            name: purchasePrompt.target.name,
                            tag: purchasePrompt.target.amharicTag,
                            cost: purchasePrompt.cost,
                          })
                        : purchasePrompt.target.kind === 'powerup'
                          ? formatText(t.upgradePrompt, {
                              name: purchasePrompt.target.name,
                              level: purchasePrompt.target.nextLevel,
                              cost: purchasePrompt.cost,
                              currency: currencyLabel,
                            })
                          : purchasePrompt.target.kind === 'upgrade'
                            ? formatText(
                                purchasePrompt.target.key === 'multiplierSiniTier'
                                  ? t.upgradeMultiplierPrompt
                                  : purchasePrompt.target.key === 'powerUpAbundanceTier'
                                    ? t.upgradeAbundancePrompt
                                    : t.upgradeSurprisePrompt,
                                {
                                  tier: purchasePrompt.target.nextTier,
                                  rule: purchasePrompt.target.ruleLabel,
                                  cost: purchasePrompt.cost,
                                },
                              )
                            : purchasePrompt.target.name}
                    </p>
                    {purchasePrompt.target.kind === 'powerup' && (
                      <div className="flex items-center justify-center gap-1.5 text-[11px] font-bold tabular-nums">
                        <span className="font-baltime text-[#fde047]">
                          {Math.round(purchasePrompt.target.currentDuration)}s
                        </span>
                        <span className="text-[#fde68a]/60">→</span>
                        <span className="font-baltime text-[#4ade80]">
                          {Math.round(purchasePrompt.target.nextDuration)}s
                        </span>
                      </div>
                    )}
                    <div className="flex items-center justify-center gap-1.5 text-[11px] font-semibold text-[#fde68a]/85 tabular-nums pt-0.5 border-t border-[#78350f]/50">
                      {isRekebot ? (
                        <RekebotSvgIcon className="w-3.5 h-3.5 shrink-0" />
                      ) : (
                        <SiniSvgIcon className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span>
                        {formatText(t.remainingCurrencyBalance, {
                          balance: purchasePrompt.currentBalance - purchasePrompt.cost,
                          currency: currencyLabel,
                        })}
                      </span>
                    </div>
                  </>
                ) : (
                  <>
                    <p className="text-xs font-semibold text-[#fef3c7] leading-snug">
                      {formatText(t.notEnoughCurrencyBody, {
                        currency: missingCurrencyLabel,
                        item: itemLabel,
                      })}
                    </p>
                    <div className="flex items-center justify-center text-[11px] font-bold tabular-nums pt-1 border-t border-[#78350f]/50">
                      <span className="inline-flex items-center gap-1 text-[#fde68a]/85">
                        {isRekebot ? (
                          <RekebotSvgIcon className="w-3.5 h-3.5 shrink-0" />
                        ) : (
                          <SiniSvgIcon className="w-3.5 h-3.5 shrink-0" />
                        )}
                        {purchasePrompt.currentBalance}/{purchasePrompt.cost}
                      </span>
                    </div>
                  </>
                )}
              </div>

              {/* Action Buttons */}
              <div className="flex gap-2">
                {isConfirm && (
                  <button
                    type="button"
                    data-testid="confirm-purchase-btn"
                    onClick={handleConfirm}
                    className="flex-1 py-2.5 px-3 rounded-xl bg-[#15803d] hover:bg-[#16a34a] active:scale-[0.98] border border-[#4ade80]/60 text-white text-xs font-extrabold cursor-pointer shadow-md"
                  >
                    {t.confirmPurchase}
                  </button>
                )}

                <button
                  type="button"
                  data-testid="cancel-purchase-btn"
                  onClick={handleCancel}
                  className="flex-1 py-2.5 px-3 rounded-xl bg-[#1a0d05] hover:bg-[#381d0e] active:scale-[0.98] border border-[#78350f] text-[#fde68a] text-xs font-bold cursor-pointer"
                >
                  {isConfirm ? t.cancel : t.close}
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}

interface TelegramAuthNoticeModalProps {
  message: string;
  setupRequired?: boolean;
  callbackUrl?: string;
  originUrl?: string;
  pendingRegistration?: PendingTelegramRegistration;
  onCreateAccount?: (displayName: string) => Promise<void>;
  onRetry: () => void;
  onClose: () => void;
}

export function TelegramAuthNoticeModal({
  message,
  setupRequired = false,
  callbackUrl,
  originUrl,
  pendingRegistration,
  onCreateAccount,
  onRetry,
  onClose,
}: TelegramAuthNoticeModalProps) {
  const { t, languageMeta } = useLanguage();
  const [displayName, setDisplayName] = useState(
    pendingRegistration?.suggestedDisplayName ?? '',
  );
  const [validationError, setValidationError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (pendingRegistration) {
      setDisplayName(pendingRegistration.suggestedDisplayName || '');
      setValidationError(null);
      setCreating(false);
    }
  }, [pendingRegistration]);

  const effectiveOrigin =
    originUrl ||
    (callbackUrl ? callbackUrl.replace(/\/auth\/callback\/?$/, '') : '') ||
    (typeof window !== 'undefined' ? window.location.origin : '');

  if (pendingRegistration && onCreateAccount) {
    const tgUser = pendingRegistration.telegramUser;
    const previewName =
      tgUser.displayName && tgUser.displayName !== 'Telegram Runner'
        ? tgUser.displayName
        : tgUser.username
          ? `@${tgUser.username}`
          : 'Telegram Account';
    const initialChar = (previewName.replace(/^@/, '')[0] || 'T').toUpperCase();

    const handleSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      if (creating) return;
      const trimmed = displayName.trim().replace(/\s+/g, ' ');
      if (!trimmed) {
        setValidationError('Please enter a display name to continue.');
        return;
      }
      setValidationError(null);
      setCreating(true);
      try {
        await onCreateAccount(trimmed);
      } catch (err) {
        setValidationError(
          err instanceof Error ? err.message : 'Unable to create Buna Bolt account.',
        );
        setCreating(false);
      }
    };

    return (
      <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/65 p-3.5">
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Create Buna Bolt Account"
          dir={languageMeta.dir}
          data-testid="telegram-create-account-modal"
          className="w-full max-w-sm rounded-3xl bg-[#261409] border-2 border-[#38bdf8] p-5 shadow-2xl space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <TelegramSvgIcon className="w-6 h-6 shrink-0" />
              <h2 className="font-laser uppercase text-xl text-[#e0f2fe]">
                CREATE ACCOUNT
              </h2>
            </div>
            <button
              type="button"
              aria-label={t.close}
              disabled={creating}
              onClick={onClose}
              className="w-8 h-8 rounded-xl bg-[#1a0d05] border border-[#78350f] flex items-center justify-center text-[#fde68a] cursor-pointer disabled:opacity-60"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <p className="text-xs text-[#fef3c7] leading-relaxed">
            {message ||
              'Welcome! No Buna Bolt account found for your Telegram account. Create one to continue.'}
          </p>

          <div className="rounded-2xl bg-[#1a0d05] border border-[#0284c7]/60 p-3 flex items-center gap-3">
            <div className="w-11 h-11 rounded-full bg-[#0c4a6e] border border-[#38bdf8]/70 flex items-center justify-center text-sm font-black text-[#e0f2fe] shrink-0">
              {initialChar}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold text-[#e0f2fe] truncate">{previewName}</div>
              <div className="text-[11px] text-[#7dd3fc] truncate">
                {tgUser.username ? `@${tgUser.username}` : `Telegram ID: ${tgUser.telegramId}`}
              </div>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3">
            <div className="space-y-1">
              <label
                htmlFor="buna-create-display-name"
                className="block text-[11px] font-bold uppercase tracking-wider text-[#fcd34d]"
              >
                Display Name
              </label>
              <input
                id="buna-create-display-name"
                data-testid="create-account-display-name"
                type="text"
                value={displayName}
                maxLength={40}
                disabled={creating}
                onChange={(e) => {
                  setDisplayName(e.target.value);
                  if (validationError) setValidationError(null);
                }}
                placeholder="Enter your runner name"
                className="w-full px-3 py-2 rounded-xl bg-[#1a0d05] border border-[#78350f] focus:border-[#38bdf8] focus:outline-none text-sm text-[#fef3c7] font-semibold"
              />
            </div>

            {validationError && (
              <p role="alert" className="text-[11px] text-[#f87171] font-semibold">
                {validationError}
              </p>
            )}

            <div className="flex gap-2 pt-1">
              <button
                type="submit"
                data-testid="create-account-submit"
                disabled={creating}
                className="flex-1 py-2.5 px-3 rounded-xl bg-[#229ED9] hover:bg-[#38bdf8] disabled:opacity-60 text-white text-xs font-extrabold cursor-pointer"
              >
                {creating ? 'Creating...' : t.authCreateAccountBtn}
              </button>
              <button
                type="button"
                data-testid="create-account-cancel"
                disabled={creating}
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl bg-[#1a0d05] hover:bg-[#2b1609] border border-[#78350f] text-xs font-bold text-[#fde68a] cursor-pointer disabled:opacity-60"
              >
                {t.cancel}
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/65 p-3.5">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t.telegramSignInTitle}
        dir={languageMeta.dir}
        data-testid="telegram-auth-notice"
        className="w-full max-w-sm rounded-3xl bg-[#261409] border-2 border-[#38bdf8] p-5 shadow-2xl space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <TelegramSvgIcon className="w-6 h-6 shrink-0" />
            <h2 className="font-laser uppercase text-xl text-[#e0f2fe]">{t.telegramSignInTitle}</h2>
          </div>
          <button
            type="button"
            aria-label={t.close}
            onClick={onClose}
            className="w-8 h-8 rounded-xl bg-[#1a0d05] border border-[#78350f] flex items-center justify-center text-[#fde68a] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-[#fef3c7] leading-relaxed">{message}</p>

        {setupRequired && (
          <div className="rounded-2xl bg-[#1a0d05] border border-[#0284c7]/60 p-3 space-y-2 text-[11px] text-[#bae6fd]">
            <div className="font-bold text-[#7dd3fc]">{t.botConfig}</div>
            <ol className="list-decimal ps-4 space-y-1.5 leading-snug text-[#e0f2fe]/90">
              <li>
                In <strong>@BotFather</strong> → <em>Bot Settings → Web Login</em>, add your HTTPS
                origin(s) to Allowed URLs:
                {effectiveOrigin && (
                  <div className="mt-1 rounded-lg bg-[#0c1a24] border border-[#0369a1]/60 px-2.5 py-1.5 font-mono text-[10px] text-[#7dd3fc] break-all select-all">
                    {effectiveOrigin}
                  </div>
                )}
              </li>
              <li>
                Set <code>VITE_TELEGRAM_CLIENT_ID</code> for the Telegram Login SDK, and configure{' '}
                <code>TELEGRAM_CLIENT_ID</code> (or <code>TELEGRAM_BOT_TOKEN</code>) in backend
                Secrets so <code>POST /api/auth/telegram/verify</code> verifies the signed{' '}
                <code>id_token</code> against Telegram JWKS.
              </li>
            </ol>
          </div>
        )}

        <div className="flex gap-2 pt-1">
          <button
            type="button"
            onClick={onRetry}
            className="flex-1 py-2.5 px-3 rounded-xl bg-[#229ED9] hover:bg-[#38bdf8] text-white text-xs font-extrabold cursor-pointer"
          >
            {t.tryAgain}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl bg-[#1a0d05] hover:bg-[#2b1609] border border-[#78350f] text-xs font-bold text-[#fde68a] cursor-pointer"
          >
            {t.close}
          </button>
        </div>
      </div>
    </div>
  );
}

export interface ProfileUpdatePayload {
  name: string;
  profileImageMode?: ProfileImageMode;
  avatarId?: string | null;
  customAvatarUrl?: string | null;
  avatarUpdatedAt?: number;
  photoUrl: string | null;
  age: number;
  gender: OnboardingGender;
  country: string;
}

export interface AvatarUpdatePayload {
  profileImageMode?: ProfileImageMode;
  avatarId?: string | null;
  customAvatarUrl?: string | null;
  avatarUpdatedAt?: number;
  photoUrl: string | null;
}

interface ProfileModalProps {
  profile: PlayerProfile;
  session: BunaBoltSessionRecord | null;
  telegramUser: TelegramUser | null;
  onSaveProfile: (updates: ProfileUpdatePayload) => Promise<void> | void;
  onSaveAvatar?: (updates: AvatarUpdatePayload) => Promise<void> | void;
  onDeleteAccount: () => Promise<void> | void;
  onClose: () => void;
}

export function ProfileModal({
  profile,
  session,
  telegramUser,
  onSaveProfile,
  onSaveAvatar,
  onDeleteAccount,
  onClose,
}: ProfileModalProps) {
  const { t, languageMeta } = useLanguage();
  const initialName =
    session?.name || session?.displayName || telegramUser?.displayName || profile.displayName;
  const initialResolvedAvatar = resolveInGameAvatar({
    profileImageMode: session?.profileImageMode ?? telegramUser?.profileImageMode,
    avatarId: session?.avatarId ?? telegramUser?.avatarId ?? null,
    customAvatarUrl: session?.customAvatarUrl ?? telegramUser?.customAvatarUrl ?? null,
    photoUrl: session?.photoUrl ?? telegramUser?.photoUrl ?? null,
  });
  const initialProfileImageMode: ProfileImageMode = initialResolvedAvatar.profileImageMode;
  const initialAvatarId = initialResolvedAvatar.avatarId;
  const initialCustomAvatarUrl = initialResolvedAvatar.customAvatarUrl;
  const initialPhoto = initialResolvedAvatar.displayUrl;
  const initialAvatarUpdatedAt = sanitizeAvatarUpdatedAt(
    session?.avatarUpdatedAt ?? telegramUser?.avatarUpdatedAt,
  );
  const initialAge = typeof session?.age === 'number' ? String(session.age) : '';
  const initialGender: OnboardingGender = session?.gender ?? 'Male';
  const initialCountry = session?.country ?? DEFAULT_COUNTRY_NAME;
  const initialUsername = session?.username ?? telegramUser?.username ?? '';

  const localAccountRecord = session?.telegramId
    ? getLocalUserByTelegramId(session.telegramId)
    : telegramUser?.telegramId
      ? getLocalUserByTelegramId(telegramUser.telegramId)
      : null;
  const initialPhoneE164 =
    session?.phoneNumber ??
    telegramUser?.phoneNumber ??
    localAccountRecord?.phoneNumber ??
    null;
  const lastNameChangedAt =
    session?.lastNameChangedAt ?? localAccountRecord?.lastNameChangedAt ?? null;
  const nameCooldown = getNameChangeCooldownStatus(lastNameChangedAt);
  const hasPasswordSet = Boolean(session?.hasPassword ?? localAccountRecord?.hasPassword);

  const [nameInput, setNameInput] = useState(initialName);
  const [profileImageMode, setProfileImageMode] = useState<ProfileImageMode>(
    initialProfileImageMode,
  );
  const [selectedAvatarId, setSelectedAvatarId] = useState<string | null>(initialAvatarId);
  const [customAvatarUrl, setCustomAvatarUrl] = useState<string | null>(initialCustomAvatarUrl);
  const [avatarUpdatedAt, setAvatarUpdatedAt] = useState<number | undefined>(initialAvatarUpdatedAt);
  const [photoUrl, setPhotoUrl] = useState<string | null>(initialPhoto);
  const [cropFile, setCropFile] = useState<File | null>(null);
  const avatarFileInputRef = useRef<HTMLInputElement | null>(null);
  const [ageInput, setAgeInput] = useState(initialAge);
  const [gender, setGender] = useState<OnboardingGender>(initialGender);
  const [country, setCountry] = useState<string>(initialCountry);

  const [imgError, setImgError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  const [deleteStage, setDeleteStage] = useState<'idle' | 'warning' | 'captcha'>('idle');
  const [captchaCode, setCaptchaCode] = useState(() => generateDeleteAccountCaptchaCode(4));
  const [captchaInput, setCaptchaInput] = useState('');
  const [captchaError, setCaptchaError] = useState<string | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const isProfileDirty =
    nameInput !== initialName ||
    profileImageMode !== initialProfileImageMode ||
    photoUrl !== initialPhoto ||
    selectedAvatarId !== initialAvatarId ||
    customAvatarUrl !== initialCustomAvatarUrl ||
    ageInput !== initialAge ||
    gender !== initialGender ||
    country !== initialCountry;

  useEffect(() => {
    setImgError(false);
  }, [photoUrl]);

  useEffect(() => {
    if (deleteStage === 'idle') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (!deleteBusy) {
          setDeleteStage('idle');
          setCaptchaInput('');
          setCaptchaError(null);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [deleteStage, deleteBusy]);

  const handleOpenDeleteWarning = () => {
    audioManager.playMenuClick();
    setDeleteStage('warning');
  };

  const handleProceedToCaptcha = () => {
    audioManager.playMenuClick();
    setCaptchaCode(generateDeleteAccountCaptchaCode(4));
    setCaptchaInput('');
    setCaptchaError(null);
    setDeleteStage('captcha');
  };

  const handleRefreshCaptcha = () => {
    audioManager.playMenuClick();
    setCaptchaCode(generateDeleteAccountCaptchaCode(4));
    setCaptchaInput('');
    setCaptchaError(null);
  };

  const handleCancelDelete = () => {
    if (deleteBusy) return;
    audioManager.playMenuClick();
    setCaptchaError(null);
    setCaptchaInput('');
    setDeleteStage('idle');
  };

  const handleConfirmDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (deleteBusy) return;
    if (!validateDeleteAccountCaptchaInput(captchaCode, captchaInput)) {
      setCaptchaError('Security code does not match. Please try again.');
      return;
    }
    setCaptchaError(null);
    setDeleteBusy(true);
    try {
      await onDeleteAccount();
    } catch (err) {
      setCaptchaError(
        err instanceof Error ? err.message : 'Unable to delete account right now.',
      );
      setDeleteBusy(false);
    }
  };

  const usingFallbackIcon = !photoUrl || imgError;
  const avatarSrc = usingFallbackIcon ? DEFAULT_PROFILE_ICON_URL : photoUrl;
  const username = session?.username ?? telegramUser?.username ?? null;

  const handleAvatarFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    e.currentTarget.value = '';
    if (!file) return;
    const validation = validateAvatarImageFile(file);
    if (!validation.valid) {
      setErrorMsg(validation.error);
      return;
    }
    setErrorMsg(null);
    setSavedNotice(false);
    setCropFile(file);
  };

  const handleApplyCustomCrop = async (croppedDataUrl: string) => {
    const saveTimestamp = Date.now();
    setSaving(true);
    try {
      if (onSaveAvatar) {
        await onSaveAvatar({
          profileImageMode: 'custom',
          avatarId: null,
          customAvatarUrl: croppedDataUrl,
          avatarUpdatedAt: saveTimestamp,
          photoUrl: croppedDataUrl,
        });
      } else {
        const previousCleanName = sanitizeAccountDisplayName(initialName) || 'Runner';
        const candidateName = sanitizeAccountDisplayName(nameInput) || previousCleanName;
        const liveCooldown = getNameChangeCooldownStatus(lastNameChangedAt);
        const saveName = liveCooldown.locked ? previousCleanName : candidateName;
        const ageCheck = validateOnboardingAge(ageInput);
        const initialAgeCheck = validateOnboardingAge(initialAge);
        const saveAge = ageCheck.valid
          ? ageCheck.age
          : initialAgeCheck.valid
            ? initialAgeCheck.age
            : 24;
        const saveGender = validateOnboardingGender(gender) ?? initialGender;
        const saveCountry = validateOnboardingCountry(country) ?? initialCountry;
        await onSaveProfile({
          name: saveName,
          profileImageMode: 'custom',
          avatarId: null,
          customAvatarUrl: croppedDataUrl,
          avatarUpdatedAt: saveTimestamp,
          photoUrl: croppedDataUrl,
          age: saveAge,
          gender: saveGender,
          country: saveCountry,
        });
      }
      setProfileImageMode('custom');
      setSelectedAvatarId(null);
      setCustomAvatarUrl(croppedDataUrl);
      setAvatarUpdatedAt(saveTimestamp);
      setPhotoUrl(croppedDataUrl);
      setImgError(false);
      setErrorMsg(null);
      setSavedNotice(true);
      setCropFile(null);
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;

    setErrorMsg(null);
    setSavedNotice(false);

    const cleanName = sanitizeAccountDisplayName(nameInput);
    if (!cleanName) {
      setErrorMsg('Please enter your name.');
      return;
    }

    const previousCleanName = sanitizeAccountDisplayName(initialName);
    const liveCooldown = getNameChangeCooldownStatus(lastNameChangedAt);
    if (liveCooldown.locked && cleanName !== previousCleanName) {
      setErrorMsg(
        liveCooldown.message || 'You can change your name once every 7 days.',
      );
      setNameInput(previousCleanName);
      return;
    }
    const nameToSave = liveCooldown.locked ? previousCleanName : cleanName;

    const ageCheck = validateOnboardingAge(ageInput);
    if (!ageCheck.valid) {
      setErrorMsg(ageCheck.error);
      return;
    }

    const validGender = validateOnboardingGender(gender);
    if (!validGender) {
      setErrorMsg('Please select a gender.');
      return;
    }

    const validCountry = validateOnboardingCountry(country);
    if (!validCountry) {
      setErrorMsg('Please select a country.');
      return;
    }

    const resolvedSaveAvatar = resolveInGameAvatar({
      profileImageMode,
      avatarId: selectedAvatarId,
      customAvatarUrl,
      photoUrl,
    });
    const saveTimestamp = avatarUpdatedAt ?? Date.now();

    setSaving(true);
    try {
      await onSaveProfile({
        name: nameToSave,
        profileImageMode: resolvedSaveAvatar.profileImageMode,
        avatarId: resolvedSaveAvatar.avatarId,
        customAvatarUrl: resolvedSaveAvatar.customAvatarUrl,
        avatarUpdatedAt: saveTimestamp,
        photoUrl: resolvedSaveAvatar.displayUrl,
        age: ageCheck.age,
        gender: validGender,
        country: validCountry,
      });
      setNameInput(nameToSave);
      setSavedNotice(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to save profile changes.';
      setErrorMsg(msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Profile"
      data-testid="profile-modal"
      onClick={(e) => {
        if (
          e.target === e.currentTarget &&
          !isProfileDirty &&
          deleteStage === 'idle' &&
          !cropFile &&
          !saving &&
          !deleteBusy
        ) {
          onClose();
        }
      }}
      className="absolute inset-0 z-30 bg-black/75 flex items-center justify-center p-4"
    >
      <div
        className="w-full max-w-sm rounded-3xl bg-[#261409] border-2 border-[#f59e0b] p-5 text-[#fff8eb] shadow-2xl max-h-[90vh] overflow-y-auto space-y-4"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <User className="w-5 h-5 text-[#fbbf24] shrink-0" />
                <h2 className="font-laser uppercase text-xl text-[#fde68a] truncate">Profile</h2>
              </div>
              <button
                type="button"
                aria-label={t.close}
                data-testid="profile-modal-close"
                onClick={onClose}
                className="min-w-[40px] min-h-[40px] rounded-xl bg-[#1a0d05] hover:bg-[#381d0e] border border-[#78350f] flex items-center justify-center text-[#fde68a] cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

        {/* Circular Avatar & Player Identity */}
        <div className="flex flex-col items-center text-center gap-1.5">
          <div className="relative inline-flex shrink-0 overflow-visible">
            <div className="w-20 h-20 rounded-full overflow-hidden border-2 border-[#f59e0b] bg-[#1a0d05] shadow-[0_6px_18px_rgba(0,0,0,0.45)] shrink-0">
              <img
                data-testid="profile-avatar-preview"
                src={avatarSrc}
                alt={nameInput || 'Player profile avatar'}
                referrerPolicy="no-referrer"
                onError={() => setImgError(true)}
                className={`w-full h-full object-cover object-center ${
                  usingFallbackIcon ? 'scale-115' : ''
                }`}
              />
            </div>
            {photoUrl && (
              <button
                type="button"
                aria-label="Remove profile photo"
                data-testid="profile-remove-photo-btn"
                disabled={saving}
                onClick={() => {
                  audioManager.playMenuClick();
                  setProfileImageMode('preset');
                  setSelectedAvatarId(null);
                  setCustomAvatarUrl(null);
                  setPhotoUrl(null);
                  setAvatarUpdatedAt(Date.now());
                  setImgError(false);
                  setSavedNotice(false);
                  setErrorMsg(null);
                }}
                className="absolute -top-2 -right-2 z-10 w-7 h-7 p-0.5 rounded-full flex items-center justify-center cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#fde047]"
              >
                <span className="w-6 h-6 rounded-full bg-[#991b1b] group-hover:bg-[#b91c1c] border-2 border-[#261409] ring-1 ring-[#f87171]/75 text-white shadow-md flex items-center justify-center transition-colors">
                  <X className="w-3 h-3 stroke-[2.75]" />
                </span>
              </button>
            )}
          </div>
          <div className="min-w-0 max-w-full">
            <div className="text-base font-extrabold text-[#fef3c7] truncate">
              {nameInput.trim() || initialName}
            </div>
            {username && (
              <div className="text-xs font-semibold text-[#7dd3fc] truncate">@{username}</div>
            )}
          </div>
        </div>

        {/* Career Stats */}
        <div
          dir={languageMeta.dir}
          data-testid="profile-stats-row"
          className="grid grid-cols-4 gap-1.5"
        >
          <div className="rounded-xl bg-[#1a0d05] border border-[#b45309]/60 px-1.5 py-2 text-center min-w-0">
            <div
              data-testid="profile-hs-label"
              className="text-[9px] uppercase tracking-wider font-bold text-[#fde68a]/85 whitespace-nowrap leading-none"
            >
              {t.highScoreShort}
            </div>
            <div className="text-xs font-extrabold tabular-nums text-[#facc15] mt-1">
              {profile.bestScore}
            </div>
          </div>
          <div className="rounded-xl bg-[#1a0d05] border border-[#b45309]/60 px-1.5 py-2 text-center min-w-0">
            <div className="text-[9px] uppercase tracking-wider font-bold text-[#fcd34d]/85 whitespace-nowrap leading-none">
              {t.sini}
            </div>
            <div className="text-xs font-extrabold tabular-nums text-[#fef3c7] mt-1">
              {profile.totalSini}
            </div>
          </div>
          <div className="rounded-xl bg-[#1a0d05] border border-[#b45309]/60 px-1.5 py-2 text-center min-w-0">
            <div className="text-[9px] uppercase tracking-wider font-bold text-[#6ee7b7]/85 whitespace-nowrap leading-none">
              {t.rekebot}
            </div>
            <div className="text-xs font-extrabold tabular-nums text-[#ecfdf5] mt-1">
              {profile.totalRekebots}
            </div>
          </div>
          <div className="rounded-xl bg-[#1a0d05] border border-[#b45309]/60 px-1.5 py-2 text-center min-w-0">
            <div className="text-[9px] uppercase tracking-wider font-bold text-[#fdba74]/85 whitespace-nowrap leading-none">
              Runs
            </div>
            <div className="text-xs font-extrabold tabular-nums text-[#fff8eb] mt-1">
              {profile.runsCompleted}
            </div>
          </div>
        </div>

        {/* Editable Profile Form */}
        <form onSubmit={handleSubmit} className="space-y-3" data-testid="profile-edit-form">
          {/* Avatar Picker (Upload Picture + square cropper OR 18 Ethiopian coffee ceremony presets) */}
          <div className="rounded-2xl bg-[#1a0d05] border border-[#78350f] p-3 space-y-2">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#fcd34d]">
                Avatar
              </span>
              <div className="flex items-center gap-1.5">
                <input
                  ref={avatarFileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  data-testid="profile-upload-photo-input"
                  onChange={handleAvatarFileSelected}
                  className="sr-only"
                />
                <button
                  type="button"
                  data-testid="profile-upload-photo-btn"
                  disabled={saving}
                  onClick={() => {
                    audioManager.playMenuClick();
                    avatarFileInputRef.current?.click();
                  }}
                  className="px-2.5 py-1 rounded-lg bg-[#381d0e] hover:bg-[#4a2613] disabled:opacity-45 border border-[#f59e0b]/70 text-[11px] font-bold text-[#fde047] flex items-center gap-1 cursor-pointer"
                >
                  <Upload className="w-3 h-3 shrink-0" />
                  <span>Upload Picture</span>
                </button>
                <button
                  type="button"
                  disabled={saving || (!selectedAvatarId && !customAvatarUrl && !photoUrl)}
                  onClick={() => {
                    setProfileImageMode('preset');
                    setSelectedAvatarId(null);
                    setCustomAvatarUrl(null);
                    setPhotoUrl(null);
                    setAvatarUpdatedAt(Date.now());
                    setImgError(false);
                    setSavedNotice(false);
                    setErrorMsg(null);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-[#261409] hover:bg-[#381d0e] disabled:opacity-45 border border-[#78350f] text-[11px] font-bold text-[#fde68a] cursor-pointer"
                >
                  Default
                </button>
              </div>
            </div>

            <div
              role="group"
              aria-label="Ethiopian coffee ceremony avatars"
              data-testid="profile-avatar-grid"
              className="grid grid-cols-6 gap-2 py-1"
            >
              {PRESET_AVATARS.map((preset) => {
                const isSelected =
                  profileImageMode === 'preset' && selectedAvatarId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    title={preset.label}
                    aria-label={`Choose ${preset.label} avatar`}
                    aria-pressed={isSelected}
                    data-testid={`profile-avatar-${preset.id}`}
                    onClick={() => {
                      setProfileImageMode('preset');
                      setSelectedAvatarId(preset.id);
                      setCustomAvatarUrl(null);
                      setPhotoUrl(preset.dataUrl);
                      setAvatarUpdatedAt(Date.now());
                      setImgError(false);
                      setSavedNotice(false);
                      setErrorMsg(null);
                    }}
                    className={`aspect-square w-full min-w-[36px] min-h-[36px] rounded-full overflow-hidden border-2 cursor-pointer transition-transform duration-150 hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#fde047] ${
                      isSelected
                        ? 'border-[#fde047] ring-2 ring-[#f59e0b]/60 scale-105'
                        : 'border-[#78350f] hover:border-[#d97706]'
                    }`}
                  >
                    <img
                      src={preset.dataUrl}
                      alt={preset.label}
                      className="w-full h-full object-cover object-center pointer-events-none"
                    />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Name (locked for 7 days after post-signup rename) */}
          <div>
            <label
              htmlFor="profile-edit-name"
              className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#fcd34d] mb-1"
            >
              <span>Name</span>
              {nameCooldown.locked && (
                <Lock className="w-3 h-3 text-[#fde68a]/70" aria-hidden="true" />
              )}
            </label>
            <input
              id="profile-edit-name"
              data-testid="profile-edit-name"
              type="text"
              value={nameInput}
              maxLength={40}
              disabled={nameCooldown.locked || saving}
              aria-describedby={nameCooldown.locked ? 'profile-name-cooldown-notice' : undefined}
              onChange={(e) => {
                if (nameCooldown.locked) return;
                setNameInput(e.target.value);
                setSavedNotice(false);
                if (errorMsg) setErrorMsg(null);
              }}
              placeholder="Your runner name"
              className={`w-full rounded-xl border px-3 py-2 text-sm font-semibold focus:outline-none ${
                nameCooldown.locked
                  ? 'bg-[#140a04] border-[#78350f]/60 text-[#fde68a]/55 cursor-not-allowed'
                  : 'bg-[#1a0d05] border-[#78350f] focus:border-[#f59e0b] text-[#fff8eb]'
              }`}
            />
            {nameCooldown.locked && nameCooldown.message && (
              <p
                id="profile-name-cooldown-notice"
                data-testid="profile-name-cooldown-notice"
                className="mt-1.5 flex items-start gap-1.5 text-[11px] font-semibold text-[#fbbf24]/90 leading-snug"
              >
                <Lock className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#fbbf24]" />
                <span>{nameCooldown.message}</span>
              </p>
            )}
          </div>

          {/* Locked Account Credentials (immutable after Sign-Up) */}
          <div className="space-y-2.5 rounded-2xl bg-[#140a04]/90 border border-[#78350f]/60 p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#fcd34d]">
                <Lock className="w-3 h-3 text-[#fbbf24]" aria-hidden="true" />
                <span>Registered Credentials</span>
              </span>
              <span className="text-[10px] font-semibold text-[#fde68a]/60">Locked</span>
            </div>

            <div>
              <label
                htmlFor="profile-edit-username"
                className="block text-[10px] font-bold uppercase tracking-wider text-[#fde68a]/70 mb-1"
              >
                {t.authUsernameLabel}
              </label>
              <input
                id="profile-edit-username"
                data-testid="profile-edit-username"
                type="text"
                readOnly
                disabled
                value={initialUsername}
                className="w-full rounded-xl bg-[#1a0d05] border border-[#78350f]/50 px-3 py-2 text-sm font-semibold text-[#fde68a]/70 cursor-not-allowed"
              />
            </div>

            <div>
              <label
                htmlFor="profile-edit-phone"
                className="block text-[10px] font-bold uppercase tracking-wider text-[#fde68a]/70 mb-1"
              >
                {t.authPhoneNumberLabel}
              </label>
              <input
                id="profile-edit-phone"
                data-testid="profile-edit-phone"
                type="text"
                readOnly
                disabled
                value={initialPhoneE164 ?? 'Not registered'}
                className="w-full rounded-xl bg-[#1a0d05] border border-[#78350f]/50 px-3 py-2 text-sm font-semibold text-[#fde68a]/70 cursor-not-allowed tabular-nums"
              />
            </div>

            <div>
              <label
                htmlFor="profile-edit-password"
                className="block text-[10px] font-bold uppercase tracking-wider text-[#fde68a]/70 mb-1"
              >
                {t.authPasswordLabel}
              </label>
              <input
                id="profile-edit-password"
                data-testid="profile-edit-password"
                type="password"
                readOnly
                disabled
                value={hasPasswordSet ? '••••••••••••' : ''}
                placeholder="Locked"
                className="w-full rounded-xl bg-[#1a0d05] border border-[#78350f]/50 px-3 py-2 text-sm font-semibold text-[#fde68a]/70 cursor-not-allowed"
              />
            </div>

            <p className="text-[10px] text-[#fde68a]/65 leading-snug">
              Username, phone number, and password are permanently locked after Sign-Up. Need help? Contact{' '}
              <span className="font-bold text-[#7dd3fc]">t.me/spursfanforever (Heni Martin)</span>.
            </p>
          </div>

          {/* Age & Gender */}
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label
                htmlFor="profile-edit-age"
                className="block text-[11px] font-bold uppercase tracking-wider text-[#fcd34d] mb-1"
              >
                Age
              </label>
              <input
                id="profile-edit-age"
                data-testid="profile-edit-age"
                type="number"
                inputMode="numeric"
                min={ONBOARDING_MIN_AGE}
                max={ONBOARDING_MAX_AGE}
                value={ageInput}
                onChange={(e) => {
                  setAgeInput(e.target.value);
                  setSavedNotice(false);
                  if (errorMsg) setErrorMsg(null);
                }}
                placeholder="e.g. 24"
                className="w-full rounded-xl bg-[#1a0d05] border border-[#78350f] focus:border-[#f59e0b] focus:outline-none px-3 py-2 text-sm font-semibold tabular-nums text-[#fff8eb]"
              />
            </div>

            <div>
              <label
                htmlFor="profile-edit-gender"
                className="block text-[11px] font-bold uppercase tracking-wider text-[#fcd34d] mb-1"
              >
                Gender
              </label>
              <select
                id="profile-edit-gender"
                data-testid="profile-edit-gender"
                value={gender}
                onChange={(e) => {
                  setGender(e.target.value as OnboardingGender);
                  setSavedNotice(false);
                  if (errorMsg) setErrorMsg(null);
                }}
                className="w-full rounded-xl bg-[#1a0d05] border border-[#78350f] focus:border-[#f59e0b] focus:outline-none px-2.5 py-2 text-xs font-semibold text-[#fff8eb]"
              >
                {GENDER_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Country */}
          <div>
            <label
              htmlFor="profile-edit-country"
              className="block text-[11px] font-bold uppercase tracking-wider text-[#fcd34d] mb-1"
            >
              Country
            </label>
            <select
              id="profile-edit-country"
              data-testid="profile-edit-country"
              value={country}
              onChange={(e) => {
                setCountry(e.target.value);
                setSavedNotice(false);
                if (errorMsg) setErrorMsg(null);
              }}
              className="w-full rounded-xl bg-[#1a0d05] border border-[#78350f] focus:border-[#f59e0b] focus:outline-none px-3 py-2 text-sm font-semibold text-[#fff8eb]"
            >
              {COUNTRY_OPTIONS.map((opt) => (
                <option key={opt.code} value={opt.name}>
                  {opt.flag} {opt.name}
                </option>
              ))}
            </select>
          </div>

          {errorMsg && (
            <p
              role="alert"
              data-testid="profile-edit-error"
              className="text-xs font-bold text-[#f87171] leading-snug"
            >
              {errorMsg}
            </p>
          )}

          {savedNotice && !errorMsg && (
            <div
              role="status"
              data-testid="profile-edit-saved"
              className="flex items-center gap-1.5 text-xs font-bold text-[#4ade80]"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Profile updated!</span>
            </div>
          )}

          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#1a0d05] hover:bg-[#381d0e] border border-[#78350f] text-xs font-bold text-[#fde68a] cursor-pointer"
            >
              {t.close}
            </button>
            <button
              type="submit"
              data-testid="profile-save-btn"
              disabled={saving}
              className="flex-1 min-h-[42px] py-2 px-4 rounded-xl bg-[#f59e0b] hover:bg-[#fbbf24] disabled:opacity-60 active:scale-[0.98] text-[#231208] font-laser uppercase text-sm border border-[#fef08a] shadow-[0_3px_0_#92400e] flex items-center justify-center gap-1.5 cursor-pointer"
            >
              {saving ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                  <span>Saving...</span>
                </>
              ) : (
                <>
                  <Save className="w-4 h-4 shrink-0" />
                  <span>Save Changes</span>
                </>
              )}
            </button>
          </div>
        </form>

        {/* Destructive Account Options */}
        <div className="pt-3 border-t border-[#78350f]/60 space-y-2">
          <button
            type="button"
            data-testid="profile-delete-account-btn"
            disabled={saving || deleteBusy}
            onClick={handleOpenDeleteWarning}
            className="w-full min-h-[42px] py-2.5 px-4 rounded-xl bg-[#450a0a]/90 hover:bg-[#7f1d1d] disabled:opacity-60 active:scale-[0.98] border border-[#ef4444]/80 text-xs font-extrabold uppercase tracking-wide text-[#fecaca] flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            <Trash2 className="w-4 h-4 shrink-0 text-[#fca5a5]" />
            <span>Delete Account</span>
          </button>
        </div>
      </div>

      {/* Step 1: Warning Modal before Account Deletion */}
      {deleteStage === 'warning' && (
        <div
          data-testid="delete-account-warning-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) handleCancelDelete();
          }}
          className="animate-modal-backdrop-in absolute inset-0 z-40 flex items-center justify-center bg-black/75 p-4"
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-account-warning-title"
            aria-describedby="delete-account-warning-desc"
            data-testid="delete-account-warning-modal"
            className="animate-modal-pop-in w-full max-w-[320px] rounded-2xl bg-[#220e0b] border-2 border-[#ef4444] p-5 shadow-[0_20px_50px_rgba(0,0,0,0.85),0_0_26px_rgba(239,68,68,0.28)] space-y-4 text-center"
          >
            <div className="flex flex-col items-center gap-2.5">
              <div className="w-14 h-14 rounded-2xl bg-[#450a0a]/90 border-2 border-[#ef4444]/85 flex items-center justify-center shadow-[0_0_18px_rgba(239,68,68,0.3)]">
                <AlertTriangle className="w-7 h-7 text-[#fca5a5]" />
              </div>
              <h3
                id="delete-account-warning-title"
                className="font-laser uppercase text-xl leading-tight text-[#fca5a5]"
              >
                Delete Account?
              </h3>
            </div>

            <div className="rounded-xl bg-[#140705] border border-[#991b1b]/75 p-3">
              <p
                id="delete-account-warning-desc"
                className="text-xs font-semibold text-[#fecaca] leading-relaxed"
              >
                This will permanently remove your Buna Bolt account, profile details, leaderboard entry, and saved game stats. This action cannot be undone.
              </p>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                data-testid="delete-warning-cancel"
                onClick={handleCancelDelete}
                className="flex-1 min-h-[42px] py-2.5 px-3 rounded-xl bg-[#2b170b] hover:bg-[#3d2110] border border-[#78350f] text-xs font-bold text-[#fde68a] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                data-testid="delete-warning-proceed"
                onClick={handleProceedToCaptcha}
                className="flex-1 min-h-[42px] py-2.5 px-3 rounded-xl bg-[#dc2626] hover:bg-[#ef4444] border border-[#fca5a5]/50 text-xs font-extrabold text-white cursor-pointer shadow-md"
              >
                Proceed
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Step 2: 4-Character Security Captcha Step */}
      {deleteStage === 'captcha' && (
        <div
          data-testid="delete-account-captcha-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) handleCancelDelete();
          }}
          className="animate-modal-backdrop-in absolute inset-0 z-40 flex items-center justify-center bg-black/75 p-4"
        >
          <form
            onSubmit={handleConfirmDeleteAccount}
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-captcha-title"
            data-testid="delete-account-captcha-modal"
            className="animate-modal-pop-in w-full max-w-[320px] rounded-2xl bg-[#220e0b] border-2 border-[#ef4444] p-5 shadow-[0_20px_50px_rgba(0,0,0,0.85),0_0_26px_rgba(239,68,68,0.28)] space-y-4 text-center"
          >
            <div className="space-y-1">
              <h3
                id="delete-captcha-title"
                className="font-laser uppercase text-lg leading-tight text-[#fca5a5]"
              >
                Security Check
              </h3>
              <p className="text-xs font-semibold text-[#fecaca]/90 leading-snug">
                Enter the 4-character code below to confirm permanent account deletion.
              </p>
            </div>

            {/* Challenge Display + Refresh */}
            <div className="flex items-center justify-center gap-2">
              <div
                data-testid="delete-captcha-code"
                aria-label={`Security code ${captchaCode.split('').join(' ')}`}
                className="flex-1 rounded-xl bg-[#140705] border border-[#991b1b]/80 py-2.5 px-3 font-mono text-2xl font-black tracking-[0.42em] text-[#fde68a] select-none"
              >
                {captchaCode}
              </div>
              <button
                type="button"
                aria-label="Refresh security code"
                data-testid="delete-captcha-refresh"
                disabled={deleteBusy}
                onClick={handleRefreshCaptcha}
                className="min-w-[44px] min-h-[44px] rounded-xl bg-[#2b170b] hover:bg-[#3d2110] disabled:opacity-50 border border-[#78350f] text-[#fde68a] flex items-center justify-center cursor-pointer shrink-0"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1.5 text-left">
              <label
                htmlFor="delete-captcha-input"
                className="block text-[11px] font-bold uppercase tracking-wider text-[#fca5a5]"
              >
                Enter Code
              </label>
              <input
                id="delete-captcha-input"
                data-testid="delete-captcha-input"
                type="text"
                maxLength={4}
                autoComplete="off"
                autoCapitalize="characters"
                disabled={deleteBusy}
                value={captchaInput}
                onChange={(e) => {
                  setCaptchaInput(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4));
                  if (captchaError) setCaptchaError(null);
                }}
                placeholder="4-CHAR CODE"
                className="w-full rounded-xl bg-[#140705] border border-[#991b1b]/80 focus:border-[#ef4444] focus:outline-none px-3 py-2.5 text-center font-mono text-lg font-extrabold tracking-[0.35em] uppercase text-[#fff8eb]"
              />
              {captchaError && (
                <p
                  role="alert"
                  data-testid="delete-captcha-error"
                  className="text-xs font-bold text-[#f87171] leading-snug"
                >
                  {captchaError}
                </p>
              )}
            </div>

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                data-testid="delete-captcha-cancel"
                disabled={deleteBusy}
                onClick={handleCancelDelete}
                className="flex-1 min-h-[42px] py-2.5 px-3 rounded-xl bg-[#2b170b] hover:bg-[#3d2110] disabled:opacity-60 border border-[#78350f] text-xs font-bold text-[#fde68a] cursor-pointer"
              >
                Back / Cancel
              </button>
              <button
                type="submit"
                data-testid="delete-captcha-confirm"
                disabled={deleteBusy}
                className="flex-1 min-h-[42px] py-2.5 px-3 rounded-xl bg-[#dc2626] hover:bg-[#ef4444] disabled:opacity-60 border border-[#fca5a5]/50 text-xs font-extrabold text-white flex items-center justify-center gap-1.5 cursor-pointer shadow-md"
              >
                {deleteBusy ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                    <span>Deleting...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5 shrink-0" />
                    <span>Confirm Deletion</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
    {cropFile && (
      <AvatarCropModal
        file={cropFile}
        busy={saving}
        onCancel={() => {
          if (!saving) setCropFile(null);
        }}
        onApply={handleApplyCustomCrop}
      />
    )}
    </>
  );
}


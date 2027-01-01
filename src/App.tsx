import React, { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import {
  cancelTelegramRegistration,
  completeTelegramAccountCreation,
  deleteTelegramAccount,
  fetchTelegramAuthStatus,
  initTelegramMiniApp,
  isActiveTelegramMiniApp,
  isInsideTelegramMiniApp,
  setMiniAppSignedOutThisSession,
  signOutTelegram,
  startTelegramPopupSignIn,
  TelegramAuthError,
  updateTelegramAccountAvatar,
  updateTelegramAccountProfile,
  type PendingTelegramRegistration,
  type TelegramUser,
} from './services/telegramAuth';
import {
  clearActiveAuthToken,
  TELEGRAM_BOT_REQUIRED_EVENT,
} from './services/network';
import {
  clearLocalSession,
  getLocalSession,
  hasActiveOnboardingSession,
  permanentlyDeleteLocalAccount,
  saveLocalSession,
  updateLocalUserAvatarAndSession,
  updateLocalUserProfileAndSession,
  type BunaBoltSessionRecord,
} from './services/userStore';
import { audioManager, type MusicSlotStatus } from './game/audio';
import { clearOutfitThumbnailCache } from './game/outfitThumbnails';
import {
  loadGraphicsQualityPreference,
  saveGraphicsQualityPreference,
  type DevicePerformanceTier,
  type GraphicsQualityPreference,
} from './game/performance';
import {
  computeNextMissionStats,
  evaluateMissions,
  getActiveMissionSet,
  getMultiplierForCompletedMissions,
} from './game/missions';
import { localizeMission } from './game/missionI18n';
import {
  computePortraitFrame,
  lockPortraitOrientation,
  type PortraitFrame,
} from './game/portrait';
import { formatText } from './game/i18n';
import {
  computeReviveSpend,
  DEFAULT_PLAYER_UPGRADES,
  getAvailableRekebotsForRevive,
  getReviveCost,
  MAX_REVIVES_PER_RUN,
  RESUME_COUNTDOWN_SECONDS,
  SAVE_ME_COUNTDOWN_SECONDS,
} from './game/rules';
import { mountBunaWorld, type BunaWorldController, type LaunchOverlayProgress } from './game/world';
import { getEquippedOutfitId } from './game/outfits';
import {
  RUNNER_CHARACTERS,
  type GameState,
  type LeaderboardEntry,
  type MissionDefinition,
  type MissionStats,
  type PlayerProfile,
  type PowerUpType,
  type RunnerId,
  type RunnerOutfitId,
  type RunStats,
  type SurpriseBoxReward,
  type WardrobeHeadProjection,
} from './game/types';
import {
  applyRunToProfile,
  buildReconciledLeaderboardSnapshot,
  clearAllLocalProgressAndCaches,
  clearSubmittedRunIdsCache,
  deductBankedRekebots,
  discardRunUnopenedAgelgels,
  equipRunnerOutfit,
  evaluateHighScoreCelebration,
  fetchGlobalLeaderboardDetailed,
  flushPendingCloudSync,
  generateRunId,
  hasPendingSyncForUser,
  initRunUnopenedAgelgels,
  isStrictlyNewPersonalBest,
  loadCachedLeaderboard,
  loadLocalProfile,
  loadOrCreateCloudProfile,
  openFreeSurpriseBox,
  openRunUnopenedAgelgel,
  purchaseProfileUpgrade,
  purchaseSurpriseBox,
  recordRunStartActivity,
  resetProgressProfile,
  saveCachedLeaderboard,
  saveCloudProfileWithQueue,
  saveLocalProfile,
  syncBestScoreToLeaderboard,
  unlockRunnerOutfit,
  syncRunScore,
  upgradePowerUp,
  type UpgradeTrackKey,
} from './services/progression';
import {
  resolveInGameAvatar,
  resolveInGameAvatarDisplayUrl,
  sanitizeAvatarUpdatedAt,
} from './services/profileHelpers';
import { SiniSvgIcon } from './components/BunaIcons';
import { ErrorBoundary } from './components/ErrorBoundary';
import {
  HudOverlay,
  type MilestoneToastItem,
  type MissionToastItem,
} from './components/HudOverlay';
import { LanguageProvider, useLanguage } from './components/LanguageContext';
import { LoadingScreen } from './components/LoadingScreen';
import { StudioIntro } from './components/StudioIntro';
import type {
  AvatarUpdatePayload,
  PauseExitConfirmAction,
  ProfileUpdatePayload,
} from './components/Modals';
import { TelegramOnlyGate } from './components/TelegramOnlyGate';
import { TitleOverlay } from './components/TitleOverlay';

const GameOverModal = React.lazy(() =>
  import('./components/Modals').then((m) => ({ default: m.GameOverModal })),
);
const SaveMeModal = React.lazy(() =>
  import('./components/Modals').then((m) => ({ default: m.SaveMeModal })),
);
const LeaderboardModal = React.lazy(() =>
  import('./components/Modals').then((m) => ({ default: m.LeaderboardModal })),
);
const MeModal = React.lazy(() =>
  import('./components/Modals').then((m) => ({ default: m.MeModal })),
);
const MissionsModal = React.lazy(() =>
  import('./components/Modals').then((m) => ({ default: m.MissionsModal })),
);
const PauseModal = React.lazy(() =>
  import('./components/Modals').then((m) => ({ default: m.PauseModal })),
);
const PauseExitConfirmModal = React.lazy(() =>
  import('./components/Modals').then((m) => ({ default: m.PauseExitConfirmModal })),
);
const ResumeCountdownOverlay = React.lazy(() =>
  import('./components/Modals').then((m) => ({ default: m.ResumeCountdownOverlay })),
);
const SettingsModal = React.lazy(() =>
  import('./components/Modals').then((m) => ({ default: m.SettingsModal })),
);
const ProfileModal = React.lazy(() =>
  import('./components/Modals').then((m) => ({ default: m.ProfileModal })),
);
const TelegramAuthNoticeModal = React.lazy(() =>
  import('./components/Modals').then((m) => ({ default: m.TelegramAuthNoticeModal })),
);
const OnboardingAuthModal = React.lazy(() =>
  import('./components/OnboardingAuthModal').then((m) => ({ default: m.OnboardingAuthModal })),
);
const InfoModal = React.lazy(() =>
  import('./components/InfoModal').then((m) => ({ default: m.InfoModal })),
);

const INITIAL_STATS: RunStats = {
  distance: 0,
  multiplierLevel: 1,
  coinsCollected: 0,
  rekebotsCollected: 0,
  powerupsCollected: 0,
  score: 0,
  jumpsCount: 0,
  slidesCount: 0,
  laneChangesCount: 0,
  closeDodgesCount: 0,
  acrobaticCombosCount: 0,
  jebenaBoostsCollected: 0,
  noReviveDistance: 0,
  cleanNoHitSiniStreak: 0,
  cleanNoHitDistance: 0,
  speed: 14,
  activePowerUp: { type: null, remaining: 0, duration: 0 },
  activePowerUps: [],
  hasShield: false,
  funnyQuip: null,
  revivesUsed: 0,
  rekebotsSpentInRun: 0,
  milestoneTier: 0,
};

const MISSION_TOAST_DURATION_MS = 3000;
const MISSION_TOAST_GAP_MS = 140;
const MILESTONE_TOAST_DURATION_MS = 1900;

interface MissionRunTrack {
  lockedSetNumber: number;
  lockedMissionIds: string[];
  baselineCompletedIds: string[];
  baselineStats: MissionStats;
  activeStatKeys: Set<keyof MissionStats>;
  notifiedIds: Set<string>;
  setExhausted: boolean;
}

function BunaBoltApp() {
  const { t, language } = useLanguage();
  const languageRef = useRef(language);
  languageRef.current = language;
  const mountRef = useRef<HTMLDivElement | null>(null);
  const worldRef = useRef<BunaWorldController | null>(null);

  const [gameState, setGameState] = useState<GameState>('title');
  const [launchProgress, setLaunchProgress] = useState<LaunchOverlayProgress | null>(null);
  const launchStartedAtRef = useRef(0);
  const launchLockRef = useRef(false);
  const [runStats, setRunStats] = useState<RunStats>(INITIAL_STATS);
  const [finalStats, setFinalStats] = useState<RunStats>(INITIAL_STATS);
  const [runUnopenedAgelgels, setRunUnopenedAgelgels] = useState(0);
  const runUnopenedAgelgelsRef = useRef(0);
  const gameOverExitLockRef = useRef(false);
  const runStartingBestScoreRef = useRef(0);
  const [highScoreCelebrationResult, setHighScoreCelebrationResult] = useState<{
    isNewHighScore: boolean;
    previousBestScore: number;
    highScoreDelta: number;
  }>({
    isNewHighScore: false,
    previousBestScore: 0,
    highScoreDelta: 0,
  });

  const [profile, setProfile] = useState<PlayerProfile>(() => {
    const session = getLocalSession();
    return loadLocalProfile(session?.uid);
  });
  const profileRef = useRef(profile);
  profileRef.current = profile;

  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine !== false : true,
  );
  const [hasPendingSync, setHasPendingSync] = useState(false);

  const [telegramUser, setTelegramUser] = useState<TelegramUser | null>(null);
  const telegramUserRef = useRef<TelegramUser | null>(null);
  telegramUserRef.current = telegramUser;
  const [signingIn, setSigningIn] = useState(false);
  const [telegramNotice, setTelegramNotice] = useState<{
    message: string;
    setupRequired?: boolean;
    callbackUrl?: string;
    originUrl?: string;
    pendingRegistration?: PendingTelegramRegistration;
    submitRunAfterCreate?: boolean;
  } | null>(null);

  const [muted, setMuted] = useState(() => audioManager.isMuted());
  const [sfxVolume, setSfxVolume] = useState(() => audioManager.getSfxVolume());
  const [musicStatus, setMusicStatus] = useState<MusicSlotStatus>(() =>
    audioManager.getMusicStatus(),
  );
  const [graphicsQuality, setGraphicsQuality] = useState<GraphicsQualityPreference>(() =>
    loadGraphicsQualityPreference(),
  );
  const [activeGraphicsTier, setActiveGraphicsTier] = useState<DevicePerformanceTier>('high');

  const [openModal, setOpenModal] = useState<'me' | 'missions' | 'leaderboard' | 'audio' | 'profile' | 'info' | null>(null);
  const [newlyCompletedMissions, setNewlyCompletedMissions] = useState<MissionDefinition[]>([]);
  const [lastSetBonusRekebots, setLastSetBonusRekebots] = useState(0);
  const [lastSetBonusAgelgels, setLastSetBonusAgelgels] = useState(0);
  const [activeMissionToast, setActiveMissionToast] = useState<MissionToastItem | null>(null);
  const activeMissionToastRef = useRef<MissionToastItem | null>(null);
  activeMissionToastRef.current = activeMissionToast;
  const missionToastQueueRef = useRef<MissionToastItem[]>([]);
  const missionRunTrackRef = useRef<MissionRunTrack | null>(null);
  const toastRemainingMsRef = useRef<number>(MISSION_TOAST_DURATION_MS);
  const toastStartedAtRef = useRef<number>(0);
  const missionGapTimerRef = useRef<number | null>(null);
  const [activeMilestoneToast, setActiveMilestoneToast] = useState<MilestoneToastItem | null>(null);
  const [activeSession, setActiveSession] = useState<BunaBoltSessionRecord | null>(() =>
    getLocalSession(),
  );
  const activeSessionRef = useRef<BunaBoltSessionRecord | null>(activeSession);
  activeSessionRef.current = activeSession;
  const [leaderboardEntries, setLeaderboardEntries] = useState<LeaderboardEntry[]>(() =>
    buildReconciledLeaderboardSnapshot(loadCachedLeaderboard(), profile, activeSession),
  );
  const leaderboardEntriesRef = useRef(leaderboardEntries);
  leaderboardEntriesRef.current = leaderboardEntries;
  const leaderboardSeqRef = useRef<number>(0);
  const leaderboardLastSyncStatusRef = useRef<'idle' | 'ok' | 'offline' | 'error'>('idle');
  const liveRunBestRef = useRef<number>(0);
  const lastPushedLiveBestRef = useRef<number>(0);
  const lastMilestonePushAtRef = useRef<number>(0);
  const liveBestPushRef = useRef<((stats: RunStats) => void) | null>(null);
  const [leaderboardLoading, setLeaderboardLoading] = useState(false);
  const [leaderboardError, setLeaderboardError] = useState<string | null>(null);
  const [leaderboardErrorCode, setLeaderboardErrorCode] = useState<string | null>(null);
  const [leaderboardModalSyncStatus, setLeaderboardModalSyncStatus] = useState<
    'live' | 'syncing' | 'offline' | 'error'
  >('live');
  const [leaderboardLastSyncedAtMs, setLeaderboardLastSyncedAtMs] = useState<number | null>(null);
  const [leaderboardSyncStatus, setLeaderboardSyncStatus] = useState<
    'idle' | 'saving' | 'saved' | 'queued' | 'guest' | 'error'
  >('idle');
  const lastFinishedRunRef = useRef<{
    runId: string;
    stats: RunStats;
    isNewBest: boolean;
  } | null>(null);
  const [siniPunchSeq, setSiniPunchSeq] = useState(0);

  const gameStateRef = useRef<GameState>(gameState);
  gameStateRef.current = gameState;
  const runStatsRef = useRef<RunStats>(runStats);
  runStatsRef.current = runStats;
  const saveMeLockRef = useRef(false);
  const openModalRef = useRef(openModal);
  openModalRef.current = openModal;
  const wardrobeHeadProjRef = useRef<WardrobeHeadProjection | null>(null);
  const wardrobeHeadSubscribersRef = useRef<Set<(proj: WardrobeHeadProjection | null) => void>>(
    new Set(),
  );
  const subscribeWardrobeHeadProjection = useCallback(
    (listener: (proj: WardrobeHeadProjection | null) => void) => {
      wardrobeHeadSubscribersRef.current.add(listener);
      listener(wardrobeHeadProjRef.current);
      return () => {
        wardrobeHeadSubscribersRef.current.delete(listener);
      };
    },
    [],
  );
  const [resetSuccessToast, setResetSuccessToast] = useState(false);
  const [resetSuccessFading, setResetSuccessFading] = useState(false);
  const [welcomeBackToast, setWelcomeBackToast] = useState<{
    seq: number;
    name: string;
    fading: boolean;
  } | null>(null);
  const welcomeBackSeqRef = useRef(0);
  const [skipLoadingToContinue, setSkipLoadingToContinue] = useState(false);

  const [worldReady, setWorldReady] = useState(false);
  const [introPhase, setIntroPhase] = useState<'studio' | 'loading' | 'auth' | 'done'>('studio');
  const [studioCrossfading, setStudioCrossfading] = useState(false);
  const [resumeCountdown, setResumeCountdown] = useState<number | null>(null);
  const resumeCountdownRef = useRef<number | null>(null);
  resumeCountdownRef.current = resumeCountdown;
  const [pauseConfirmAction, setPauseConfirmAction] = useState<PauseExitConfirmAction | null>(null);
  const pauseConfirmActionRef = useRef<PauseExitConfirmAction | null>(null);
  pauseConfirmActionRef.current = pauseConfirmAction;
  const pauseExitLockRef = useRef(false);
  const blockingIntroRef = useRef(true);
  blockingIntroRef.current = introPhase !== 'done';

  const [portraitFrame, setPortraitFrame] = useState<PortraitFrame>(() =>
    typeof window !== 'undefined'
      ? computePortraitFrame(window.innerWidth, window.innerHeight)
      : computePortraitFrame(390, 844),
  );

  useEffect(() => {
    audioManager.subscribeMusicStatus(setMusicStatus);
  }, []);

  useEffect(() => {
    const syncFrame = () => {
      setPortraitFrame(computePortraitFrame(window.innerWidth, window.innerHeight));
      lockPortraitOrientation();
    };
    syncFrame();

    const onFirstGesture = () => {
      lockPortraitOrientation();
    };

    window.addEventListener('resize', syncFrame);
    window.addEventListener('orientationchange', syncFrame);
    window.visualViewport?.addEventListener('resize', syncFrame);
    window.addEventListener('pointerdown', onFirstGesture, { passive: true });
    return () => {
      window.removeEventListener('resize', syncFrame);
      window.removeEventListener('orientationchange', syncFrame);
      window.visualViewport?.removeEventListener('resize', syncFrame);
      window.removeEventListener('pointerdown', onFirstGesture);
    };
  }, []);

  // Prefetch secondary modal bundles quietly in idle time during studio intro
  useEffect(() => {
    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    const preload = () => {
      void import('./components/Modals');
      void import('./components/OnboardingAuthModal');
      void import('./components/InfoModal');
    };
    if (typeof win.requestIdleCallback === 'function') {
      const id = win.requestIdleCallback(preload, { timeout: 2500 });
      return () => win.cancelIdleCallback?.(id);
    }
    const timer = window.setTimeout(preload, 1200);
    return () => window.clearTimeout(timer);
  }, []);

  const leaderboardSyncInFlightRef = useRef(false);

  const logLeaderboardDiag = useCallback(
    (
      phase: 'boot' | 'open' | 'sse' | 'sync' | 'live_push',
      entries: LeaderboardEntry[],
      remoteBestOverride?: number | null,
    ) => {
      const uid = telegramUserRef.current?.uid ?? activeSessionRef.current?.uid ?? null;
      const localBestScore = Math.max(
        profileRef.current?.bestScore ?? 0,
        liveRunBestRef.current,
      );
      const myRow = uid ? entries.find((e) => e.userId === uid) : undefined;
      const remoteBestScore =
        typeof remoteBestOverride === 'number'
          ? remoteBestOverride
          : myRow
            ? Math.max(0, Math.floor(myRow.bestScore ?? myRow.score ?? 0))
            : 0;
      console.info('[leaderboard:diag]', {
        phase,
        tg_user_id: uid,
        localBestScore,
        remoteBestScore,
        leaderboardRowCount: entries.length,
        seq: leaderboardSeqRef.current,
        lastSyncStatus: leaderboardLastSyncStatusRef.current,
      });
    },
    [],
  );

  const applyIncomingLeaderboard = useCallback(
    (
      entries: LeaderboardEntry[],
      syncMeta?: { seq?: number; fetchedAtMs?: number },
      phase: 'boot' | 'open' | 'sse' | 'sync' | 'live_push' = 'sync',
    ): boolean => {
      const incomingSeq =
        typeof syncMeta?.seq === 'number' && Number.isFinite(syncMeta.seq) && syncMeta.seq > 0
          ? Math.floor(syncMeta.seq)
          : 0;
      if (incomingSeq > 0 && incomingSeq < leaderboardSeqRef.current) {
        return false;
      }
      if (incomingSeq > 0) {
        leaderboardSeqRef.current = incomingSeq;
      }
      const user = telegramUserRef.current;
      const session = activeSessionRef.current;
      const resolvedSelfAvatar = resolveInGameAvatar({
        profileImageMode: user?.profileImageMode ?? session?.profileImageMode,
        avatarId: user?.avatarId ?? session?.avatarId ?? null,
        customAvatarUrl: user?.customAvatarUrl ?? session?.customAvatarUrl ?? null,
        photoUrl: user?.photoUrl ?? session?.photoUrl ?? null,
      });
      const reconciled = buildReconciledLeaderboardSnapshot(
        entries,
        profileRef.current,
        {
          username: user?.username ?? session?.username ?? null,
          profileImageMode: resolvedSelfAvatar.profileImageMode,
          avatarId: resolvedSelfAvatar.avatarId,
          customAvatarUrl: resolvedSelfAvatar.customAvatarUrl,
          avatarUpdatedAt: sanitizeAvatarUpdatedAt(user?.avatarUpdatedAt ?? session?.avatarUpdatedAt),
          photoUrl: resolvedSelfAvatar.displayUrl,
          country: user?.country ?? session?.country ?? null,
        },
        gameStateRef.current === 'playing' ? liveRunBestRef.current : 0,
      );
      setLeaderboardEntries(reconciled);
      leaderboardEntriesRef.current = reconciled;
      saveCachedLeaderboard(reconciled);
      setLeaderboardError(null);
      setLeaderboardErrorCode(null);
      setLeaderboardLastSyncedAtMs(syncMeta?.fetchedAtMs ?? Date.now());
      setLeaderboardModalSyncStatus('live');
      leaderboardLastSyncStatusRef.current = 'ok';
      if (phase === 'boot' || phase === 'open') {
        logLeaderboardDiag(phase, reconciled);
      }
      return true;
    },
    [logLeaderboardDiag],
  );

  const refreshLeaderboard = useCallback(
    async (phase: 'boot' | 'open' | 'sync' = 'sync') => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        leaderboardLastSyncStatusRef.current = 'offline';
        setLeaderboardModalSyncStatus('offline');
        setLeaderboardErrorCode('OFFLINE');
        setLeaderboardError('Network offline — unable to reach leaderboard server.');
        setLeaderboardLoading(false);
        return;
      }

      setLeaderboardLoading(false);
      try {
        const { entries: list, syncMeta } = await fetchGlobalLeaderboardDetailed();
        applyIncomingLeaderboard(list, syncMeta, phase);
      } catch (err) {
        const code =
          err && typeof err === 'object' && 'code' in err && typeof (err as { code?: unknown }).code === 'string'
            ? String((err as { code: string }).code)
            : 'API_UNREACHABLE';
        const message = err instanceof Error ? err.message : 'Unable to load leaderboard.';
        leaderboardLastSyncStatusRef.current = 'error';
        setLeaderboardErrorCode(code);
        setLeaderboardError(message);
        setLeaderboardModalSyncStatus('error');
        if (phase === 'boot' || phase === 'open') {
          logLeaderboardDiag(phase, leaderboardEntriesRef.current);
        }
      } finally {
        setLeaderboardLoading(false);
      }
    },
    [applyIncomingLeaderboard, logLeaderboardDiag],
  );

  const reconcileAndRefreshLeaderboard = useCallback(
    async (
      uidOverride?: string,
      options?: { phase?: 'boot' | 'open' | 'sync'; keepalive?: boolean; forceLiveBest?: number },
    ) => {
      const phase = options?.phase ?? 'sync';
      if (leaderboardSyncInFlightRef.current && !options?.keepalive) return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        leaderboardLastSyncStatusRef.current = 'offline';
        setLeaderboardModalSyncStatus('offline');
        setLeaderboardErrorCode('OFFLINE');
        setLeaderboardError('Network offline — unable to reach leaderboard server.');
        setLeaderboardLoading(false);
        return;
      }
      leaderboardSyncInFlightRef.current = true;
      try {
        const uid = uidOverride ?? telegramUserRef.current?.uid ?? activeSessionRef.current?.uid;
        if (uid && uid.startsWith('tg_')) {
          const currentProfile = profileRef.current;
          const hasCompletedRun = (currentProfile?.runsCompleted ?? 0) >= 1;
          if (hasCompletedRun) {
            void flushPendingCloudSync(uid);
          }
          const liveBest = Math.max(
            currentProfile && currentProfile.uid === uid ? currentProfile.bestScore : 0,
            options?.forceLiveBest ?? 0,
            gameStateRef.current === 'playing' ? liveRunBestRef.current : 0,
          );
          if (hasCompletedRun && liveBest > 0) {
            const candidate =
              currentProfile && currentProfile.uid === uid
                ? {
                    bestScore: liveBest,
                    bestDistance: currentProfile.bestDistance,
                    updatedAtMs: currentProfile.updatedAtMs,
                    resetAtMs: currentProfile.resetAtMs,
                  }
                : { bestScore: liveBest, updatedAtMs: Date.now() };
            try {
              const syncRes = await syncBestScoreToLeaderboard(uid, candidate, {
                keepalive: options?.keepalive,
              });
              if (Array.isArray(syncRes.entries)) {
                if (syncRes.profileBestScore && syncRes.profileBestScore > lastPushedLiveBestRef.current) {
                  lastPushedLiveBestRef.current = syncRes.profileBestScore;
                }
                applyIncomingLeaderboard(syncRes.entries, syncRes.syncMeta, phase);
                setLeaderboardLoading(false);
                return;
              }
            } catch (err) {
              console.warn('[leaderboard] Best-score submit failed, falling back to GET /api/leaderboard:', {
                uid,
                error: err instanceof Error ? err.message : String(err),
              });
            }
          }
        }
        await refreshLeaderboard(phase);
      } finally {
        leaderboardSyncInFlightRef.current = false;
      }
    },
    [applyIncomingLeaderboard, refreshLeaderboard],
  );

  // Coalesced/throttled live high-score push during active gameplay (never before first completed run)
  liveBestPushRef.current = (stats: RunStats) => {
    if (gameStateRef.current !== 'playing') return;
    if ((profileRef.current?.runsCompleted ?? 0) < 1) return;
    const score = Math.max(0, Math.floor(stats.score));
    const currentBest = profileRef.current?.bestScore ?? 0;
    const liveBest = Math.max(currentBest, score);
    if (liveBest <= currentBest || liveBest <= liveRunBestRef.current) return;

    liveRunBestRef.current = liveBest;
    const uid = telegramUserRef.current?.uid ?? activeSessionRef.current?.uid;
    if (!uid || !uid.startsWith('tg_')) return;

    // Immediately update in-memory/persisted snapshot so HUD and modal reflect new personal best instantly
    const optimisticSelfAvatar = resolveInGameAvatar({
      profileImageMode:
        telegramUserRef.current?.profileImageMode ?? activeSessionRef.current?.profileImageMode,
      avatarId: telegramUserRef.current?.avatarId ?? activeSessionRef.current?.avatarId ?? null,
      customAvatarUrl:
        telegramUserRef.current?.customAvatarUrl ??
        activeSessionRef.current?.customAvatarUrl ??
        null,
      photoUrl: telegramUserRef.current?.photoUrl ?? activeSessionRef.current?.photoUrl ?? null,
    });
    const optimistic = buildReconciledLeaderboardSnapshot(
      leaderboardEntriesRef.current,
      profileRef.current,
      {
        username: telegramUserRef.current?.username ?? activeSessionRef.current?.username ?? null,
        profileImageMode: optimisticSelfAvatar.profileImageMode,
        avatarId: optimisticSelfAvatar.avatarId,
        customAvatarUrl: optimisticSelfAvatar.customAvatarUrl,
        avatarUpdatedAt: sanitizeAvatarUpdatedAt(
          telegramUserRef.current?.avatarUpdatedAt ?? activeSessionRef.current?.avatarUpdatedAt,
        ),
        photoUrl: optimisticSelfAvatar.displayUrl,
        country: telegramUserRef.current?.country ?? activeSessionRef.current?.country ?? null,
      },
      liveBest,
    );
    setLeaderboardEntries(optimistic);
    leaderboardEntriesRef.current = optimistic;
    saveCachedLeaderboard(optimistic);

    // Throttle backend network push to at most once every 1500ms while running
    const now = Date.now();
    if (now - lastMilestonePushAtRef.current < 1500) return;
    if (liveBest <= lastPushedLiveBestRef.current) return;
    lastMilestonePushAtRef.current = now;
    lastPushedLiveBestRef.current = liveBest;

    void syncBestScoreToLeaderboard(uid, {
      bestScore: liveBest,
      bestDistance: Math.max(profileRef.current.bestDistance, Math.floor(stats.distance)),
      updatedAtMs: now,
      resetAtMs: profileRef.current.resetAtMs,
    })
      .then((res) => {
        if (Array.isArray(res.entries)) {
          applyIncomingLeaderboard(res.entries, res.syncMeta, 'live_push');
        }
      })
      .catch(() => {
        // Roll back optimistic push watermark so run end / hide / pagehide / modal open guarantees flush.
        if (lastPushedLiveBestRef.current === liveBest) {
          lastPushedLiveBestRef.current = currentBest;
        }
      });
  };

  // Startup hydration, lifecycle sync, and keepalive unload flush for live new-best scores
  useEffect(() => {
    void reconcileAndRefreshLeaderboard(undefined, { phase: 'boot' });

    const flushLiveBestKeepalive = () => {
      const uid = telegramUserRef.current?.uid ?? activeSessionRef.current?.uid;
      const liveBest = Math.max(profileRef.current?.bestScore ?? 0, liveRunBestRef.current);
      if (uid && uid.startsWith('tg_') && liveBest > lastPushedLiveBestRef.current) {
        lastPushedLiveBestRef.current = liveBest;
        void reconcileAndRefreshLeaderboard(uid, {
          phase: 'sync',
          keepalive: true,
          forceLiveBest: liveBest,
        });
      }
    };

    const onOnline = () => {
      void reconcileAndRefreshLeaderboard(undefined, { phase: 'sync' });
    };
    const onFocus = () => {
      void reconcileAndRefreshLeaderboard(undefined, { phase: 'sync' });
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        flushLiveBestKeepalive();
        void flushPendingCloudSync(telegramUserRef.current?.uid);
      } else if (document.visibilityState === 'visible') {
        void reconcileAndRefreshLeaderboard(undefined, { phase: 'sync' });
      }
    };
    const onPageHide = () => {
      if (gameStateRef.current === 'gameover' && runUnopenedAgelgelsRef.current > 0) {
        gameOverExitLockRef.current = true;
        runUnopenedAgelgelsRef.current = discardRunUnopenedAgelgels();
        setRunUnopenedAgelgels(0);
        setFinalStats(INITIAL_STATS);
      }
      flushLiveBestKeepalive();
      void flushPendingCloudSync(telegramUserRef.current?.uid);
    };

    const onBeforeUnload = () => {
      if (gameStateRef.current === 'gameover' && runUnopenedAgelgelsRef.current > 0) {
        gameOverExitLockRef.current = true;
        runUnopenedAgelgelsRef.current = discardRunUnopenedAgelgels();
        setRunUnopenedAgelgels(0);
      }
      flushLiveBestKeepalive();
    };

    window.addEventListener('online', onOnline);
    window.addEventListener('focus', onFocus);
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('beforeunload', onBeforeUnload);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener('beforeunload', onBeforeUnload);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [reconcileAndRefreshLeaderboard]);

  // Live SSE leaderboard stream (header-authenticated via fetch ReadableStream; falls back to lightweight polling)
  useEffect(() => {
    if (typeof fetch !== 'function' || typeof AbortController === 'undefined') return;
    let cancelled = false;
    let streamActive = false;
    let controller: AbortController | null = null;
    let reconnectTimer: number | null = null;
    let fallbackTimer: number | null = null;

    const connectStream = async () => {
      if (cancelled || document.visibilityState === 'hidden') return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      controller = new AbortController();
      try {
        const resp = await fetch('/api/leaderboard/stream', {
          method: 'GET',
          credentials: 'include',
          cache: 'no-store',
          headers: { Accept: 'text/event-stream' },
          signal: controller.signal,
        });
        if (!resp.ok || !resp.body) {
          throw new Error(`SSE HTTP ${resp.status}`);
        }
        streamActive = true;
        const reader = resp.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        while (!cancelled) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const frames = buffer.split('\n\n');
          buffer = frames.pop() ?? '';
          for (const frame of frames) {
            const dataLine = frame
              .split('\n')
              .find((line) => line.startsWith('data: '));
            if (!dataLine) continue;
            try {
              const payload = JSON.parse(dataLine.slice(6)) as {
                ok?: boolean;
                seq?: number;
                entries?: LeaderboardEntry[];
                syncMeta?: { seq?: number; fetchedAtMs?: number };
              };
              if (payload.ok && Array.isArray(payload.entries)) {
                applyIncomingLeaderboard(
                  payload.entries,
                  payload.syncMeta ?? (typeof payload.seq === 'number' ? { seq: payload.seq } : undefined),
                  'sse',
                );
              }
            } catch {
              // Ignore malformed SSE keepalive/fragment
            }
          }
        }
      } catch {
        // Stream disconnected or unsupported; schedule reconnect and let fallback polling keep UI fresh.
      } finally {
        streamActive = false;
        if (!cancelled) {
          reconnectTimer = window.setTimeout(() => {
            void connectStream();
          }, 8000);
        }
      }
    };

    void connectStream();

    // Lightweight fallback poll runs only when SSE is not actively streaming
    fallbackTimer = window.setInterval(() => {
      if (cancelled || streamActive || document.visibilityState !== 'visible') return;
      if (gameStateRef.current === 'playing') return;
      void refreshLeaderboard('sync');
    }, openModal === 'leaderboard' ? 10_000 : 15_000);

    return () => {
      cancelled = true;
      controller?.abort();
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      if (fallbackTimer !== null) window.clearInterval(fallbackTimer);
    };
  }, [applyIncomingLeaderboard, openModal, refreshLeaderboard]);

  const persistTelegramSession = useCallback((user: TelegramUser) => {
    const existing = getLocalSession();
    const resolvedAvatar = resolveInGameAvatar({
      profileImageMode: user.profileImageMode,
      avatarId: user.avatarId,
      customAvatarUrl: user.customAvatarUrl,
      photoUrl: user.photoUrl,
    });
    const avatarUpdatedAt = sanitizeAvatarUpdatedAt(user.avatarUpdatedAt);
    const saved = saveLocalSession({
      ...(existing && existing.telegramId === user.telegramId ? existing : {}),
      uid: user.uid,
      authMethod: 'telegram',
      displayName: user.displayName,
      name: user.displayName,
      username: user.username,
      telegramId: user.telegramId,
      profileImageMode: resolvedAvatar.profileImageMode,
      avatarId: resolvedAvatar.avatarId,
      customAvatarUrl: resolvedAvatar.customAvatarUrl,
      ...(avatarUpdatedAt ? { avatarUpdatedAt } : {}),
      photoUrl: resolvedAvatar.displayUrl,
      ...(user.phoneNumber ? { phoneNumber: user.phoneNumber } : {}),
      ...(user.country ? { country: user.country } : {}),
      ...(user.language ? { language: user.language } : {}),
      createdAt:
        existing && existing.telegramId === user.telegramId && existing.createdAt
          ? existing.createdAt
          : new Date().toISOString(),
      signedInAt: new Date().toISOString(),
    });
    setActiveSession(saved);
  }, []);

  const syncTelegramProfile = useCallback(async (user: TelegramUser) => {
    try {
      const cloudProfile = await loadOrCreateCloudProfile(
        user.uid,
        user.displayName || 'Telegram Runner',
        profileRef.current,
      );
      const merged = saveLocalProfile(cloudProfile);
      profileRef.current = merged;
      setProfile(merged);
      worldRef.current?.setPowerUpLevels(merged.powerUpLevels);
      worldRef.current?.setUpgrades(merged.upgrades ?? DEFAULT_PLAYER_UPGRADES);
      if (gameStateRef.current === 'title') {
        worldRef.current?.setRunnerCharacter(
          merged.selectedRunner,
          true,
          getEquippedOutfitId(merged, merged.selectedRunner),
        );
        worldRef.current?.setBaseMultiplier(
          getMultiplierForCompletedMissions(merged.completedMissionIds),
        );
      }
      await flushPendingCloudSync(user.uid);
      await reconcileAndRefreshLeaderboard(user.uid, { phase: 'boot' });
    } catch (err) {
      console.error('Failed to sync Telegram profile:', err);
    }
  }, [reconcileAndRefreshLeaderboard]);

  // Telegram Mini App init + session status check (strictly honors buna_bolt_session)
  useEffect(() => {
    let active = true;
    initTelegramMiniApp();

    const localSession = getLocalSession();
    if (!localSession) {
      setActiveSession(null);
      setTelegramUser(null);
      return () => {
        active = false;
      };
    }

    const fallbackAvatar = resolveInGameAvatar({
      profileImageMode: localSession.profileImageMode,
      avatarId: localSession.avatarId,
      customAvatarUrl: localSession.customAvatarUrl,
      photoUrl: localSession.photoUrl,
    });
    const fallbackAvatarUpdatedAt = sanitizeAvatarUpdatedAt(localSession.avatarUpdatedAt);
    const fallbackUser: TelegramUser = {
      uid: localSession.uid,
      telegramId: localSession.telegramId,
      displayName: localSession.name || localSession.displayName,
      username: localSession.username ?? null,
      profileImageMode: fallbackAvatar.profileImageMode,
      avatarId: fallbackAvatar.avatarId,
      customAvatarUrl: fallbackAvatar.customAvatarUrl,
      ...(fallbackAvatarUpdatedAt ? { avatarUpdatedAt: fallbackAvatarUpdatedAt } : {}),
      photoUrl: fallbackAvatar.displayUrl,
      ...(localSession.phoneNumber ? { phoneNumber: localSession.phoneNumber } : {}),
      ...(localSession.country ? { country: localSession.country } : {}),
      ...(localSession.language ? { language: localSession.language } : {}),
    };

    fetchTelegramAuthStatus()
      .then((status) => {
        if (!active) return;
        if (status.connected && status.user) {
          setTelegramUser(status.user);
          persistTelegramSession(status.user);
          void syncTelegramProfile(status.user);
        } else {
          // Keep existing buna_bolt_session and attempt HMAC-backed profile sync/recovery
          setTelegramUser(fallbackUser);
          void syncTelegramProfile(fallbackUser);
        }
      })
      .catch(() => {
        if (!active) return;
        setTelegramUser(fallbackUser);
      });

    return () => {
      active = false;
    };
  }, [persistTelegramSession, syncTelegramProfile]);

  // Network and pending sync watcher
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    const checkPending = () => {
      const uid = telegramUser?.uid ?? activeSession?.uid;
      setHasPendingSync(hasPendingSyncForUser(uid));
    };
    checkPending();
    const interval = window.setInterval(checkPending, 4000);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.clearInterval(interval);
    };
  }, [telegramUser, activeSession, leaderboardSyncStatus]);

  // Cross-device lifecycle synchronization:
  // Re-sync progress and leaderboards on returning to Mini App (visibilitychange), window focus,
  // network reconnection, and Telegram WebApp viewport change/resume.
  useEffect(() => {
    let debounceTimer: number | null = null;

    const triggerReSync = () => {
      const user = telegramUserRef.current;
      if (!user) return;
      // Do not interrupt active gameplay runs
      if (gameStateRef.current !== 'title' && gameStateRef.current !== 'gameover' && openModalRef.current === null) {
        return;
      }
      if (debounceTimer !== null) {
        window.clearTimeout(debounceTimer);
      }
      debounceTimer = window.setTimeout(() => {
        void flushPendingCloudSync(user.uid);
        void syncTelegramProfile(user);
        void reconcileAndRefreshLeaderboard(user.uid);
      }, 350);
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        triggerReSync();
      }
    };

    const handleFocus = () => {
      triggerReSync();
    };

    const handleOnline = () => {
      const user = telegramUserRef.current;
      if (user) {
        void flushPendingCloudSync(user.uid);
      }
      triggerReSync();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', handleFocus);
    window.addEventListener('online', handleOnline);

    const tgWin = typeof window !== 'undefined'
      ? (window as unknown as {
          Telegram?: {
            WebApp?: {
              onEvent?: (name: string, cb: () => void) => void;
              offEvent?: (name: string, cb: () => void) => void;
            };
          };
        })
      : undefined;
    const webApp = tgWin?.Telegram?.WebApp;
    if (webApp?.onEvent) {
      try {
        webApp.onEvent('viewportChanged', triggerReSync);
      } catch {
        // Non-fatal if webview environment doesn't support event emitter
      }
    }

    return () => {
      if (debounceTimer !== null) {
        window.clearTimeout(debounceTimer);
      }
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener('online', handleOnline);
      if (webApp?.offEvent) {
        try {
          webApp.offEvent('viewportChanged', triggerReSync);
        } catch {
          // Non-fatal
        }
      }
    };
  }, [reconcileAndRefreshLeaderboard, syncTelegramProfile]);


  const clearMissionToastState = useCallback(() => {
    if (missionGapTimerRef.current !== null) {
      window.clearTimeout(missionGapTimerRef.current);
      missionGapTimerRef.current = null;
    }
    missionToastQueueRef.current = [];
    missionRunTrackRef.current = null;
    toastRemainingMsRef.current = MISSION_TOAST_DURATION_MS;
    toastStartedAtRef.current = 0;
    activeMissionToastRef.current = null;
    setActiveMissionToast(null);
  }, []);

  const clearMilestoneToastState = useCallback(() => {
    setActiveMilestoneToast(null);
  }, []);

  const initMissionRunTrack = useCallback((p: PlayerProfile) => {
    const activeSet = getActiveMissionSet(p.completedMissionIds);
    missionRunTrackRef.current = {
      lockedSetNumber: activeSet.setNumber,
      lockedMissionIds: activeSet.missions.map((m) => m.id),
      baselineCompletedIds: [...p.completedMissionIds],
      baselineStats: { ...p.missionStats },
      activeStatKeys: new Set(activeSet.missions.map((m) => m.statKey)),
      notifiedIds: new Set(p.completedMissionIds),
      setExhausted: false,
    };
  }, []);

  const showNextMissionToast = useCallback(() => {
    if (activeMissionToastRef.current || missionGapTimerRef.current !== null) return;
    const next = missionToastQueueRef.current.shift();
    if (!next) return;
    toastRemainingMsRef.current = MISSION_TOAST_DURATION_MS;
    activeMissionToastRef.current = next;
    setActiveMissionToast(next);
    audioManager.playMissionComplete();
  }, []);

  const checkLiveMissionCompletions = useCallback(
    (stats: RunStats) => {
      if (gameStateRef.current !== 'playing') return;
      if (!missionRunTrackRef.current) {
        initMissionRunTrack(profileRef.current);
      }
      const track = missionRunTrackRef.current;
      if (!track || track.setExhausted) return;

      const nextStats = computeNextMissionStats(
        track.baselineStats,
        stats,
        track.activeStatKeys,
      );

      const evalRes = evaluateMissions(
        nextStats,
        track.baselineCompletedIds,
        track.lockedSetNumber,
      );
      let enqueued = false;
      for (const mission of evalRes.newlyCompleted) {
        if (!track.notifiedIds.has(mission.id)) {
          track.notifiedIds.add(mission.id);
          const localized = localizeMission(mission, languageRef.current);
          missionToastQueueRef.current.push({ id: mission.id, title: localized.title });
          enqueued = true;
        }
      }
      if (
        evalRes.setCompleted ||
        track.lockedMissionIds.every((id) => track.notifiedIds.has(id))
      ) {
        track.setExhausted = true;
      }
      if (enqueued) {
        showNextMissionToast();
      }
    },
    [initMissionRunTrack, showNextMissionToast],
  );

  // Pause-safe 3-second display timer & queued banner progression
  useEffect(() => {
    if (!activeMissionToast || gameState !== 'playing') return;
    const waitMs = Math.max(0, toastRemainingMsRef.current);
    toastStartedAtRef.current = Date.now();
    const timer = window.setTimeout(() => {
      toastRemainingMsRef.current = 0;
      activeMissionToastRef.current = null;
      setActiveMissionToast(null);
      if (missionToastQueueRef.current.length > 0 && missionGapTimerRef.current === null) {
        missionGapTimerRef.current = window.setTimeout(() => {
          missionGapTimerRef.current = null;
          if (gameStateRef.current === 'playing') {
            showNextMissionToast();
          }
        }, MISSION_TOAST_GAP_MS);
      }
    }, waitMs);

    return () => {
      window.clearTimeout(timer);
      const elapsed = Date.now() - toastStartedAtRef.current;
      toastRemainingMsRef.current = Math.max(0, waitMs - elapsed);
    };
  }, [activeMissionToast, gameState, showNextMissionToast]);

  // Drain any queued banner immediately when resuming back into active gameplay
  useEffect(() => {
    if (gameState === 'playing' && !activeMissionToast && missionToastQueueRef.current.length > 0) {
      showNextMissionToast();
    }
  }, [gameState, activeMissionToast, showNextMissionToast]);

  // 1.9-second milestone box timer; hides immediately if game leaves 'playing' (Pause, Collision, SaveMe, GameOver, Menu)
  useEffect(() => {
    if (!activeMilestoneToast) return;
    if (gameState !== 'playing') {
      setActiveMilestoneToast(null);
      return;
    }
    const timer = window.setTimeout(() => {
      setActiveMilestoneToast(null);
    }, MILESTONE_TOAST_DURATION_MS);

    return () => {
      window.clearTimeout(timer);
    };
  }, [activeMilestoneToast, gameState]);

  const handleRunEnded = useCallback(async (endedStats: RunStats) => {
    const lockedSetNumber = missionRunTrackRef.current?.lockedSetNumber;
    const previousBest = runStartingBestScoreRef.current > 0
      ? runStartingBestScoreRef.current
      : profileRef.current.bestScore;
    const celebration = evaluateHighScoreCelebration(endedStats.score, previousBest);
    const isNewBest = celebration.isNewHighScore;
    const runId = generateRunId();

    setHighScoreCelebrationResult(celebration);
    clearMissionToastState();
    clearMilestoneToastState();
    gameOverExitLockRef.current = false;
    const collectedRunAgelgels = initRunUnopenedAgelgels(endedStats);
    runUnopenedAgelgelsRef.current = collectedRunAgelgels;
    setRunUnopenedAgelgels(collectedRunAgelgels);
    setFinalStats(endedStats);
    lastFinishedRunRef.current = { runId, stats: endedStats, isNewBest };

    const {
      updatedProfile,
      newlyCompletedMissions: completedNow,
      bonusRekebots,
      bonusAgelgels,
    } = applyRunToProfile(profileRef.current, endedStats, lockedSetNumber);
    const savedLocal = saveLocalProfile(updatedProfile);
    liveRunBestRef.current = 0;
    setProfile(savedLocal);
    setNewlyCompletedMissions(completedNow);
    setLastSetBonusRekebots(bonusRekebots);
    setLastSetBonusAgelgels(bonusAgelgels);
    worldRef.current?.setBaseMultiplier(
      getMultiplierForCompletedMissions(savedLocal.completedMissionIds),
    );

    const user = telegramUserRef.current;
    if (!user) {
      setLeaderboardSyncStatus('guest');
      return;
    }

    // Always sync run state and score on every Game Over (deduplicated by runId with retry on failure).
    setLeaderboardSyncStatus(isNewBest ? 'saving' : 'idle');
    try {
      const { profileRes, scoreRes, updatedProfile: cloudSyncedProfile } = await syncRunScore({
        runId,
        uid: user.uid,
        runnerName: savedLocal.displayName,
        characterId: savedLocal.selectedRunner,
        runStats: endedStats,
        updatedProfile: savedLocal,
      });
      if (cloudSyncedProfile) {
        setProfile(cloudSyncedProfile);
      }
      if ((scoreRes.submitted || scoreRes.duplicate) && !scoreRes.queued) {
        lastPushedLiveBestRef.current = Math.max(
          lastPushedLiveBestRef.current,
          savedLocal.bestScore,
        );
      }
      if (Array.isArray(scoreRes.entries)) {
        applyIncomingLeaderboard(scoreRes.entries, scoreRes.syncMeta, 'sync');
        const lowestTop = scoreRes.entries.length >= 10
          ? scoreRes.entries[scoreRes.entries.length - 1]?.score ?? 0
          : 0;
        const myRow = scoreRes.entries.find((e) => e.userId === user.uid);
        if (
          savedLocal.bestScore > 0 &&
          (!myRow ? savedLocal.bestScore > lowestTop : myRow.score < savedLocal.bestScore)
        ) {
          void reconcileAndRefreshLeaderboard(user.uid);
        }
      } else {
        void reconcileAndRefreshLeaderboard(user.uid);
      }
      if (isNewBest) {
        if (scoreRes.queued) {
          setLeaderboardSyncStatus('queued');
        } else if (profileRes === 'synced' || scoreRes.submitted || scoreRes.duplicate) {
          setLeaderboardSyncStatus('saved');
        } else {
          setLeaderboardSyncStatus('idle');
        }
      } else {
        setLeaderboardSyncStatus('idle');
      }
    } catch (err) {
      console.error('Cloud sync failed:', err);
      setLeaderboardSyncStatus(isNewBest ? 'queued' : 'idle');
    }
  }, [applyIncomingLeaderboard, clearMilestoneToastState, clearMissionToastState, reconcileAndRefreshLeaderboard]);

  // Mount Three.js WebGL world once
  useEffect(() => {
    if (!mountRef.current) return;
    document.body.dataset.state = 'title';

    const params = new URLSearchParams(window.location.search);
    const isAutostart = params.get('autostart') === '1';

    const initMult = getMultiplierForCompletedMissions(profileRef.current.completedMissionIds);
    const controller = mountBunaWorld(
      mountRef.current,
      profileRef.current.selectedRunner,
      initMult,
      {
        onHudUpdate: (stats) => {
          setRunStats(stats);
          checkLiveMissionCompletions(stats);
          liveBestPushRef.current?.(stats);
        },
        onSiniArrived: () => {
          setSiniPunchSeq((n) => n + 1);
        },
        onStateChange: (next) => {
          gameStateRef.current = next;
          if (next !== 'playing') {
            setActiveMilestoneToast(null);
          }
          if (next === 'saveme' || next === 'title' || next === 'playing' || next === 'resuming') {
            saveMeLockRef.current = false;
          }
          if (next !== 'paused') {
            pauseConfirmActionRef.current = null;
            setPauseConfirmAction(null);
            pauseExitLockRef.current = false;
          }
          if (next !== 'resuming') {
            resumeCountdownRef.current = null;
            setResumeCountdown(null);
          }
          if (next === 'launching') {
            launchLockRef.current = true;
            launchStartedAtRef.current = performance.now();
          } else {
            launchLockRef.current = false;
            setLaunchProgress(null);
          }
          setGameState(next);
        },
        onLaunchProgress: (progress) => {
          setLaunchProgress(progress);
        },
        onDistanceMilestone: (event) => {
          if (gameStateRef.current !== 'playing') return;
          setActiveMilestoneToast({
            tier: event.tier,
            distanceMeters: event.distanceMeters,
          });
        },
        onWardrobeHeadProjection: (projection) => {
          wardrobeHeadProjRef.current = projection;
          wardrobeHeadSubscribersRef.current.forEach((listener) => listener(projection));
        },
        onRunEnded: handleRunEnded,
      },
      !isAutostart,
      getEquippedOutfitId(profileRef.current, profileRef.current.selectedRunner),
    );
    controller.setPowerUpLevels(profileRef.current.powerUpLevels);
    controller.setUpgrades(profileRef.current.upgrades ?? DEFAULT_PLAYER_UPGRADES);
    worldRef.current = controller;
    setActiveGraphicsTier(controller.getGraphicsStatus().activeTier);
    setWorldReady(true);

    // Support ?autostart=1 for instant gameplay launch
    if (isAutostart) {
      initMissionRunTrack(profileRef.current);
      controller.startRun();
    }

    return () => {
      clearMissionToastState();
      clearMilestoneToastState();
      clearOutfitThumbnailCache();
      controller.dispose();
      worldRef.current = null;
      setWorldReady(false);
    };
  }, [handleRunEnded, checkLiveMissionCompletions, clearMilestoneToastState, clearMissionToastState, initMissionRunTrack]);

  const handleStart = useCallback(() => {
    lockPortraitOrientation();
    clearMissionToastState();
    clearMilestoneToastState();
    initMissionRunTrack(profileRef.current);
    gameOverExitLockRef.current = true;
    runStartingBestScoreRef.current = profileRef.current.bestScore;
    setHighScoreCelebrationResult({
      isNewHighScore: false,
      previousBestScore: profileRef.current.bestScore,
      highScoreDelta: 0,
    });
    runUnopenedAgelgelsRef.current = discardRunUnopenedAgelgels();
    setRunUnopenedAgelgels(0);
    setFinalStats(INITIAL_STATS);
    resumeCountdownRef.current = null;
    setResumeCountdown(null);
    setOpenModal(null);
    setNewlyCompletedMissions([]);
    setLastSetBonusRekebots(0);
    setLastSetBonusAgelgels(0);
    setLeaderboardSyncStatus('idle');
    setSiniPunchSeq(0);
    saveMeLockRef.current = false;
    audioManager.playMenuClick();
    worldRef.current?.setPowerUpLevels(profileRef.current.powerUpLevels);
    worldRef.current?.setUpgrades(profileRef.current.upgrades ?? DEFAULT_PLAYER_UPGRADES);
    worldRef.current?.setBaseMultiplier(
      getMultiplierForCompletedMissions(profileRef.current.completedMissionIds),
    );
    worldRef.current?.startRun();
    if (telegramUserRef.current) {
      recordRunStartActivity();
    }
  }, [clearMilestoneToastState, clearMissionToastState, initMissionRunTrack]);

  const handleLaunchFromLobby = useCallback(() => {
    // Ignore repeated RUN NOW clicks or stray inputs while transitioning or when a modal is open
    if (gameStateRef.current !== 'title' || launchLockRef.current || openModalRef.current !== null) return;
    if (!worldRef.current) return;
    launchLockRef.current = true;
    lockPortraitOrientation();
    clearMissionToastState();
    clearMilestoneToastState();
    initMissionRunTrack(profileRef.current);
    runStartingBestScoreRef.current = profileRef.current.bestScore;
    setHighScoreCelebrationResult({
      isNewHighScore: false,
      previousBestScore: profileRef.current.bestScore,
      highScoreDelta: 0,
    });
    runUnopenedAgelgelsRef.current = discardRunUnopenedAgelgels();
    setRunUnopenedAgelgels(0);
    setFinalStats(INITIAL_STATS);
    resumeCountdownRef.current = null;
    setResumeCountdown(null);
    setOpenModal(null);
    setNewlyCompletedMissions([]);
    setLastSetBonusRekebots(0);
    setLastSetBonusAgelgels(0);
    setLeaderboardSyncStatus('idle');
    setSiniPunchSeq(0);
    saveMeLockRef.current = false;
    audioManager.playMenuClick();
    worldRef.current?.setPowerUpLevels(profileRef.current.powerUpLevels);
    worldRef.current?.setUpgrades(profileRef.current.upgrades ?? DEFAULT_PLAYER_UPGRADES);
    worldRef.current?.setBaseMultiplier(
      getMultiplierForCompletedMissions(profileRef.current.completedMissionIds),
    );
    worldRef.current?.launchFromLobby();
    if (telegramUserRef.current) {
      recordRunStartActivity();
    }
  }, [clearMilestoneToastState, clearMissionToastState, initMissionRunTrack]);

  const handleSkipLaunch = useCallback(() => {
    if (gameStateRef.current !== 'launching') return;
    // Brief double-tap guard so frantic taps on RUN NOW cannot skip the opening burst
    if (performance.now() - launchStartedAtRef.current < 160) return;
    worldRef.current?.skipLaunchCutscene();
  }, []);

  const startResumeCountdown = useCallback(() => {
    if (resumeCountdownRef.current !== null) return;
    audioManager.playMenuClick();
    resumeCountdownRef.current = RESUME_COUNTDOWN_SECONDS;
    setResumeCountdown(RESUME_COUNTDOWN_SECONDS);
  }, []);

  const handleSaveMe = useCallback(() => {
    if (saveMeLockRef.current || gameStateRef.current !== 'saveme') return;
    const world = worldRef.current;
    if (!world) return;

    const latestStats = world.getSnapshot() ?? runStatsRef.current;
    const revivesUsed = latestStats.revivesUsed ?? 0;
    const runSpent = latestStats.rekebotsSpentInRun ?? 0;
    const spend = computeReviveSpend(
      profileRef.current.totalRekebots,
      latestStats.rekebotsCollected,
      runSpent,
      revivesUsed,
    );
    if (!spend.canAfford) return;

    saveMeLockRef.current = true;
    const previousProfile = profileRef.current;
    if (spend.deductFromBanked > 0) {
      const deducted = deductBankedRekebots(previousProfile, spend.deductFromBanked);
      if (!deducted.success) {
        saveMeLockRef.current = false;
        return;
      }
      profileRef.current = deducted.updatedProfile;
      setProfile(deducted.updatedProfile);
    }

    const revived = world.reviveRun(spend.deductFromRun);
    if (!revived) {
      if (spend.deductFromBanked > 0) {
        const refunded = saveLocalProfile(previousProfile);
        profileRef.current = refunded;
        setProfile(refunded);
        if (refunded.uid.startsWith('tg_')) {
          void saveCloudProfileWithQueue(refunded);
        }
      }
      saveMeLockRef.current = false;
      return;
    }

    startResumeCountdown();
    saveMeLockRef.current = false;
  }, [startResumeCountdown]);

  const handleSkipSaveMe = useCallback(() => {
    if (saveMeLockRef.current || gameStateRef.current !== 'saveme') return;
    saveMeLockRef.current = true;
    audioManager.playMenuClick();
    worldRef.current?.finalizeRunFromSaveMe();
  }, []);

  const handleSiniTargetMeasure = useCallback((x: number, y: number) => {
    worldRef.current?.setHudSiniTarget(x, y);
  }, []);

  const handleResumeRequest = useCallback(() => {
    if (
      gameStateRef.current !== 'paused' ||
      resumeCountdownRef.current !== null ||
      pauseConfirmActionRef.current !== null
    ) {
      return;
    }
    const started = worldRef.current?.beginResumeCountdown() ?? false;
    if (!started) return;
    startResumeCountdown();
  }, [startResumeCountdown]);

  const handleRequestPauseConfirm = useCallback((action: PauseExitConfirmAction) => {
    if (
      gameStateRef.current !== 'paused' ||
      resumeCountdownRef.current !== null ||
      pauseExitLockRef.current
    ) {
      return;
    }
    audioManager.playMenuClick();
    pauseConfirmActionRef.current = action;
    setPauseConfirmAction(action);
  }, []);

  const handleCancelPauseConfirm = useCallback(() => {
    if (pauseExitLockRef.current || pauseConfirmActionRef.current === null) return;
    audioManager.playMenuClick();
    pauseConfirmActionRef.current = null;
    setPauseConfirmAction(null);
  }, []);

  const handleAbortToMainMenu = useCallback(() => {
    clearMissionToastState();
    clearMilestoneToastState();
    initMissionRunTrack(profileRef.current);
    gameOverExitLockRef.current = true;
    runStartingBestScoreRef.current = profileRef.current.bestScore;
    setHighScoreCelebrationResult({
      isNewHighScore: false,
      previousBestScore: profileRef.current.bestScore,
      highScoreDelta: 0,
    });
    runUnopenedAgelgelsRef.current = discardRunUnopenedAgelgels();
    setRunUnopenedAgelgels(0);
    setFinalStats(INITIAL_STATS);
    resumeCountdownRef.current = null;
    setResumeCountdown(null);
    setOpenModal(null);
    setNewlyCompletedMissions([]);
    setLastSetBonusRekebots(0);
    setLastSetBonusAgelgels(0);
    setLeaderboardSyncStatus('idle');
    setSiniPunchSeq(0);
    saveMeLockRef.current = false;
    setRunStats(INITIAL_STATS);
    audioManager.playMenuClick();
    worldRef.current?.returnToTitle();
  }, [clearMilestoneToastState, clearMissionToastState, initMissionRunTrack]);

  const handleGameOverRestart = useCallback(() => {
    if (gameStateRef.current !== 'gameover' || gameOverExitLockRef.current) return;
    gameOverExitLockRef.current = true;
    setHighScoreCelebrationResult({
      isNewHighScore: false,
      previousBestScore: profileRef.current.bestScore,
      highScoreDelta: 0,
    });
    runUnopenedAgelgelsRef.current = discardRunUnopenedAgelgels();
    setRunUnopenedAgelgels(0);
    setFinalStats(INITIAL_STATS);
    handleStart();
  }, [handleStart]);

  const handleGameOverMainMenu = useCallback(() => {
    if (gameStateRef.current !== 'gameover' || gameOverExitLockRef.current) return;
    setHighScoreCelebrationResult({
      isNewHighScore: false,
      previousBestScore: profileRef.current.bestScore,
      highScoreDelta: 0,
    });
    handleAbortToMainMenu();
  }, [handleAbortToMainMenu]);

  const handleProceedPauseConfirm = useCallback(() => {
    if (pauseExitLockRef.current) return;
    const action = pauseConfirmActionRef.current;
    if (!action || gameStateRef.current !== 'paused') return;
    pauseExitLockRef.current = true;
    pauseConfirmActionRef.current = null;
    setPauseConfirmAction(null);
    setHighScoreCelebrationResult({
      isNewHighScore: false,
      previousBestScore: profileRef.current.bestScore,
      highScoreDelta: 0,
    });
    if (action === 'restart') {
      setRunStats(INITIAL_STATS);
      handleStart();
    } else {
      handleAbortToMainMenu();
    }
  }, [handleAbortToMainMenu, handleStart]);

  useEffect(() => {
    if (resumeCountdown === null) return;
    const timer = window.setTimeout(() => {
      if (gameStateRef.current !== 'resuming') {
        resumeCountdownRef.current = null;
        setResumeCountdown(null);
        return;
      }
      if (resumeCountdown > 1) {
        audioManager.playMenuClick();
        const nextCount = resumeCountdown - 1;
        resumeCountdownRef.current = nextCount;
        setResumeCountdown(nextCount);
      } else {
        resumeCountdownRef.current = null;
        setResumeCountdown(null);
        worldRef.current?.resumeRun();
      }
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [resumeCountdown]);

  // Cancel active 3-2-1 countdown cleanly into Pause if app/tab is backgrounded
  useEffect(() => {
    const cancelCountdownToPaused = () => {
      if (gameStateRef.current === 'resuming' || resumeCountdownRef.current !== null) {
        resumeCountdownRef.current = null;
        setResumeCountdown(null);
        if (worldRef.current?.getState() === 'resuming') {
          worldRef.current.pauseRun();
        }
      }
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        cancelCountdownToPaused();
      }
    };
    window.addEventListener('pagehide', cancelCountdownToPaused);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('pagehide', cancelCountdownToPaused);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);

  const handleToggleMute = useCallback(() => {
    const next = !audioManager.isMuted();
    audioManager.setMuted(next);
    setMuted(next);
  }, []);

  const outfitUnlockLockRef = useRef(false);

  const handleSelectRunner = useCallback(
    async (id: RunnerId) => {
      const char = RUNNER_CHARACTERS.find((c) => c.id === id);
      if (!char) return;
      const current = profileRef.current;
      let nextProfile = current;

      if (!current.unlockedRunners.includes(id)) {
        if (current.totalSini < char.costSini) return;
        nextProfile = {
          ...current,
          totalSini: current.totalSini - char.costSini,
          unlockedRunners: [...current.unlockedRunners, id],
          selectedRunner: id,
        };
      } else {
        nextProfile = { ...current, selectedRunner: id };
      }

      const saved = saveLocalProfile(nextProfile);
      profileRef.current = saved;
      setProfile(saved);
      worldRef.current?.setRunnerCharacter(id, true, getEquippedOutfitId(saved, id));
      if (telegramUserRef.current) {
        void saveCloudProfileWithQueue(saved);
      }
    },
    [],
  );

  const handleUnlockOutfit = useCallback((runnerId: RunnerId, outfitId: RunnerOutfitId): boolean => {
    if (outfitUnlockLockRef.current) return false;
    outfitUnlockLockRef.current = true;
    try {
      const res = unlockRunnerOutfit(profileRef.current, runnerId, outfitId);
      if (!res.success) {
        return false;
      }
      profileRef.current = res.updatedProfile;
      setProfile(res.updatedProfile);
      worldRef.current?.setWardrobePreview(true, runnerId, outfitId);
      audioManager.playIntroCelebrate();
      if (telegramUserRef.current) {
        void saveCloudProfileWithQueue(res.updatedProfile);
      }
      return true;
    } finally {
      window.setTimeout(() => {
        outfitUnlockLockRef.current = false;
      }, 200);
    }
  }, []);

  const handleEquipOutfit = useCallback((runnerId: RunnerId, outfitId: RunnerOutfitId): boolean => {
    const res = equipRunnerOutfit(profileRef.current, runnerId, outfitId);
    if (!res.success) {
      return false;
    }
    profileRef.current = res.updatedProfile;
    setProfile(res.updatedProfile);
    worldRef.current?.setWardrobePreview(true, runnerId, outfitId);
    if (telegramUserRef.current) {
      void saveCloudProfileWithQueue(res.updatedProfile);
    }
    return true;
  }, []);

  const handleUpgradePowerUp = useCallback((type: PowerUpType) => {
    const res = upgradePowerUp(profileRef.current, type);
    if (res.success) {
      setProfile(res.updatedProfile);
      worldRef.current?.setPowerUpLevels(res.updatedProfile.powerUpLevels);
      if (telegramUserRef.current) {
        void saveCloudProfileWithQueue(res.updatedProfile);
      }
    }
  }, []);

  const handlePurchaseUpgrade = useCallback((key: UpgradeTrackKey) => {
    const res = purchaseProfileUpgrade(profileRef.current, key);
    if (res.success) {
      setProfile(res.updatedProfile);
      worldRef.current?.setUpgrades(res.updatedProfile.upgrades ?? DEFAULT_PLAYER_UPGRADES);
      if (telegramUserRef.current) {
        void saveCloudProfileWithQueue(res.updatedProfile);
      }
    }
  }, []);

  const handlePurchaseSurpriseBox = useCallback((): SurpriseBoxReward | null => {
    const res = purchaseSurpriseBox(profileRef.current);
    if (res.success && res.reward) {
      setProfile(res.updatedProfile);
      if (telegramUserRef.current) {
        void saveCloudProfileWithQueue(res.updatedProfile);
      }
      return res.reward;
    }
    return null;
  }, []);

  const handleOpenFreeSurpriseBox = useCallback((): SurpriseBoxReward | null => {
    const res = openFreeSurpriseBox(profileRef.current);
    if (res.success && res.reward) {
      profileRef.current = res.updatedProfile;
      setProfile(res.updatedProfile);
      if (telegramUserRef.current) {
        void saveCloudProfileWithQueue(res.updatedProfile);
      }
      return res.reward;
    }
    return null;
  }, []);

  const handleOpenRunAgelgel = useCallback((): {
    reward: SurpriseBoxReward;
    remaining: number;
  } | null => {
    if (
      gameStateRef.current !== 'gameover' ||
      gameOverExitLockRef.current ||
      runUnopenedAgelgelsRef.current <= 0
    ) {
      return null;
    }
    const res = openRunUnopenedAgelgel(profileRef.current, runUnopenedAgelgelsRef.current);
    if (!res.success || !res.reward) {
      return null;
    }
    runUnopenedAgelgelsRef.current = res.remainingAgelgels;
    setRunUnopenedAgelgels(res.remainingAgelgels);
    profileRef.current = res.updatedProfile;
    setProfile(res.updatedProfile);
    return {
      reward: res.reward,
      remaining: res.remainingAgelgels,
    };
  }, []);

  const handleSignIn = useCallback(async () => {
    audioManager.playMenuClick();
    setMiniAppSignedOutThisSession(false);
    setSigningIn(true);
    setTelegramNotice(null);
    try {
      const result = await startTelegramPopupSignIn();
      if (result.status === 'needs_registration') {
        setTelegramNotice({
          message:
            'Welcome! No Buna Bolt account found for your Telegram account. Create one to continue.',
          pendingRegistration: {
            telegramUser: result.telegramUser,
            pendingRegistrationToken: result.pendingRegistrationToken,
            suggestedDisplayName: result.suggestedDisplayName,
          },
          submitRunAfterCreate: false,
        });
        return;
      }

      if (result.status !== 'authenticated') {
        return;
      }

      setTelegramUser(result.user);
      persistTelegramSession(result.user);
      await syncTelegramProfile(result.user);
      const returnName = result.user.displayName?.trim() || profileRef.current.displayName || 'Runner';
      welcomeBackSeqRef.current += 1;
      setWelcomeBackToast({ seq: welcomeBackSeqRef.current, name: returnName, fading: false });
      if (openModalRef.current === 'leaderboard') {
        refreshLeaderboard();
      }
    } catch (err) {
      if (err instanceof TelegramAuthError) {
        setTelegramNotice({
          message: err.message,
          setupRequired: err.setupRequired,
          callbackUrl: err.callbackUrl,
          originUrl: err.origin,
        });
      } else {
        setTelegramNotice({
          message: err instanceof Error ? err.message : 'Telegram sign-in failed.',
        });
      }
    } finally {
      setSigningIn(false);
    }
  }, [persistTelegramSession, refreshLeaderboard, syncTelegramProfile]);

  const handleSignOut = useCallback(async () => {
    audioManager.playMenuClick();
    if (isInsideTelegramMiniApp()) {
      setMiniAppSignedOutThisSession(true);
    }
    clearActiveAuthToken();
    clearLocalSession();
    const freshProfile = clearAllLocalProgressAndCaches();
    clearSubmittedRunIdsCache();
    lastFinishedRunRef.current = null;
    runUnopenedAgelgelsRef.current = discardRunUnopenedAgelgels();
    setRunUnopenedAgelgels(0);
    setFinalStats(INITIAL_STATS);
    setActiveSession(null);
    setProfile(freshProfile);
    liveRunBestRef.current = 0;
    lastPushedLiveBestRef.current = 0;
    lastMilestonePushAtRef.current = 0;
    leaderboardEntriesRef.current = [];
    setLeaderboardEntries([]);
    setLeaderboardLastSyncedAtMs(null);
    setLeaderboardModalSyncStatus('live');
    worldRef.current?.setPowerUpLevels(freshProfile.powerUpLevels);
    worldRef.current?.setUpgrades(freshProfile.upgrades ?? DEFAULT_PLAYER_UPGRADES);
    worldRef.current?.setRunnerCharacter(
      freshProfile.selectedRunner,
      true,
      getEquippedOutfitId(freshProfile, freshProfile.selectedRunner),
    );
    worldRef.current?.setBaseMultiplier(1);
    try {
      await signOutTelegram();
    } catch {
      // Clear local session state even if network request fails
    }
    setTelegramUser(null);
  }, []);

  const handleSettingsSignOut = useCallback(async () => {
    audioManager.playMenuClick();
    if (isInsideTelegramMiniApp()) {
      setMiniAppSignedOutThisSession(true);
    }
    // Only clear active session and cached progress; never remove buna_bolt_users, language, or music volume.
    clearActiveAuthToken();
    clearLocalSession();
    const freshProfile = clearAllLocalProgressAndCaches();
    clearSubmittedRunIdsCache();
    lastFinishedRunRef.current = null;
    runUnopenedAgelgelsRef.current = discardRunUnopenedAgelgels();
    setRunUnopenedAgelgels(0);
    setFinalStats(INITIAL_STATS);
    setActiveSession(null);
    setTelegramUser(null);
    setTelegramNotice(null);
    setProfile(freshProfile);
    liveRunBestRef.current = 0;
    lastPushedLiveBestRef.current = 0;
    lastMilestonePushAtRef.current = 0;
    leaderboardEntriesRef.current = [];
    setLeaderboardEntries([]);
    setLeaderboardLastSyncedAtMs(null);
    setLeaderboardModalSyncStatus('live');
    worldRef.current?.setPowerUpLevels(freshProfile.powerUpLevels);
    worldRef.current?.setUpgrades(freshProfile.upgrades ?? DEFAULT_PLAYER_UPGRADES);
    worldRef.current?.setRunnerCharacter(
      freshProfile.selectedRunner,
      true,
      getEquippedOutfitId(freshProfile, freshProfile.selectedRunner),
    );
    worldRef.current?.setBaseMultiplier(1);
    try {
      await signOutTelegram();
    } catch {
      // Clear local session state even if network request fails
    }
    setOpenModal(null);
    worldRef.current?.returnToTitle();
    setGameState('title');
    setSkipLoadingToContinue(true);
    setIntroPhase('loading');
  }, []);

  const handleOnboardingAuthenticated = useCallback(
    (
      session: BunaBoltSessionRecord,
      user: TelegramUser,
      hydratedProfile?: PlayerProfile,
      options?: { isReturningSignIn?: boolean },
    ) => {
      audioManager.playMenuClick();
      setActiveSession(session);
      setTelegramUser(user);
      const cleanName = session.name || session.displayName;
      if (hydratedProfile) {
        const synced = saveLocalProfile({
          ...hydratedProfile,
          ...(cleanName ? { displayName: cleanName } : {}),
        });
        profileRef.current = synced;
        setProfile(synced);
        worldRef.current?.setPowerUpLevels(synced.powerUpLevels);
        worldRef.current?.setUpgrades(synced.upgrades ?? DEFAULT_PLAYER_UPGRADES);
        worldRef.current?.setRunnerCharacter(
          synced.selectedRunner,
          true,
          getEquippedOutfitId(synced, synced.selectedRunner),
        );
        worldRef.current?.setBaseMultiplier(
          getMultiplierForCompletedMissions(synced.completedMissionIds),
        );
        void reconcileAndRefreshLeaderboard(user.uid);
      } else {
        if (cleanName && profileRef.current.displayName !== cleanName) {
          const updated = saveLocalProfile({
            ...profileRef.current,
            displayName: cleanName,
          });
          setProfile(updated);
        }
        void syncTelegramProfile(user);
      }
      setSkipLoadingToContinue(false);
      worldRef.current?.setLoadingPreview(false);
      setIntroPhase('done');
      if (options?.isReturningSignIn) {
        welcomeBackSeqRef.current += 1;
        setWelcomeBackToast({
          seq: welcomeBackSeqRef.current,
          name: cleanName || user.displayName || 'Runner',
          fading: false,
        });
      }
    },
    [reconcileAndRefreshLeaderboard, syncTelegramProfile],
  );

  const handleSaveProfile = useCallback(
    async (updates: ProfileUpdatePayload) => {
      audioManager.playMenuClick();
      const targetTelegramId =
        activeSession?.telegramId || telegramUserRef.current?.telegramId || '';
      if (!targetTelegramId) {
        throw new Error('No active account session found.');
      }

      const incomingAvatar = resolveInGameAvatar({
        profileImageMode: updates.profileImageMode,
        avatarId: updates.avatarId,
        customAvatarUrl: updates.customAvatarUrl,
        photoUrl: updates.photoUrl,
      });
      const avatarUpdatedAt = sanitizeAvatarUpdatedAt(updates.avatarUpdatedAt) ?? Date.now();
      const serverResult = await updateTelegramAccountProfile({
        name: updates.name,
        profileImageMode: incomingAvatar.profileImageMode,
        avatarId: incomingAvatar.avatarId,
        customAvatarUrl: incomingAvatar.customAvatarUrl,
        avatarUpdatedAt,
        photoUrl: incomingAvatar.displayUrl,
        age: updates.age,
        gender: updates.gender,
        country: updates.country,
      });
      const resolvedAvatar = serverResult
        ? resolveInGameAvatar({
            profileImageMode: serverResult.account.profileImageMode,
            avatarId: serverResult.account.avatarId,
            customAvatarUrl: serverResult.account.customAvatarUrl,
            photoUrl: serverResult.account.photoUrl,
          })
        : incomingAvatar;
      const resolvedAvatarUpdatedAt =
        sanitizeAvatarUpdatedAt(serverResult?.account.avatarUpdatedAt) ?? avatarUpdatedAt;
      const { session: nextSession, account } = updateLocalUserProfileAndSession({
        telegramId: targetTelegramId,
        uid: activeSession?.uid || telegramUserRef.current?.uid,
        name: serverResult?.account.name ?? updates.name,
        profileImageMode: resolvedAvatar.profileImageMode,
        avatarId: resolvedAvatar.avatarId,
        customAvatarUrl: resolvedAvatar.customAvatarUrl,
        avatarUpdatedAt: resolvedAvatarUpdatedAt,
        photoUrl: resolvedAvatar.displayUrl,
        age: serverResult?.account.age ?? updates.age,
        gender: serverResult?.account.gender ?? updates.gender,
        country: serverResult?.account.country ?? updates.country,
        hasPassword: serverResult?.account.hasPassword ?? activeSession?.hasPassword,
        language: serverResult?.account.language ?? activeSession?.language,
      });

      setActiveSession(nextSession);

      const nextTelegramUser: TelegramUser = serverResult?.user ?? {
        uid: nextSession.uid,
        telegramId: nextSession.telegramId,
        displayName: account.displayName,
        username: account.username ?? null,
        profileImageMode: resolvedAvatar.profileImageMode,
        avatarId: resolvedAvatar.avatarId,
        customAvatarUrl: resolvedAvatar.customAvatarUrl,
        avatarUpdatedAt: resolvedAvatarUpdatedAt,
        photoUrl: resolvedAvatar.displayUrl,
        ...(account.phoneNumber ? { phoneNumber: account.phoneNumber } : {}),
        ...(account.country ? { country: account.country } : {}),
      };
      setTelegramUser(nextTelegramUser);

      const updatedProfile = saveLocalProfile({
        ...profileRef.current,
        displayName: account.displayName,
      });
      setProfile(updatedProfile);
      const nextEntries = leaderboardEntriesRef.current.map((entry) =>
        entry.userId === nextTelegramUser.uid
          ? {
              ...entry,
              runnerName: account.displayName,
              profileImageMode: resolvedAvatar.profileImageMode,
              avatarId: resolvedAvatar.avatarId,
              customAvatarUrl: resolvedAvatar.customAvatarUrl,
              avatarUpdatedAt: resolvedAvatarUpdatedAt,
              photoUrl: resolvedAvatar.displayUrl,
              country: account.country ?? null,
            }
          : entry,
      );
      setLeaderboardEntries(nextEntries);
      leaderboardEntriesRef.current = nextEntries;
      saveCachedLeaderboard(nextEntries);
      void saveCloudProfileWithQueue(updatedProfile);
      void reconcileAndRefreshLeaderboard(nextTelegramUser.uid);
    },
    [activeSession, reconcileAndRefreshLeaderboard],
  );

  const handleSaveAvatar = useCallback(
    async (updates: AvatarUpdatePayload) => {
      audioManager.playMenuClick();
      const targetTelegramId =
        activeSession?.telegramId || telegramUserRef.current?.telegramId || '';
      if (!targetTelegramId) {
        throw new Error('No active account session found.');
      }

      const incomingAvatar = resolveInGameAvatar({
        profileImageMode: updates.profileImageMode,
        avatarId: updates.avatarId,
        customAvatarUrl: updates.customAvatarUrl,
        photoUrl: updates.photoUrl,
      });
      const avatarUpdatedAt = sanitizeAvatarUpdatedAt(updates.avatarUpdatedAt) ?? Date.now();
      const serverResult = await updateTelegramAccountAvatar({
        profileImageMode: incomingAvatar.profileImageMode,
        avatarId: incomingAvatar.avatarId,
        customAvatarUrl: incomingAvatar.customAvatarUrl,
        avatarUpdatedAt,
        photoUrl: incomingAvatar.displayUrl,
      });

      const resolvedAvatar = serverResult
        ? resolveInGameAvatar({
            profileImageMode: serverResult.avatar.profileImageMode,
            avatarId: serverResult.avatar.avatarId,
            customAvatarUrl: serverResult.avatar.customAvatarUrl,
            photoUrl: serverResult.avatar.photoUrl,
          })
        : incomingAvatar;
      const resolvedAvatarUpdatedAt =
        sanitizeAvatarUpdatedAt(serverResult?.avatar.avatarUpdatedAt) ?? avatarUpdatedAt;

      const { session: nextSession, account } = updateLocalUserAvatarAndSession({
        telegramId: targetTelegramId,
        uid: activeSession?.uid || telegramUserRef.current?.uid,
        displayNameFallback:
          telegramUserRef.current?.displayName || profileRef.current.displayName,
        profileImageMode: resolvedAvatar.profileImageMode,
        avatarId: resolvedAvatar.avatarId,
        customAvatarUrl: resolvedAvatar.customAvatarUrl,
        avatarUpdatedAt: resolvedAvatarUpdatedAt,
        photoUrl: resolvedAvatar.displayUrl,
      });

      setActiveSession(nextSession);

      const nextTelegramUser: TelegramUser = serverResult?.user ?? {
        uid: nextSession.uid,
        telegramId: nextSession.telegramId,
        displayName:
          account?.displayName ||
          nextSession.displayName ||
          telegramUserRef.current?.displayName ||
          profileRef.current.displayName,
        username: account?.username ?? nextSession.username ?? null,
        profileImageMode: resolvedAvatar.profileImageMode,
        avatarId: resolvedAvatar.avatarId,
        customAvatarUrl: resolvedAvatar.customAvatarUrl,
        avatarUpdatedAt: resolvedAvatarUpdatedAt,
        photoUrl: resolvedAvatar.displayUrl,
        ...(nextSession.phoneNumber ? { phoneNumber: nextSession.phoneNumber } : {}),
        ...(nextSession.country ? { country: nextSession.country } : {}),
        ...(nextSession.language ? { language: nextSession.language } : {}),
      };
      setTelegramUser(nextTelegramUser);

      const nextEntries = leaderboardEntriesRef.current.map((entry) =>
        entry.userId === nextTelegramUser.uid
          ? {
              ...entry,
              profileImageMode: resolvedAvatar.profileImageMode,
              avatarId: resolvedAvatar.avatarId,
              customAvatarUrl: resolvedAvatar.customAvatarUrl,
              avatarUpdatedAt: resolvedAvatarUpdatedAt,
              photoUrl: resolvedAvatar.displayUrl,
            }
          : entry,
      );
      setLeaderboardEntries(nextEntries);
      leaderboardEntriesRef.current = nextEntries;
      saveCachedLeaderboard(nextEntries);
      void reconcileAndRefreshLeaderboard(nextTelegramUser.uid);
    },
    [activeSession, reconcileAndRefreshLeaderboard],
  );

  const handleDeleteAccount = useCallback(async () => {
    audioManager.playMenuClick();
    if (isInsideTelegramMiniApp()) {
      setMiniAppSignedOutThisSession(true);
    }
    const targetTelegramId =
      activeSession?.telegramId || telegramUserRef.current?.telegramId || null;
    const targetUid = activeSession?.uid || telegramUserRef.current?.uid || profileRef.current.uid;

    try {
      await deleteTelegramAccount();
    } catch {
      // Proceed with local account, session, and saved progress cleanup even if server cookie already expired
    }
    clearActiveAuthToken();

    permanentlyDeleteLocalAccount({
      telegramId: targetTelegramId,
      uid: targetUid,
    });

    const freshProfile = clearAllLocalProgressAndCaches(targetUid);
    setProfile(freshProfile);
    setActiveSession(null);
    setTelegramUser(null);
    setTelegramNotice(null);
    clearMissionToastState();
    clearMilestoneToastState();
    setNewlyCompletedMissions([]);
    runUnopenedAgelgelsRef.current = discardRunUnopenedAgelgels();
    setRunUnopenedAgelgels(0);
    setFinalStats(INITIAL_STATS);
    liveRunBestRef.current = 0;
    lastPushedLiveBestRef.current = 0;
    lastMilestonePushAtRef.current = 0;
    leaderboardEntriesRef.current = [];
    setLeaderboardEntries([]);
    setLeaderboardError(null);
    setLeaderboardErrorCode(null);
    setLeaderboardLastSyncedAtMs(null);
    setLeaderboardModalSyncStatus('live');
    setLeaderboardSyncStatus('idle');
    setOpenModal(null);
    worldRef.current?.setRunnerCharacter('abebe', false, 'default');
    worldRef.current?.setBaseMultiplier(1);
    worldRef.current?.setPowerUpLevels(freshProfile.powerUpLevels);
    worldRef.current?.setUpgrades(freshProfile.upgrades ?? DEFAULT_PLAYER_UPGRADES);
    worldRef.current?.returnToTitle();
    setGameState('title');
    setSkipLoadingToContinue(true);
    setIntroPhase('loading');
  }, [activeSession, clearMilestoneToastState, clearMissionToastState]);

  const submitAuthenticatedGameOverRun = useCallback(
    async (user: TelegramUser) => {
      const previousCloud = await loadOrCreateCloudProfile(
        user.uid,
        user.displayName || 'Telegram Runner',
        profileRef.current,
      );
      const saved = saveLocalProfile(previousCloud);
      setProfile(saved);

      const finished = lastFinishedRunRef.current;
      if (!finished) {
        await saveCloudProfileWithQueue(saved);
        setLeaderboardSyncStatus('idle');
        return;
      }

      setLeaderboardSyncStatus(finished.isNewBest ? 'saving' : 'idle');
      const { profileRes, scoreRes, updatedProfile: cloudSyncedProfile } = await syncRunScore({
        runId: finished.runId,
        uid: user.uid,
        runnerName: saved.displayName,
        characterId: saved.selectedRunner,
        runStats: finished.stats,
        updatedProfile: saved,
      });
      if (cloudSyncedProfile) {
        setProfile(cloudSyncedProfile);
      }
      liveRunBestRef.current = 0;
      if ((scoreRes.submitted || scoreRes.duplicate) && !scoreRes.queued) {
        lastPushedLiveBestRef.current = Math.max(
          lastPushedLiveBestRef.current,
          saved.bestScore,
        );
      }
      if (Array.isArray(scoreRes.entries)) {
        applyIncomingLeaderboard(scoreRes.entries, scoreRes.syncMeta, 'sync');
        const lowestTop = scoreRes.entries.length >= 10
          ? scoreRes.entries[scoreRes.entries.length - 1]?.score ?? 0
          : 0;
        const myRow = scoreRes.entries.find((e) => e.userId === user.uid);
        if (
          saved.bestScore > 0 &&
          (!myRow ? saved.bestScore > lowestTop : myRow.score < saved.bestScore)
        ) {
          void reconcileAndRefreshLeaderboard(user.uid);
        }
      } else {
        void reconcileAndRefreshLeaderboard(user.uid);
      }
      void flushPendingCloudSync(user.uid);
      if (finished.isNewBest || scoreRes.isNewBest) {
        if (scoreRes.queued) {
          setLeaderboardSyncStatus('queued');
        } else if (profileRes === 'synced' || scoreRes.submitted || scoreRes.duplicate) {
          setLeaderboardSyncStatus('saved');
        } else {
          setLeaderboardSyncStatus('idle');
        }
      } else {
        setLeaderboardSyncStatus('idle');
      }
    },
    [applyIncomingLeaderboard, reconcileAndRefreshLeaderboard],
  );

  const handleSignInAndSubmit = useCallback(async () => {
    audioManager.playMenuClick();
    setMiniAppSignedOutThisSession(false);
    setSigningIn(true);
    setTelegramNotice(null);
    try {
      const result = await startTelegramPopupSignIn();
      if (result.status === 'needs_registration') {
        setTelegramNotice({
          message:
            'Welcome! No Buna Bolt account found for your Telegram account. Create one to continue.',
          pendingRegistration: {
            telegramUser: result.telegramUser,
            pendingRegistrationToken: result.pendingRegistrationToken,
            suggestedDisplayName: result.suggestedDisplayName,
          },
          submitRunAfterCreate: true,
        });
        return;
      }

      if (result.status !== 'authenticated') {
        return;
      }

      setTelegramUser(result.user);
      persistTelegramSession(result.user);
      const returnName = result.user.displayName?.trim() || profileRef.current.displayName || 'Runner';
      welcomeBackSeqRef.current += 1;
      setWelcomeBackToast({ seq: welcomeBackSeqRef.current, name: returnName, fading: false });
      await submitAuthenticatedGameOverRun(result.user);
    } catch (err) {
      setLeaderboardSyncStatus('error');
      if (err instanceof TelegramAuthError) {
        setTelegramNotice({
          message: err.message,
          setupRequired: err.setupRequired,
          callbackUrl: err.callbackUrl,
          originUrl: err.origin,
        });
      } else {
        setTelegramNotice({
          message: err instanceof Error ? err.message : 'Telegram sign-in failed.',
        });
      }
    } finally {
      setSigningIn(false);
    }
  }, [submitAuthenticatedGameOverRun]);

  const handleCreateTelegramAccount = useCallback(
    async (displayName: string) => {
      const pending = telegramNotice?.pendingRegistration;
      if (!pending) return;
      const shouldSubmitRun = Boolean(telegramNotice?.submitRunAfterCreate);

      const { user } = await completeTelegramAccountCreation({
        pendingRegistrationToken: pending.pendingRegistrationToken,
        displayName,
      });

      setTelegramUser(user);
      persistTelegramSession(user);
      setTelegramNotice(null);

      if (shouldSubmitRun) {
        await submitAuthenticatedGameOverRun(user);
      } else {
        await syncTelegramProfile(user);
        if (openModalRef.current === 'leaderboard') {
          refreshLeaderboard();
        }
      }
    },
    [persistTelegramSession, refreshLeaderboard, submitAuthenticatedGameOverRun, syncTelegramProfile, telegramNotice],
  );

  const handleCloseTelegramNotice = useCallback(() => {
    const token = telegramNotice?.pendingRegistration?.pendingRegistrationToken;
    if (token) {
      void cancelTelegramRegistration(token);
    }
    setTelegramNotice(null);
  }, [telegramNotice]);

  useEffect(() => {
    if (!resetSuccessToast) {
      setResetSuccessFading(false);
      return;
    }
    setResetSuccessFading(false);
    const fadeTimer = window.setTimeout(() => {
      setResetSuccessFading(true);
    }, 3000);
    const hideTimer = window.setTimeout(() => {
      setResetSuccessToast(false);
      setResetSuccessFading(false);
    }, 3500);
    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(hideTimer);
    };
  }, [resetSuccessToast]);

  const welcomeBackSeq = welcomeBackToast?.seq ?? null;
  useEffect(() => {
    if (welcomeBackSeq === null) return;
    const fadeTimer = window.setTimeout(() => {
      setWelcomeBackToast((prev) =>
        prev && prev.seq === welcomeBackSeq ? { ...prev, fading: true } : prev,
      );
    }, 2000);
    const hideTimer = window.setTimeout(() => {
      setWelcomeBackToast((prev) =>
        prev && prev.seq === welcomeBackSeq ? null : prev,
      );
    }, 2500);
    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(hideTimer);
    };
  }, [welcomeBackSeq]);

  const handleResetProgress = useCallback(async () => {
    const user = telegramUserRef.current;
    const session = activeSessionRef.current ?? getLocalSession();
    const resolvedUid = user?.uid || session?.uid || profileRef.current.uid;
    const resolvedDisplayName =
      user?.displayName || session?.name || session?.displayName || profileRef.current.displayName;
    const fresh = await resetProgressProfile(resolvedUid, resolvedDisplayName);
    setProfile(fresh);
    clearMissionToastState();
    clearMilestoneToastState();
    clearSubmittedRunIdsCache();
    lastFinishedRunRef.current = null;
    setNewlyCompletedMissions([]);
    setLastSetBonusRekebots(0);
    setLastSetBonusAgelgels(0);
    runUnopenedAgelgelsRef.current = discardRunUnopenedAgelgels();
    setRunUnopenedAgelgels(0);
    setRunStats(INITIAL_STATS);
    setFinalStats(INITIAL_STATS);
    liveRunBestRef.current = 0;
    lastPushedLiveBestRef.current = 0;
    lastMilestonePushAtRef.current = 0;
    const resetSeedEntries = loadCachedLeaderboard();
    leaderboardEntriesRef.current = resetSeedEntries;
    setLeaderboardEntries(resetSeedEntries);
    setLeaderboardError(null);
    setLeaderboardLastSyncedAtMs(Date.now());
    setLeaderboardModalSyncStatus('live');
    setLeaderboardSyncStatus('idle');
    worldRef.current?.setRunnerCharacter('abebe', false, 'default');
    worldRef.current?.setBaseMultiplier(1);
    worldRef.current?.setPowerUpLevels(fresh.powerUpLevels);
    worldRef.current?.setUpgrades(fresh.upgrades ?? DEFAULT_PLAYER_UPGRADES);
    setOpenModal(null);
    setResetSuccessFading(false);
    setResetSuccessToast(true);
    audioManager.playMenuClick();
    void refreshLeaderboard('sync');
  }, [clearMilestoneToastState, clearMissionToastState, refreshLeaderboard]);

  // Unified Keyboard Input (Section 3.1 + Title/Pause controls)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (blockingIntroRef.current) return;
      const activeTag = (document.activeElement as HTMLElement | null)?.tagName;
      if (activeTag === 'INPUT' || activeTag === 'TEXTAREA') return;

      const state = gameStateRef.current;
      const modal = openModalRef.current;

      if (e.code === 'KeyM') {
        e.preventDefault();
        handleToggleMute();
        return;
      }

      if (state === 'resuming') {
        if (
          e.code === 'ArrowLeft' ||
          e.code === 'ArrowRight' ||
          e.code === 'ArrowUp' ||
          e.code === 'ArrowDown' ||
          e.code === 'KeyP' ||
          e.code === 'Escape' ||
          e.code === 'KeyA' ||
          e.code === 'KeyD' ||
          e.code === 'KeyW' ||
          e.code === 'KeyS' ||
          e.code === 'Space'
        ) {
          e.preventDefault();
        }
        return;
      }

      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (modal) {
          if (modal === 'me') {
            worldRef.current?.setWardrobePreview(
              false,
              profileRef.current.selectedRunner,
              getEquippedOutfitId(profileRef.current, profileRef.current.selectedRunner),
            );
          }
          setOpenModal(null);
          return;
        }
        if (state === 'saveme') {
          if (e.code === 'Escape') {
            e.preventDefault();
            handleSkipSaveMe();
          }
          return;
        }
        if (state === 'playing') {
          e.preventDefault();
          worldRef.current?.pauseRun();
          return;
        }
        if (state === 'paused') {
          e.preventDefault();
          if (pauseConfirmActionRef.current !== null) {
            handleCancelPauseConfirm();
          } else {
            handleResumeRequest();
          }
          return;
        }
      }

      if (state === 'launching') {
        if (
          e.code === 'ArrowLeft' ||
          e.code === 'ArrowRight' ||
          e.code === 'ArrowUp' ||
          e.code === 'ArrowDown' ||
          e.code === 'KeyP' ||
          e.code === 'KeyA' ||
          e.code === 'KeyD' ||
          e.code === 'KeyW' ||
          e.code === 'KeyS' ||
          e.code === 'Space'
        ) {
          e.preventDefault();
        }
        return;
      }

      if (state === 'title' && !modal && (e.code === 'Enter' || e.code === 'Space')) {
        e.preventDefault();
        handleLaunchFromLobby();
        return;
      }

      if (state === 'gameover' && (e.code === 'Enter' || e.code === 'Space')) {
        e.preventDefault();
        handleGameOverRestart();
        return;
      }

      if (state === 'playing') {
        if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
          e.preventDefault();
          worldRef.current?.inputMoveLeft();
        } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
          e.preventDefault();
          worldRef.current?.inputMoveRight();
        } else if (e.code === 'ArrowUp' || e.code === 'Space' || e.code === 'KeyW') {
          e.preventDefault();
          worldRef.current?.inputJump();
        } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
          e.preventDefault();
          worldRef.current?.inputSlide();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    handleGameOverRestart,
    handleLaunchFromLobby,
    handleToggleMute,
    handleResumeRequest,
    handleCancelPauseConfirm,
    handleSkipSaveMe,
  ]);

  // Reliable Mobile Touch Gestures: Swipe L/R/Up/Down + Double Tap (Section 3.2)
  useEffect(() => {
    let startX = 0;
    let startY = 0;
    let swiped = false;
    let lastTapTime = 0;

    const onTouchStart = (e: TouchEvent) => {
      if (gameStateRef.current !== 'playing') return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('button')) return;
      const t = e.touches[0];
      if (!t) return;
      startX = t.clientX;
      startY = t.clientY;
      swiped = false;
    };

    const onTouchMove = (e: TouchEvent) => {
      if (gameStateRef.current !== 'playing' || swiped) return;
      const t = e.touches[0];
      if (!t) return;
      const dx = t.clientX - startX;
      const dy = t.clientY - startY;
      const threshold = 26; // Sensitive, responsive swipe recognition
      if (Math.abs(dx) < threshold && Math.abs(dy) < threshold) return;

      swiped = true;
      if (Math.abs(dx) > Math.abs(dy)) {
        if (dx < 0) worldRef.current?.inputMoveLeft();
        else worldRef.current?.inputMoveRight();
      } else {
        if (dy < 0) worldRef.current?.inputJump();
        else worldRef.current?.inputSlide();
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (gameStateRef.current !== 'playing') return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('button')) return;
      if (!swiped) {
        const now = performance.now();
        if (now - lastTapTime < 300) {
          worldRef.current?.inputDoubleTap();
          lastTapTime = 0;
        } else {
          lastTapTime = now;
        }
      }
    };

    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    window.addEventListener('touchend', onTouchEnd, { passive: true });
    return () => {
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
    };
  }, []);

  return (
    <div
      data-testid="portrait-viewport-backdrop"
      className="fixed inset-0 flex items-center justify-center bg-[#120804] overflow-hidden"
    >
      <div
        style={{ width: portraitFrame.displayW, height: portraitFrame.displayH }}
        className="relative shrink-0 overflow-hidden"
      >
        <main
          data-testid="portrait-stage"
          style={{
            width: portraitFrame.layoutW,
            height: portraitFrame.layoutH,
            transform: portraitFrame.scale < 1 ? `scale(${portraitFrame.scale})` : undefined,
            transformOrigin: 'top left',
          }}
          className={`relative overflow-hidden bg-[#241309] ${
            portraitFrame.isLetterboxed
              ? 'border-x border-[#78350f]/60 shadow-[0_0_60px_rgba(0,0,0,0.85)]'
              : ''
          }`}
        >
          {/* Isolated WebGL canvas container (never torn down by React HUD updates) */}
          <div
            ref={mountRef}
            data-testid="buna-canvas-mount"
            className="absolute inset-0 w-full h-full"
          />

      {(introPhase === 'studio' || introPhase === 'loading') && (
        <LoadingScreen
          active={introPhase === 'loading' || studioCrossfading}
          ready={worldReady}
          skipToContinue={skipLoadingToContinue}
          onBeginExit={() => {
            worldRef.current?.setLoadingPreview(false);
          }}
          onContinue={() => {
            audioManager.playMenuClick();
            worldRef.current?.setLoadingPreview(false);
            setSkipLoadingToContinue(false);
            const localSession = getLocalSession();
            setActiveSession(localSession);
            if (hasActiveOnboardingSession(localSession) && localSession) {
              if (
                localSession.name &&
                profileRef.current.displayName !== localSession.name
              ) {
                const updated = saveLocalProfile({
                  ...profileRef.current,
                  displayName: localSession.name,
                });
                setProfile(updated);
              }
              setIntroPhase('done');
            } else {
              setIntroPhase('auth');
            }
          }}
        />
      )}

      {introPhase === 'studio' && (
        <StudioIntro
          onCrossfadeStart={() => setStudioCrossfading(true)}
          onComplete={() => setIntroPhase('loading')}
        />
      )}

      {introPhase === 'auth' && (
        <Suspense fallback={null}>
          <OnboardingAuthModal onAuthenticated={handleOnboardingAuthenticated} />
        </Suspense>
      )}

      {introPhase === 'done' &&
        (gameState === 'title' || (gameState === 'launching' && (launchProgress?.lobbyUiOpacity ?? 0) > 0.01)) &&
        openModal !== 'me' && (
        <TitleOverlay
          profile={profile}
          telegramUsername={activeSession?.username ?? telegramUser?.username ?? null}
          profilePhotoUrl={resolveInGameAvatarDisplayUrl({
            profileImageMode: activeSession?.profileImageMode ?? telegramUser?.profileImageMode,
            avatarId: activeSession?.avatarId ?? telegramUser?.avatarId ?? null,
            customAvatarUrl: activeSession?.customAvatarUrl ?? telegramUser?.customAvatarUrl ?? null,
            photoUrl: activeSession?.photoUrl ?? telegramUser?.photoUrl ?? null,
          })}
          isSignedIn={Boolean(activeSession || telegramUser)}
          signingIn={signingIn}
          muted={muted}
          isOnline={isOnline}
          hasPendingSync={hasPendingSync}
          exitOpacity={gameState === 'launching' ? (launchProgress?.lobbyUiOpacity ?? 0) : 1}
          exitOffsetY={gameState === 'launching' ? (launchProgress?.lobbyUiOffsetY ?? 14) : 0}
          isExiting={gameState === 'launching'}
          onStart={handleLaunchFromLobby}
          onOpenMe={() => {
            audioManager.playMenuClick();
            worldRef.current?.setWardrobePreview(
              true,
              profileRef.current.selectedRunner,
              getEquippedOutfitId(profileRef.current, profileRef.current.selectedRunner),
            );
            setOpenModal('me');
          }}
          onOpenMissions={() => {
            audioManager.playMenuClick();
            setOpenModal('missions');
          }}
          onOpenLeaderboard={() => {
            audioManager.playMenuClick();
            const openSelfAvatar = resolveInGameAvatar({
              profileImageMode:
                telegramUserRef.current?.profileImageMode ??
                activeSessionRef.current?.profileImageMode,
              avatarId:
                telegramUserRef.current?.avatarId ?? activeSessionRef.current?.avatarId ?? null,
              customAvatarUrl:
                telegramUserRef.current?.customAvatarUrl ??
                activeSessionRef.current?.customAvatarUrl ??
                null,
              photoUrl:
                telegramUserRef.current?.photoUrl ?? activeSessionRef.current?.photoUrl ?? null,
            });
            const seeded = buildReconciledLeaderboardSnapshot(
              leaderboardEntriesRef.current,
              profileRef.current,
              {
                username: telegramUserRef.current?.username ?? activeSessionRef.current?.username ?? null,
                profileImageMode: openSelfAvatar.profileImageMode,
                avatarId: openSelfAvatar.avatarId,
                customAvatarUrl: openSelfAvatar.customAvatarUrl,
                avatarUpdatedAt: sanitizeAvatarUpdatedAt(
                  telegramUserRef.current?.avatarUpdatedAt ??
                    activeSessionRef.current?.avatarUpdatedAt,
                ),
                photoUrl: openSelfAvatar.displayUrl,
                country: telegramUserRef.current?.country ?? activeSessionRef.current?.country ?? null,
              },
            );
            setLeaderboardEntries(seeded);
            leaderboardEntriesRef.current = seeded;
            logLeaderboardDiag('open', seeded);
            setOpenModal('leaderboard');
            void reconcileAndRefreshLeaderboard(undefined, { phase: 'open' });
          }}
          onOpenInfo={() => {
            audioManager.playMenuClick();
            setOpenModal('info');
          }}
          onOpenAudio={() => {
            audioManager.playMenuClick();
            setOpenModal('audio');
          }}
          onToggleMute={handleToggleMute}
          onSignIn={handleSignIn}
          onOpenProfile={() => {
            audioManager.playMenuClick();
            setOpenModal('profile');
          }}
        />
      )}

      {gameState === 'launching' && (
        <div
          data-testid="launch-skip-overlay"
          role="button"
          tabIndex={-1}
          aria-label="Skip intro"
          onClick={handleSkipLaunch}
          className="absolute inset-0 z-20 cursor-pointer"
        >
          {launchProgress?.shoutPopVisible && (() => {
            const p = Math.max(0, Math.min(1, launchProgress.shoutPopProgress ?? 0));
            const scale = p < 0.28 ? 0.35 + (p / 0.28) * 0.85 : p > 0.78 ? 1 - (p - 0.78) / 0.22 : 1.05 + Math.sin(p * Math.PI * 3) * 0.08;
            const opacity = p < 0.14 ? p / 0.14 : p > 0.78 ? Math.max(0, 1 - (p - 0.78) / 0.22) : 1;
            return (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute right-[18%] top-[24%] select-none"
                style={{
                  opacity,
                  transform: `translate3d(0, ${-p * 14}px, 0) scale(${scale}) rotate(-8deg)`,
                }}
              >
                <div className="relative flex h-16 w-16 items-center justify-center rounded-full border-4 border-amber-100 bg-red-600 shadow-[0_8px_24px_rgba(0,0,0,0.45)] sm:h-20 sm:w-20">
                  <span className="font-black leading-none text-amber-100 text-4xl sm:text-5xl">!</span>
                  <span className="absolute -bottom-2 left-3 h-4 w-4 rotate-45 border-b-4 border-r-4 border-amber-100 bg-red-600" />
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {(gameState === 'playing' ||
        gameState === 'resuming' ||
        gameState === 'collision' ||
        (gameState === 'launching' && (launchProgress?.hudOpacity ?? 0) > 0.005)) && (
        <HudOverlay
          stats={runStats}
          missionToast={activeMissionToast}
          milestoneToast={activeMilestoneToast}
          isPaused={gameState === 'resuming' || gameState === 'collision'}
          canPause={gameState === 'playing'}
          siniPunchSeq={siniPunchSeq}
          entryOpacity={gameState === 'launching' ? (launchProgress?.hudOpacity ?? 0) : 1}
          entryOffsetY={gameState === 'launching' ? (launchProgress?.hudOffsetY ?? 10) : 0}
          onSiniTargetMeasure={handleSiniTargetMeasure}
          onPause={() => {
            if (gameStateRef.current === 'playing' && resumeCountdownRef.current === null) {
              worldRef.current?.pauseRun();
            }
          }}
        />
      )}

      <Suspense fallback={null}>
        {gameState === 'paused' && (
          <PauseModal
            stats={runStats}
            isSubDialogOpen={pauseConfirmAction !== null}
            onResume={handleResumeRequest}
            onRestart={() => handleRequestPauseConfirm('restart')}
            onMainMenu={() => handleRequestPauseConfirm('main_menu')}
          />
        )}

        {gameState === 'paused' && pauseConfirmAction !== null && (
          <PauseExitConfirmModal
            action={pauseConfirmAction}
            onCancel={handleCancelPauseConfirm}
            onProceed={handleProceedPauseConfirm}
          />
        )}

        {gameState === 'resuming' && resumeCountdown !== null && (
          <ResumeCountdownOverlay count={resumeCountdown} />
        )}

        {gameState === 'saveme' && (
          <SaveMeModal
            cost={getReviveCost(runStats.revivesUsed ?? 0) ?? 0}
            availableRekebots={getAvailableRekebotsForRevive(
              profile.totalRekebots,
              runStats.rekebotsCollected,
              runStats.rekebotsSpentInRun ?? 0,
            )}
            revivesUsed={runStats.revivesUsed ?? 0}
            maxRevives={MAX_REVIVES_PER_RUN}
            countdownSeconds={SAVE_ME_COUNTDOWN_SECONDS}
            onSaveMe={handleSaveMe}
            onSkip={handleSkipSaveMe}
          />
        )}

        {gameState === 'gameover' && (
          <GameOverModal
            finalStats={finalStats}
            profile={profile}
            newlyCompleted={newlyCompletedMissions}
            bonusRekebots={lastSetBonusRekebots}
            bonusAgelgels={lastSetBonusAgelgels}
            runUnopenedAgelgels={runUnopenedAgelgels}
            isSignedIn={Boolean(telegramUser)}
            leaderboardSyncStatus={leaderboardSyncStatus}
            isNewHighScore={highScoreCelebrationResult.isNewHighScore}
            previousBestScore={highScoreCelebrationResult.previousBestScore}
            highScoreDelta={highScoreCelebrationResult.highScoreDelta}
            onOpenRunAgelgel={handleOpenRunAgelgel}
            onRestart={handleGameOverRestart}
            onMainMenu={handleGameOverMainMenu}
            onSignInAndSubmit={handleSignInAndSubmit}
          />
        )}

        {openModal === 'me' && gameState === 'title' && (
          <MeModal
            profile={profile}
            subscribeWardrobeHead={subscribeWardrobeHeadProjection}
            onSelectRunner={(id) => {
              audioManager.playMenuClick();
              handleSelectRunner(id);
            }}
            onPreviewRunner={(id, outfitId) => {
              worldRef.current?.setWardrobePreview(
                true,
                id,
                outfitId ?? getEquippedOutfitId(profileRef.current, id),
              );
            }}
            onUnlockOutfit={handleUnlockOutfit}
            onEquipOutfit={handleEquipOutfit}
            onUpgradePowerUp={handleUpgradePowerUp}
            onPurchaseUpgrade={handlePurchaseUpgrade}
            onPurchaseSurpriseBox={handlePurchaseSurpriseBox}
            onOpenFreeSurpriseBox={handleOpenFreeSurpriseBox}
            onClose={() => {
              worldRef.current?.setWardrobePreview(
                false,
                profileRef.current.selectedRunner,
                getEquippedOutfitId(profileRef.current, profileRef.current.selectedRunner),
              );
              setOpenModal(null);
            }}
          />
        )}

        {openModal === 'missions' && (
          <MissionsModal profile={profile} onClose={() => setOpenModal(null)} />
        )}

        {openModal === 'leaderboard' && (
          <LeaderboardModal
            entries={leaderboardEntries}
            loading={leaderboardLoading}
            error={leaderboardError}
            errorCode={leaderboardErrorCode}
            modalSyncStatus={leaderboardModalSyncStatus}
            lastSyncedAtMs={leaderboardLastSyncedAtMs}
            profile={profile}
            isSignedIn={Boolean(telegramUser)}
            currentUserAvatarId={activeSession?.avatarId ?? telegramUser?.avatarId ?? null}
            currentUserProfileImageMode={activeSession?.profileImageMode ?? telegramUser?.profileImageMode ?? 'preset'}
            currentUserCustomAvatarUrl={activeSession?.customAvatarUrl ?? telegramUser?.customAvatarUrl ?? null}
            currentUserPhotoUrl={resolveInGameAvatarDisplayUrl({
              profileImageMode: activeSession?.profileImageMode ?? telegramUser?.profileImageMode,
              avatarId: activeSession?.avatarId ?? telegramUser?.avatarId ?? null,
              customAvatarUrl: activeSession?.customAvatarUrl ?? telegramUser?.customAvatarUrl ?? null,
              photoUrl: activeSession?.photoUrl ?? telegramUser?.photoUrl ?? null,
            })}
            currentUserCountry={activeSession?.country ?? telegramUser?.country ?? null}
            onSignIn={handleSignIn}
            onRefresh={() => {
              void reconcileAndRefreshLeaderboard();
            }}
            onClose={() => setOpenModal(null)}
          />
        )}

        {openModal === 'audio' && (
          <SettingsModal
            muted={muted}
            sfxVolume={sfxVolume}
            musicStatus={musicStatus}
            graphicsQuality={graphicsQuality}
            activeGraphicsTier={activeGraphicsTier}
            isSignedIn={Boolean(activeSession ?? getLocalSession())}
            accountLabel={
              (activeSession?.username ? `@${activeSession.username}` : activeSession?.name) ||
              null
            }
            onToggleMute={handleToggleMute}
            onSfxVolumeChange={(v) => {
              audioManager.setSfxVolume(v);
              setSfxVolume(v);
            }}
            onMusicVolumeChange={(v) => audioManager.setMusicVolume(v)}
            onGraphicsQualityChange={(pref) => {
              setGraphicsQuality(pref);
              saveGraphicsQualityPreference(pref);
              const nextProfile = worldRef.current?.setGraphicsQuality(pref);
              if (nextProfile) {
                setActiveGraphicsTier(nextProfile.tier);
              } else if (pref !== 'auto') {
                setActiveGraphicsTier(pref);
              }
            }}
            onLoadMusicFile={(file) => {
              const url = URL.createObjectURL(file);
              audioManager.registerSoundtrack(url, file.name);
            }}
            onLoadMusicUrl={(url) => audioManager.registerSoundtrack(url, url)}
            onClearMusic={() => audioManager.clearSoundtrack()}
            onResetProgress={handleResetProgress}
            onSignOut={handleSettingsSignOut}
            onClose={() => setOpenModal(null)}
          />
        )}

        {openModal === 'profile' && (
          <ProfileModal
            profile={profile}
            session={activeSession}
            telegramUser={telegramUser}
            onSaveProfile={handleSaveProfile}
            onSaveAvatar={handleSaveAvatar}
            onDeleteAccount={handleDeleteAccount}
            onClose={() => setOpenModal(null)}
          />
        )}

        {openModal === 'info' && (
          <InfoModal
            supportId={
              telegramUser?.telegramId
                ? `tg-${telegramUser.telegramId}`
                : activeSession?.telegramId
                  ? `tg-${activeSession.telegramId}`
                  : activeSession?.uid || profile.uid || 'guest-session'
            }
            accountTypeLabel={
              telegramUser?.telegramId || activeSession?.telegramId
                ? 'Telegram Mini App ID'
                : activeSession?.uid
                  ? 'Session Account ID'
                  : 'Local Guest ID'
            }
            onClose={() => setOpenModal(null)}
          />
        )}

        {telegramNotice && (
          <TelegramAuthNoticeModal
            message={telegramNotice.message}
            setupRequired={telegramNotice.setupRequired}
            callbackUrl={telegramNotice.callbackUrl}
            originUrl={telegramNotice.originUrl}
            pendingRegistration={telegramNotice.pendingRegistration}
            onCreateAccount={handleCreateTelegramAccount}
            onRetry={() => {
              setTelegramNotice(null);
              if (gameState === 'gameover') {
                void handleSignInAndSubmit();
              } else {
                void handleSignIn();
              }
            }}
            onClose={handleCloseTelegramNotice}
          />
        )}
      </Suspense>

      {resetSuccessToast && (
        <div
          role="status"
          aria-live="polite"
          data-testid="reset-progress-toast"
          className={`pointer-events-none absolute top-4 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-2rem)] max-w-xs rounded-2xl bg-[#1f1209]/95 border-2 border-[#4ade80]/80 px-3.5 py-2.5 shadow-[0_12px_30px_rgba(0,0,0,0.65)] flex items-center justify-center gap-2 text-center transition-opacity duration-500 ease-out ${
            resetSuccessFading ? 'opacity-0' : 'opacity-100'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 text-[#4ade80] shrink-0" />
          <span className="text-xs font-bold text-[#dcfce7] leading-snug">
            {t.resetSuccess}
          </span>
        </div>
      )}

      {welcomeBackToast && (
        <div
          key={welcomeBackToast.seq}
          role="status"
          aria-live="polite"
          data-testid="welcome-back-popup"
          className="pointer-events-none absolute inset-0 z-50 flex items-center justify-center p-4"
        >
          <div
            className={`w-full max-w-[260px] rounded-2xl bg-[#261409]/95 border-2 border-[#f59e0b] px-5 py-4 shadow-[0_18px_45px_rgba(0,0,0,0.75),0_0_24px_rgba(245,158,11,0.28)] flex flex-col items-center gap-1.5 text-center ${
              welcomeBackToast.fading ? 'animate-welcome-back-out' : 'animate-modal-pop-in'
            }`}
          >
            <SiniSvgIcon className="w-8 h-8 shrink-0" />
            <div className="font-laser uppercase text-xl text-[#fde047] leading-tight">
              {t.welcomeBackTitle}
            </div>
            <div className="text-xs font-bold text-[#fef3c7]/95 leading-snug break-words max-w-full">
              {formatText(t.welcomeBackMessage, { name: welcomeBackToast.name })}
            </div>
          </div>
        </div>
      )}
        </main>
      </div>
    </div>
  );
}

function BunaBoltRoot() {
  const [miniAppAllowed, setMiniAppAllowed] = useState<boolean>(() => isActiveTelegramMiniApp());

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleGateBlocked = () => {
      setMiniAppAllowed(false);
    };
    window.addEventListener(TELEGRAM_BOT_REQUIRED_EVENT, handleGateBlocked);
    return () => {
      window.removeEventListener(TELEGRAM_BOT_REQUIRED_EVENT, handleGateBlocked);
    };
  }, []);

  if (!miniAppAllowed) {
    return <TelegramOnlyGate />;
  }

  return <BunaBoltApp />;
}

export default function App() {
  return (
    <ErrorBoundary>
      <LanguageProvider>
        <BunaBoltRoot />
      </LanguageProvider>
    </ErrorBoundary>
  );
}

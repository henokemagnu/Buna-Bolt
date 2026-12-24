import React, { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import {
  cancelTelegramRegistration,
  completeTelegramAccountCreation,
  deleteTelegramAccount,
  fetchTelegramAuthStatus,
  initTelegramMiniApp,
  isInsideTelegramMiniApp,
  setMiniAppSignedOutThisSession,
  signOutTelegram,
  startTelegramPopupSignIn,
  TelegramAuthError,
  updateTelegramAccountProfile,
  type PendingTelegramRegistration,
  type TelegramUser,
} from './services/telegramAuth';
import {
  clearLocalSession,
  getLocalSession,
  hasActiveOnboardingSession,
  permanentlyDeleteLocalAccount,
  saveLocalSession,
  updateLocalUserProfileAndSession,
  type BunaBoltSessionRecord,
} from './services/userStore';
import { audioManager, type MusicSlotStatus } from './game/audio';
import {
  evaluateMissions,
  getActiveMissionSet,
  getMultiplierForCompletedMissions,
} from './game/missions';
import {
  computePortraitFrame,
  lockPortraitOrientation,
  type PortraitFrame,
} from './game/portrait';
import { mountBunaWorld, type BunaWorldController } from './game/world';
import {
  RUNNER_CHARACTERS,
  type GameState,
  type LeaderboardEntry,
  type MissionDefinition,
  type MissionStats,
  type PlayerProfile,
  type PowerUpType,
  type RunnerId,
  type RunStats,
  type SurpriseBoxReward,
} from './game/types';
import {
  applyRunToProfile,
  clearAllLocalProgressAndCaches,
  fetchGlobalLeaderboard,
  flushPendingCloudSync,
  loadCachedLeaderboard,
  loadLocalProfile,
  loadOrCreateCloudProfile,
  purchaseSurpriseBox,
  resetProgressProfile,
  saveCloudProfileWithQueue,
  saveLocalProfile,
  submitLeaderboardRunWithQueue,
  upgradePowerUp,
} from './services/progression';
import { ErrorBoundary } from './components/ErrorBoundary';
import { HudOverlay, type MissionToastItem } from './components/HudOverlay';
import { LanguageProvider } from './components/LanguageContext';
import { LoadingScreen } from './components/LoadingScreen';
import { StudioIntro } from './components/StudioIntro';
import type { ShopCurrencyKind } from './game/shop';
import { TitleOverlay } from './components/TitleOverlay';

const GameOverModal = React.lazy(() =>
  import('./components/Modals').then((m) => ({ default: m.GameOverModal })),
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
const ShopModal = React.lazy(() =>
  import('./components/ShopModal').then((m) => ({ default: m.ShopModal })),
);
const OnboardingAuthModal = React.lazy(() =>
  import('./components/OnboardingAuthModal').then((m) => ({ default: m.OnboardingAuthModal })),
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
  speed: 14,
  activePowerUp: { type: null, remaining: 0, duration: 0 },
  activePowerUps: [],
  hasShield: false,
  funnyQuip: null,
};

const MISSION_TOAST_DURATION_MS = 3000;
const MISSION_TOAST_GAP_MS = 140;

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
  const mountRef = useRef<HTMLDivElement | null>(null);
  const worldRef = useRef<BunaWorldController | null>(null);

  const [gameState, setGameState] = useState<GameState>('title');
  const [runStats, setRunStats] = useState<RunStats>(INITIAL_STATS);
  const [finalStats, setFinalStats] = useState<RunStats>(INITIAL_STATS);

  const [profile, setProfile] = useState<PlayerProfile>(() => loadLocalProfile());
  const profileRef = useRef(profile);
  profileRef.current = profile;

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

  const [openModal, setOpenModal] = useState<'me' | 'shop' | 'missions' | 'leaderboard' | 'audio' | 'profile' | null>(null);
  const [shopInitialTab, setShopInitialTab] = useState<ShopCurrencyKind>('sini');
  const [newlyCompletedMissions, setNewlyCompletedMissions] = useState<MissionDefinition[]>([]);
  const [lastSetBonusRekebots, setLastSetBonusRekebots] = useState(0);
  const [activeMissionToast, setActiveMissionToast] = useState<MissionToastItem | null>(null);
  const activeMissionToastRef = useRef<MissionToastItem | null>(null);
  activeMissionToastRef.current = activeMissionToast;
  const missionToastQueueRef = useRef<MissionToastItem[]>([]);
  const missionRunTrackRef = useRef<MissionRunTrack | null>(null);
  const toastRemainingMsRef = useRef<number>(MISSION_TOAST_DURATION_MS);
  const toastStartedAtRef = useRef<number>(0);
  const missionGapTimerRef = useRef<number | null>(null);
  const [leaderboardEntries, setLeaderboardEntries] = useState<LeaderboardEntry[]>(() =>
    loadCachedLeaderboard(),
  );
  const leaderboardEntriesRef = useRef(leaderboardEntries);
  leaderboardEntriesRef.current = leaderboardEntries;
  const [leaderboardLoading, setLeaderboardLoading] = useState(false);
  const [leaderboardError, setLeaderboardError] = useState<string | null>(null);
  const [leaderboardSyncStatus, setLeaderboardSyncStatus] = useState<
    'idle' | 'saving' | 'saved' | 'guest' | 'error'
  >('idle');
  const [siniPunchSeq, setSiniPunchSeq] = useState(0);

  const gameStateRef = useRef<GameState>(gameState);
  gameStateRef.current = gameState;
  const openModalRef = useRef(openModal);
  openModalRef.current = openModal;
  const [activeSession, setActiveSession] = useState<BunaBoltSessionRecord | null>(() =>
    getLocalSession(),
  );
  const [skipLoadingToContinue, setSkipLoadingToContinue] = useState(false);

  const [worldReady, setWorldReady] = useState(false);
  const [introPhase, setIntroPhase] = useState<'studio' | 'loading' | 'auth' | 'done'>('studio');
  const [studioCrossfading, setStudioCrossfading] = useState(false);
  const [resumeCountdown, setResumeCountdown] = useState<number | null>(null);
  const resumeCountdownRef = useRef<number | null>(null);
  resumeCountdownRef.current = resumeCountdown;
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
      void import('./components/ShopModal');
      void import('./components/OnboardingAuthModal');
    };
    if (typeof win.requestIdleCallback === 'function') {
      const id = win.requestIdleCallback(preload, { timeout: 2500 });
      return () => win.cancelIdleCallback?.(id);
    }
    const timer = window.setTimeout(preload, 1200);
    return () => window.clearTimeout(timer);
  }, []);

  // Quietly flush queued offline cloud saves & scores whenever connection returns
  useEffect(() => {
    const onOnline = () => {
      void flushPendingCloudSync(telegramUserRef.current?.uid);
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, []);

  const persistTelegramSession = useCallback((user: TelegramUser) => {
    const saved = saveLocalSession({
      uid: user.uid,
      authMethod: 'telegram',
      displayName: user.displayName,
      name: user.displayName,
      username: user.username,
      telegramId: user.telegramId,
      photoUrl: user.photoUrl,
      createdAt: new Date().toISOString(),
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
      setProfile(merged);
      if (gameStateRef.current === 'title') {
        worldRef.current?.setRunnerCharacter(merged.selectedRunner);
        worldRef.current?.setBaseMultiplier(
          getMultiplierForCompletedMissions(merged.completedMissionIds),
        );
      }
      void flushPendingCloudSync(user.uid);
    } catch (err) {
      console.error('Failed to sync Telegram profile:', err);
    }
  }, []);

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

    fetchTelegramAuthStatus()
      .then((status) => {
        if (!active) return;
        if (status.connected && status.user) {
          setTelegramUser(status.user);
          persistTelegramSession(status.user);
          void syncTelegramProfile(status.user);
        } else {
          // Keep existing buna_bolt_session until explicit sign-out or session refresh
          setTelegramUser({
            uid: localSession.uid,
            telegramId: localSession.telegramId,
            displayName: localSession.name || localSession.displayName,
            username: localSession.username ?? null,
            photoUrl: localSession.photoUrl ?? null,
          });
        }
      })
      .catch(() => {
        if (!active) return;
        setTelegramUser({
          uid: localSession.uid,
          telegramId: localSession.telegramId,
          displayName: localSession.name || localSession.displayName,
          username: localSession.username ?? null,
          photoUrl: localSession.photoUrl ?? null,
        });
      });

    return () => {
      active = false;
    };
  }, [persistTelegramSession, syncTelegramProfile]);

  const refreshLeaderboard = useCallback(async () => {
    setLeaderboardLoading(leaderboardEntriesRef.current.length === 0);
    setLeaderboardError(null);
    try {
      const list = await fetchGlobalLeaderboard();
      setLeaderboardEntries(list);
    } catch (err) {
      if (leaderboardEntriesRef.current.length === 0) {
        setLeaderboardError(err instanceof Error ? err.message : 'Unable to load leaderboard.');
      }
    } finally {
      setLeaderboardLoading(false);
    }
  }, []);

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

      const nextStats: MissionStats = {
        totalDistance:
          track.baselineStats.totalDistance +
          (track.activeStatKeys.has('totalDistance') ? Math.floor(stats.distance) : 0),
        totalSini:
          track.baselineStats.totalSini +
          (track.activeStatKeys.has('totalSini') ? Math.floor(stats.coinsCollected) : 0),
        totalRekebots:
          track.baselineStats.totalRekebots +
          (track.activeStatKeys.has('totalRekebots') ? Math.floor(stats.rekebotsCollected) : 0),
        totalPowerups:
          track.baselineStats.totalPowerups +
          (track.activeStatKeys.has('totalPowerups') ? Math.floor(stats.powerupsCollected) : 0),
        totalSlides:
          track.baselineStats.totalSlides +
          (track.activeStatKeys.has('totalSlides') ? Math.floor(stats.slidesCount) : 0),
        totalJumps:
          track.baselineStats.totalJumps +
          (track.activeStatKeys.has('totalJumps') ? Math.floor(stats.jumpsCount) : 0),
        bestRunScore: track.activeStatKeys.has('bestRunScore')
          ? Math.max(track.baselineStats.bestRunScore, Math.floor(stats.score))
          : track.baselineStats.bestRunScore,
      };

      const evalRes = evaluateMissions(
        nextStats,
        track.baselineCompletedIds,
        track.lockedSetNumber,
      );
      let enqueued = false;
      for (const mission of evalRes.newlyCompleted) {
        if (!track.notifiedIds.has(mission.id)) {
          track.notifiedIds.add(mission.id);
          missionToastQueueRef.current.push({ id: mission.id, title: mission.title });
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

  const handleRunEnded = useCallback(async (endedStats: RunStats) => {
    const lockedSetNumber = missionRunTrackRef.current?.lockedSetNumber;
    clearMissionToastState();
    setFinalStats(endedStats);
    const {
      updatedProfile,
      newlyCompletedMissions: completedNow,
      bonusRekebots,
    } = applyRunToProfile(profileRef.current, endedStats, lockedSetNumber);
    const savedLocal = saveLocalProfile(updatedProfile);
    setProfile(savedLocal);
    setNewlyCompletedMissions(completedNow);
    setLastSetBonusRekebots(bonusRekebots);
    worldRef.current?.setBaseMultiplier(
      getMultiplierForCompletedMissions(savedLocal.completedMissionIds),
    );

    const user = telegramUserRef.current;
    if (!user) {
      setLeaderboardSyncStatus('guest');
      return;
    }

    setLeaderboardSyncStatus('saving');
    try {
      const [profileRes, scoreRes] = await Promise.all([
        saveCloudProfileWithQueue(savedLocal),
        submitLeaderboardRunWithQueue(
          user.uid,
          savedLocal.displayName,
          savedLocal.selectedRunner,
          endedStats,
        ),
      ]);
      if (profileRes === 'synced' && !scoreRes.queued) {
        setLeaderboardSyncStatus('saved');
      } else {
        setLeaderboardSyncStatus('idle');
      }
    } catch (err) {
      console.error('Cloud sync failed:', err);
      setLeaderboardSyncStatus('idle');
    }
  }, [clearMissionToastState]);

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
        },
        onSiniArrived: () => {
          setSiniPunchSeq((n) => n + 1);
        },
        onStateChange: (next) => setGameState(next),
        onRunEnded: handleRunEnded,
      },
      !isAutostart,
    );
    controller.setPowerUpLevels(profileRef.current.powerUpLevels);
    worldRef.current = controller;
    setWorldReady(true);

    // Support ?autostart=1 for instant gameplay launch
    if (isAutostart) {
      initMissionRunTrack(profileRef.current);
      controller.startRun();
    }

    return () => {
      clearMissionToastState();
      controller.dispose();
      worldRef.current = null;
      setWorldReady(false);
    };
  }, [handleRunEnded, checkLiveMissionCompletions, clearMissionToastState, initMissionRunTrack]);

  const handleStart = useCallback(() => {
    lockPortraitOrientation();
    clearMissionToastState();
    initMissionRunTrack(profileRef.current);
    setResumeCountdown(null);
    setOpenModal(null);
    setNewlyCompletedMissions([]);
    setLastSetBonusRekebots(0);
    setLeaderboardSyncStatus('idle');
    setSiniPunchSeq(0);
    audioManager.playMenuClick();
    worldRef.current?.setPowerUpLevels(profileRef.current.powerUpLevels);
    worldRef.current?.setBaseMultiplier(
      getMultiplierForCompletedMissions(profileRef.current.completedMissionIds),
    );
    worldRef.current?.startRun();
  }, [clearMissionToastState, initMissionRunTrack]);

  const handleSiniTargetMeasure = useCallback((x: number, y: number) => {
    worldRef.current?.setHudSiniTarget(x, y);
  }, []);

  const handleResumeRequest = useCallback(() => {
    if (gameStateRef.current !== 'paused' || resumeCountdownRef.current !== null) return;
    audioManager.playMenuClick();
    setResumeCountdown(3);
  }, []);

  useEffect(() => {
    if (resumeCountdown === null) return;
    const timer = window.setTimeout(() => {
      if (resumeCountdown > 1) {
        audioManager.playMenuClick();
        setResumeCountdown(resumeCountdown - 1);
      } else {
        setResumeCountdown(null);
        worldRef.current?.resumeRun();
      }
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [resumeCountdown]);

  const handleToggleMute = useCallback(() => {
    const next = !audioManager.isMuted();
    audioManager.setMuted(next);
    setMuted(next);
  }, []);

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
      setProfile(saved);
      worldRef.current?.setRunnerCharacter(id);
      if (telegramUserRef.current) {
        void saveCloudProfileWithQueue(saved);
      }
    },
    [],
  );

  const handleUpgradePowerUp = useCallback((type: PowerUpType) => {
    const res = upgradePowerUp(profileRef.current, type);
    if (res.success) {
      setProfile(res.updatedProfile);
      worldRef.current?.setPowerUpLevels(res.updatedProfile.powerUpLevels);
    }
  }, []);

  const handlePurchaseSurpriseBox = useCallback((): SurpriseBoxReward | null => {
    const res = purchaseSurpriseBox(profileRef.current);
    if (res.success && res.reward) {
      setProfile(res.updatedProfile);
      return res.reward;
    }
    return null;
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
    clearLocalSession();
    setActiveSession(null);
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
    // Only clear active session (buna_bolt_session); never remove buna_bolt_users records.
    clearLocalSession();
    setActiveSession(null);
    setTelegramUser(null);
    setTelegramNotice(null);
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
    (session: BunaBoltSessionRecord, user: TelegramUser) => {
      audioManager.playMenuClick();
      setActiveSession(session);
      setTelegramUser(user);
      const cleanName = session.name || session.displayName;
      if (cleanName && profileRef.current.displayName !== cleanName) {
        const updated = saveLocalProfile({
          ...profileRef.current,
          displayName: cleanName,
        });
        setProfile(updated);
      }
      void syncTelegramProfile(user);
      setSkipLoadingToContinue(false);
      worldRef.current?.setLoadingPreview(false);
      setIntroPhase('done');
    },
    [syncTelegramProfile],
  );

  const handleSaveProfile = useCallback(
    async (updates: {
      name: string;
      photoUrl: string | null;
      age: number;
      gender: 'Male' | 'Female' | 'Other / Prefer not to say';
      country: string;
    }) => {
      audioManager.playMenuClick();
      const targetTelegramId =
        activeSession?.telegramId || telegramUserRef.current?.telegramId || '';
      if (!targetTelegramId) {
        throw new Error('No active account session found.');
      }

      const serverResult = await updateTelegramAccountProfile(updates);
      const { session: nextSession, account } = updateLocalUserProfileAndSession({
        telegramId: targetTelegramId,
        uid: activeSession?.uid || telegramUserRef.current?.uid,
        username:
          serverResult?.user.username ??
          activeSession?.username ??
          telegramUserRef.current?.username ??
          null,
        name: serverResult?.account.name ?? updates.name,
        photoUrl: serverResult ? serverResult.account.photoUrl : updates.photoUrl,
        age: serverResult?.account.age ?? updates.age,
        gender: serverResult?.account.gender ?? updates.gender,
        country: serverResult?.account.country ?? updates.country,
      });

      setActiveSession(nextSession);

      const nextTelegramUser: TelegramUser = serverResult?.user ?? {
        uid: nextSession.uid,
        telegramId: nextSession.telegramId,
        displayName: account.displayName,
        username: account.username ?? null,
        photoUrl: account.photoUrl ?? null,
      };
      setTelegramUser(nextTelegramUser);

      const updatedProfile = saveLocalProfile({
        ...profileRef.current,
        displayName: account.displayName,
      });
      setProfile(updatedProfile);
      void saveCloudProfileWithQueue(updatedProfile);
      void refreshLeaderboard();
    },
    [activeSession, refreshLeaderboard],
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

    permanentlyDeleteLocalAccount({
      telegramId: targetTelegramId,
      uid: targetUid,
    });

    const freshProfile = clearAllLocalProgressAndCaches();
    setProfile(freshProfile);
    setActiveSession(null);
    setTelegramUser(null);
    setTelegramNotice(null);
    clearMissionToastState();
    setNewlyCompletedMissions([]);
    setFinalStats(INITIAL_STATS);
    setLeaderboardSyncStatus('idle');
    setOpenModal(null);
    worldRef.current?.setRunnerCharacter('abebe');
    worldRef.current?.setBaseMultiplier(1);
    worldRef.current?.returnToTitle();
    setGameState('title');
    setSkipLoadingToContinue(true);
    setIntroPhase('loading');
  }, [activeSession, clearMissionToastState]);

  const submitAuthenticatedGameOverRun = useCallback(
    async (user: TelegramUser) => {
      const merged = await loadOrCreateCloudProfile(
        user.uid,
        user.displayName || 'Telegram Runner',
        profileRef.current,
      );
      const saved = saveLocalProfile(merged);
      setProfile(saved);
      setLeaderboardSyncStatus('saving');
      const [profileRes, scoreRes] = await Promise.all([
        saveCloudProfileWithQueue(saved),
        submitLeaderboardRunWithQueue(
          user.uid,
          saved.displayName,
          saved.selectedRunner,
          finalStats,
        ),
      ]);
      void flushPendingCloudSync(user.uid);
      setLeaderboardSyncStatus(profileRes === 'synced' && !scoreRes.queued ? 'saved' : 'idle');
    },
    [finalStats],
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
    async (displayName: string, verificationCode: string) => {
      const pending = telegramNotice?.pendingRegistration;
      if (!pending) return;
      const shouldSubmitRun = Boolean(telegramNotice?.submitRunAfterCreate);

      const { user } = await completeTelegramAccountCreation({
        pendingRegistrationToken: pending.pendingRegistrationToken,
        displayName,
        verificationCode,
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

  const handleResetProgress = useCallback(async () => {
    const user = telegramUserRef.current;
    const fresh = await resetProgressProfile(
      user?.uid,
      user?.displayName || profileRef.current.displayName,
    );
    setProfile(fresh);
    clearMissionToastState();
    setNewlyCompletedMissions([]);
    setFinalStats(INITIAL_STATS);
    setLeaderboardSyncStatus('idle');
    worldRef.current?.setRunnerCharacter('abebe');
    worldRef.current?.setBaseMultiplier(1);
    audioManager.playMenuClick();
  }, [clearMissionToastState]);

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

      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (modal) {
          if (modal === 'me') {
            worldRef.current?.setWardrobePreview(false, profileRef.current.selectedRunner);
          }
          setOpenModal(null);
          return;
        }
        if (state === 'playing') {
          e.preventDefault();
          worldRef.current?.pauseRun();
          return;
        }
        if (state === 'paused') {
          e.preventDefault();
          handleResumeRequest();
          return;
        }
      }

      if (state === 'title' && !modal && (e.code === 'Enter' || e.code === 'Space')) {
        e.preventDefault();
        handleStart();
        return;
      }

      if (state === 'gameover' && (e.code === 'Enter' || e.code === 'Space')) {
        e.preventDefault();
        handleStart();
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
  }, [handleStart, handleToggleMute, handleResumeRequest]);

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

      {introPhase === 'done' && gameState === 'title' && openModal !== 'me' && (
        <TitleOverlay
          profile={profile}
          telegramUsername={activeSession?.username ?? telegramUser?.username ?? null}
          profilePhotoUrl={activeSession?.photoUrl || telegramUser?.photoUrl || null}
          isSignedIn={Boolean(activeSession || telegramUser)}
          signingIn={signingIn}
          muted={muted}
          onStart={handleStart}
          onOpenMe={() => {
            audioManager.playMenuClick();
            worldRef.current?.setWardrobePreview(true, profileRef.current.selectedRunner);
            setOpenModal('me');
          }}
          onOpenShop={() => {
            audioManager.playMenuClick();
            setShopInitialTab('sini');
            setOpenModal('shop');
          }}
          onOpenMissions={() => {
            audioManager.playMenuClick();
            setOpenModal('missions');
          }}
          onOpenLeaderboard={() => {
            audioManager.playMenuClick();
            setOpenModal('leaderboard');
            refreshLeaderboard();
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

      {(gameState === 'playing' ||
        gameState === 'collision' ||
        (gameState === 'paused' && resumeCountdown !== null)) && (
        <HudOverlay
          stats={runStats}
          missionToast={activeMissionToast}
          isPaused={gameState === 'paused' || gameState === 'collision'}
          siniPunchSeq={siniPunchSeq}
          onSiniTargetMeasure={handleSiniTargetMeasure}
          onPause={() => {
            if (resumeCountdownRef.current === null) {
              worldRef.current?.pauseRun();
            }
          }}
        />
      )}

      <Suspense fallback={null}>
        {gameState === 'paused' && resumeCountdown === null && (
          <PauseModal
            stats={runStats}
            onResume={handleResumeRequest}
            onRestart={handleStart}
            onMainMenu={() => {
              clearMissionToastState();
              setResumeCountdown(null);
              worldRef.current?.returnToTitle();
            }}
          />
        )}

        {gameState === 'paused' && resumeCountdown !== null && (
          <ResumeCountdownOverlay count={resumeCountdown} />
        )}

        {gameState === 'gameover' && (
          <GameOverModal
            finalStats={finalStats}
            profile={profile}
            newlyCompleted={newlyCompletedMissions}
            bonusRekebots={lastSetBonusRekebots}
            isSignedIn={Boolean(telegramUser)}
            leaderboardSyncStatus={leaderboardSyncStatus}
            onRestart={handleStart}
            onMainMenu={() => worldRef.current?.returnToTitle()}
            onSignInAndSubmit={handleSignInAndSubmit}
          />
        )}

        {openModal === 'me' && (
          <MeModal
            profile={profile}
            onSelectRunner={(id) => {
              audioManager.playMenuClick();
              handleSelectRunner(id);
            }}
            onPreviewRunner={(id) => {
              worldRef.current?.setWardrobePreview(true, id);
            }}
            onUpgradePowerUp={handleUpgradePowerUp}
            onPurchaseSurpriseBox={handlePurchaseSurpriseBox}
            onOpenShop={(currency) => {
              worldRef.current?.setWardrobePreview(false, profileRef.current.selectedRunner);
              setShopInitialTab(currency);
              setOpenModal('shop');
            }}
            onClose={() => {
              worldRef.current?.setWardrobePreview(false, profileRef.current.selectedRunner);
              setOpenModal(null);
            }}
          />
        )}

        {openModal === 'shop' && (
          <ShopModal
            profile={profile}
            initialTab={shopInitialTab}
            isSignedIn={Boolean(telegramUser)}
            onSignIn={handleSignIn}
            onProfileUpdated={(updated) => {
              const saved = saveLocalProfile(updated);
              setProfile(saved);
            }}
            onClose={() => setOpenModal(null)}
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
            profile={profile}
            isSignedIn={Boolean(telegramUser)}
            onSignIn={handleSignIn}
            onRefresh={refreshLeaderboard}
            onClose={() => setOpenModal(null)}
          />
        )}

        {openModal === 'audio' && (
          <SettingsModal
            muted={muted}
            sfxVolume={sfxVolume}
            musicStatus={musicStatus}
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
            onDeleteAccount={handleDeleteAccount}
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
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <LanguageProvider>
        <BunaBoltApp />
      </LanguageProvider>
    </ErrorBoundary>
  );
}

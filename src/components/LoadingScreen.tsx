import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, Lightbulb } from 'lucide-react';
import {
  computeLoadingBeans,
  getSiniHeadPose,
  MAX_LOADING_DURATION_MS,
  measureConnectionLoadingDurationMs,
  MIN_LOADING_DURATION_MS,
  SINI_EVAPORATION_MS,
} from '../game/loading';
import {
  getLocalizedTip,
  globalLoadingTipCycler,
  resolveTipLanguage,
  type LocalizedTipDefinition,
  type SupportedTipLanguage,
} from '../game/loadingTips';
import { BunaBoltAppIcon, SiniSvgIcon } from './BunaIcons';
import { useLanguage } from './LanguageContext';

interface LoadingScreenProps {
  active: boolean;
  ready: boolean;
  skipToContinue?: boolean;
  onBeginExit?: () => void;
  onContinue: () => void;
}

const HINT_CYCLE_MS = 4000;
const FADE_OUT_MS = 320;

export function LoadingScreen({
  active,
  ready,
  skipToContinue = false,
  onBeginExit,
  onContinue,
}: LoadingScreenProps) {
  const { t, language, languageMeta } = useLanguage();
  const [tipLanguage, setTipLanguage] = useState<SupportedTipLanguage>(() =>
    resolveTipLanguage({ explicitLanguage: language }),
  );
  const [currentTip, setCurrentTip] = useState<LocalizedTipDefinition>(() =>
    globalLoadingTipCycler.peek(),
  );
  const [durationMs, setDurationMs] = useState(700);
  const [speedLabel, setSpeedLabel] = useState('Warming up Addis Ababa streets...');
  const [progress, setProgress] = useState(skipToContinue ? 100 : 0);
  const [evaporating, setEvaporating] = useState(false);
  const [loadingDone, setLoadingDone] = useState(skipToContinue);
  const [fadingOut, setFadingOut] = useState(false);
  const [siniImgFailed, setSiniImgFailed] = useState(false);
  const startTimeRef = useRef<number | null>(null);
  const onBeginExitRef = useRef(onBeginExit);
  onBeginExitRef.current = onBeginExit;
  const onContinueRef = useRef(onContinue);
  onContinueRef.current = onContinue;

  // Re-resolve tip language whenever the loading screen becomes active or user changes language
  useEffect(() => {
    const nextLang = resolveTipLanguage({ explicitLanguage: language });
    setTipLanguage(nextLang);
  }, [active, language]);

  const advanceTip = useCallback(() => {
    setCurrentTip(globalLoadingTipCycler.next());
  }, []);

  // Measure real connection speed once when mounted
  useEffect(() => {
    let cancelled = false;
    measureConnectionLoadingDurationMs().then((res) => {
      if (cancelled) return;
      const clamped = Math.max(
        MIN_LOADING_DURATION_MS,
        Math.min(MAX_LOADING_DURATION_MS, res.durationMs),
      );
      setDurationMs(clamped);
      setSpeedLabel(res.label);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Rotate gameplay tips every 4s during loading using the non-repeating deck
  useEffect(() => {
    if (!active || loadingDone) return;
    const timer = window.setInterval(() => {
      advanceTip();
    }, HINT_CYCLE_MS);
    return () => window.clearInterval(timer);
  }, [active, advanceTip, loadingDone]);

  // Smooth progress advance driven by connection speed and 3D readiness
  useEffect(() => {
    if (!active || evaporating || loadingDone) return;
    if (startTimeRef.current === null) {
      startTimeRef.current = performance.now();
    }

    let rafId = 0;
    const step = (now: number) => {
      const started = startTimeRef.current ?? now;
      const elapsed = Math.max(0, now - started);
      const ratio = Math.min(1, elapsed / durationMs);
      // Natural slightly front-loaded progress curve while waiting for final asset/time mark
      const eased = 1 - Math.pow(1 - ratio, 1.55);
      const ceiling = ready && ratio >= 1 ? 100 : 99;
      const next = Math.min(ceiling, Math.max(2, Math.floor(eased * 100)));
      setProgress(next);

      if (ratio < 1 || !ready) {
        rafId = requestAnimationFrame(step);
      } else {
        setProgress(100);
        setEvaporating(true);
      }
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [active, durationMs, evaporating, loadingDone, ready]);

  // Evaporate the ሲኒ into thin air over 0.1s once 100% loaded before revealing Tap to Continue
  useEffect(() => {
    if (!evaporating || loadingDone) return;
    const timer = window.setTimeout(() => {
      setLoadingDone(true);
    }, SINI_EVAPORATION_MS);
    return () => window.clearTimeout(timer);
  }, [evaporating, loadingDone]);

  // Allow Enter / Space once loading finishes
  useEffect(() => {
    if (!loadingDone || fadingOut) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        setFadingOut(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [loadingDone, fadingOut]);

  useEffect(() => {
    if (!fadingOut) return;
    onBeginExitRef.current?.();
    const timer = window.setTimeout(() => {
      onContinueRef.current();
    }, FADE_OUT_MS);
    return () => window.clearTimeout(timer);
  }, [fadingOut]);

  const localizedContent = getLocalizedTip(currentTip, tipLanguage);
  const beans = computeLoadingBeans(progress);
  const siniPose = getSiniHeadPose(progress);

  return (
    <div
      data-testid="loading-screen"
      aria-label="Loading Buna Bolt"
      className={`absolute inset-0 z-40 overflow-hidden bg-transparent transition-opacity duration-300 ${
        fadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Bottom dark-roast scrim anchoring gameplay hints & loading bar cleanly over the 3D Addis street */}
      <div className="absolute inset-x-0 bottom-0 h-[38%] bg-gradient-to-t from-[#160a03]/88 via-[#1f0f06]/52 to-transparent pointer-events-none" />

      <div className="relative h-full flex flex-col justify-between items-center px-4 pt-5 pb-6">
        <div className="w-full flex justify-center">
          <BunaBoltAppIcon className="w-[152px] h-[152px] rounded-[26px] border-[3.5px] border-[#f59e0b] shadow-[0_12px_32px_rgba(0,0,0,0.45)]" />
        </div>

        <div className="w-full max-w-[344px] flex flex-col gap-3">
          {/* Gameplay Hint Card */}
          <button
            type="button"
            data-testid="loading-hint-card"
            onClick={advanceTip}
            className="w-full text-left bg-[#241309]/92 border border-[#b45309]/70 rounded-xl px-3.5 py-2.5 shadow-lg cursor-pointer hover:border-[#f59e0b]/80 transition-colors select-none"
          >
            <div className="flex items-center justify-between gap-2 mb-1">
              <div
                dir={languageMeta.dir}
                className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-[#facc15] truncate"
              >
                <Lightbulb className="w-3.5 h-3.5 shrink-0 text-[#facc15]" />
                <span className="truncate">
                  {t.tipLabel} · {localizedContent.title}
                </span>
              </div>
              <span className="text-[9px] font-bold tracking-widest text-[#f59e0b]/75 uppercase shrink-0">
                {tipLanguage.toUpperCase()}
              </span>
            </div>
            <p
              lang={tipLanguage}
              className="text-[11px] leading-[1.45] font-medium text-[#fef3c7] min-h-[38px] flex items-center"
            >
              {localizedContent.body}
            </p>
          </button>

          {/* Coffee Bean Roasting Progress Bar with Tilted ሲኒ Head OR "TAP TO CONTINUE" */}
          {loadingDone ? (
            <div className="flex justify-center pt-0.5">
              <button
                type="button"
                data-testid="tap-to-continue-btn"
                dir={languageMeta.dir}
                onClick={() => setFadingOut(true)}
                className="inline-flex items-center justify-center gap-2 min-h-[44px] px-6 py-2.5 rounded-xl bg-[#f59e0b] hover:bg-[#fbbf24] active:scale-[0.97] text-[#231208] font-laser uppercase text-[17px] leading-none border border-[#fef08a] shadow-[0_3px_0_#92400e] cursor-pointer animate-pulse"
              >
                <span>{t.tapToContinue}</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-center px-1">
                <span
                  data-testid="loading-status-label"
                  className="text-[11px] font-bold tracking-wide text-center text-[#fde68a]/95 drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)] truncate"
                >
                  {speedLabel}
                </span>
              </div>

              <div
                role="progressbar"
                aria-label="Loading progress"
                aria-valuenow={progress}
                aria-valuemin={0}
                aria-valuemax={100}
                data-testid="coffee-bean-progressbar"
                className="relative w-full h-11 flex items-center select-none"
              >
                {/* Dark-roast trough holding the left-behind coffee beans */}
                <div className="relative w-full h-6 rounded-full bg-[#1a0d06]/95 border border-[#b45309]/80 shadow-[0_4px_12px_rgba(0,0,0,0.7),inset_0_2px_5px_rgba(0,0,0,0.85)] overflow-hidden">
                  {/* Subtle roasted track warmth trailing behind the cup */}
                  <div
                    className="absolute inset-y-0 left-0 bg-gradient-to-r from-[#2c1509]/70 via-[#5c2c12]/45 to-transparent pointer-events-none"
                    style={{ width: `${siniPose.headPct}%` }}
                  />

                  {beans.map((bean) => (
                    <div
                      key={bean.index}
                      data-testid={`loading-bean-${bean.index}`}
                      data-roast={bean.roastRatio.toFixed(2)}
                      className="absolute top-1/2 transition-opacity duration-150"
                      style={{
                        left: `${bean.leftPct}%`,
                        opacity: bean.visible ? 1 : 0,
                        transform: `translate(-50%, -50%) scale(${bean.scale.toFixed(2)}) rotate(${bean.rotationDeg}deg)`,
                      }}
                    >
                      <svg
                        viewBox="0 0 18 14"
                        className="w-[16px] h-[13px] drop-shadow-[0_1px_1px_rgba(0,0,0,0.75)]"
                        aria-hidden="true"
                      >
                        <ellipse
                          cx="9"
                          cy="7"
                          rx="7.4"
                          ry="5.2"
                          fill={bean.fillColor}
                          stroke={bean.rimColor}
                          strokeWidth="0.9"
                        />
                        <path
                          d="M3.2 7.2c3.2-1.8 8.4 1.6 11.6-.4"
                          fill="none"
                          stroke={bean.creaseColor}
                          strokeWidth="1.45"
                          strokeLinecap="round"
                        />
                      </svg>
                    </div>
                  ))}
                </div>

                {/* Tilted transparent ሲኒ head moving along the bean bar, evaporating in 0.1s at 100% */}
                <div
                  data-testid="loading-sini-head"
                  data-evaporating={evaporating ? 'true' : 'false'}
                  className="absolute top-1/2 pointer-events-none motion-reduce:transition-none"
                  style={{
                    left: `${siniPose.headPct}%`,
                    transform: `translate(-50%, calc(-54% + ${siniPose.dropOffsetPx.toFixed(1)}px)) rotate(${siniPose.tiltDeg.toFixed(1)}deg)`,
                  }}
                >
                  {/* Expanding steam aura puff during 0.1s evaporation */}
                  {evaporating && (
                    <div
                      aria-hidden="true"
                      className="animate-sini-steam absolute left-1/2 top-1/2 w-14 h-12 rounded-full pointer-events-none"
                      style={{
                        background:
                          'radial-gradient(circle, rgba(254, 243, 199, 0.9) 0%, rgba(255, 255, 255, 0.45) 45%, rgba(254, 243, 199, 0) 75%)',
                      }}
                    />
                  )}

                  {siniImgFailed ? (
                    <SiniSvgIcon
                      className={`w-11 h-9 drop-shadow-[0_4px_8px_rgba(0,0,0,0.75)] ${
                        evaporating ? 'animate-sini-evaporate' : ''
                      }`}
                    />
                  ) : (
                    <img
                      src="/assets/sini-cutout.png"
                      alt="ሲኒ loading progress head"
                      referrerPolicy="no-referrer"
                      onError={() => setSiniImgFailed(true)}
                      className={`w-[46px] h-[34px] object-contain drop-shadow-[0_4px_8px_rgba(0,0,0,0.8)] ${
                        evaporating ? 'animate-sini-evaporate' : ''
                      }`}
                    />
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

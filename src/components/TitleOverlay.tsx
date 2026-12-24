import React, { useEffect, useState } from 'react';
import { Award, Play, Settings, Star, Trophy, User, Volume2, VolumeX } from 'lucide-react';
import { getMultiplierForCompletedMissions } from '../game/missions';
import type { PlayerProfile } from '../game/types';
import { DEFAULT_PROFILE_ICON_URL } from '../services/profileHelpers';
import { BunaBoltAppIcon, RekebotSvgIcon, SiniSvgIcon, TelegramSvgIcon } from './BunaIcons';
import { useLanguage } from './LanguageContext';

interface TitleOverlayProps {
  profile: PlayerProfile;
  telegramUsername: string | null;
  profilePhotoUrl?: string | null;
  isSignedIn: boolean;
  signingIn?: boolean;
  muted: boolean;
  onStart: () => void;
  onOpenMe: () => void;
  onOpenShop: () => void;
  onOpenMissions: () => void;
  onOpenLeaderboard: () => void;
  onOpenAudio: () => void;
  onToggleMute: () => void;
  onSignIn: () => void;
  onOpenProfile: () => void;
}

export function TitleOverlay({
  profile,
  telegramUsername,
  profilePhotoUrl = null,
  isSignedIn,
  signingIn = false,
  muted,
  onStart,
  onOpenMe,
  onOpenShop,
  onOpenMissions,
  onOpenLeaderboard,
  onOpenAudio,
  onToggleMute,
  onSignIn,
  onOpenProfile,
}: TitleOverlayProps) {
  const { t, languageMeta } = useLanguage();
  const multiplier = getMultiplierForCompletedMissions(profile.completedMissionIds);
  const [avatarError, setAvatarError] = useState(false);

  useEffect(() => {
    setAvatarError(false);
  }, [profilePhotoUrl]);

  const usingFallbackIcon = !profilePhotoUrl || avatarError;
  const avatarSrc = usingFallbackIcon ? DEFAULT_PROFILE_ICON_URL : profilePhotoUrl;

  return (
    <div className="absolute inset-0 z-10 pointer-events-none flex flex-col justify-between p-3">
      {/* Top Perimeter: Portrait Logo + Utility Bar + Stats Strip */}
      <div className="flex flex-col gap-2">
        <div className="pointer-events-auto flex items-center justify-between gap-1.5">
          <BunaBoltAppIcon className="w-[54px] h-[54px] rounded-2xl border-[2.5px] border-[#f59e0b] shadow-[0_6px_16px_rgba(0,0,0,0.5)] shrink-0" />

          <div className="flex items-center gap-1.5 min-w-0">
            <button
              type="button"
              onClick={onOpenAudio}
              aria-label={t.settings}
              className="px-2 py-1.5 rounded-lg bg-[#241309]/92 hover:bg-[#381d0e] border border-[#92400e]/70 text-[11px] font-bold text-[#fde68a] flex items-center gap-1 shadow cursor-pointer min-w-0 shrink"
            >
              <Settings className="w-3 h-3 shrink-0" />
              <span dir={languageMeta.dir} className="truncate max-w-[68px]">{t.settings}</span>
            </button>

            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? t.unmuteAudio : t.muteAudio}
              className="w-8 h-8 rounded-lg bg-[#241309]/92 hover:bg-[#381d0e] border border-[#92400e]/70 flex items-center justify-center text-[#fde68a] shadow cursor-pointer shrink-0"
            >
              {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            </button>

            {isSignedIn ? (
              <button
                type="button"
                data-testid="lobby-profile-btn"
                aria-label="Profile"
                onClick={onOpenProfile}
                title={telegramUsername ? `@${telegramUsername}` : profile.displayName}
                className="px-2 py-1 rounded-lg bg-[#241309]/92 hover:bg-[#381d0e] border border-[#92400e]/70 text-[11px] font-bold text-[#fde68a] flex items-center gap-1.5 shadow cursor-pointer shrink-0 min-w-0"
              >
                <span className="w-5 h-5 rounded-full overflow-hidden border border-[#f59e0b]/80 bg-[#1a0d05] shrink-0 block">
                  <img
                    src={avatarSrc}
                    alt=""
                    referrerPolicy="no-referrer"
                    onError={() => setAvatarError(true)}
                    className={`w-full h-full object-cover object-center ${
                      usingFallbackIcon ? 'scale-115' : ''
                    }`}
                  />
                </span>
                <span className="truncate max-w-[52px]">Profile</span>
              </button>
            ) : (
              <button
                type="button"
                data-testid="telegram-signin-btn"
                aria-label="Sign-in"
                disabled={signingIn}
                onClick={onSignIn}
                className="px-2 py-1.5 rounded-lg bg-[#0c4a6e]/95 hover:bg-[#075985] disabled:opacity-70 border border-[#38bdf8]/80 text-[11px] font-bold text-[#f0f9ff] flex items-center gap-1 shadow cursor-pointer shrink-0"
              >
                <TelegramSvgIcon className="w-3.5 h-3.5 shrink-0" />
                <span dir={languageMeta.dir}>{signingIn ? '...' : 'Sign-in'}</span>
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          {/* Accumulated Sini, Rekebot, High Score */}
          <div
            dir={languageMeta.dir}
            className="pointer-events-auto grid grid-cols-3 items-center gap-2 bg-[#241309]/90 border border-[#b45309]/60 rounded-xl px-2.5 py-1.5 shadow-lg"
          >
            <div className="flex items-center justify-center gap-1.5 pe-2 border-e border-[#78350f]">
              <SiniSvgIcon className="w-4 h-4 shrink-0" />
              <div className="leading-tight">
                <div className="text-[8px] uppercase tracking-wider text-[#fcd34d]/80 font-bold">{t.sini}</div>
                <div className="text-xs font-bold tabular-nums text-[#fef3c7]">{profile.totalSini}</div>
              </div>
            </div>
            <div className="flex items-center justify-center gap-1.5 pe-2 border-e border-[#78350f]">
              <RekebotSvgIcon className="w-4 h-4 shrink-0" />
              <div className="leading-tight">
                <div className="text-[8px] uppercase tracking-wider text-[#6ee7b7]/80 font-bold">{t.rekebot}</div>
                <div className="text-xs font-bold tabular-nums text-[#ecfdf5]">{profile.totalRekebots}</div>
              </div>
            </div>
            <div className="leading-tight text-center">
              <div
                data-testid="lobby-highscore-label"
                className="text-[8px] uppercase tracking-wider text-[#fde68a]/80 font-bold"
              >
                {t.highScore}
              </div>
              <div className="text-xs font-bold tabular-nums text-[#facc15]">{profile.bestScore}</div>
            </div>
          </div>

          {/* Secondary strip: Multiplier beneath Sini (start) & Buy beneath High Score (end) */}
          <div
            dir={languageMeta.dir}
            className="w-full flex items-start justify-between gap-2"
          >
            <div
              data-testid="lobby-multiplier-box"
              dir={languageMeta.dir}
              className="pointer-events-auto inline-flex items-center gap-1.5 bg-[#241309]/90 border border-[#b45309]/60 rounded-lg px-2 py-0.5 shadow"
            >
              <span className="text-[8px] uppercase tracking-wider text-[#fde68a]/80 font-bold">
                {t.multiplier}
              </span>
              <span className="text-[11px] font-bold tabular-nums text-[#4ade80]">
                x{multiplier}
              </span>
            </div>

            <button
              type="button"
              data-testid="lobby-buy-btn"
              aria-label={t.buy}
              dir={languageMeta.dir}
              onClick={onOpenShop}
              className="pointer-events-auto box-border m-0 ms-auto w-[42px] h-[56px] aspect-[3/4] flex flex-col items-center justify-center gap-1 bg-gradient-to-b from-[#d97706] via-[#f59e0b] to-[#fbbf24] hover:from-[#b45309] hover:to-[#f59e0b] active:scale-[0.97] border border-[#fef08a] rounded-lg px-0.5 text-[#231208] shadow-[0_2px_0_#78350f] cursor-pointer shrink-0"
            >
              <Star className="w-4 h-4 fill-[#231208] text-[#231208] shrink-0" />
              <span className="font-laser uppercase font-normal text-[10.5px] leading-none text-center break-words">
                {t.buy}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Bottom Perimeter: Primary RUN NOW + Sub-Menu Row (Me / Missions / Leaders) + Hint */}
      <div className="flex flex-col gap-2 items-stretch">
        <div className="pointer-events-auto">
          <button
            type="button"
            data-start="true"
            dir={languageMeta.dir}
            onClick={(e) => {
              e.currentTarget.blur();
              onStart();
            }}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#f59e0b] hover:bg-[#fbbf24] active:scale-[0.98] text-[#231208] font-laser uppercase text-[17px] leading-none border border-[#fef08a] shadow-[0_3px_0_#92400e] cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current shrink-0" />
            <span>{t.runNow}</span>
          </button>
        </div>

        <div className="pointer-events-auto grid grid-cols-3 gap-1.5">
          <button
            type="button"
            data-testid="open-me-menu"
            aria-label={t.me}
            dir={languageMeta.dir}
            onClick={onOpenMe}
            className="flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl bg-[#2a1509]/92 hover:bg-[#3a1d0d] text-[#fef3c7] font-bold text-[11px] border border-[#f59e0b]/60 shadow cursor-pointer"
          >
            <User className="w-3.5 h-3.5 text-[#fbbf24] shrink-0" />
            <span className="font-laser uppercase font-normal text-[11px] leading-none">{t.me}</span>
          </button>

          <button
            type="button"
            dir={languageMeta.dir}
            onClick={onOpenMissions}
            className="flex items-center justify-center gap-1 py-2 px-2 rounded-xl bg-[#2a1509]/92 hover:bg-[#3a1d0d] text-[#fef3c7] font-bold text-[11px] border border-[#ef4444]/75 shadow cursor-pointer"
          >
            <Award className="w-3.5 h-3.5 text-[#ef4444] shrink-0" />
            <span className="truncate font-laser uppercase font-normal text-[11px] leading-none">{t.missions} ({profile.completedMissionIds.length})</span>
          </button>

          <button
            type="button"
            aria-label={t.leaders}
            dir={languageMeta.dir}
            onClick={onOpenLeaderboard}
            className="flex items-center justify-center gap-1 py-2 px-2 rounded-xl bg-[#2a1509]/92 hover:bg-[#3a1d0d] text-[#fef3c7] font-bold text-[11px] border border-[#16a34a]/70 shadow cursor-pointer"
          >
            <Trophy className="w-3.5 h-3.5 text-[#4ade80] shrink-0" />
            <span className="truncate font-laser uppercase font-normal text-[11px] leading-none">{t.leaders}</span>
          </button>
        </div>

        <p
          dir={languageMeta.dir}
          className="w-full text-center text-[10px] font-semibold tracking-wide text-[#fff8eb] drop-shadow-[0_2px_4px_rgba(20,10,4,0.95)]"
        >
          {t.controlsHint}
        </p>
      </div>
    </div>
  );
}

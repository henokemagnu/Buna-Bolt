import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Copy, ExternalLink, Globe, Lock } from 'lucide-react';
import { LANGUAGE_OPTIONS, type LanguageCode } from '../game/i18n';
import { TELEGRAM_BOT_URL } from '../services/profileHelpers';
import { BunaBoltAppIcon, SiniSvgIcon } from './BunaIcons';
import { useLanguage } from './LanguageContext';

export function TelegramOnlyGate() {
  const { language, languageMeta, t, setLanguage } = useLanguage();
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const handleCopyBotLink = async () => {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(TELEGRAM_BOT_URL);
      } else {
        const area = document.createElement('textarea');
        area.value = TELEGRAM_BOT_URL;
        area.setAttribute('readonly', '');
        area.style.position = 'fixed';
        area.style.opacity = '0';
        document.body.appendChild(area);
        area.select();
        document.execCommand('copy');
        area.remove();
      }
      setCopied(true);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopied(false);
        copyTimerRef.current = null;
      }, 2400);
    } catch {
      // Ignore clipboard permission errors in restricted browser contexts
    }
  };

  return (
    <div
      data-testid="telegram-only-gate"
      dir={languageMeta.dir}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#120804] text-[#fff8eb] p-4 overflow-y-auto"
    >
      <div className="w-full max-w-[400px] rounded-3xl bg-[#261409] border-2 border-[#f59e0b] p-5 shadow-[0_24px_60px_rgba(0,0,0,0.88)]">
        {/* Top header row: flush-left brand + language selector */}
        <div
          data-testid="telegram-gate-header"
          className="flex items-center justify-between gap-2 mb-5"
        >
          <div className="flex items-center gap-1.5 shrink-0">
            <SiniSvgIcon className="w-5 h-5 sm:w-6 sm:h-6 shrink-0" />
            <span className="font-laser uppercase text-[15px] min-[360px]:text-lg sm:text-xl text-[#fde047] leading-snug py-0.5 pr-1 whitespace-nowrap">
              Buna Bolt
            </span>
          </div>

          <div className="relative min-w-0 shrink">
            <label htmlFor="buna-gate-language" className="sr-only">
              {t.languageLabel}
            </label>
            <div className="relative flex items-center">
              <Globe
                aria-hidden="true"
                className="pointer-events-none absolute left-2 w-3.5 h-3.5 text-[#fcd34d]"
              />
              <select
                id="buna-gate-language"
                data-testid="telegram-gate-language-select"
                aria-label={t.languageLabel}
                value={language}
                onChange={(e) => setLanguage(e.target.value as LanguageCode)}
                className="h-10 min-h-[40px] w-full max-w-[116px] sm:max-w-[132px] rounded-xl bg-[#1a0d05] hover:bg-[#32190b] border border-[#78350f] focus:border-[#f59e0b] focus:outline-none pl-6 sm:pl-7 pr-5 sm:pr-6 text-[11px] sm:text-xs font-bold text-[#fde68a] cursor-pointer appearance-none"
              >
                {LANGUAGE_OPTIONS.map((opt) => (
                  <option key={opt.code} value={opt.code} className="bg-[#1a0d05] text-[#fff8eb]">
                    {opt.flag} {opt.label}
                  </option>
                ))}
              </select>
              <ChevronDown
                aria-hidden="true"
                className="pointer-events-none absolute right-1.5 w-3.5 h-3.5 text-[#fde68a]/70"
              />
            </div>
          </div>
        </div>

        {/* Central lock + Buna Bolt emblem */}
        <div className="flex flex-col items-center text-center gap-3">
          <div className="relative inline-flex shrink-0">
            <BunaBoltAppIcon className="w-20 h-20 rounded-2xl border-2 border-[#f59e0b] shadow-[0_10px_28px_rgba(0,0,0,0.6)]" />
            <span
              aria-hidden="true"
              className="absolute -bottom-1.5 -right-1.5 w-7 h-7 rounded-full bg-[#f59e0b] text-[#231208] ring-2 ring-[#261409] flex items-center justify-center shadow"
            >
              <Lock className="w-3.5 h-3.5" />
            </span>
          </div>

          <h1 className="font-laser uppercase text-xl sm:text-2xl text-[#fde047] tracking-wide leading-tight mt-1">
            {t.telegramGateTitle}
          </h1>

          <p className="text-sm font-medium text-[#fde68a]/90 leading-relaxed max-w-[330px]">
            {t.telegramGateBody}
          </p>

          <p className="text-xs font-extrabold tracking-wide text-[#fcd34d] bg-[#1a0d05] border border-[#78350f] rounded-xl px-3.5 py-2 w-full">
            {TELEGRAM_BOT_URL}
          </p>
        </div>

        {/* Actions */}
        <div className="flex flex-col gap-2.5 mt-5">
          <a
            href={TELEGRAM_BOT_URL}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="telegram-gate-open-btn"
            className="w-full min-h-[48px] px-4 py-3 rounded-2xl bg-gradient-to-b from-[#fcd34d] to-[#f59e0b] hover:from-[#fde047] hover:to-[#fbbf24] border border-[#fef08a] text-[#231208] font-laser uppercase text-base tracking-wide shadow-[0_3px_0_#92400e] active:translate-y-0.5 flex items-center justify-center gap-2 transition-all"
          >
            <span>{t.telegramGateOpenBtn}</span>
            <ExternalLink className="w-4 h-4 shrink-0" />
          </a>

          <button
            type="button"
            data-testid="telegram-gate-copy-btn"
            onClick={() => void handleCopyBotLink()}
            className="w-full min-h-[44px] px-4 py-2.5 rounded-2xl bg-[#1a0d05] hover:bg-[#32190b] border border-[#78350f] text-[#fde68a] font-bold text-xs sm:text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            {copied ? (
              <>
                <Check className="w-4 h-4 text-[#4ade80] shrink-0" />
                <span className="text-[#4ade80]">{t.telegramGateCopied}</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4 shrink-0" />
                <span>{t.telegramGateCopyBtn}</span>
              </>
            )}
          </button>
        </div>

        <p className="mt-4 text-[11px] font-medium text-[#fde68a]/65 text-center leading-snug">
          {t.telegramGateHint}
        </p>
      </div>
    </div>
  );
}

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, ExternalLink, X } from 'lucide-react';
import {
  buildBugReportTemplate,
  CORE_CREDITS,
  FAQ_ITEMS,
  getAppBuildInfo,
  INFO_GROUPS,
  INFO_LINKS,
  OPEN_SOURCE_LICENSES,
  PATCH_NOTES,
  SAVE_ME_SUMMARY,
  type InfoGroupId,
} from '../game/gameInfo';
import { getTelegramMiniAppWebApp } from '../services/telegramAuth';
import { copyTextSafely } from '../utils/clipboard';
import { InfoCircleSvgIcon } from './BunaIcons';
import { useLanguage } from './LanguageContext';

export interface InfoModalProps {
  supportId: string;
  accountTypeLabel: string;
  onClose: () => void;
}

function SectionHeading({ number, title }: { number: number; title: string }) {
  return (
    <h3 className="text-[13px] font-bold tracking-wide text-[#fde047] flex items-baseline gap-2 mb-2">
      <span className="font-mono tabular-nums text-[11px] text-[#f59e0b]">
        {String(number).padStart(2, '0')}.
      </span>
      <span>{title}</span>
    </h3>
  );
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function InfoModal({
  supportId,
  accountTypeLabel,
  onClose,
}: InfoModalProps) {
  const { language, languageMeta, t } = useLanguage();
  const buildInfo = useMemo(() => getAppBuildInfo(), []);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const groupRefs = useRef<Record<InfoGroupId, HTMLDivElement | null>>({
    overview: null,
    info: null,
    credits: null,
    legal: null,
    support: null,
  });

  const [activeGroup, setActiveGroup] = useState<InfoGroupId>('overview');
  const [idCopyState, setIdCopyState] = useState<'idle' | 'copied' | 'fallback'>('idle');
  const [bugCopyState, setBugCopyState] = useState<'idle' | 'copied' | 'fallback'>('idle');
  const copyTimerRef = useRef<number | null>(null);
  const bugTimerRef = useRef<number | null>(null);

  const groupLabels: Record<InfoGroupId, string> = {
    overview: t.infoTabOverview,
    info: t.infoTabInfo,
    credits: t.infoTabCredits,
    legal: t.infoTabLegal,
    support: t.infoTabSupport,
  };

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      if (bugTimerRef.current !== null) window.clearTimeout(bugTimerRef.current);
    };
  }, []);

  const handleJumpToGroup = useCallback((groupId: InfoGroupId) => {
    setActiveGroup(groupId);
    const target = groupRefs.current[groupId];
    const scroller = scrollContainerRef.current;
    if (!target || !scroller) return;
    const behavior: ScrollBehavior = prefersReducedMotion() ? 'auto' : 'smooth';
    target.scrollIntoView({ behavior, block: 'start' });
  }, []);

  const handleScroll = useCallback(() => {
    const scroller = scrollContainerRef.current;
    if (!scroller) return;
    const scrollerTop = scroller.getBoundingClientRect().top;
    let current: InfoGroupId = 'overview';
    for (const group of INFO_GROUPS) {
      const el = groupRefs.current[group.id];
      if (!el) continue;
      const offsetTop = el.getBoundingClientRect().top - scrollerTop;
      if (offsetTop <= 84) {
        current = group.id;
      }
    }
    setActiveGroup(current);
  }, []);

  const handleCopySupportId = useCallback(async () => {
    const res = await copyTextSafely(supportId);
    setIdCopyState(res.ok ? 'copied' : 'fallback');
    if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    copyTimerRef.current = window.setTimeout(() => setIdCopyState('idle'), 2200);
  }, [supportId]);

  const handleCopyBugTemplate = useCallback(async () => {
    const viewport =
      typeof window !== 'undefined' ? `${window.innerWidth}×${window.innerHeight}` : 'unknown';
    const template = buildBugReportTemplate({
      supportId,
      version: buildInfo.version,
      build: buildInfo.build,
      language: language.toUpperCase(),
      viewport,
    });
    const res = await copyTextSafely(template);
    setBugCopyState(res.ok ? 'copied' : 'fallback');
    if (bugTimerRef.current !== null) window.clearTimeout(bugTimerRef.current);
    bugTimerRef.current = window.setTimeout(() => setBugCopyState('idle'), 2400);
  }, [buildInfo.build, buildInfo.version, language, supportId]);

  const handleOpenSupportLink = useCallback((e: React.MouseEvent<HTMLAnchorElement>) => {
    const webApp = getTelegramMiniAppWebApp();
    if (webApp?.openTelegramLink) {
      e.preventDefault();
      webApp.openTelegramLink(INFO_LINKS.supportChannel.href);
    }
  }, []);

  return (
    <div
      data-testid="info-modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="absolute inset-0 z-30 flex items-center justify-center bg-black/65 p-3"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Game Info"
        data-testid="info-modal"
        dir={languageMeta.dir}
        className="w-full max-w-lg max-h-[90%] flex flex-col rounded-3xl bg-[#261409] border-2 border-[#f59e0b] shadow-2xl overflow-hidden"
      >
        {/* Fixed Compact Modal Header */}
        <div className="shrink-0 flex items-center justify-between gap-2 px-4 pt-3.5 pb-2.5 border-b border-[#78350f]/80">
          <div className="flex items-center gap-2 min-w-0">
            <InfoCircleSvgIcon className="w-5 h-5 text-[#facc15] shrink-0" />
            <h2 className="font-laser uppercase text-xl text-[#fde047] truncate">
              {t.infoTitle}
            </h2>
          </div>
          <button
            type="button"
            data-testid="info-modal-close"
            aria-label="Close info"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] rounded-xl bg-[#1a0d05] hover:bg-[#381d0e] active:scale-95 transition-transform border border-[#78350f] flex items-center justify-center text-[#fde68a] cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#facc15]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Sticky Category Quick-Jump Bar */}
        <div
          role="tablist"
          aria-label="Info sections"
          className="shrink-0 flex items-center gap-1.5 px-3 py-2 bg-[#1e0f06] border-b border-[#78350f]/70 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {INFO_GROUPS.map((group) => {
            const isActive = activeGroup === group.id;
            return (
              <button
                key={group.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                data-testid={`info-jump-${group.id}`}
                onClick={() => handleJumpToGroup(group.id)}
                className={`px-3 py-1.5 min-h-[34px] rounded-lg text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#facc15] ${
                  isActive
                    ? 'bg-[#f59e0b] text-[#231208] shadow-sm'
                    : 'bg-[#1a0d05] text-[#fde68a]/85 border border-[#78350f]/70 hover:bg-[#341a0b]'
                }`}
              >
                {groupLabels[group.id] || group.label}
              </button>
            );
          })}
        </div>

        {/* Continuously Scrollable Body (14 Sections) */}
        <div
          ref={scrollContainerRef}
          onScroll={handleScroll}
          className="flex-1 overflow-y-auto px-4 py-4 space-y-5 text-[12px] leading-relaxed text-[#fef3c7]/92 overscroll-contain"
        >
          {/* GROUP 1: OVERVIEW (01 - 03) */}
          <div
            ref={(el) => {
              groupRefs.current.overview = el;
            }}
            data-testid="info-group-overview"
            className="space-y-4 scroll-mt-2"
          >
            <section data-testid="info-section-1" className="bg-[#1a0d05] border border-[#78350f] rounded-2xl p-3.5">
              <SectionHeading number={1} title="Game Synopsis" />
              <p>
                <strong>Buna Bolt</strong> is an Addis Ababa-inspired 3D endless runner built around
                sneaky <span className="text-[#fde68a]">ጆንያ (jonya)</span> coffee heists, Auntie&apos;s
                fast-paced <span className="text-[#fde68a]">mamaseya</span> pursuit, sunlit avenue
                dodges, and traditional <span className="text-[#fde68a]">አገልግል (Agelgel)</span>{' '}
                rewards.
              </p>
            </section>

            <section data-testid="info-section-2" className="bg-[#1a0d05] border border-[#78350f] rounded-2xl p-3.5">
              <SectionHeading number={2} title="How to Play" />
              <ul className="space-y-1.5 list-disc ps-4 marker:text-[#f59e0b]">
                <li>Switch across 3 street lanes, jump barriers, and slide beneath low hazards.</li>
                <li>Collect <strong>ሲኒ (Sini)</strong> to build score &amp; upgrades and grab rare <strong>Rekebots</strong> on the track.</li>
                <li>Pick up free <strong>አገልግል (Agelgel)</strong> containers during runs for bonus Sini or Rekebots.</li>
                <li>
                  Use <strong>Save Me!</strong> to revive with earned Rekebots (
                  <span className="font-mono tabular-nums text-[#fde68a]">{SAVE_ME_SUMMARY.costsText}</span>
                  , max {SAVE_ME_SUMMARY.maxRevives} revives per run).
                </li>
                <li>New personal bests sync immediately to the weekly leaderboard when each run ends.</li>
              </ul>
            </section>

            <section data-testid="info-section-3" className="bg-[#1a0d05] border border-[#78350f] rounded-2xl p-3.5">
              <SectionHeading number={3} title="Patch Notes / What's New" />
              <ul className="space-y-1.5 list-disc ps-4 marker:text-[#f59e0b]">
                {PATCH_NOTES.map((note) => (
                  <li key={note} className="text-[11.5px] text-[#fef3c7]/90">
                    {note}
                  </li>
                ))}
              </ul>
            </section>
          </div>

          {/* GROUP 2: BUILD & SUPPORT ID (04 - 05) */}
          <div
            ref={(el) => {
              groupRefs.current.info = el;
            }}
            data-testid="info-group-info"
            className="space-y-4 scroll-mt-2"
          >
            <section data-testid="info-section-4" className="bg-[#1a0d05] border border-[#78350f] rounded-2xl p-3.5">
              <SectionHeading number={4} title="Game Version / Build Number" />
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px]">
                <span className="font-mono tabular-nums font-bold text-[#fef3c7]">
                  v{buildInfo.version}
                </span>
                <span aria-hidden="true" className="text-[#fde68a]/50">·</span>
                <span className="font-mono tabular-nums text-[#fde68a]">{buildInfo.build}</span>
                <span aria-hidden="true" className="text-[#fde68a]/50">·</span>
                <span className="text-[#fde68a]/80">{buildInfo.releaseChannel}</span>
              </div>
            </section>

            <section data-testid="info-section-5" className="bg-[#1a0d05] border border-[#78350f] rounded-2xl p-3.5">
              <SectionHeading number={5} title="Player / Support ID" />
              <p className="text-[11px] text-[#fde68a]/75 mb-2">
                {accountTypeLabel} · Share this ID if you need help with leaderboard sync or account recovery.
              </p>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={supportId}
                  aria-label="Support ID"
                  data-testid="info-support-id-value"
                  onFocus={(e) => e.currentTarget.select()}
                  className="flex-1 min-w-0 px-2.5 py-2 rounded-xl bg-[#261409] border border-[#78350f] font-mono tabular-nums text-[11px] text-[#fef3c7] select-all focus:outline-none focus:ring-2 focus:ring-[#facc15]"
                />
                <button
                  type="button"
                  data-testid="info-copy-support-id"
                  onClick={() => void handleCopySupportId()}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#f59e0b] hover:bg-[#fbbf24] active:scale-95 transition-transform text-[#231208] font-bold text-[11px] flex items-center gap-1.5 shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#fef08a]"
                >
                  {idCopyState === 'copied' ? (
                    <>
                      <Check className="w-3.5 h-3.5 shrink-0" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 shrink-0" />
                      <span>{idCopyState === 'fallback' ? 'Select ID' : 'Copy ID'}</span>
                    </>
                  )}
                </button>
              </div>
            </section>
          </div>

          {/* GROUP 3: CREDITS & COMMUNITY (06 - 09) */}
          <div
            ref={(el) => {
              groupRefs.current.credits = el;
            }}
            data-testid="info-group-credits"
            className="space-y-4 scroll-mt-2"
          >
            <section data-testid="info-section-6" className="bg-[#1a0d05] border border-[#78350f] rounded-2xl p-3.5">
              <SectionHeading number={6} title="Core Development Credits" />
              <div className="space-y-2">
                {CORE_CREDITS.map((credit, idx) => (
                  <div
                    key={credit.name}
                    className={idx < CORE_CREDITS.length - 1 ? 'border-b border-[#78350f]/45 pb-1.5' : ''}
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-bold text-[#fef3c7]">{credit.name}</span>
                      <span className="text-[10.5px] text-[#fde68a]/80 text-end">{credit.role}</span>
                    </div>
                    <p className="text-[11px] text-[#fef3c7]/78">{credit.note}</p>
                  </div>
                ))}
              </div>
            </section>

            <section data-testid="info-section-7" className="bg-[#1a0d05] border border-[#78350f] rounded-2xl p-3.5">
              <SectionHeading number={7} title="Special Thanks" />
              <p>
                Heartfelt thanks to our early testers, early players, community, advisors, and
                improvisors for their feedback, guidance, and creative energy.
              </p>
            </section>

            <section data-testid="info-section-8" className="bg-[#1a0d05] border border-[#78350f] rounded-2xl p-3.5">
              <SectionHeading number={8} title="Third-Party & Open-Source Licenses" />
              <div className="space-y-1.5">
                {OPEN_SOURCE_LICENSES.map((lib) => (
                  <div key={lib.name} className="flex items-baseline justify-between gap-2">
                    <span className="font-medium text-[#fef3c7]">
                      {lib.name}{' '}
                      <span className="text-[10.5px] text-[#fde68a]/70">· {lib.note}</span>
                    </span>
                    <span className="font-mono text-[10.5px] text-[#f59e0b] shrink-0">
                      {lib.license}
                    </span>
                  </div>
                ))}
              </div>
            </section>

            <section data-testid="info-section-9" className="bg-[#1a0d05] border border-[#78350f] rounded-2xl p-3.5">
              <SectionHeading number={9} title="Copyright & Trademark Notices" />
              <p>
                © {new Date().getFullYear()} <strong>Buna Bolt</strong> &amp;{' '}
                <strong>Nebelbal Records</strong>. Original music, visual identity, Ethiopian coffee
                ceremony character designs, and game code are protected by copyright. No affiliation
                with third-party commercial brands is claimed.
              </p>
            </section>
          </div>

          {/* GROUP 4: LEGAL (10 - 12) */}
          <div
            ref={(el) => {
              groupRefs.current.legal = el;
            }}
            data-testid="info-group-legal"
            className="space-y-4 scroll-mt-2"
          >
            <section data-testid="info-section-10" className="bg-[#1a0d05] border border-[#78350f] rounded-2xl p-3.5">
              <SectionHeading number={10} title="Terms of Service / EULA" />
              <p className="mb-2">
                Play fairly, respect other runners on the leaderboard, and do not tamper with score
                submissions or Telegram session tokens. Access is provided as-is for personal
                non-commercial enjoyment.
              </p>
              <a
                href={INFO_LINKS.termsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-bold text-[#facc15] hover:underline"
              >
                <span>View full terms (placeholder link)</span>
                <ExternalLink className="w-3 h-3 shrink-0" />
              </a>
            </section>

            <section data-testid="info-section-11" className="bg-[#1a0d05] border border-[#78350f] rounded-2xl p-3.5">
              <SectionHeading number={11} title="Privacy Policy" />
              <p>
                Buna Bolt stores your chosen display profile, avatar selection, gameplay progress
                (Sini, Rekebots, missions, upgrades), and leaderboard best scores. Local data stays
                in your device storage and may be wiped anytime via{' '}
                <strong>Settings → Reset All Progress</strong>. We never sell personal data or run
                in-app payment tracking.
              </p>
            </section>

            <section data-testid="info-section-12" className="bg-[#1a0d05] border border-[#78350f] rounded-2xl p-3.5">
              <SectionHeading number={12} title="Age Rating & Content Warnings" />
              <p>
                Rated suitable for general teen and older audiences (E10+ / PEGI 7 equivalent).
                Contains mild cartoon slapstick chase humor (wooden <em>mamaseya</em> pursuit),
                fast-moving road hazards, and brisk visual pacing. Take breaks if sensitive to
                motion.
              </p>
            </section>
          </div>

          {/* GROUP 5: SUPPORT (13 - 14) */}
          <div
            ref={(el) => {
              groupRefs.current.support = el;
            }}
            data-testid="info-group-support"
            className="space-y-4 scroll-mt-2"
          >
            <section data-testid="info-section-13" className="bg-[#1a0d05] border border-[#78350f] rounded-2xl p-3.5">
              <SectionHeading number={13} title="Help / FAQ" />
              <div className="space-y-2.5">
                {FAQ_ITEMS.map((item, idx) => (
                  <div
                    key={item.q}
                    className={idx < FAQ_ITEMS.length - 1 ? 'border-b border-[#78350f]/45 pb-2' : ''}
                  >
                    <div className="font-semibold text-[#fde68a]">{item.q}</div>
                    <p className="text-[11.5px] text-[#fef3c7]/85 mt-0.5">{item.a}</p>
                  </div>
                ))}
              </div>
            </section>

            <section data-testid="info-section-14" className="bg-[#1a0d05] border border-[#78350f] rounded-2xl p-3.5">
              <SectionHeading number={14} title="Contact Support / Report a Bug" />
              <p className="mb-2.5">
                Reach out on{' '}
                <a
                  href={INFO_LINKS.supportChannel.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid="info-support-link"
                  onClick={handleOpenSupportLink}
                  className="font-bold text-[#facc15] hover:underline inline-flex items-center gap-1"
                >
                  <span>{INFO_LINKS.supportChannel.label}</span>
                  <ExternalLink className="w-3 h-3 shrink-0" />
                </a>{' '}
                and paste the diagnostic template below.
              </p>
              <button
                type="button"
                data-testid="info-copy-bug-template"
                onClick={() => void handleCopyBugTemplate()}
                className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-[#261409] hover:bg-[#381d0e] active:scale-[0.98] transition-transform border border-[#f59e0b]/70 text-[#fde68a] font-bold text-[11.5px] flex items-center justify-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#facc15]"
              >
                {bugCopyState === 'copied' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#6ee7b7] shrink-0" />
                    <span className="text-[#6ee7b7]">Bug Report Template Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {bugCopyState === 'fallback'
                        ? 'Copy Unavailable in WebView'
                        : 'Copy Bug Report Template'}
                    </span>
                  </>
                )}
              </button>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}

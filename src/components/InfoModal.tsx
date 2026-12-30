import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, ExternalLink, X } from 'lucide-react';
import {
  buildBugReportTemplate,
  CORE_CREDITS,
  FAQ_ITEMS,
  getAgelgelOddsBreakdown,
  getAppBuildInfo,
  INFO_GROUPS,
  INFO_LINKS,
  OPEN_SOURCE_LICENSES,
  PATCH_NOTES,
  SAVE_ME_SUMMARY,
  type InfoGroupId,
  type ServerStatusInfo,
} from '../game/gameInfo';
import { copyTextSafely } from '../utils/clipboard';
import { AgelgelSvgIcon, InfoCircleSvgIcon } from './BunaIcons';
import { useLanguage } from './LanguageContext';

export interface InfoModalProps {
  supportId: string;
  accountTypeLabel: string;
  serverStatus: ServerStatusInfo;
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
  serverStatus,
  onClose,
}: InfoModalProps) {
  const { language, languageMeta } = useLanguage();
  const buildInfo = useMemo(() => getAppBuildInfo(), []);
  const odds = useMemo(() => getAgelgelOddsBreakdown(), []);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const groupRefs = useRef<Record<InfoGroupId, HTMLDivElement | null>>({
    overview: null,
    specs: null,
    credits: null,
    legal: null,
    support: null,
  });

  const [activeGroup, setActiveGroup] = useState<InfoGroupId>('overview');
  const [idCopyState, setIdCopyState] = useState<'idle' | 'copied' | 'fallback'>('idle');
  const [bugCopyState, setBugCopyState] = useState<'idle' | 'copied' | 'fallback'>('idle');
  const copyTimerRef = useRef<number | null>(null);
  const bugTimerRef = useRef<number | null>(null);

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
      serverStatus: `${serverStatus.label} (${serverStatus.region})`,
      language: language.toUpperCase(),
      viewport,
    });
    const res = await copyTextSafely(template);
    setBugCopyState(res.ok ? 'copied' : 'fallback');
    if (bugTimerRef.current !== null) window.clearTimeout(bugTimerRef.current);
    bugTimerRef.current = window.setTimeout(() => setBugCopyState('idle'), 2400);
  }, [buildInfo.build, buildInfo.version, language, serverStatus.label, serverStatus.region, supportId]);

  const statusToneClass =
    serverStatus.state === 'online'
      ? 'text-[#6ee7b7]'
      : serverStatus.state === 'offline'
        ? 'text-[#fca5a5]'
        : 'text-[#fde68a]';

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
              Buna Bolt Info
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
                {group.label}
              </button>
            );
          })}
        </div>

        {/* Continuously Scrollable Body (All 20 Sections) */}
        <div
          ref={scrollContainerRef}
          onScroll={handleScroll}
          className="flex-1 overflow-y-auto px-4 py-4 space-y-5 text-[12px] leading-relaxed text-[#fef3c7]/92 overscroll-contain"
        >
          {/* GROUP 1: OVERVIEW (01 - 04) */}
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
              <SectionHeading number={3} title="Controls Layout" />
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-3 border-b border-[#78350f]/50 pb-1.5">
                  <span className="font-semibold text-[#fde68a]">Touch Swipes</span>
                  <span className="text-end">Left/Right lane · Up jump · Down slide/roll</span>
                </div>
                <div className="flex items-start justify-between gap-3 border-b border-[#78350f]/50 pb-1.5">
                  <span className="font-semibold text-[#fde68a]">Keyboard</span>
                  <span className="text-end font-mono text-[11px]">← → ↑ ↓ · P Pause · Esc Close</span>
                </div>
                <div className="flex items-start justify-between gap-3 border-b border-[#78350f]/50 pb-1.5">
                  <span className="font-semibold text-[#fde68a]">Launch Cutscene</span>
                  <span className="text-end">Tap anywhere to skip straight to running</span>
                </div>
                <div className="flex items-start justify-between gap-3">
                  <span className="font-semibold text-[#fde68a]">Upgrades &amp; Runners</span>
                  <span className="text-end">Open ME → Upgrades from the lobby</span>
                </div>
              </div>
            </section>

            <section data-testid="info-section-4" className="bg-[#1a0d05] border border-[#78350f] rounded-2xl p-3.5">
              <SectionHeading number={4} title="Patch Notes / What's New" />
              <div className="space-y-2.5">
                {PATCH_NOTES.map((note, idx) => (
                  <div
                    key={note.heading}
                    className={idx < PATCH_NOTES.length - 1 ? 'border-b border-[#78350f]/45 pb-2' : ''}
                  >
                    <div className="font-semibold text-[#fde68a]">{note.heading}</div>
                    <p className="text-[11.5px] text-[#fef3c7]/85 mt-0.5">{note.summary}</p>
                  </div>
                ))}
              </div>
            </section>
          </div>

          {/* GROUP 2: SPECS & STATUS (05 - 08) */}
          <div
            ref={(el) => {
              groupRefs.current.specs = el;
            }}
            data-testid="info-group-specs"
            className="space-y-4 scroll-mt-2"
          >
            <section data-testid="info-section-5" className="bg-[#1a0d05] border border-[#78350f] rounded-2xl p-3.5">
              <SectionHeading number={5} title="Game Version / Build Number" />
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

            <section data-testid="info-section-6" className="bg-[#1a0d05] border border-[#78350f] rounded-2xl p-3.5">
              <SectionHeading number={6} title="Player / Support ID" />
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

            <section data-testid="info-section-7" className="bg-[#1a0d05] border border-[#78350f] rounded-2xl p-3.5">
              <SectionHeading number={7} title="Engine & Tech Specs" />
              <div className="space-y-1.5">
                <div className="flex justify-between gap-3 border-b border-[#78350f]/45 pb-1">
                  <span className="text-[#fde68a]">Renderer</span>
                  <span className="text-end">Three.js WebGL · Procedural PBR</span>
                </div>
                <div className="flex justify-between gap-3 border-b border-[#78350f]/45 pb-1">
                  <span className="text-[#fde68a]">Runtime</span>
                  <span className="text-end">React 19 · TypeScript · Vite</span>
                </div>
                <div className="flex justify-between gap-3 border-b border-[#78350f]/45 pb-1">
                  <span className="text-[#fde68a]">Performance</span>
                  <span className="text-end">Pooled meshes · Clamped delta-time physics</span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-[#fde68a]">Audio</span>
                  <span className="text-end">Web Audio SFX mixer + custom soundtrack slot</span>
                </div>
              </div>
            </section>

            <section data-testid="info-section-8" className="bg-[#1a0d05] border border-[#78350f] rounded-2xl p-3.5">
              <SectionHeading number={8} title="Server Region & Status" />
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="text-[#fde68a] font-semibold">{serverStatus.region}</span>
                <span
                  data-testid="info-server-status-label"
                  className={`font-bold text-[11px] uppercase tracking-wide ${statusToneClass}`}
                >
                  {serverStatus.label}
                </span>
              </div>
              <p className="text-[11px] text-[#fde68a]/75">
                {serverStatus.endpointLabel} · {serverStatus.detail}
              </p>
            </section>
          </div>

          {/* GROUP 3: CREDITS & COMMUNITY (09 - 12) */}
          <div
            ref={(el) => {
              groupRefs.current.credits = el;
            }}
            data-testid="info-group-credits"
            className="space-y-4 scroll-mt-2"
          >
            <section data-testid="info-section-9" className="bg-[#1a0d05] border border-[#78350f] rounded-2xl p-3.5">
              <SectionHeading number={9} title="Core Development Credits" />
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

            <section data-testid="info-section-10" className="bg-[#1a0d05] border border-[#78350f] rounded-2xl p-3.5">
              <SectionHeading number={10} title="Special Thanks" />
              <p>
                Warm thanks to every playtester, early runner, and community creator across the{' '}
                <strong className="text-[#fde68a]">
                  Ethiopian Alternative People Community Network
                </strong>{' '}
                for feedback, cultural inspiration, and relentless high-score hunting.
              </p>
            </section>

            <section data-testid="info-section-11" className="bg-[#1a0d05] border border-[#78350f] rounded-2xl p-3.5">
              <SectionHeading number={11} title="Third-Party & Open-Source Licenses" />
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

            <section data-testid="info-section-12" className="bg-[#1a0d05] border border-[#78350f] rounded-2xl p-3.5">
              <SectionHeading number={12} title="Copyright & Trademark Notices" />
              <p>
                © {new Date().getFullYear()} <strong>Buna Bolt</strong> &amp;{' '}
                <strong>Nebelbal Records</strong>. Original music, visual identity, Ethiopian coffee
                ceremony character designs, and game code are protected by copyright. No affiliation
                with third-party commercial brands is claimed.
              </p>
            </section>
          </div>

          {/* GROUP 4: LEGAL & ODDS (13 - 16) */}
          <div
            ref={(el) => {
              groupRefs.current.legal = el;
            }}
            data-testid="info-group-legal"
            className="space-y-4 scroll-mt-2"
          >
            <section data-testid="info-section-13" className="bg-[#1a0d05] border border-[#78350f] rounded-2xl p-3.5">
              <SectionHeading number={13} title="Terms of Service / EULA" />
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

            <section data-testid="info-section-14" className="bg-[#1a0d05] border border-[#78350f] rounded-2xl p-3.5">
              <SectionHeading number={14} title="Privacy Policy" />
              <p>
                Buna Bolt stores your chosen display profile, avatar selection, gameplay progress
                (Sini, Rekebots, missions, upgrades), and leaderboard best scores. Local data stays
                in your device storage and may be wiped anytime via{' '}
                <strong>Settings → Reset All Progress</strong>. We never sell personal data or run
                in-app payment tracking.
              </p>
            </section>

            <section data-testid="info-section-15" className="bg-[#1a0d05] border border-[#78350f] rounded-2xl p-3.5">
              <SectionHeading number={15} title="Age Rating & Content Warnings" />
              <p>
                Rated suitable for general teen and older audiences (E10+ / PEGI 7 equivalent).
                Contains mild cartoon slapstick chase humor (wooden <em>mamaseya</em> pursuit),
                fast-moving road hazards, and brisk visual pacing. Take breaks if sensitive to
                motion.
              </p>
            </section>

            <section data-testid="info-section-16" className="bg-[#1a0d05] border border-[#78350f] rounded-2xl p-3.5">
              <div className="flex items-center gap-2 mb-1">
                <AgelgelSvgIcon className="w-4 h-4 shrink-0" />
                <div className="flex-1 min-w-0">
                  <SectionHeading number={16} title="Drop Rates / Odds Disclosure" />
                </div>
              </div>
              <p className="text-[11px] text-[#fde68a]/85 mb-2.5">
                Every <strong>አገልግል (Agelgel)</strong> container is earned strictly through
                gameplay (track cadence {odds.spawnIntervalRange}) — <strong>100% free</strong>,
                zero paid loot boxes, and zero real-money purchases.
              </p>
              <div className="text-[11px] text-[#fde68a]/80 mb-2">
                Summary: Sini rewards {odds.siniTotalPercent}% · Rekebot rewards{' '}
                {odds.rekebotTotalPercent}% · Total {odds.totalPercent.toFixed(1)}%
              </div>
              <div className="divide-y divide-[#78350f]/45 border-t border-b border-[#78350f]/55">
                {odds.rows.map((row) => (
                  <div
                    key={`${row.type}-${row.amount}`}
                    className="flex items-center justify-between gap-2 py-1 text-[11px]"
                  >
                    <span className="text-[#fef3c7]">
                      {row.label}{' '}
                      <span className="text-[#fde68a]/65 capitalize">· {row.rarity}</span>
                    </span>
                    <span className="font-mono tabular-nums font-bold text-[#facc15]">
                      {row.probabilityPercent.toFixed(1)}%
                    </span>
                  </div>
                ))}
              </div>
            </section>
          </div>

          {/* GROUP 5: SUPPORT & MORE (17 - 20) */}
          <div
            ref={(el) => {
              groupRefs.current.support = el;
            }}
            data-testid="info-group-support"
            className="space-y-4 scroll-mt-2"
          >
            <section data-testid="info-section-17" className="bg-[#1a0d05] border border-[#78350f] rounded-2xl p-3.5">
              <SectionHeading number={17} title="Help / FAQ" />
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

            <section data-testid="info-section-18" className="bg-[#1a0d05] border border-[#78350f] rounded-2xl p-3.5">
              <SectionHeading number={18} title="Contact Support / Report a Bug" />
              <p className="mb-2.5">
                Reach out on{' '}
                <a
                  href={INFO_LINKS.supportChannel.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-bold text-[#facc15] hover:underline inline-flex items-center gap-1"
                >
                  <span>{INFO_LINKS.supportChannel.handle}</span>
                  <ExternalLink className="w-3 h-3 shrink-0" />
                </a>{' '}
                <span className="text-[#fde68a]/70">(placeholder channel)</span> and paste the
                diagnostic template below.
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

            <section data-testid="info-section-19" className="bg-[#1a0d05] border border-[#78350f] rounded-2xl p-3.5">
              <SectionHeading number={19} title="Official Website & Social Links" />
              <div className="divide-y divide-[#78350f]/45">
                {INFO_LINKS.socials.map((link) => (
                  <a
                    key={link.id}
                    href={link.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between gap-2 py-2 hover:text-[#fde047] transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-[#fef3c7] truncate">{link.label}</div>
                      <div className="text-[10.5px] text-[#fde68a]/70 truncate">
                        {link.handle} · {link.note}
                      </div>
                    </div>
                    <ExternalLink className="w-3.5 h-3.5 text-[#f59e0b] shrink-0" />
                  </a>
                ))}
              </div>
            </section>

            <section data-testid="info-section-20" className="bg-[#1a0d05] border border-[#78350f] rounded-2xl p-3.5">
              <SectionHeading number={20} title="More Games & Releases" />
              <p className="text-[11px] text-[#fde68a]/75 mb-2.5">
                Explore more projects from Nebelbal Records &amp; Teff Tech. Free showcase links
                only — no in-app purchases.
              </p>
              <div className="space-y-2">
                {INFO_LINKS.moreReleases.map((release, idx) => (
                  <a
                    key={release.id}
                    href={release.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`block py-2 hover:text-[#fde047] transition-colors ${
                      idx < INFO_LINKS.moreReleases.length - 1 ? 'border-b border-[#78350f]/45' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[#fef3c7]">{release.title}</span>
                      <ExternalLink className="w-3.5 h-3.5 text-[#f59e0b] shrink-0" />
                    </div>
                    <div className="text-[10.5px] text-[#fde68a]/75 mt-0.5">
                      {release.category} · {release.description}
                    </div>
                  </a>
                ))}
              </div>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}

import { getReviveCost, MAX_REVIVES_PER_RUN } from './rules';

const SAVE_ME_COSTS: readonly number[] = Array.from(
  { length: MAX_REVIVES_PER_RUN },
  (_, i) => getReviveCost(i) ?? 2 ** i,
);

declare const __APP_VERSION__: string | undefined;
declare const __APP_BUILD__: string | undefined;

export type InfoGroupId = 'overview' | 'info' | 'credits' | 'legal' | 'support';

export interface InfoGroupMeta {
  id: InfoGroupId;
  label: string;
  sectionRange: string;
}

export const INFO_GROUPS: readonly InfoGroupMeta[] = [
  { id: 'overview', label: 'Overview', sectionRange: '01–03' },
  { id: 'info', label: 'Build & ID', sectionRange: '04–05' },
  { id: 'credits', label: 'Credits', sectionRange: '06–09' },
  { id: 'legal', label: 'Legal', sectionRange: '10–12' },
  { id: 'support', label: 'Support', sectionRange: '13–14' },
] as const;

export interface InfoSectionDescriptor {
  number: number;
  id: string;
  groupId: InfoGroupId;
  title: string;
}

export const INFO_SECTIONS: readonly InfoSectionDescriptor[] = [
  { number: 1, id: 'synopsis', groupId: 'overview', title: 'Game Synopsis / Premise' },
  { number: 2, id: 'how-to-play', groupId: 'overview', title: 'How to Play / Basic Rules' },
  { number: 3, id: 'patch-notes', groupId: 'overview', title: "Patch Notes / What's New" },
  { number: 4, id: 'version', groupId: 'info', title: 'Game Version / Build Number' },
  { number: 5, id: 'support-id', groupId: 'info', title: 'Player / Support ID' },
  { number: 6, id: 'core-credits', groupId: 'credits', title: 'Core Development Credits' },
  { number: 7, id: 'special-thanks', groupId: 'credits', title: 'Special Thanks' },
  { number: 8, id: 'licenses', groupId: 'credits', title: 'Third-Party & Open-Source Licenses' },
  { number: 9, id: 'copyright', groupId: 'credits', title: 'Copyright & Trademark Notices' },
  { number: 10, id: 'terms', groupId: 'legal', title: 'Terms of Service / EULA' },
  { number: 11, id: 'privacy', groupId: 'legal', title: 'Privacy Policy' },
  { number: 12, id: 'age-rating', groupId: 'legal', title: 'Age Rating & Content Warnings' },
  { number: 13, id: 'faq', groupId: 'support', title: 'Help / FAQ' },
  { number: 14, id: 'contact-support', groupId: 'support', title: 'Contact Support / Report a Bug' },
] as const;

export interface AppBuildInfo {
  version: string;
  build: string;
  releaseChannel: string;
}

export function getAppBuildInfo(): AppBuildInfo {
  const version =
    typeof __APP_VERSION__ === 'string' && __APP_VERSION__.trim()
      ? __APP_VERSION__.trim()
      : '1.0.0';
  const build =
    typeof __APP_BUILD__ === 'string' && __APP_BUILD__.trim()
      ? __APP_BUILD__.trim()
      : 'BB-DEV';
  return {
    version,
    build,
    releaseChannel: 'Telegram Mini App',
  };
}

export const SAVE_ME_SUMMARY = {
  costsText: SAVE_ME_COSTS.join(' → '),
  maxRevives: MAX_REVIVES_PER_RUN,
} as const;

export const PATCH_NOTES: readonly string[] = [
  'Hybrid Addis kitchen lobby with 3 grounded ጆንያ sacks and zero-spill coffee pocketing.',
  '<= 2.0s heist-to-road cutscene (tap to skip) with outer-lane Addis traffic.',
  '3D አገልግል (Agelgel) reward vessels.',
  'Pause warning modal and 3-second post-revive countdown.',
] as const;

export const OPEN_SOURCE_LICENSES: readonly { name: string; license: string; note: string }[] = [
  { name: 'React & React DOM', license: 'MIT', note: 'UI component runtime' },
  { name: 'Three.js', license: 'MIT', note: 'WebGL 3D engine & procedural PBR rendering' },
  { name: 'Vite', license: 'MIT', note: 'Frontend bundling & build pipeline' },
  { name: 'Tailwind CSS', license: 'MIT', note: 'Utility styling framework' },
  { name: 'Lucide Icons', license: 'ISC', note: 'Crisp UI vector icons' },
  { name: 'Motion', license: 'MIT', note: 'Interface micro-interaction transitions' },
  { name: 'Firebase Web SDK', license: 'Apache-2.0', note: 'Authentication & Firestore sync' },
  { name: 'Express', license: 'MIT', note: 'API proxy & Telegram initData verification' },
] as const;

export const CORE_CREDITS: readonly { role: string; name: string; note: string }[] = [
  {
    role: 'Producer, Vocalist & Creator',
    name: 'Heni Martin',
    note: 'Creative direction, music identity, and original concept',
  },
  {
    role: 'Label & Publishing',
    name: 'Nebelbal Records',
    note: 'Official record label & project imprint',
  },
  {
    role: 'Game Engineering & 3D Systems',
    name: 'Teff Tech Studio',
    note: 'Real-time WebGL runner, IK rigging, audio mixing & Telegram integration',
  },
  {
    role: 'Art Direction & Cultural Craft',
    name: 'Addis Visual Collective',
    note: 'Ethiopian coffee ceremony props, Agelgel modeling & typography',
  },
] as const;

export const FAQ_ITEMS: readonly { q: string; a: string }[] = [
  {
    q: 'Why is my new score not on the leaderboard yet?',
    a: 'Personal bests sync immediately when a run ends while online. If your connection dips inside Telegram, the score is cached on your device and uploads automatically once reconnected.',
  },
  {
    q: 'How do audio and custom soundtracks work?',
    a: 'Open Settings beside the Info button to toggle Mute, adjust SFX volume, or load a custom soundtrack track. Countdown ticks and pickup chimes follow your volume slider.',
  },
  {
    q: 'What is the Save Me! limit per run?',
    a: `Each run allows up to ${MAX_REVIVES_PER_RUN} revives using gameplay-earned Rekebots (${SAVE_ME_COSTS.join(' → ')}). After confirming, a shockwave clears obstacles and a 3-second countdown plays before your grace period starts.`,
  },
  {
    q: 'What does Reset All Progress delete?',
    a: 'Inside Settings, Reset All Progress wipes your local Sini, Rekebots, mission progress, upgrades, and cached best score. Confirm carefully before resetting.',
  },
] as const;

export interface SafeExternalLink {
  id: string;
  label: string;
  handle: string;
  href: string;
  note: string;
  isPlaceholder: boolean;
}

export const INFO_LINKS: {
  termsUrl: string;
  supportChannel: SafeExternalLink;
} = {
  termsUrl: 'https://nebelbalrecords.example.org/buna-bolt/terms',
  supportChannel: {
    id: 'tg-support',
    label: 't.me/spursfanforever (Heni Martin)',
    handle: 't.me/spursfanforever (Heni Martin)',
    href: 'https://t.me/spursfanforever',
    note: 'Direct Telegram support',
    isPlaceholder: false,
  },
};

export function buildBugReportTemplate(params: {
  supportId: string;
  version: string;
  build: string;
  language: string;
  viewport?: string;
}): string {
  const viewport = params.viewport || 'unknown';
  return [
    'Buna Bolt Bug Report',
    `Version: v${params.version} (${params.build})`,
    `Support ID: ${params.supportId}`,
    `Language: ${params.language}`,
    `Screen: ${viewport}`,
    'What happened:',
    '- ',
    'Steps to reproduce:',
    '1. ',
  ].join('\n');
}

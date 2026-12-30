import {
  getReviveCost,
  MAX_REVIVES_PER_RUN,
  SURPRISE_BOX_INTERVALS_METERS,
  SURPRISE_BOX_LOOT_TABLE,
} from './rules';
import type { SurpriseBoxRarity } from './types';

const SAVE_ME_COSTS: readonly number[] = Array.from(
  { length: MAX_REVIVES_PER_RUN },
  (_, i) => getReviveCost(i) ?? 2 ** i,
);

declare const __APP_VERSION__: string | undefined;
declare const __APP_BUILD__: string | undefined;

export type InfoGroupId = 'overview' | 'specs' | 'credits' | 'legal' | 'support';

export interface InfoGroupMeta {
  id: InfoGroupId;
  label: string;
  sectionRange: string;
}

export const INFO_GROUPS: readonly InfoGroupMeta[] = [
  { id: 'overview', label: 'Overview', sectionRange: '01–04' },
  { id: 'specs', label: 'Specs', sectionRange: '05–08' },
  { id: 'credits', label: 'Credits', sectionRange: '09–12' },
  { id: 'legal', label: 'Legal & Odds', sectionRange: '13–16' },
  { id: 'support', label: 'Support', sectionRange: '17–20' },
] as const;

export interface InfoSectionDescriptor {
  number: number;
  id: string;
  groupId: InfoGroupId;
  title: string;
}

export const INFO_SECTIONS: readonly InfoSectionDescriptor[] = [
  { number: 1, id: 'synopsis', groupId: 'overview', title: 'Game Synopsis' },
  { number: 2, id: 'how-to-play', groupId: 'overview', title: 'How to Play' },
  { number: 3, id: 'controls', groupId: 'overview', title: 'Controls Layout' },
  { number: 4, id: 'patch-notes', groupId: 'overview', title: "What's New" },
  { number: 5, id: 'version', groupId: 'specs', title: 'Game Version & Build' },
  { number: 6, id: 'support-id', groupId: 'specs', title: 'Player / Support ID' },
  { number: 7, id: 'engine-specs', groupId: 'specs', title: 'Engine & Tech Specs' },
  { number: 8, id: 'server-status', groupId: 'specs', title: 'Server Region & Status' },
  { number: 9, id: 'core-credits', groupId: 'credits', title: 'Core Development Credits' },
  { number: 10, id: 'special-thanks', groupId: 'credits', title: 'Special Thanks' },
  { number: 11, id: 'licenses', groupId: 'credits', title: 'Open-Source Licenses' },
  { number: 12, id: 'copyright', groupId: 'credits', title: 'Copyright & Trademarks' },
  { number: 13, id: 'terms', groupId: 'legal', title: 'Terms of Service' },
  { number: 14, id: 'privacy', groupId: 'legal', title: 'Privacy Policy' },
  { number: 15, id: 'age-rating', groupId: 'legal', title: 'Age Rating & Content Notes' },
  { number: 16, id: 'drop-rates', groupId: 'legal', title: 'Agelgel Drop Rates' },
  { number: 17, id: 'faq', groupId: 'support', title: 'Help & FAQ' },
  { number: 18, id: 'contact-support', groupId: 'support', title: 'Contact & Bug Report' },
  { number: 19, id: 'social-links', groupId: 'support', title: 'Website & Socials' },
  { number: 20, id: 'more-games', groupId: 'support', title: 'More Releases' },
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

export type ServerConnectionState = 'online' | 'cached' | 'offline';

export interface ServerStatusInfo {
  state: ServerConnectionState;
  region: string;
  endpointLabel: string;
  label: string;
  detail: string;
}

export const SERVER_REGION_LABEL = 'europe-west2 (London)';
export const SERVER_ENDPOINT_LABEL = 'Cloud Sync API · Firestore';

export function resolveServerStatus(params: {
  isOnline: boolean;
  hasSyncError: boolean;
  isSyncing: boolean;
}): ServerStatusInfo {
  if (!params.isOnline) {
    return {
      state: 'offline',
      region: SERVER_REGION_LABEL,
      endpointLabel: SERVER_ENDPOINT_LABEL,
      label: 'Offline',
      detail: 'Runs save locally on this device and sync once you reconnect.',
    };
  }
  if (params.hasSyncError) {
    return {
      state: 'cached',
      region: SERVER_REGION_LABEL,
      endpointLabel: SERVER_ENDPOINT_LABEL,
      label: 'Cached',
      detail: 'Showing saved rankings while retrying leaderboard sync.',
    };
  }
  if (params.isSyncing) {
    return {
      state: 'cached',
      region: SERVER_REGION_LABEL,
      endpointLabel: SERVER_ENDPOINT_LABEL,
      label: 'Syncing',
      detail: 'Refreshing personal bests and weekly leaderboard.',
    };
  }
  return {
    state: 'online',
    region: SERVER_REGION_LABEL,
    endpointLabel: SERVER_ENDPOINT_LABEL,
    label: 'Online',
    detail: 'Connected to leaderboard and cloud progress sync.',
  };
}

export interface AgelgelOddsRow {
  label: string;
  type: 'sini' | 'rekebot';
  amount: number;
  rarity: SurpriseBoxRarity;
  probabilityPercent: number;
}

export function getAgelgelOddsBreakdown(): {
  rows: AgelgelOddsRow[];
  totalPercent: number;
  siniTotalPercent: number;
  rekebotTotalPercent: number;
  spawnIntervalRange: string;
} {
  const totalWeight = SURPRISE_BOX_LOOT_TABLE.reduce((sum, entry) => sum + entry.weight, 0);
  const rows: AgelgelOddsRow[] = SURPRISE_BOX_LOOT_TABLE.map((entry) => ({
    label: entry.reward.label,
    type: entry.reward.type,
    amount: entry.reward.amount,
    rarity: entry.reward.rarity,
    probabilityPercent: totalWeight > 0 ? Number(((entry.weight / totalWeight) * 100).toFixed(2)) : 0,
  }));
  const siniTotalPercent = Number(
    rows
      .filter((r) => r.type === 'sini')
      .reduce((sum, r) => sum + r.probabilityPercent, 0)
      .toFixed(1),
  );
  const rekebotTotalPercent = Number(
    rows
      .filter((r) => r.type === 'rekebot')
      .reduce((sum, r) => sum + r.probabilityPercent, 0)
      .toFixed(1),
  );
  const totalPercent = Number(
    rows.reduce((sum, r) => sum + r.probabilityPercent, 0).toFixed(1),
  );
  const maxInterval = SURPRISE_BOX_INTERVALS_METERS[0] ?? 5000;
  const minInterval = SURPRISE_BOX_INTERVALS_METERS[SURPRISE_BOX_INTERVALS_METERS.length - 1] ?? 1000;
  return {
    rows,
    totalPercent,
    siniTotalPercent,
    rekebotTotalPercent,
    spawnIntervalRange: `${maxInterval.toLocaleString()}m → ${minInterval.toLocaleString()}m`,
  };
}

export const SAVE_ME_SUMMARY = {
  costsText: SAVE_ME_COSTS.join(' → '),
  maxRevives: MAX_REVIVES_PER_RUN,
} as const;

export const PATCH_NOTES: readonly { heading: string; summary: string }[] = [
  {
    heading: 'Hybrid Kitchen Lobby & Zero-Spill IK Heist',
    summary:
      'Wait in a sunlit Addis kitchen populated with a Jebena on a Midija brazier, Mukecha mortar, tiered Sini rack, and Mesob while the runner pockets coffee beans cleanly from grounded ጆንያ sacks.',
  },
  {
    heading: 'Fast Kitchen-to-Road Launch Cutscene',
    summary:
      'A crisp <= 2.0s escape bursts through the doorway past realistic outer-lane Addis Ababa traffic right into lane 0—tap anytime to skip straight into the run.',
  },
  {
    heading: '3D Traditional አገልግል (Agelgel) Container',
    summary:
      'Classic surprise boxes are now hand-stitched cognac-leather Ethiopian Agelgel vessels with woven basketry seams and raw-hide carry loops.',
  },
  {
    heading: '3-Second Post-Revive Countdown & Pause Guard',
    summary:
      'After spending Rekebot on Save Me!, a shockwave clears nearby obstacles and the exact same 3 → 2 → 1 resume countdown plays before your grace period begins. Restart and Main Menu now prompt before discarding an active run.',
  },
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

/**
 * Centralized editable external links and handles.
 * Replace these safe placeholder URLs once final live destinations are ready.
 */
export const INFO_LINKS: {
  termsUrl: string;
  supportChannel: SafeExternalLink;
  socials: readonly SafeExternalLink[];
  moreReleases: readonly {
    id: string;
    title: string;
    category: string;
    description: string;
    href: string;
  }[];
} = {
  termsUrl: 'https://nebelbalrecords.example.org/buna-bolt/terms',
  supportChannel: {
    id: 'tg-support',
    label: 'Telegram Support Channel',
    handle: '@NebelbalSupport',
    href: 'https://t.me/NebelbalSupport',
    note: 'Placeholder link — update in centralized gameInfo config before public launch.',
    isPlaceholder: true,
  },
  socials: [
    {
      id: 'official-site',
      label: 'Nebelbal Records',
      handle: 'nebelbalrecords.example.org',
      href: 'https://nebelbalrecords.example.org',
      note: 'Official label & release archive',
      isPlaceholder: true,
    },
    {
      id: 'heni-portfolio',
      label: 'Heni Martin',
      handle: 'henimartin.example.org',
      href: 'https://henimartin.example.org',
      note: 'Music, visuals & creative projects',
      isPlaceholder: true,
    },
    {
      id: 'community-tg',
      label: 'Community Channel',
      handle: '@EthiopianAltPeople',
      href: 'https://t.me/EthiopianAltPeople',
      note: 'Ethiopian Alternative People Community Network',
      isPlaceholder: true,
    },
    {
      id: 'teff-tech',
      label: 'Teff Tech Studio',
      handle: 'tefftech.example.org',
      href: 'https://tefftech.example.org',
      note: 'Interactive web & Telegram mini-app studio',
      isPlaceholder: true,
    },
  ],
  moreReleases: [
    {
      id: 'nebelbal-radio',
      title: 'Nebelbal Sound Vault',
      category: 'Music Showcase',
      description: 'Curated Addis Ababa indie, soul, and experimental sessions from Nebelbal Records.',
      href: 'https://nebelbalrecords.example.org/releases',
    },
    {
      id: 'teff-arcade',
      title: 'Teff Tech Mini-Apps',
      category: 'Web & Telegram Studio',
      description: 'Lightweight 3D arcade experiments and cultural web tools built for mobile play.',
      href: 'https://tefftech.example.org/projects',
    },
    {
      id: 'eap-hub',
      title: 'Alt People Community Hub',
      category: 'Community Network',
      description: 'Events, open calls, and collaborative art drops from the Ethiopian Alternative People network.',
      href: 'https://t.me/EthiopianAltPeople',
    },
  ],
};

export function buildBugReportTemplate(params: {
  supportId: string;
  version: string;
  build: string;
  serverStatus: string;
  language: string;
  viewport?: string;
}): string {
  const viewport = params.viewport || 'unknown';
  return [
    'Buna Bolt Bug Report',
    `Version: v${params.version} (${params.build})`,
    `Support ID: ${params.supportId}`,
    `Connection: ${params.serverStatus}`,
    `Language: ${params.language}`,
    `Screen: ${viewport}`,
    'What happened:',
    '- ',
    'Steps to reproduce:',
    '1. ',
  ].join('\n');
}

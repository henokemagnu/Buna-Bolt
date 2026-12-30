import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildBugReportTemplate,
  CORE_CREDITS,
  FAQ_ITEMS,
  getAgelgelOddsBreakdown,
  getAppBuildInfo,
  INFO_GROUPS,
  INFO_LINKS,
  INFO_SECTIONS,
  OPEN_SOURCE_LICENSES,
  PATCH_NOTES,
  resolveServerStatus,
} from './gameInfo';
import { copyTextSafely } from '../utils/clipboard';

test('INFO_SECTIONS exposes all 20 required sections numbered 1..20 across 5 jump groups', () => {
  assert.equal(INFO_GROUPS.length, 5);
  assert.equal(INFO_SECTIONS.length, 20);

  const numbers = INFO_SECTIONS.map((s) => s.number);
  assert.deepEqual(
    numbers,
    Array.from({ length: 20 }, (_, i) => i + 1),
  );

  const groupIds = new Set(INFO_GROUPS.map((g) => g.id));
  for (const section of INFO_SECTIONS) {
    assert.ok(groupIds.has(section.groupId), `section ${section.number} must belong to a valid group`);
    assert.ok(section.title.trim().length > 0, `section ${section.number} must have a title`);
  }

  assert.ok(CORE_CREDITS.some((c) => c.name === 'Heni Martin'));
  assert.ok(CORE_CREDITS.some((c) => c.name === 'Nebelbal Records'));
  assert.ok(PATCH_NOTES.length >= 4);
  assert.ok(OPEN_SOURCE_LICENSES.length >= 6);
  assert.ok(FAQ_ITEMS.length >= 4);
});

test('Agelgel drop rates match loot table weights and sum strictly to 100.0%', () => {
  const odds = getAgelgelOddsBreakdown();
  assert.ok(odds.rows.length > 0);
  assert.equal(odds.totalPercent, 100.0);
  assert.equal(
    Number((odds.siniTotalPercent + odds.rekebotTotalPercent).toFixed(1)),
    100.0,
  );
  for (const row of odds.rows) {
    assert.ok(row.probabilityPercent > 0, `${row.label} probability must be positive`);
    assert.ok(Number.isFinite(row.probabilityPercent));
  }
  assert.ok(odds.spawnIntervalRange.includes('5,000m') && odds.spawnIntervalRange.includes('1,000m'));
});

test('Info links and releases uphold zero BUY/Stars/checkout rule and use safe HTTPS URLs', () => {
  const serialized = JSON.stringify({
    INFO_LINKS,
    INFO_SECTIONS,
    PATCH_NOTES,
    FAQ_ITEMS,
  }).toLowerCase();

  assert.equal(serialized.includes('telegram stars'), false, 'must not promote Telegram Stars checkout');
  assert.equal(serialized.includes('top-up'), false, 'must not promote paid top-ups');
  assert.equal(serialized.includes('checkout'), false, 'must not include checkout flows');
  assert.ok(INFO_LINKS.termsUrl.startsWith('https://'));
  assert.ok(INFO_LINKS.supportChannel.href.startsWith('https://'));
  for (const link of INFO_LINKS.socials) {
    assert.ok(link.href.startsWith('https://'), `${link.label} must use https`);
  }
  for (const rel of INFO_LINKS.moreReleases) {
    assert.ok(rel.href.startsWith('https://'), `${rel.title} must use https`);
  }
});

test('resolveServerStatus and buildBugReportTemplate handle online, syncing, cached, and offline states', () => {
  const online = resolveServerStatus({ isOnline: true, hasSyncError: false, isSyncing: false });
  assert.equal(online.state, 'online');
  assert.equal(online.label, 'Online');

  const syncing = resolveServerStatus({ isOnline: true, hasSyncError: false, isSyncing: true });
  assert.equal(syncing.state, 'cached');
  assert.equal(syncing.label, 'Syncing');

  const cached = resolveServerStatus({ isOnline: true, hasSyncError: true, isSyncing: false });
  assert.equal(cached.state, 'cached');
  assert.equal(cached.label, 'Cached');

  const offline = resolveServerStatus({ isOnline: false, hasSyncError: false, isSyncing: false });
  assert.equal(offline.state, 'offline');
  assert.equal(offline.label, 'Offline');

  const build = getAppBuildInfo();
  assert.ok(build.version.length > 0);
  assert.ok(build.build.length > 0);

  const report = buildBugReportTemplate({
    supportId: 'tg-123456',
    version: '1.2.3',
    build: 'BB-20261230',
    serverStatus: 'Online (europe-west2)',
    language: 'EN',
    viewport: '390×844',
  });
  assert.ok(report.includes('tg-123456'));
  assert.ok(report.includes('v1.2.3 (BB-20261230)'));
  assert.ok(report.includes('390×844'));
});

test('copyTextSafely falls back gracefully to execCommand when Clipboard API is unavailable', async () => {
  const prevNav = (globalThis as { navigator?: unknown }).navigator;
  const prevDoc = (globalThis as { document?: unknown }).document;
  let copiedText = '';

  try {
    Object.defineProperty(globalThis, 'navigator', {
      value: {},
      configurable: true,
    });
    const fakeTextarea = {
      value: '',
      style: {},
      setAttribute: () => {},
      focus: () => {},
      select: () => {
        copiedText = fakeTextarea.value;
      },
      setSelectionRange: () => {},
    };
    Object.defineProperty(globalThis, 'document', {
      value: {
        body: {
          appendChild: () => {},
          removeChild: () => {},
        },
        createElement: () => fakeTextarea,
        execCommand: (cmd: string) => cmd === 'copy',
      },
      configurable: true,
    });

    const res = await copyTextSafely('tg-98765');
    assert.equal(res.ok, true);
    assert.equal(res.method, 'exec-command');
    assert.equal(copiedText, 'tg-98765');

    const empty = await copyTextSafely('');
    assert.equal(empty.ok, false);
  } finally {
    Object.defineProperty(globalThis, 'navigator', { value: prevNav, configurable: true });
    Object.defineProperty(globalThis, 'document', { value: prevDoc, configurable: true });
  }
});

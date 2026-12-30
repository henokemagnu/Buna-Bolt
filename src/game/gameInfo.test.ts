import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildBugReportTemplate,
  CORE_CREDITS,
  FAQ_ITEMS,
  getAppBuildInfo,
  INFO_GROUPS,
  INFO_LINKS,
  INFO_SECTIONS,
  OPEN_SOURCE_LICENSES,
  PATCH_NOTES,
} from './gameInfo';
import { copyTextSafely } from '../utils/clipboard';

test('INFO_SECTIONS exposes exact 14 retained sections numbered 1..14 with no removed entries', () => {
  assert.equal(INFO_GROUPS.length, 5);
  assert.equal(INFO_SECTIONS.length, 14);

  const numbers = INFO_SECTIONS.map((s) => s.number);
  assert.deepEqual(
    numbers,
    Array.from({ length: 14 }, (_, i) => i + 1),
  );

  const groupIds = new Set(INFO_GROUPS.map((g) => g.id));
  for (const section of INFO_SECTIONS) {
    assert.ok(groupIds.has(section.groupId), `section ${section.number} must belong to a valid group`);
    assert.ok(section.title.trim().length > 0, `section ${section.number} must have a title`);
  }

  for (const group of INFO_GROUPS) {
    assert.ok(
      INFO_SECTIONS.some((s) => s.groupId === group.id),
      `group ${group.id} must have at least one section`,
    );
  }

  const removedIds = [
    'controls',
    'engine-specs',
    'server-status',
    'drop-rates',
    'social-links',
    'more-games',
  ];
  for (const removed of removedIds) {
    assert.equal(
      INFO_SECTIONS.some((s) => s.id === removed),
      false,
      `removed section id ${removed} must not remain`,
    );
  }

  const titlesLower = INFO_SECTIONS.map((s) => s.title.toLowerCase()).join(' | ');
  for (const forbidden of [
    'controls layout',
    'engine & tech specs',
    'server region',
    'drop rates',
    'odds disclosure',
    'social links',
    'more games',
    'store page',
  ]) {
    assert.equal(titlesLower.includes(forbidden), false, `must not contain "${forbidden}"`);
  }

  assert.ok(CORE_CREDITS.some((c) => c.name === 'Heni Martin'));
  assert.ok(CORE_CREDITS.some((c) => c.name === 'Nebelbal Records'));
  assert.ok(OPEN_SOURCE_LICENSES.length >= 6);
  assert.ok(FAQ_ITEMS.length >= 4);
});

test('PATCH_NOTES contains the 4 concise core bullet updates', () => {
  assert.equal(PATCH_NOTES.length, 4);
  const joined = PATCH_NOTES.join(' ');
  assert.ok(joined.includes('ጆንያ'));
  assert.ok(joined.includes('zero-spill'));
  assert.ok(joined.includes('<= 2.0s'));
  assert.ok(joined.includes('outer-lane Addis traffic'));
  assert.ok(joined.includes('አገልግል (Agelgel)'));
  assert.ok(joined.includes('Pause warning modal'));
  assert.ok(joined.includes('3-second post-revive countdown'));
});

test('Support contact uses t.me/spursfanforever (Heni Martin) and upholds zero BUY/Stars/store rule', () => {
  assert.equal(INFO_LINKS.supportChannel.label, 't.me/spursfanforever (Heni Martin)');
  assert.equal(INFO_LINKS.supportChannel.handle, 't.me/spursfanforever (Heni Martin)');
  assert.equal(INFO_LINKS.supportChannel.href, 'https://t.me/spursfanforever');
  assert.equal(INFO_LINKS.supportChannel.isPlaceholder, false);

  const serialized = JSON.stringify({
    INFO_LINKS,
    INFO_SECTIONS,
    PATCH_NOTES,
    FAQ_ITEMS,
  }).toLowerCase();

  assert.equal(serialized.includes('telegram stars'), false, 'must not promote Telegram Stars checkout');
  assert.equal(serialized.includes('top-up'), false, 'must not promote paid top-ups');
  assert.equal(serialized.includes('checkout'), false, 'must not include checkout flows');
  assert.equal(serialized.includes('store page'), false, 'must not include store page links');
  assert.equal(serialized.includes('nebelbalsupport'), false, 'must not keep old support handle');
  assert.ok(INFO_LINKS.termsUrl.startsWith('https://'));
});

test('getAppBuildInfo and buildBugReportTemplate include active build and Support ID', () => {
  const build = getAppBuildInfo();
  assert.ok(build.version.length > 0);
  assert.ok(build.build.length > 0);

  const report = buildBugReportTemplate({
    supportId: 'tg-123456',
    version: '1.2.3',
    build: 'BB-20261230',
    language: 'EN',
    viewport: '390×844',
  });
  assert.ok(report.includes('tg-123456'));
  assert.ok(report.includes('v1.2.3 (BB-20261230)'));
  assert.ok(report.includes('390×844'));
  assert.equal(report.includes('Connection:'), false);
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

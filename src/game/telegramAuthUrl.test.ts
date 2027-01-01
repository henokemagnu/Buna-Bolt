import test from 'node:test';
import assert from 'node:assert/strict';
import {
  appendOriginToTelegramAuthUrl,
  collectPayloadKeys,
  decodeJwtPayloadClient,
  getTelegramInitData,
  getTelegramMiniAppUser,
  getValidatedTelegramOrigin,
  hasMiniAppSignedOutThisSession,
  initTelegramMiniApp,
  isActiveTelegramMiniApp,
  isInsideTelegramMiniApp,
  isSafeTelegramBotUrl,
  isTrustedTelegramOAuthOrigin,
  normalizeTelegramAuthPayload,
  setMiniAppSignedOutThisSession,
  TelegramAuthError,
} from '../services/telegramAuth.ts';
import {
  loadCachedLeaderboard,
  saveCachedLeaderboard,
} from '../services/progression.ts';
import {
  COUNTRY_OPTIONS,
  getCountryFlagEmoji,
} from '../services/profileHelpers.ts';
import {
  DEFAULT_PHONE_COUNTRY_ISO,
  filterPhoneCountries,
  formatSubscriberDigits,
  getPhoneCountryTemplate,
  normalizeToE164Phone,
  PHONE_COUNTRY_TEMPLATES,
  sanitizeE164Phone,
} from '../services/phoneFormat.ts';

function toBase64Url(input: string): string {
  return Buffer.from(input, 'utf8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function makeFakeJwt(claims: Record<string, unknown>): string {
  return `${toBase64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))}.${toBase64Url(JSON.stringify(claims))}.sig`;
}

test('getValidatedTelegramOrigin rejects empty or null origins before opening popup', () => {
  assert.throws(() => getValidatedTelegramOrigin(''), TelegramAuthError);
  assert.throws(() => getValidatedTelegramOrigin('   '), TelegramAuthError);
  assert.throws(() => getValidatedTelegramOrigin('null'), TelegramAuthError);
  assert.equal(
    getValidatedTelegramOrigin('https://ais-dev-example.run.app'),
    'https://ais-dev-example.run.app',
  );
});

test('appendOriginToTelegramAuthUrl always appends encoded origin to oauth.telegram.org/auth', () => {
  const origin = 'https://ais-dev-sq3pbn32srymze73onpag3-778620604726.europe-west2.run.app';
  const raw =
    'https://oauth.telegram.org/auth?response_type=post_message&client_id=123456&redirect_uri=https%3A%2F%2Fais-dev-sq3pbn32srymze73onpag3-778620604726.europe-west2.run.app%2F&scope=openid%20profile';

  const updated = appendOriginToTelegramAuthUrl(raw, origin);
  assert.ok(updated.includes(`origin=${encodeURIComponent(origin)}`));

  const parsed = new URL(updated);
  assert.equal(parsed.searchParams.get('origin'), origin);
  assert.equal(parsed.searchParams.get('response_type'), 'post_message');
  assert.equal(parsed.searchParams.get('client_id'), '123456');

  // Empty origin= query parameter gets populated cleanly
  const withEmptyOrigin = `${raw}&origin=`;
  const populated = appendOriginToTelegramAuthUrl(withEmptyOrigin, origin);
  assert.equal(new URL(populated).searchParams.get('origin'), origin);

  // Non-Telegram URLs are not modified
  assert.equal(
    appendOriginToTelegramAuthUrl('https://example.com/login?next=%2F', origin),
    'https://example.com/login?next=%2F',
  );
});

test('isTrustedTelegramOAuthOrigin restricts postMessage origin strictly to oauth.telegram.org', () => {
  assert.equal(isTrustedTelegramOAuthOrigin('https://oauth.telegram.org'), true);
  assert.equal(isTrustedTelegramOAuthOrigin('https://evil.example.com'), false);
});

test('normalizeTelegramAuthPayload handles JWT id_token, nested JSON strings, and direct user objects', () => {
  const jwt = makeFakeJwt({
    sub: '55443322',
    name: 'Abebe Runner',
    preferred_username: 'abebe_tg',
    picture: 'https://t.me/i/userpic/320/abebe.jpg',
  });

  // 1. Direct id_token
  const decoded = decodeJwtPayloadClient(jwt);
  assert.equal(decoded?.['sub'], '55443322');
  const fromIdToken = normalizeTelegramAuthPayload({ id_token: jwt });
  assert.equal(fromIdToken?.kind, 'id_token');
  if (fromIdToken?.kind === 'id_token') {
    assert.equal(fromIdToken.claims['preferred_username'], 'abebe_tg');
  }

  // 2. Nested JSON string (event.data string with { event: 'auth_result', result: jwt })
  const fromStringEvent = normalizeTelegramAuthPayload(
    JSON.stringify({ event: 'auth_result', result: jwt }),
  );
  assert.equal(fromStringEvent?.kind, 'id_token');

  // 3. Direct Telegram user object
  const directUser = {
    id: 998877,
    first_name: 'Selam',
    last_name: 'Buna',
    username: 'selam_buna',
    photo_url: 'https://t.me/i/userpic/320/selam.jpg',
    auth_date: 1750000000,
    hash: 'abc123',
  };
  const fromDirectUser = normalizeTelegramAuthPayload(directUser);
  assert.equal(fromDirectUser?.kind, 'user_auth');
  if (fromDirectUser?.kind === 'user_auth') {
    assert.equal(fromDirectUser.userAuth['username'], 'selam_buna');
  }

  // 4. Nested JSON stringified user inside auth_result.result
  const nestedUserString = JSON.stringify({
    event: 'auth_result',
    result: JSON.stringify(directUser),
  });
  const fromNestedUserString = normalizeTelegramAuthPayload(nestedUserString);
  assert.equal(fromNestedUserString?.kind, 'user_auth');

  // 5. Unknown payload still returns inspectable keys for diagnostics
  const unknownPayload = JSON.stringify({ event: 'auth_result', foo: { bar: 1 } });
  assert.equal(normalizeTelegramAuthPayload(unknownPayload), null);
  assert.deepEqual(collectPayloadKeys(unknownPayload), ['event', 'foo', 'foo.bar']);
});

import {
  createLocalUserRecord,
  deleteLocalUserRecord,
  getLocalUserByPhoneNumber,
  getLocalUserByTelegramId,
  listLocalUserRecords,
  saveSessionFromUserRecord,
  USERS_STORAGE_KEY,
  type StorageLike,
} from '../services/userStore.ts';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, val) => {
      map.set(key, val);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

test('userStore manages buna_bolt_users localStorage records and validates non-empty display name', () => {
  const storage = createMemoryStorage();
  assert.equal(USERS_STORAGE_KEY, 'buna_bolt_users');
  assert.equal(getLocalUserByTelegramId('11223344', storage), null);

  assert.throws(() =>
    createLocalUserRecord(
      {
        telegramId: '11223344',
        displayName: '   ',
        username: 'runner_tg',
        photoUrl: null,
      },
      storage,
    ),
  );
  assert.equal(getLocalUserByTelegramId('11223344', storage), null);

  const created = createLocalUserRecord(
    {
      telegramId: '11223344',
      displayName: 'Meron Addis',
      username: 'meron_tg',
      photoUrl: 'https://t.me/i/userpic/320/meron.jpg',
    },
    storage,
  );
  assert.equal(created.telegramId, '11223344');
  assert.equal(created.displayName, 'Meron Addis');
  assert.equal(getLocalUserByTelegramId('11223344', storage)?.username, 'meron_tg');
  assert.equal(Object.keys(listLocalUserRecords(storage)).length, 1);

  deleteLocalUserRecord('11223344', storage);
  assert.equal(getLocalUserByTelegramId('11223344', storage), null);
});

test('Telegram Mini App detection checks active platform + non-empty initData and tracks per-session sign-out state', () => {
  // Regular browser where telegram-web-app.js loaded with empty initData and platform="unknown"
  const browserWin = {
    Telegram: { WebApp: { initData: '', platform: 'unknown', initDataUnsafe: {} } },
  };
  assert.equal(getTelegramInitData(browserWin), '');
  assert.equal(isActiveTelegramMiniApp(browserWin), false);
  assert.equal(getTelegramMiniAppUser(browserWin), null);
  assert.equal(isInsideTelegramMiniApp(browserWin), false);

  // Spoofed/browser window with initData but unknown or missing platform must fail gate
  const unknownPlatformWin = {
    Telegram: {
      WebApp: {
        initData: 'auth_date=1750000000&hash=abc',
        platform: 'unknown',
        initDataUnsafe: { user: { id: 445566, first_name: 'Dawit' } },
      },
    },
  };
  assert.equal(isActiveTelegramMiniApp(unknownPlatformWin), false);
  assert.equal(isInsideTelegramMiniApp(unknownPlatformWin), false);

  const emptyPlatformWin = {
    Telegram: {
      WebApp: {
        initData: 'auth_date=1750000000&hash=abc',
        platform: '',
        initDataUnsafe: { user: { id: 445566, first_name: 'Dawit' } },
      },
    },
  };
  assert.equal(isActiveTelegramMiniApp(emptyPlatformWin), false);

  // Inside active Telegram Mini App with valid platform + initData + user object
  const miniAppWin = {
    Telegram: {
      WebApp: {
        initData: 'auth_date=1750000000&hash=abc',
        platform: 'android',
        initDataUnsafe: {
          user: { id: 445566, first_name: 'Dawit', username: 'dawit_run' },
        },
      },
    },
  };
  assert.equal(getTelegramInitData(miniAppWin), 'auth_date=1750000000&hash=abc');
  assert.equal(isActiveTelegramMiniApp(miniAppWin), true);
  assert.equal(isInsideTelegramMiniApp(miniAppWin), true);
  assert.equal(getTelegramMiniAppUser(miniAppWin)?.username, 'dawit_run');

  // Session sign-out memory
  const memSession = createMemoryStorage() as unknown as Storage;
  assert.equal(hasMiniAppSignedOutThisSession(memSession), false);
  setMiniAppSignedOutThisSession(true, memSession);
  assert.equal(hasMiniAppSignedOutThisSession(memSession), true);
  setMiniAppSignedOutThisSession(false, memSession);
  assert.equal(hasMiniAppSignedOutThisSession(memSession), false);

  // initTelegramMiniApp calls ready() and expand() whenever window.Telegram.WebApp is present
  assert.equal(initTelegramMiniApp({}), false);
  let readyCalls = 0;
  let expandCalls = 0;
  const webAppOnlyWin = {
    Telegram: {
      WebApp: {
        initData: '',
        initDataUnsafe: {},
        ready: () => {
          readyCalls += 1;
        },
        expand: () => {
          expandCalls += 1;
        },
      },
    },
  };
  assert.equal(initTelegramMiniApp(webAppOnlyWin), true);
  assert.equal(readyCalls, 1);
  assert.equal(expandCalls, 1);
});

test('leaderboard cache expires on weekly rollover and caps stored rows to Top 10', () => {
  const prevDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const mem = createMemoryStorage();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: mem,
  });

  try {
    const sundayMs = Date.UTC(2026, 2, 22, 23, 50, 0, 0);
    const mondayMs = Date.UTC(2026, 2, 23, 0, 1, 0, 0);

    const sampleEntries = Array.from({ length: 12 }, (_, idx) => ({
      userId: `tg_${idx}`,
      runnerName: `Runner ${idx}`,
      photoUrl: null,
      country: 'Ethiopia',
      score: 1000 - idx * 10,
      distance: 500,
      multiplier: 1,
      sini: 10,
      powerups: 1,
      rekebots: 1,
      characterId: 'abebe' as const,
      updatedAtMs: sundayMs,
    }));

    saveCachedLeaderboard(sampleEntries, sundayMs);
    const sameWeekLoaded = loadCachedLeaderboard(sundayMs + 60_000);
    assert.equal(sameWeekLoaded.length, 10);
    assert.equal(sameWeekLoaded[0]?.score, 1000);

    // Permanent all-time Top 10 leaderboard cache does NOT expire on weekly rollover
    const rolledOver = loadCachedLeaderboard(mondayMs);
    assert.equal(rolledOver.length, 10);
    assert.equal(rolledOver[0]?.score, 1000);
  } finally {
    if (prevDescriptor) {
      Object.defineProperty(globalThis, 'localStorage', prevDescriptor);
    } else {
      delete (globalThis as { localStorage?: Storage }).localStorage;
    }
  }
});


test('phoneFormat supports Ethiopia pinned first, 200+ countries sorted A–Z, and E.164 normalization', () => {
  assert.equal(DEFAULT_PHONE_COUNTRY_ISO, 'ET');
  assert.ok(PHONE_COUNTRY_TEMPLATES.length >= 200, `expected >= 200 countries, got ${PHONE_COUNTRY_TEMPLATES.length}`);
  assert.equal(PHONE_COUNTRY_TEMPLATES[0]?.iso, 'ET');

  // Verify remaining entries after Ethiopia are strictly sorted A–Z
  const rest = PHONE_COUNTRY_TEMPLATES.slice(1);
  for (let i = 1; i < rest.length; i++) {
    assert.ok(
      rest[i - 1].name.localeCompare(rest[i].name, 'en', { sensitivity: 'base' }) <= 0,
      `expected "${rest[i - 1].name}" <= "${rest[i].name}"`,
    );
  }

  // Ensure every ISO entry is unique
  const uniqueIsos = new Set(PHONE_COUNTRY_TEMPLATES.map((c) => c.iso));
  assert.equal(uniqueIsos.size, PHONE_COUNTRY_TEMPLATES.length);

  const et = getPhoneCountryTemplate('ET');
  assert.equal(et.dialCode, '251');
  assert.equal(formatSubscriberDigits('0911234567', et), '911 234 567');
  assert.equal(formatSubscriberDigits('+251911234567', et), '911 234 567');
  assert.deepEqual(normalizeToE164Phone('0911 234 567', et), {
    ok: true,
    e164: '+251911234567',
    formatted: '+251 911 234 567',
  });
  assert.equal(normalizeToE164Phone('91123', et).ok, false);

  const us = getPhoneCountryTemplate('US');
  assert.equal(formatSubscriberDigits('4155550199', us), '(415) 555-0199');
  assert.deepEqual(normalizeToE164Phone('4155550199', us), {
    ok: true,
    e164: '+14155550199',
    formatted: '+1 (415) 555-0199',
  });

  const gb = getPhoneCountryTemplate('GB');
  assert.equal(formatSubscriberDigits('07911123456', gb), '7911 123456');
  assert.equal(normalizeToE164Phone('07911123456', gb).ok, true);

  const ke = getPhoneCountryTemplate('KE');
  assert.equal(formatSubscriberDigits('0712345678', ke), '712 345 678');

  const ae = getPhoneCountryTemplate('AE');
  assert.equal(formatSubscriberDigits('0501234567', ae), '50 123 4567');

  const de = getPhoneCountryTemplate('DE');
  assert.equal(formatSubscriberDigits('01512345678', de), '151 2345678');

  const es = getPhoneCountryTemplate('ES');
  assert.equal(formatSubscriberDigits('612345678', es), '612 345 678');

  const ind = getPhoneCountryTemplate('IN');
  assert.equal(formatSubscriberDigits('09876543210', ind), '98765 43210');

  // Fallback grouping template (Åland Islands uses default [3, 3, 4, 5])
  const ax = getPhoneCountryTemplate('AX');
  assert.equal(formatSubscriberDigits('04012345678', ax), '401 234 5678');
  assert.deepEqual(normalizeToE164Phone('04012345678', ax), {
    ok: true,
    e164: '+3584012345678',
    formatted: '+358 401 234 5678',
  });

  assert.equal(sanitizeE164Phone('+251 911 234 567'), '+251911234567');
  assert.equal(sanitizeE164Phone('invalid'), null);
});

test('filterPhoneCountries searches by name, ISO code, and dial code and syncs with COUNTRY_OPTIONS', () => {
  const all = filterPhoneCountries('');
  assert.equal(all.length, PHONE_COUNTRY_TEMPLATES.length);
  assert.equal(all[0]?.iso, 'ET');

  assert.equal(filterPhoneCountries('251')[0]?.iso, 'ET');
  assert.equal(filterPhoneCountries('+251')[0]?.iso, 'ET');
  assert.equal(filterPhoneCountries('ES')[0]?.iso, 'ES');
  assert.equal(filterPhoneCountries('GB')[0]?.iso, 'GB');

  const unitedMatches = filterPhoneCountries('united').map((c) => c.iso);
  assert.ok(unitedMatches.includes('US'));
  assert.ok(unitedMatches.includes('GB'));
  assert.ok(unitedMatches.includes('AE'));

  assert.deepEqual(filterPhoneCountries('zzzz-no-such-country'), []);

  // Complete Profile COUNTRY_OPTIONS expanded to all 200+ countries + Other
  assert.ok(COUNTRY_OPTIONS.length >= 200);
  const countryNames = new Set(COUNTRY_OPTIONS.map((c) => c.name));
  assert.ok(countryNames.has('Ethiopia'));
  assert.ok(countryNames.has('Spain'));
  assert.ok(countryNames.has('Japan'));
  assert.ok(countryNames.has('Other'));
  assert.equal(getCountryFlagEmoji('Japan'), '🇯🇵');
  assert.equal(getCountryFlagEmoji('ET'), '🇪🇹');
});

test('userStore persists phoneNumber and supports Sign-In / duplicate lookup by E.164 phone', () => {
  const mem = createMemoryStorage();
  const created = createLocalUserRecord(
    {
      telegramId: '77889900',
      displayName: 'Dawit Phone',
      username: 'dawit_p',
      photoUrl: null,
      phoneNumber: '+251911556677',
      age: 25,
      gender: 'Male',
      country: 'Ethiopia',
    },
    mem,
  );
  assert.equal(created.phoneNumber, '+251911556677');
  assert.equal(getLocalUserByPhoneNumber('+251 911 556 677', mem)?.telegramId, '77889900');
  assert.equal(getLocalUserByPhoneNumber('+251900000000', mem), null);

  const session = saveSessionFromUserRecord(created, mem);
  assert.equal(session.phoneNumber, '+251911556677');
});

test('isSafeTelegramBotUrl only permits https://t.me bot links', () => {
  assert.equal(isSafeTelegramBotUrl('https://t.me/bunaboltgame?start=verify'), true);
  assert.equal(isSafeTelegramBotUrl('  https://t.me/bunaboltgame  '), true);
  assert.equal(isSafeTelegramBotUrl('http://t.me/bunaboltgame?start=verify'), false);
  assert.equal(isSafeTelegramBotUrl('javascript:alert(1)'), false);
  assert.equal(isSafeTelegramBotUrl('https://evil.com/t.me/bunaboltgame'), false);
  assert.equal(isSafeTelegramBotUrl('https://t.me.evil.com/bot'), false);
  assert.equal(isSafeTelegramBotUrl(''), false);
  assert.equal(isSafeTelegramBotUrl(null), false);
});




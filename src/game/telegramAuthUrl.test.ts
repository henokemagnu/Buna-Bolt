import test from 'node:test';
import assert from 'node:assert/strict';
import {
  appendOriginToTelegramAuthUrl,
  collectPayloadKeys,
  decodeJwtPayloadClient,
  getTelegramMiniAppUser,
  getValidatedTelegramOrigin,
  hasMiniAppSignedOutThisSession,
  initTelegramMiniApp,
  isInsideTelegramMiniApp,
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
  clearSignupCodeCooldown,
  computeRemainingCooldownSeconds,
  loadSignupCodeCooldown,
  saveSignupCodeCooldown,
  SIGNUP_CODE_COOLDOWN_MS,
} from '../services/profileHelpers.ts';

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
  getLocalUserByTelegramId,
  listLocalUserRecords,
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

test('Telegram Mini App detection checks initDataUnsafe.user and tracks per-session sign-out state', () => {
  // Regular browser where telegram-web-app.js loaded but no user is present
  const browserWin = { Telegram: { WebApp: { initData: '', initDataUnsafe: {} } } };
  assert.equal(getTelegramMiniAppUser(browserWin), null);
  assert.equal(isInsideTelegramMiniApp(browserWin), false);

  // Inside Telegram Mini App with user object
  const miniAppWin = {
    Telegram: {
      WebApp: {
        initData: 'auth_date=1750000000&hash=abc',
        initDataUnsafe: {
          user: { id: 445566, first_name: 'Dawit', username: 'dawit_run' },
        },
      },
    },
  };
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

    // On Monday 00:01 UTC the previous week cache expires cleanly
    const rolledOver = loadCachedLeaderboard(mondayMs);
    assert.deepEqual(rolledOver, []);
  } finally {
    if (prevDescriptor) {
      Object.defineProperty(globalThis, 'localStorage', prevDescriptor);
    } else {
      delete (globalThis as { localStorage?: Storage }).localStorage;
    }
  }
});

test('signup verification cooldown persists across reloads, counts down from 60s, and expires cleanly', () => {
  const mem = createMemoryStorage();
  const tgId = '5544332211';
  const sentAt = 1_750_000_000_000;
  const expiresAt = sentAt + SIGNUP_CODE_COOLDOWN_MS;

  saveSignupCodeCooldown(tgId, sentAt, expiresAt, mem);

  const initial = loadSignupCodeCooldown(tgId, sentAt + 500, mem);
  assert.equal(initial?.remainingSeconds, 60);

  const mid = loadSignupCodeCooldown(tgId, sentAt + 25_000, mem);
  assert.equal(mid?.remainingSeconds, 35);
  assert.equal(computeRemainingCooldownSeconds(expiresAt, sentAt + 59_100), 1);

  const expired = loadSignupCodeCooldown(tgId, expiresAt, mem);
  assert.equal(expired, null);

  // Explicit clear removes active cooldown
  saveSignupCodeCooldown(tgId, sentAt, expiresAt, mem);
  assert.ok(loadSignupCodeCooldown(tgId, sentAt + 1000, mem));
  clearSignupCodeCooldown(tgId, mem);
  assert.equal(loadSignupCodeCooldown(tgId, sentAt + 1000, mem), null);
});


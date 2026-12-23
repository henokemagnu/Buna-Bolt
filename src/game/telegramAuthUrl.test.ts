import test from 'node:test';
import assert from 'node:assert/strict';
import {
  appendOriginToTelegramAuthUrl,
  collectPayloadKeys,
  decodeJwtPayloadClient,
  getValidatedTelegramOrigin,
  isTrustedTelegramOAuthOrigin,
  normalizeTelegramAuthPayload,
  TelegramAuthError,
} from '../services/telegramAuth.ts';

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

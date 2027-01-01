import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';

const TEMP_STORE_PATH = path.join(os.tmpdir(), `buna-bolt-tg-auth-test-${process.pid}.json`);
process.env['BUNA_BOLT_STORE_PATH'] = TEMP_STORE_PATH;
test.after(() => {
  try {
    if (fs.existsSync(TEMP_STORE_PATH)) fs.unlinkSync(TEMP_STORE_PATH);
  } catch {
    // Ignore cleanup errors
  }
});
import {
  consumeOAuthState,
  consumePendingRegistration,
  createOAuthState,
  createPendingRegistration,
  deletePendingRegistration,
  deleteSessionUser,
  findPendingRegistrationByTelegramId,
  getPendingRegistrationEntry,
  getSessionUser,
  isAllowedRequestOrigin,
  resolveLiveMiniAppUrl,
  saveSessionUser,
  updatePendingRegistrationPhone,
  updatePendingRegistrationTarget,
} from './oauthHelpers.ts';
import {
  decodeAndValidateTelegramIdToken,
  decodeTgAuthResultBase64,
  getPublicTelegramClientId,
  isTelegramBotNotStartedError,
  resolveInitDataMaxAgeSeconds,
  resolveTelegramConfig,
  verifyTelegramBotAuthPayload,
  verifyTelegramIdToken,
  verifyTelegramMiniAppRequest,
  verifyTelegramWebAppInitData,
  type TelegramJwk,
} from './telegramAuth.ts';
import {
  createServerUserAccount,
  CredentialImmutableError,
  deletePhoneToChatByTelegramId,
  deleteServerAccountCompletely,
  deleteServerUserByTelegramId,
  findServerUserByPhoneNumber,
  findServerUserByTelegramId,
  getBotChatStart,
  getOrInitServerProfile,
  getPhoneToChatMapping,
  getPhoneToChatMappingByTelegramId,
  linkPhoneToTelegramChat,
  listServerLeaderboard,
  mergeLeaderboardEntries,
  PhoneConflictError,
  recordBotChatStart,
  resetServerProfileAndScore,
  saveServerProfile,
  submitServerLeaderboardRun,
  syncServerProfileBestToLeaderboard,
  updateServerUserAccount,
} from './store.ts';
import {
  getCountryFlagEmoji,
  getCountryIsoCode,
  getUtcWeekStartMs,
  isTimestampInUtcWeek,
  LEADERBOARD_TOP_LIMIT,
  PRESET_AVATARS,
  validateOnboardingCountry,
} from '../src/services/profileHelpers.ts';
import { TRANSLATIONS } from '../src/game/i18n.ts';
import {
  clearSubmittedRunIdsCache,
  isStrictlyNewPersonalBest,
  submitLeaderboardRunWithQueue,
} from '../src/services/progression.ts';

function signTelegramBotPayload(
  fields: Record<string, string | number>,
  botToken: string,
): Record<string, string | number> {
  const dataCheckString = Object.keys(fields)
    .sort()
    .map((k) => `${k}=${fields[k]}`)
    .join('\n');
  const secretKey = crypto.createHash('sha256').update(botToken, 'utf8').digest();
  const hash = crypto
    .createHmac('sha256', secretKey)
    .update(dataCheckString, 'utf8')
    .digest('hex');
  return { ...fields, hash };
}

function toBase64Url(input: Buffer | string): string {
  const buf = typeof input === 'string' ? Buffer.from(input, 'utf8') : input;
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function makeTestJwt(claims: Record<string, unknown>): string {
  return `${toBase64Url(JSON.stringify({ alg: 'ES256K', typ: 'JWT' }))}.${toBase64Url(JSON.stringify(claims))}.fakesig`;
}

function signTestRs256Jwt(
  claims: Record<string, unknown>,
  privateKey: crypto.KeyObject,
  kid = 'test-rsa-1',
): string {
  const header = toBase64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT', kid }));
  const payload = toBase64Url(JSON.stringify(claims));
  const signingInput = Buffer.from(`${header}.${payload}`, 'utf8');
  const sig = crypto.sign('sha256', signingInput, privateKey);
  return `${header}.${payload}.${toBase64Url(sig)}`;
}

function signTestEs256Jwt(
  claims: Record<string, unknown>,
  privateKey: crypto.KeyObject,
  kid = 'test-ec-1',
): string {
  const header = toBase64Url(JSON.stringify({ alg: 'ES256', typ: 'JWT', kid }));
  const payload = toBase64Url(JSON.stringify(claims));
  const signingInput = Buffer.from(`${header}.${payload}`, 'utf8');
  const sig = crypto.sign('sha256', signingInput, {
    key: privateKey,
    dsaEncoding: 'ieee-p1363',
  });
  return `${header}.${payload}.${toBase64Url(sig)}`;
}

test('resolveTelegramConfig selects OIDC, VITE_TELEGRAM_CLIENT_ID, Bot Token, or unconfigured cleanly', () => {
  assert.deepEqual(resolveTelegramConfig({} as NodeJS.ProcessEnv), { mode: 'unconfigured' });
  assert.equal(getPublicTelegramClientId({ mode: 'unconfigured' }), null);

  const viteOnly = resolveTelegramConfig({
    VITE_TELEGRAM_CLIENT_ID: '112233',
  } as unknown as NodeJS.ProcessEnv);
  assert.deepEqual(viteOnly, { mode: 'oidc', clientId: '112233' });
  assert.equal(getPublicTelegramClientId(viteOnly), '112233');

  assert.deepEqual(
    resolveTelegramConfig({
      TELEGRAM_CLIENT_ID: '12345',
      TELEGRAM_CLIENT_SECRET: 'sec_abc',
    } as unknown as NodeJS.ProcessEnv),
    { mode: 'oidc', clientId: '12345', clientSecret: 'sec_abc' },
  );

  const botOnly = resolveTelegramConfig({
    TELEGRAM_BOT_TOKEN: '987654:AAFakeBotToken',
  } as unknown as NodeJS.ProcessEnv);
  assert.deepEqual(botOnly, {
    mode: 'bot',
    botId: '987654',
    botToken: '987654:AAFakeBotToken',
  });
  assert.equal(getPublicTelegramClientId(botOnly), '987654');
});

test('createOAuthState and consumeOAuthState enforce single-use browser nonce binding', () => {
  const { state, nonce } = createOAuthState('oidc');
  assert.equal(consumeOAuthState(state, 'wrong-nonce', 'oidc').valid, false);
  // Failed verification still consumes state to prevent brute-force
  assert.equal(consumeOAuthState(state, nonce, 'oidc').valid, false);

  const second = createOAuthState('oidc');
  const ok = consumeOAuthState(second.state, second.nonce, 'oidc');
  assert.equal(ok.valid, true);
  assert.ok(ok.codeVerifier && ok.codeVerifier.length >= 32);
  // Replay rejected
  assert.equal(consumeOAuthState(second.state, second.nonce, 'oidc').valid, false);
});

test('verifyTelegramBotAuthPayload validates HMAC-SHA256 signature and rejects tampering or replay', () => {
  const botToken = '123456789:TestBotSecretTokenXYZ';
  const nowSec = 1_750_000_000;
  const payload = signTelegramBotPayload(
    {
      id: 424242,
      first_name: 'Abebe',
      last_name: 'Kebede',
      username: 'abebe_bolt',
      auth_date: nowSec - 60,
    },
    botToken,
  );

  const user = verifyTelegramBotAuthPayload(payload, botToken, nowSec);
  assert.equal(user.uid, 'tg_424242');
  assert.equal(user.username, 'abebe_bolt');
  assert.equal(user.displayName, 'Abebe Kebede');

  // Base64 tgAuthResult round-trip
  const b64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const decoded = decodeTgAuthResultBase64(b64);
  assert.equal(verifyTelegramBotAuthPayload(decoded, botToken, nowSec).uid, 'tg_424242');

  // Tampered field fails
  assert.throws(() =>
    verifyTelegramBotAuthPayload({ ...payload, id: 999999 }, botToken, nowSec),
  );

  // Expired auth_date (> 24h) fails
  assert.throws(() =>
    verifyTelegramBotAuthPayload(payload, botToken, nowSec + 90_000),
  );
});

test('decodeAndValidateTelegramIdToken validates issuer, audience, expiry, and builds tg_ uid', () => {
  const nowSec = 1_750_000_000;
  const jwt = makeTestJwt({
    iss: 'https://oauth.telegram.org',
    aud: 'bot-client-1',
    exp: nowSec + 3600,
    sub: '777888999',
    name: 'Selam Tadesse',
    preferred_username: 'selam_run',
  });

  const user = decodeAndValidateTelegramIdToken(jwt, 'bot-client-1', nowSec);
  assert.equal(user.uid, 'tg_777888999');
  assert.equal(user.displayName, 'Selam Tadesse');
  assert.equal(user.username, 'selam_run');

  assert.throws(() => decodeAndValidateTelegramIdToken(jwt, 'wrong-client', nowSec));
  assert.throws(() => decodeAndValidateTelegramIdToken(jwt, 'bot-client-1', nowSec + 5000));
});

test('verifyTelegramIdToken verifies cryptographic RS256 and ES256 signatures via JWKS and rejects tampering', async () => {
  const nowSec = 1_750_000_000;
  const rsaPair = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const ecPair = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });

  const rsaJwk = rsaPair.publicKey.export({ format: 'jwk' }) as TelegramJwk;
  rsaJwk.kid = 'test-rsa-1';
  rsaJwk.alg = 'RS256';

  const ecJwk = ecPair.publicKey.export({ format: 'jwk' }) as TelegramJwk;
  ecJwk.kid = 'test-ec-1';
  ecJwk.alg = 'ES256';

  const getJwks = async () => [rsaJwk, ecJwk];

  const baseClaims = {
    iss: 'https://oauth.telegram.org',
    aud: '99887766',
    iat: nowSec - 10,
    exp: nowSec + 3600,
    sub: '334455',
    name: 'Buna Champ',
    preferred_username: 'bunachamp',
  };

  const rsToken = signTestRs256Jwt(baseClaims, rsaPair.privateKey, 'test-rsa-1');
  const rsUser = await verifyTelegramIdToken(rsToken, '99887766', { nowSec, getJwks });
  assert.equal(rsUser.uid, 'tg_334455');
  assert.equal(rsUser.username, 'bunachamp');

  const esToken = signTestEs256Jwt(baseClaims, ecPair.privateKey, 'test-ec-1');
  const esUser = await verifyTelegramIdToken(esToken, '99887766', { nowSec, getJwks });
  assert.equal(esUser.uid, 'tg_334455');

  // Tampered payload rejected
  const tamperedParts = rsToken.split('.');
  tamperedParts[1] = toBase64Url(JSON.stringify({ ...baseClaims, sub: '999999' }));
  await assert.rejects(() =>
    verifyTelegramIdToken(tamperedParts.join('.'), '99887766', { nowSec, getJwks }),
  );

  // Wrong audience rejected even with valid cryptographic signature
  await assert.rejects(() =>
    verifyTelegramIdToken(rsToken, 'attacker-client-id', { nowSec, getJwks }),
  );
});

test('isAllowedRequestOrigin and session store enforce strict origin and session lifecycle', () => {
  const prevAppUrl = process.env['APP_URL'];
  process.env['APP_URL'] = 'https://buna-test.run.app/';
  try {
    assert.equal(isAllowedRequestOrigin('https://buna-test.run.app'), true);
    assert.equal(
      isAllowedRequestOrigin('https://buna-bolt.ai.studio', 'buna-bolt.ai.studio'),
      true,
    );
    assert.equal(
      isAllowedRequestOrigin(
        'https://buna-bolt.ai.studio',
        'buna-bolt.ai.studio, proxy.internal',
      ),
      true,
    );
    assert.equal(isAllowedRequestOrigin('https://evil.run.app', 'buna-bolt.ai.studio'), false);
    assert.equal(isAllowedRequestOrigin('javascript://buna-bolt.ai.studio', 'buna-bolt.ai.studio'), false);
    assert.equal(isAllowedRequestOrigin('https://evil.run.app'), false);
    assert.equal(isAllowedRequestOrigin(undefined), false);
  } finally {
    if (prevAppUrl === undefined) delete process.env['APP_URL'];
    else process.env['APP_URL'] = prevAppUrl;
  }

  saveSessionUser('sid-test-1', {
    uid: 'tg_101',
    telegramId: '101',
    displayName: 'Dawit',
    username: 'dawit_run',
    photoUrl: null,
  });
  assert.equal(getSessionUser('sid-test-1')?.uid, 'tg_101');
  deleteSessionUser('sid-test-1');
  assert.equal(getSessionUser('sid-test-1'), null);
});

test('server profile and leaderboard enforce score formula parity and reset cleanly', () => {
  const tgId = '990009901';
  const uid = `tg_${tgId}`;
  deleteServerAccountCompletely(tgId, uid);
  createServerUserAccount({
    telegramId: tgId,
    displayName: 'Formula Runner',
    username: 'formula_runner_901',
    photoUrl: null,
    phoneNumber: '+251911009901',
  });
  resetServerProfileAndScore(uid, 'Formula Runner');
  const initial = getOrInitServerProfile(uid, 'Formula Runner');
  assert.equal(initial.uid, uid);
  assert.equal(initial.bestScore, 0);

  // Score formula: (500 * 2) + (40 * 1) + (5 * 3) + 25 = 1080
  const submit1 = submitServerLeaderboardRun(uid, 'Unit Runner', {
    distance: 500,
    multiplier: 2,
    sini: 40,
    powerups: 3,
    rekebots: 5,
    powerUpScoreBonus: 25,
    characterId: 'abebe',
  });
  assert.equal(submit1.submitted, true);
  assert.equal(submit1.entry.score, 1080);

  // Lower score does not overwrite higher score
  const submit2 = submitServerLeaderboardRun(uid, 'Unit Runner', {
    distance: 100,
    multiplier: 1,
    sini: 5,
    powerups: 1,
    rekebots: 0,
    powerUpScoreBonus: 5,
    characterId: 'abebe',
  });
  assert.equal(submit2.submitted, false);
  assert.equal(submit2.entry.score, 1080);
  assert.ok(listServerLeaderboard(25).some((e) => e.userId === uid && e.score === 1080));

  resetServerProfileAndScore(uid, 'Unit Runner');
  assert.equal(listServerLeaderboard(25).some((e) => e.userId === uid), false);
});

test('strict personal-best sync rejects ties/duplicate runIds and empty leaderboard copy omits sign-in across all 8 locales', async () => {
  assert.equal(isStrictlyNewPersonalBest(100, 100), false);
  assert.equal(isStrictlyNewPersonalBest(99, 100), false);
  assert.equal(isStrictlyNewPersonalBest(101, 100), true);
  assert.equal(isStrictlyNewPersonalBest(1, 0), true);
  assert.equal(isStrictlyNewPersonalBest(0, 0), false);

  const tgId = '990009902';
  const uid = `tg_${tgId}`;
  deleteServerAccountCompletely(tgId, uid);
  createServerUserAccount({
    telegramId: tgId,
    displayName: 'Streak Runner',
    username: 'streak_runner_902',
    photoUrl: null,
    phoneNumber: '+251911009902',
  });
  resetServerProfileAndScore(uid, 'Streak Runner');
  try {
    const first = submitServerLeaderboardRun(uid, 'Streak Runner', {
      runId: 'run_pb_first_001',
      distance: 400,
      multiplier: 2,
      sini: 10,
      rekebots: 0,
      powerups: 0,
      powerUpScoreBonus: 0,
      characterId: 'abebe',
    });
    assert.equal(first.submitted, true);
    assert.equal(first.isNewBest, true);
    assert.equal(first.entry.score, 810);

    // Exact tie is NOT overwritten
    const tied = submitServerLeaderboardRun(uid, 'PB Runner', {
      runId: 'run_pb_tied_002',
      distance: 400,
      multiplier: 2,
      sini: 10,
      rekebots: 0,
      powerups: 0,
      powerUpScoreBonus: 0,
      characterId: 'abebe',
    });
    assert.equal(tied.submitted, false);
    assert.equal(tied.isNewBest, false);

    // Duplicate runId is rejected even if score were higher
    const duplicate = submitServerLeaderboardRun(uid, 'PB Runner', {
      runId: 'run_pb_first_001',
      distance: 900,
      multiplier: 2,
      sini: 50,
      rekebots: 0,
      powerups: 0,
      powerUpScoreBonus: 0,
      characterId: 'abebe',
    });
    assert.equal(duplicate.submitted, false);
    assert.equal(duplicate.duplicate, true);
    assert.equal(duplicate.entry.score, 810);

    // Strictly higher score with a new runId updates the record
    const higher = submitServerLeaderboardRun(uid, 'PB Runner', {
      runId: 'run_pb_higher_003',
      distance: 500,
      multiplier: 2,
      sini: 10,
      rekebots: 0,
      powerups: 0,
      powerUpScoreBonus: 0,
      characterId: 'abebe',
    });
    assert.equal(higher.submitted, true);
    assert.equal(higher.isNewBest, true);
    assert.equal(higher.entry.score, 1010);

    // Monotonic server profile bestScore reflects the higher run immediately
    assert.equal(getOrInitServerProfile(uid, 'PB Runner').bestScore, 1010);

    // A lower run in a new UTC week never drops or overwrites the player's canonical all-time HS
    const nextWeekMs = getUtcWeekStartMs() + 7 * 24 * 60 * 60 * 1000 + 60_000;
    const rolloverRun = submitServerLeaderboardRun(
      uid,
      'PB Runner',
      {
        runId: 'run_next_week_1',
        distance: 200,
        multiplier: 1,
        sini: 5,
        rekebots: 0,
        powerups: 0,
        characterId: 'abebe',
      },
      nextWeekMs,
    );
    assert.equal(rolloverRun.submitted, false);
    assert.equal(rolloverRun.isNewBest, false);
    assert.equal(rolloverRun.entry.score, 1010);
    // Profile all-time HS stays monotonic at 1010
    assert.equal(getOrInitServerProfile(uid, 'PB Runner').bestScore, 1010);
  } finally {
    resetServerProfileAndScore(uid, 'PB Runner');
  }

  // Client submitLeaderboardRunWithQueue auto-retries transient 5xx failures and skips duplicate POSTs after success
  const prevFetch = globalThis.fetch;
  let fetchCalls = 0;
  let remainingFailures = 1;
  clearSubmittedRunIdsCache();
  globalThis.fetch = (async () => {
    fetchCalls += 1;
    if (remainingFailures > 0) {
      remainingFailures -= 1;
      return new Response(JSON.stringify({ ok: false }), { status: 500 });
    }
    return new Response(
      JSON.stringify({ ok: true, submitted: true, isNewBest: true, entries: [] }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  }) as typeof fetch;

  try {
    const sampleStats = {
      score: 1200,
      distance: 500,
      coinsCollected: 10,
      rekebotsCollected: 2,
      powerupsCollected: 1,
      powerUpScoreBonus: 0,
      multiplierLevel: 2,
      speed: 20,
      jumpsCount: 5,
      slidesCount: 2,
      surpriseBoxesCollected: 0,
      activePowerUp: { type: null, remaining: 0, duration: 0 },
      activePowerUps: [],
      hasShield: false,
      funnyQuip: null,
    };
    // Single transient 500 auto-recovers within retry backoff
    const rRecovered = await submitLeaderboardRunWithQueue('tg_cli_1', 'Runner', 'abebe', sampleStats, 'run_cli_abc123');
    const rDup = await submitLeaderboardRunWithQueue('tg_cli_1', 'Runner', 'abebe', sampleStats, 'run_cli_abc123');
    assert.equal(rRecovered.submitted, true);
    assert.equal(rRecovered.queued, false);
    assert.equal(rDup.duplicate, true);
    assert.equal(fetchCalls, 2);

    // Persistent 500 queues after 1 initial + 2 backoff retries
    fetchCalls = 0;
    remainingFailures = 3;
    const rQueued = await submitLeaderboardRunWithQueue('tg_cli_1', 'Runner', 'abebe', sampleStats, 'run_cli_def456');
    const rRetry = await submitLeaderboardRunWithQueue('tg_cli_1', 'Runner', 'abebe', sampleStats, 'run_cli_def456');
    assert.equal(rQueued.queued, true);
    assert.equal(rQueued.submitted, false);
    assert.equal(rRetry.submitted, true);
    assert.equal(fetchCalls, 4);
  } finally {
    globalThis.fetch = prevFetch;
    clearSubmittedRunIdsCache();
  }

  // All 8 locales omit any Telegram sign-in reminder in empty leaderboard copy and use live rankings subtitle
  assert.equal(TRANSLATIONS.en.leaderboardSub, 'Live rankings');
  const locales = Object.keys(TRANSLATIONS) as Array<keyof typeof TRANSLATIONS>;
  assert.equal(locales.length, 8);
  for (const locale of locales) {
    const copy = TRANSLATIONS[locale];
    assert.equal(/telegram|ቴሌግራም|تيليجرام/i.test(copy.noOnlineRuns), false, `Locale ${locale} still mentions Telegram`);
    assert.ok(copy.noOnlineRuns.trim().length > 10);
    assert.ok(copy.leaderboardSub.trim().length > 0, `Locale ${locale} missing leaderboardSub`);
    assert.equal(/every week/i.test(copy.leaderboardSub), false, `Locale ${locale} still references weekly-only copy`);
    assert.ok(copy.newHighScoreSynced.trim().length > 5);
    assert.ok(copy.syncQueued.trim().length > 5);
  }
});

test('mergeLeaderboardEntries deduplicates by highest score and sorts descending', () => {
  const merged = mergeLeaderboardEntries(
    [
      {
        userId: 'tg_1',
        runnerName: 'Abebe',
        score: 1200,
        distance: 500,
        multiplier: 2,
        sini: 50,
        powerups: 4,
        rekebots: 3,
        characterId: 'abebe',
      },
    ],
    [
      {
        userId: 'tg_1',
        runnerName: 'Abebe',
        score: 900,
        distance: 400,
        multiplier: 2,
        sini: 25,
        powerups: 4,
        rekebots: 2,
        characterId: 'abebe',
      },
      {
        userId: 'fs_2',
        runnerName: 'Selam',
        score: 1850,
        distance: 700,
        multiplier: 2,
        sini: 90,
        powerups: 5,
        rekebots: 6,
        characterId: 'selam',
      },
    ],
    25,
  );
  assert.equal(merged.length, 2);
  assert.equal(merged[0]?.userId, 'fs_2');
  assert.equal(merged[1]?.userId, 'tg_1');
  assert.equal(merged[1]?.score, 1200);
});

test('server user store and pending registration handle existing vs new Telegram users cleanly', () => {
  const tgId = '900112233';
  deleteServerUserByTelegramId(tgId);
  assert.equal(findServerUserByTelegramId(tgId), null);

  const tgUser = {
    uid: `tg_${tgId}`,
    telegramId: tgId,
    displayName: 'Dawit Tesfaye',
    username: 'dawit_tg',
    photoUrl: 'https://t.me/i/userpic/320/dawit.jpg',
  };

  // Cancelling deletes pending token and does not create user
  const cancelToken = createPendingRegistration(tgUser);
  deletePendingRegistration(cancelToken);
  assert.equal(consumePendingRegistration(cancelToken), null);
  assert.equal(findServerUserByTelegramId(tgId), null);

  // Confirming consumes pending token once and rejects empty display name
  const token = createPendingRegistration(tgUser);
  const consumed = consumePendingRegistration(token);
  assert.equal(consumed?.telegramId, tgId);
  assert.equal(consumePendingRegistration(token), null);

  assert.throws(() =>
    createServerUserAccount({
      telegramId: tgId,
      displayName: '   ',
      username: tgUser.username,
      phoneNumber: '+251911112233',
      photoUrl: tgUser.photoUrl,
    }),
  );

  const created = createServerUserAccount({
    telegramId: tgId,
    displayName: 'Buna Legend',
    username: tgUser.username,
    phoneNumber: '+251911112233',
    photoUrl: tgUser.photoUrl,
  });
  assert.equal(created.telegramId, tgId);
  assert.equal(created.displayName, 'Buna Legend');
  assert.ok(created.createdAt);

  const found = findServerUserByTelegramId(tgId);
  assert.equal(found?.displayName, 'Buna Legend');

  deleteServerUserByTelegramId(tgId);
  resetServerProfileAndScore(tgUser.uid, 'Buna Legend');
});

function signTelegramWebAppInitData(
  params: Record<string, string>,
  botToken: string,
): string {
  const entries = Object.entries(params).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  const dataCheckString = entries.map(([k, v]) => `${k}=${v}`).join('\n');
  const secretKey = crypto.createHmac('sha256', 'WebAppData').update(botToken, 'utf8').digest();
  const hash = crypto
    .createHmac('sha256', secretKey)
    .update(dataCheckString, 'utf8')
    .digest('hex');
  const sp = new URLSearchParams(params);
  sp.set('hash', hash);
  return sp.toString();
}

test('verifyTelegramWebAppInitData validates signed Mini App initData and rejects tampered or expired payloads', () => {
  const botToken = '123456789:AAFakeMiniAppBotToken';
  const nowSec = Math.floor(Date.now() / 1000);
  const validUserJson = JSON.stringify({
    id: 77889900,
    first_name: 'Hanna',
    last_name: 'Buna',
    username: 'hanna_tg',
    photo_url: 'https://t.me/i/userpic/320/hanna.jpg',
  });

  const validInitData = signTelegramWebAppInitData(
    {
      auth_date: String(nowSec - 30),
      query_id: 'AAHdF6IQAAAAAN0XohDhrOrc',
      user: validUserJson,
    },
    botToken,
  );

  const verified = verifyTelegramWebAppInitData(validInitData, botToken, nowSec);
  assert.equal(verified.uid, 'tg_77889900');
  assert.equal(verified.telegramId, '77889900');
  assert.equal(verified.displayName, 'Hanna Buna');
  assert.equal(verified.username, 'hanna_tg');
  // Telegram profile photos are strictly isolated and never synced into Buna Bolt
  assert.equal(verified.photoUrl, null);

  // Non-https photo_url is stripped
  const httpPhotoInitData = signTelegramWebAppInitData(
    {
      auth_date: String(nowSec),
      user: JSON.stringify({
        id: 77889901,
        first_name: 'Tadesse',
        photo_url: 'http://insecure.example.com/pic.jpg',
      }),
    },
    botToken,
  );
  assert.equal(verifyTelegramWebAppInitData(httpPhotoInitData, botToken, nowSec).photoUrl, null);

  // Tampered user JSON fails signature check
  const tamperedParams = new URLSearchParams(validInitData);
  tamperedParams.set('user', JSON.stringify({ id: 99999999, first_name: 'Spoofed' }));
  assert.throws(() =>
    verifyTelegramWebAppInitData(tamperedParams.toString(), botToken, nowSec),
  );

  // Wrong bot token fails signature check
  assert.throws(() =>
    verifyTelegramWebAppInitData(validInitData, '987654321:AAOtherToken', nowSec),
  );

  // Expired auth_date rejected
  const expiredInitData = signTelegramWebAppInitData(
    {
      auth_date: String(nowSec - 90000),
      user: validUserJson,
    },
    botToken,
  );
  assert.throws(() => verifyTelegramWebAppInitData(expiredInitData, botToken, nowSec));

  // Missing user parameter rejected
  const noUserInitData = signTelegramWebAppInitData(
    { auth_date: String(nowSec) },
    botToken,
  );
  assert.throws(() => verifyTelegramWebAppInitData(noUserInitData, botToken, nowSec));
});

test('getUtcWeekStartMs aligns strictly to Monday 00:00:00 UTC and getCountryFlagEmoji maps flags safely', () => {
  const mondayStart = Date.UTC(2026, 2, 16, 0, 0, 0, 0); // Mon Mar 16 2026 00:00 UTC
  const wednesdayMid = Date.UTC(2026, 2, 18, 14, 30, 0, 0); // Wed Mar 18 2026
  const sundayEnd = Date.UTC(2026, 2, 22, 23, 59, 59, 999); // Sun Mar 22 2026 23:59:59 UTC
  const nextMondayStart = Date.UTC(2026, 2, 23, 0, 0, 0, 0); // Mon Mar 23 2026 00:00 UTC

  assert.equal(getUtcWeekStartMs(mondayStart), mondayStart);
  assert.equal(getUtcWeekStartMs(wednesdayMid), mondayStart);
  assert.equal(getUtcWeekStartMs(sundayEnd), mondayStart);
  assert.equal(getUtcWeekStartMs(nextMondayStart), nextMondayStart);

  assert.equal(isTimestampInUtcWeek(sundayEnd, mondayStart), true);
  assert.equal(isTimestampInUtcWeek(sundayEnd, nextMondayStart), false);
  assert.equal(isTimestampInUtcWeek(nextMondayStart, nextMondayStart), true);

  assert.equal(getCountryFlagEmoji('Ethiopia'), '🇪🇹');
  assert.equal(getCountryFlagEmoji('us'), '🇺🇸');
  assert.equal(getCountryFlagEmoji('Unknown Land'), '🌍');
  assert.equal(getCountryFlagEmoji(null), '🌍');
});

test('permanent leaderboard retains Top 10 across UTC week rollovers, enriches photo/country, and caps at Top 10', () => {
  const prevSundayMs = Date.UTC(2026, 2, 22, 23, 55, 0, 0);
  const newMondayMs = Date.UTC(2026, 2, 23, 0, 5, 0, 0);
  const testTgIds = Array.from({ length: 12 }, (_, idx) => `998800${idx}`);

  try {
    for (const tgId of testTgIds) {
      deleteServerAccountCompletely(tgId, `tg_${tgId}`);
    }

    // Create user 0 with ceremony avatar & country (Telegram photo_url must be ignored)
    const user0Id = testTgIds[0];
    createServerUserAccount({
      telegramId: user0Id,
      displayName: 'Dawit Weekly',
      username: 'dawit_secret_handle',
      phoneNumber: '+251911998800',
      avatarId: PRESET_AVATARS[0].id,
      photoUrl: 'https://t.me/i/userpic/320/dawit_weekly.jpg',
      age: 26,
      gender: 'Male',
      country: 'Ethiopia',
    });
    const oldRun = submitServerLeaderboardRun(
      `tg_${user0Id}`,
      'Dawit Weekly',
      { distance: 5000, multiplier: 2, sini: 0, powerups: 0, rekebots: 0 },
      prevSundayMs,
    );
    assert.equal(oldRun.submitted, true);
    assert.equal(oldRun.entry.score, 10000);
    assert.equal(listServerLeaderboard(LEADERBOARD_TOP_LIMIT, prevSundayMs).some((e) => e.userId === `tg_${user0Id}`), true);

    // At Monday 00:05 UTC, the canonical high score MUST remain on the Top 10 board and never be overwritten by a lower run
    assert.equal(
      listServerLeaderboard(LEADERBOARD_TOP_LIMIT, newMondayMs).some((e) => e.userId === `tg_${user0Id}`),
      true,
    );
    const freshWeekRun = submitServerLeaderboardRun(
      `tg_${user0Id}`,
      'Dawit Weekly',
      { distance: 250, multiplier: 1, sini: 0, powerups: 0, rekebots: 0 },
      newMondayMs,
    );
    assert.equal(freshWeekRun.submitted, false);
    assert.equal(freshWeekRun.isNewBest, false);
    assert.equal(freshWeekRun.entry.score, 10000);
    assert.equal(freshWeekRun.entry.avatarId, PRESET_AVATARS[0].id);
    assert.equal(freshWeekRun.entry.photoUrl, PRESET_AVATARS[0].dataUrl);
    assert.equal(freshWeekRun.entry.country, 'Ethiopia');

    // Profile edit syncs updated ceremony avatar & country onto existing leaderboard entry
    updateServerUserAccount({
      telegramId: user0Id,
      displayName: 'Dawit Updated',
      avatarId: PRESET_AVATARS[1].id,
      photoUrl: PRESET_AVATARS[1].dataUrl,
      country: 'Kenya',
    });

    // Populate 11 more registered users in current week -> total 12 -> top 10 strictly returned
    for (let i = 1; i < testTgIds.length; i++) {
      createServerUserAccount({
        telegramId: testTgIds[i],
        displayName: `Runner ${i}`,
        username: `weekly_runner_${i}`,
        photoUrl: null,
        phoneNumber: `+2519119988${String(i).padStart(2, '0')}`,
      });
      submitServerLeaderboardRun(
        `tg_${testTgIds[i]}`,
        `Runner ${i}`,
        { distance: 300 + i * 50, multiplier: 1, sini: 0, powerups: 0, rekebots: 0 },
        newMondayMs + i * 1000,
      );
    }

    const top10 = listServerLeaderboard(LEADERBOARD_TOP_LIMIT, newMondayMs + 60_000);
    assert.equal(top10.length, 10);
    assert.equal(top10.some((e) => e.userId === `tg_${user0Id}` && e.score === 10000), true);
    for (let i = 1; i < top10.length; i++) {
      assert.ok(top10[i - 1].score >= top10[i].score);
    }

    // mergeLeaderboardEntries also keeps prior-week Top 10 entries and caps to 10
    const merged = mergeLeaderboardEntries(
      [oldRun.entry],
      top10,
      LEADERBOARD_TOP_LIMIT,
      newMondayMs + 60_000,
    );
    assert.equal(merged.length, 10);
    assert.equal(merged.some((e) => e.score === 10000), true);

    const updatedTop = listServerLeaderboard(LEADERBOARD_TOP_LIMIT, newMondayMs + 120_000);
    const user0Row = updatedTop.find((e) => e.userId === `tg_${user0Id}`);
    assert.equal(user0Row?.runnerName, 'Dawit Updated');
    assert.equal(user0Row?.avatarId, PRESET_AVATARS[1].id);
    assert.equal(user0Row?.photoUrl, PRESET_AVATARS[1].dataUrl);
    assert.equal(user0Row?.country, 'Kenya');
    assert.equal('username' in (user0Row ?? {}), false);
    assert.equal('age' in (user0Row ?? {}), false);
  } finally {
    for (const tgId of testTgIds) {
      deleteServerAccountCompletely(tgId, `tg_${tgId}`);
    }
  }
});

test('phone number accounts support E.164 lookup and duplicate prevention on direct signup', () => {
  const tgA = '91000111222';
  const tgB = '91000111333';
  const phoneA = '+251911223344';
  const phoneB = '+447911123456';
  let pendingToken: string | undefined;

  try {
    pendingToken = createPendingRegistration(
      {
        uid: `tg_${tgA}`,
        telegramId: tgA,
        displayName: 'Phone Tester',
        username: 'phone_tester',
        photoUrl: null,
      },
      { phoneNumber: phoneA },
    );
    assert.equal(getPendingRegistrationEntry(pendingToken)?.phoneNumber, phoneA);

    const consumed = consumePendingRegistration(pendingToken);
    pendingToken = undefined;
    assert.equal(consumed?.phoneNumber, phoneA);
    assert.equal(consumePendingRegistration(pendingToken ?? ''), null);

    // Save account A with phoneA and look it up
    const acctA = createServerUserAccount({
      telegramId: tgA,
      displayName: 'Abebe Phone',
      username: 'phone_tester',
      photoUrl: null,
      phoneNumber: phoneA,
      age: 26,
      gender: 'Male',
      country: 'Ethiopia',
    });
    assert.equal(acctA.phoneNumber, phoneA);
    assert.equal(findServerUserByPhoneNumber(phoneA)?.telegramId, tgA);
    assert.equal(findServerUserByPhoneNumber('+251 911 223 344')?.telegramId, tgA);
    assert.equal(findServerUserByPhoneNumber('+251999888777'), null);

    // Reject duplicate phone number on second account B
    assert.throws(
      () =>
        createServerUserAccount({
          telegramId: tgB,
          displayName: 'Other User',
          username: 'other_user',
          photoUrl: null,
          phoneNumber: phoneA,
        }),
      PhoneConflictError,
    );

    // Account B succeeds with distinct username and distinct phone B
    createServerUserAccount({
      telegramId: tgB,
      displayName: 'Selam UK',
      username: 'selam_uk',
      photoUrl: null,
      phoneNumber: phoneB,
    });

    // Updating account A profile preserves phoneA
    const updatedA = updateServerUserAccount({
      telegramId: tgA,
      displayName: 'Abebe Updated',
      photoUrl: null,
      age: 27,
      gender: 'Male',
      country: 'Ethiopia',
    });
    assert.equal(updatedA.phoneNumber, phoneA);

    // Updating account B to use A's phone throws CredentialImmutableError (locked after Sign-Up)
    assert.throws(
      () =>
        updateServerUserAccount({
          telegramId: tgB,
          displayName: 'Selam UK',
          photoUrl: null,
          phoneNumber: phoneA,
        }),
      CredentialImmutableError,
    );
  } finally {
    deletePendingRegistration(pendingToken);
    deleteServerAccountCompletely(tgA, `tg_${tgA}`);
    deleteServerAccountCompletely(tgB, `tg_${tgB}`);
  }
});

test('isTelegramBotNotStartedError classifies Telegram Bot API 400/403 blocked-bot responses', () => {
  assert.equal(isTelegramBotNotStartedError(403, 'Forbidden: bot was blocked by the user'), true);
  assert.equal(isTelegramBotNotStartedError(403), true);
  assert.equal(isTelegramBotNotStartedError(400, 'Bad Request: chat not found'), true);
  assert.equal(isTelegramBotNotStartedError(400, "Forbidden: bot can't initiate conversation with a user"), true);
  assert.equal(isTelegramBotNotStartedError(400, 'Bad Request: user is deactivated'), true);
  assert.equal(isTelegramBotNotStartedError(500, 'Internal Server Error'), false);
  assert.equal(isTelegramBotNotStartedError(429, 'Too Many Requests'), false);
});

test('phone_to_chat persistence records /start, cleans stale mappings on phone update, and purges on account delete', () => {
  const tgA = '92000111001';
  const tgB = '92000111002';
  const phone1 = '+251911000001';
  const phone2 = '+251911000002';

  try {
    // Reject invalid phone / IDs
    assert.equal(recordBotChatStart({ chatId: 'bad', telegramId: tgA }), null);
    assert.equal(linkPhoneToTelegramChat({ phoneNumber: 'not-e164', chatId: tgA, telegramId: tgA }), null);

    const started = recordBotChatStart({
      chatId: '500001',
      telegramId: tgA,
      startedAt: '2026-12-25T00:00:00.000Z',
    });
    assert.equal(started?.chatId, '500001');
    assert.equal(getBotChatStart(tgA)?.startedAt, '2026-12-25T00:00:00.000Z');

    // Link phone1 to tgA; inherits startedAt from /start
    const linked1 = linkPhoneToTelegramChat({
      phoneNumber: '+251 911 000 001',
      chatId: '500001',
      telegramId: tgA,
    });
    assert.equal(linked1?.phoneE164, phone1);
    assert.equal(linked1?.startedAt, '2026-12-25T00:00:00.000Z');
    assert.equal(getPhoneToChatMapping(phone1)?.telegramId, tgA);
    assert.notEqual(getPhoneToChatMapping(phone1)?.telegramId, tgB);

    // Updating tgA to phone2 removes stale phone1 mapping automatically
    const linked2 = linkPhoneToTelegramChat({
      phoneNumber: phone2,
      chatId: '500001',
      telegramId: tgA,
    });
    assert.equal(linked2?.phoneE164, phone2);
    assert.equal(getPhoneToChatMapping(phone1), null);
    assert.equal(getPhoneToChatMapping(phone2)?.chatId, '500001');

    // Account deletion cleans phone_to_chat and botChats
    createServerUserAccount({
      telegramId: tgA,
      displayName: 'Bot Link User',
      username: 'botlink',
      photoUrl: null,
      phoneNumber: phone2,
    });
    deleteServerAccountCompletely(tgA, `tg_${tgA}`);
    assert.equal(getPhoneToChatMapping(phone2), null);
    assert.equal(getBotChatStart(tgA), null);

    // Explicit deletePhoneToChatByTelegramId returns true when removed, false otherwise
    linkPhoneToTelegramChat({ phoneNumber: phone1, chatId: '500002', telegramId: tgB });
    assert.equal(deletePhoneToChatByTelegramId(tgB), true);
    assert.equal(deletePhoneToChatByTelegramId(tgB), false);
    assert.equal(getPhoneToChatMapping(phone1), null);
  } finally {
    deletePhoneToChatByTelegramId(tgA);
    deletePhoneToChatByTelegramId(tgB);
    deleteServerAccountCompletely(tgA, `tg_${tgA}`);
    deleteServerAccountCompletely(tgB, `tg_${tgB}`);
  }
});

test('phone_to_chat verifiedAt and pending registration helpers track phone updates cleanly', () => {
  const tgId = '92000111999';
  const phone1 = '+251911777888';
  const phone2 = '+251911777999';
  const verifiedAt = '2026-12-25T07:00:00.000Z';
  let token: string | undefined;

  try {
    assert.equal(getPhoneToChatMappingByTelegramId(tgId), null);
    const linked = linkPhoneToTelegramChat({
      phoneNumber: phone1,
      chatId: '600001',
      telegramId: tgId,
      verifiedAt,
    });
    assert.equal(linked?.verifiedAt, verifiedAt);
    const byTg = getPhoneToChatMappingByTelegramId(tgId);
    assert.equal(byTg?.phoneE164, phone1);
    assert.equal(byTg?.chatId, '600001');
    assert.equal(byTg?.verifiedAt, verifiedAt);

    deletePhoneToChatByTelegramId(tgId);
    assert.equal(getPhoneToChatMappingByTelegramId(tgId), null);

    // Pending registration lookup by telegramId, phone update, and purpose tracking (signin/signup)
    assert.equal(findPendingRegistrationByTelegramId(tgId), null);
    token = createPendingRegistration(
      {
        uid: `tg_${tgId}`,
        telegramId: tgId,
        displayName: 'Contact Verify User',
        username: 'contact_verify',
        photoUrl: null,
      },
      { phoneNumber: phone1, purpose: 'signin' },
    );

    const foundBefore = findPendingRegistrationByTelegramId(tgId);
    assert.equal(foundBefore?.token, token);
    assert.equal(foundBefore?.entry.phoneNumber, phone1);
    assert.equal(foundBefore?.entry.purpose, 'signin');

    assert.equal(updatePendingRegistrationPhone(token, phone2), true);
    assert.equal(findPendingRegistrationByTelegramId(tgId)?.entry.phoneNumber, phone2);
    assert.equal(updatePendingRegistrationPhone('missing-token', phone1), false);

    assert.equal(updatePendingRegistrationTarget(token, { phoneNumber: phone1, purpose: 'signup' }), true);
    assert.equal(findPendingRegistrationByTelegramId(tgId)?.entry.phoneNumber, phone1);
    assert.equal(findPendingRegistrationByTelegramId(tgId)?.entry.purpose, 'signup');
    assert.equal(updatePendingRegistrationTarget('missing-token', { purpose: 'signin' }), false);
  } finally {
    deletePendingRegistration(token);
    deletePhoneToChatByTelegramId(tgId);
  }
});

test('verifyTelegramMiniAppRequest enforces fail-closed 403 TELEGRAM_BOT_REQUIRED and configurable auth_date window', () => {
  const botToken = '123456789:TestMiniAppGateTokenXYZ';
  const nowSec = 1_750_000_000;

  const buildSignedInitData = (authDateSec: number, userObj: Record<string, unknown>) => {
    const params = new URLSearchParams();
    params.set('auth_date', String(authDateSec));
    params.set('query_id', 'AAHdF6IQAAAAAN0XohDhrOrc');
    params.set('user', JSON.stringify(userObj));
    const entries = Array.from(params.entries()).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    const dataCheckString = entries.map(([k, v]) => `${k}=${v}`).join('\n');
    const secretKey = crypto.createHmac('sha256', 'WebAppData').update(botToken, 'utf8').digest();
    const hash = crypto
      .createHmac('sha256', secretKey)
      .update(dataCheckString, 'utf8')
      .digest('hex');
    params.set('hash', hash);
    return params.toString();
  };

  const validInitData = buildSignedInitData(nowSec - 120, {
    id: 55667788,
    first_name: 'Meron',
    username: 'meron_buna',
  });

  // 1. Missing bot token fails closed with 403 TELEGRAM_BOT_REQUIRED
  const noTokenRes = verifyTelegramMiniAppRequest({
    rawInitData: validInitData,
    botToken: null,
    nowSec,
  });
  assert.equal(noTokenRes.ok, false);
  if (!noTokenRes.ok) {
    assert.equal(noTokenRes.status, 403);
    assert.equal(noTokenRes.error, 'TELEGRAM_BOT_REQUIRED');
  }

  // 2. Empty or missing initData fails closed with 403 TELEGRAM_BOT_REQUIRED
  const missingInitRes = verifyTelegramMiniAppRequest({
    rawInitData: '',
    botToken,
    nowSec,
  });
  assert.equal(missingInitRes.ok, false);
  if (!missingInitRes.ok) {
    assert.equal(missingInitRes.status, 403);
    assert.equal(missingInitRes.error, 'TELEGRAM_BOT_REQUIRED');
  }

  // 3. Tampered initData fails closed with 403 TELEGRAM_BOT_REQUIRED
  const tamperedRes = verifyTelegramMiniAppRequest({
    rawInitData: `${validInitData}&extra=tampered`,
    botToken,
    nowSec,
  });
  assert.equal(tamperedRes.ok, false);
  if (!tamperedRes.ok) {
    assert.equal(tamperedRes.status, 403);
    assert.equal(tamperedRes.error, 'TELEGRAM_BOT_REQUIRED');
  }

  // 4. Expired auth_date fails closed with 403 TELEGRAM_BOT_REQUIRED
  const expiredInitData = buildSignedInitData(nowSec - 3600, {
    id: 55667788,
    first_name: 'Meron',
  });
  const expiredRes = verifyTelegramMiniAppRequest({
    rawInitData: expiredInitData,
    botToken,
    nowSec,
    maxAgeSeconds: 600,
  });
  assert.equal(expiredRes.ok, false);
  if (!expiredRes.ok) {
    assert.equal(expiredRes.status, 403);
    assert.equal(expiredRes.error, 'TELEGRAM_BOT_REQUIRED');
  }

  // 5. Valid signed initData passes and returns sanitized Telegram user
  const okRes = verifyTelegramMiniAppRequest({
    rawInitData: validInitData,
    botToken,
    nowSec,
  });
  assert.equal(okRes.ok, true);
  if (okRes.ok) {
    assert.equal(okRes.telegramUser.uid, 'tg_55667788');
    assert.equal(okRes.telegramUser.username, 'meron_buna');
  }

  // 6. Configurable TELEGRAM_INITDATA_MAX_AGE_SECONDS parser
  assert.equal(resolveInitDataMaxAgeSeconds({} as NodeJS.ProcessEnv), 86400);
  assert.equal(
    resolveInitDataMaxAgeSeconds({
      TELEGRAM_INITDATA_MAX_AGE_SECONDS: '3600',
    } as unknown as NodeJS.ProcessEnv),
    3600,
  );
  assert.equal(
    resolveInitDataMaxAgeSeconds({
      TELEGRAM_INITDATA_MAX_AGE_SECONDS: '10',
    } as unknown as NodeJS.ProcessEnv),
    86400,
  );
});

test('resolveLiveMiniAppUrl selects non-local HTTPS APP_URL or forwarded host cleanly', () => {
  const prevAppUrl = process.env['APP_URL'];
  try {
    process.env['APP_URL'] = 'https://buna-bolt.run.app/path';
    assert.equal(resolveLiveMiniAppUrl('evil.example.com', 'https'), 'https://buna-bolt.run.app');

    // Placeholder/localhost APP_URL falls back to forwarded HTTPS host
    process.env['APP_URL'] = 'MY_APP_URL';
    assert.equal(
      resolveLiveMiniAppUrl('buna-live.run.app, proxy.internal', 'https'),
      'https://buna-live.run.app',
    );
    assert.equal(resolveLiveMiniAppUrl('localhost:3000', 'http'), null);
    assert.equal(resolveLiveMiniAppUrl('buna-live.run.app', 'http'), null);
  } finally {
    if (prevAppUrl === undefined) delete process.env['APP_URL'];
    else process.env['APP_URL'] = prevAppUrl;
  }
});

test('always-synced leaderboard reconciles bestScore on save/reopen, blocks stale downgrades, updates live name, and respects reset', () => {
  const tgId = '99000112233';
  const uid = `tg_${tgId}`;
  const baseMs = Date.UTC(2026, 4, 13, 12, 0, 0); // Wednesday inside one UTC week
  const nextWeekMs = baseMs + 7 * 24 * 60 * 60 * 1000;

  try {
    deleteServerAccountCompletely(tgId, uid);
    createServerUserAccount({
      telegramId: tgId,
      displayName: 'Original Name',
      username: 'orig_sync_user',
      phoneNumber: '+251911001199',
      photoUrl: 'https://t.me/i/userpic/320/orig.jpg',
      age: 25,
      gender: 'Female',
      country: 'Ethiopia',
    });

    // 1. Completing a validated run commits eligibility and enters leaderboard; cross-device saveServerProfile reconciles higher PB
    const firstRun = submitServerLeaderboardRun(
      uid,
      'Original Name',
      { runId: 'orig_sync_run_1', distance: 500, multiplier: 1, sini: 0, powerups: 0, rekebots: 0 },
      baseMs - 1000,
    );
    assert.equal(firstRun.submitted, true);

    const savedHigh = saveServerProfile(
      uid,
      'Original Name',
      {
        uid,
        displayName: 'Original Name',
        bestScore: 2450,
        bestDistance: 610,
        runsCompleted: 2,
      },
      baseMs,
    );
    assert.equal(savedHigh.bestScore, 2450);
    const board1 = listServerLeaderboard(LEADERBOARD_TOP_LIMIT, baseMs);
    const row1 = board1.find((e) => e.userId === uid);
    assert.equal(row1?.score, 2450);
    assert.equal(row1?.runnerName, 'Original Name');

    // 2. Stale lower PUT /api/profile MUST NOT downgrade profile.bestScore or leaderboard
    const savedStale = saveServerProfile(
      uid,
      'Original Name',
      {
        uid,
        displayName: 'Original Name',
        bestScore: 400,
        bestDistance: 120,
        runsCompleted: 3,
      },
      baseMs + 5000,
    );
    assert.equal(savedStale.bestScore, 2450);
    assert.equal(savedStale.bestDistance, 610);
    assert.equal(listServerLeaderboard(LEADERBOARD_TOP_LIMIT, baseMs + 5000).find((e) => e.userId === uid)?.score, 2450);

    // 3. Updating displayName/country reflects live on leaderboard without needing a new run
    updateServerUserAccount({
      telegramId: tgId,
      displayName: 'Renamed Legend',
      photoUrl: 'https://t.me/i/userpic/320/orig.jpg',
      country: 'Kenya',
    });
    const rowRenamed = listServerLeaderboard(LEADERBOARD_TOP_LIMIT, baseMs + 10_000).find((e) => e.userId === uid);
    assert.equal(rowRenamed?.runnerName, 'Renamed Legend');
    assert.equal(rowRenamed?.country, 'Kenya');
    assert.equal(rowRenamed?.score, 2450);
    assert.equal('username' in (rowRenamed ?? {}), false);
    assert.equal('phoneNumber' in (rowRenamed ?? {}), false);

    // 4. Reopening in a later week keeps the player's highest score already in sync
    const syncRes = syncServerProfileBestToLeaderboard(uid, 'Renamed Legend', nextWeekMs);
    assert.equal(syncRes.synced, false);
    assert.equal(syncRes.entry?.score, 2450);
    const rowReopened = listServerLeaderboard(LEADERBOARD_TOP_LIMIT, nextWeekMs).find((e) => e.userId === uid);
    assert.equal(rowReopened?.score, 2450);
    assert.equal(rowReopened?.runnerName, 'Renamed Legend');

    // 5. Resetting progress clears leaderboard and sync-best MUST NOT resurrect a reset player
    const resetProfile = resetServerProfileAndScore(uid, 'Renamed Legend', nextWeekMs + 1000);
    assert.equal(resetProfile.bestScore, 0);
    assert.equal(listServerLeaderboard(LEADERBOARD_TOP_LIMIT, nextWeekMs + 1000).some((e) => e.userId === uid), false);
    const afterResetSync = syncServerProfileBestToLeaderboard(uid, 'Renamed Legend', nextWeekMs + 2000);
    assert.equal(afterResetSync.synced, false);
    assert.equal(listServerLeaderboard(LEADERBOARD_TOP_LIMIT, nextWeekMs + 2000).some((e) => e.userId === uid), false);

    // 6. Completing a post-reset run re-enables getOrInitServerProfile & leaderboard reconciliation
    submitServerLeaderboardRun(
      uid,
      'Renamed Legend',
      { runId: 'orig_sync_post_reset', distance: 900, multiplier: 1, sini: 0, powerups: 0, rekebots: 0 },
      nextWeekMs + 2500,
    );
    saveServerProfile(uid, 'Renamed Legend', { uid, bestScore: 3100, bestDistance: 800, updatedAtMs: nextWeekMs + 3000 }, nextWeekMs + 3000);
    const loaded = getOrInitServerProfile(uid, 'Renamed Legend', nextWeekMs + 10 * 24 * 60 * 60 * 1000);
    assert.equal(loaded.bestScore, 3100);
    assert.equal(
      listServerLeaderboard(LEADERBOARD_TOP_LIMIT, nextWeekMs + 10 * 24 * 60 * 60 * 1000).find((e) => e.userId === uid)?.score,
      3100,
    );
  } finally {
    deleteServerAccountCompletely(tgId, uid);
  }
});

test('leaderboard preserves avatar when omitted, prefers live user avatar/country, and maps ISO codes cleanly', () => {
  const tgId = '99000445566';
  const uid = `tg_${tgId}`;
  const nowMs = Date.UTC(2026, 4, 14, 10, 0, 0);

  assert.equal(validateOnboardingCountry('ethiopia'), 'Ethiopia');
  assert.equal(validateOnboardingCountry('ET'), 'Ethiopia');
  assert.equal(validateOnboardingCountry('us'), 'United States');
  assert.equal(getCountryIsoCode('Ethiopia'), 'ET');
  assert.equal(getCountryIsoCode('et'), 'ET');
  assert.equal(getCountryIsoCode('Other'), null);
  assert.equal(getCountryIsoCode(null), null);

  try {
    deleteServerAccountCompletely(tgId, uid);
    createServerUserAccount({
      telegramId: tgId,
      displayName: 'Flag Hero',
      username: 'flag_hero',
      phoneNumber: '+251911220099',
      avatarId: PRESET_AVATARS[2].id,
      photoUrl: 'https://t.me/i/userpic/320/flag_hero_v1.jpg',
      age: 23,
      gender: 'Male',
      country: 'et',
    });

    submitServerLeaderboardRun(
      uid,
      'Flag Hero',
      { distance: 500, multiplier: 1, sini: 10, powerups: 0, rekebots: 0 },
      nowMs,
    );

    const row1 = listServerLeaderboard(LEADERBOARD_TOP_LIMIT, nowMs).find((e) => e.userId === uid);
    assert.equal(row1?.avatarId, PRESET_AVATARS[2].id);
    assert.equal(row1?.photoUrl, PRESET_AVATARS[2].dataUrl);
    assert.equal(row1?.country, 'Ethiopia');

    // Omitting avatarId/photoUrl during account update preserves the existing ceremony avatar
    updateServerUserAccount({
      telegramId: tgId,
      displayName: 'Flag Hero',
      country: 'Japan',
    });
    const row2 = listServerLeaderboard(LEADERBOARD_TOP_LIMIT, nowMs + 1000).find((e) => e.userId === uid);
    assert.equal(row2?.avatarId, PRESET_AVATARS[2].id);
    assert.equal(row2?.photoUrl, PRESET_AVATARS[2].dataUrl);
    assert.equal(row2?.country, 'Japan');

    // Explicitly passing photoUrl: null clears it on both user record and leaderboard
    updateServerUserAccount({
      telegramId: tgId,
      displayName: 'Flag Hero',
      photoUrl: null,
      country: 'Ethiopia',
    });
    const row3 = listServerLeaderboard(LEADERBOARD_TOP_LIMIT, nowMs + 2000).find((e) => e.userId === uid);
    assert.equal(row3?.avatarId, null);
    assert.equal(row3?.photoUrl, null);
    assert.equal(row3?.country, 'Ethiopia');
  } finally {
    deleteServerAccountCompletely(tgId, uid);
  }
});

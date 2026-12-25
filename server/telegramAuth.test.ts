import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  clearSignupCodeCooldownForTelegramId,
  consumeOAuthState,
  consumePendingRegistration,
  createOAuthState,
  createPendingRegistration,
  deletePendingRegistration,
  deleteSessionUser,
  findPendingRegistrationByTelegramId,
  getActivePendingSignupCodeMeta,
  getPendingRegistrationEntry,
  getSessionUser,
  getSignupCodeCooldownStatus,
  isAllowedRequestOrigin,
  issuePendingSignupCode,
  markPendingRegistrationCodeVerified,
  saveSessionUser,
  updatePendingRegistrationPhone,
  updatePendingRegistrationTarget,
  verifyPendingSignupCode,
} from './oauthHelpers.ts';
import {
  decodeAndValidateTelegramIdToken,
  decodeTgAuthResultBase64,
  getPublicTelegramClientId,
  isTelegramBotNotStartedError,
  normalizeTelegramContactPhone,
  resolveTelegramConfig,
  sendTelegramBotVerificationCode,
  verifyTelegramBotAuthPayload,
  verifyTelegramIdToken,
  verifyTelegramWebAppInitData,
  type TelegramJwk,
} from './telegramAuth.ts';
import {
  createServerUserAccount,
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
  recordBotChatStart,
  resetServerProfileAndScore,
  submitServerLeaderboardRun,
  updateServerUserAccount,
} from './store.ts';
import {
  BOT_NOT_STARTED_MESSAGE,
  BOT_SHARE_PHONE_DM_TEXT,
  CONTACT_PROMPT_MESSAGE,
  getCountryFlagEmoji,
  getUtcWeekStartMs,
  isTimestampInUtcWeek,
  LEADERBOARD_TOP_LIMIT,
  PHONE_SHARED_MISMATCH_MESSAGE,
} from '../src/services/profileHelpers.ts';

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
  const uid = 'tg_unit_test_runner';
  resetServerProfileAndScore(uid, 'Unit Runner');
  const initial = getOrInitServerProfile(uid, 'Unit Runner');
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
      photoUrl: tgUser.photoUrl,
    }),
  );

  const created = createServerUserAccount({
    telegramId: tgId,
    displayName: 'Buna Legend',
    username: tgUser.username,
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
  assert.equal(verified.photoUrl, 'https://t.me/i/userpic/320/hanna.jpg');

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

test('weekly leaderboard filters expired weeks at Monday 00:00 UTC, enriches photo/country, and caps at Top 10', () => {
  const prevSundayMs = Date.UTC(2026, 2, 22, 23, 55, 0, 0);
  const newMondayMs = Date.UTC(2026, 2, 23, 0, 5, 0, 0);
  const testTgIds = Array.from({ length: 12 }, (_, idx) => `998800${idx}`);

  try {
    for (const tgId of testTgIds) {
      deleteServerAccountCompletely(tgId, `tg_${tgId}`);
    }

    // Create user 0 with custom photo & country and submit a massive previous-week run
    const user0Id = testTgIds[0];
    createServerUserAccount({
      telegramId: user0Id,
      displayName: 'Dawit Weekly',
      username: 'dawit_secret_handle',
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

    // At Monday 00:05 UTC, old-week run expires automatically and a lower new-week score is accepted
    assert.equal(
      listServerLeaderboard(LEADERBOARD_TOP_LIMIT, newMondayMs).some((e) => e.userId === `tg_${user0Id}`),
      false,
    );
    const freshWeekRun = submitServerLeaderboardRun(
      `tg_${user0Id}`,
      'Dawit Weekly',
      { distance: 250, multiplier: 1, sini: 0, powerups: 0, rekebots: 0 },
      newMondayMs,
    );
    assert.equal(freshWeekRun.submitted, true);
    assert.equal(freshWeekRun.isNewBest, true);
    assert.equal(freshWeekRun.entry.score, 250);
    assert.equal(freshWeekRun.entry.photoUrl, 'https://t.me/i/userpic/320/dawit_weekly.jpg');
    assert.equal(freshWeekRun.entry.country, 'Ethiopia');

    // Profile edit syncs updated photo & country onto existing leaderboard entry
    updateServerUserAccount({
      telegramId: user0Id,
      displayName: 'Dawit Updated',
      photoUrl: 'https://t.me/i/userpic/320/dawit_v2.jpg',
      country: 'Kenya',
    });

    // Populate 11 more users in current week -> total 12 in week -> top 10 strictly returned
    for (let i = 1; i < testTgIds.length; i++) {
      submitServerLeaderboardRun(
        `tg_${testTgIds[i]}`,
        `Runner ${i}`,
        { distance: 300 + i * 50, multiplier: 1, sini: 0, powerups: 0, rekebots: 0 },
        newMondayMs + i * 1000,
      );
    }

    const top10 = listServerLeaderboard(LEADERBOARD_TOP_LIMIT, newMondayMs + 60_000);
    assert.equal(top10.length, 10);
    for (let i = 1; i < top10.length; i++) {
      assert.ok(top10[i - 1].score >= top10[i].score);
    }

    // mergeLeaderboardEntries also drops previous-week entries and caps to 10
    const merged = mergeLeaderboardEntries(
      [oldRun.entry],
      top10,
      LEADERBOARD_TOP_LIMIT,
      newMondayMs + 60_000,
    );
    assert.equal(merged.length, 10);
    assert.equal(merged.some((e) => e.score === 10000), false);

    // Ensure user 0 still retains updated photoUrl & country if submitted above threshold
    submitServerLeaderboardRun(
      `tg_${user0Id}`,
      'Dawit Updated',
      { distance: 1200, multiplier: 1, sini: 0, powerups: 0, rekebots: 0 },
      newMondayMs + 120_000,
    );
    const updatedTop = listServerLeaderboard(LEADERBOARD_TOP_LIMIT, newMondayMs + 120_000);
    const user0Row = updatedTop.find((e) => e.userId === `tg_${user0Id}`);
    assert.equal(user0Row?.runnerName, 'Dawit Updated');
    assert.equal(user0Row?.photoUrl, 'https://t.me/i/userpic/320/dawit_v2.jpg');
    assert.equal(user0Row?.country, 'Kenya');
    assert.equal('username' in (user0Row ?? {}), false);
    assert.equal('age' in (user0Row ?? {}), false);
  } finally {
    for (const tgId of testTgIds) {
      deleteServerAccountCompletely(tgId, `tg_${tgId}`);
    }
  }
});

test('signup verification code expires after 60s, invalidates old codes on resend, and locks cooldown by telegramId', () => {
  const tgId = '90011223344';
  const baseNow = 1_750_000_000_000;
  let token1: string | undefined;
  let token2: string | undefined;

  try {
    token1 = createPendingRegistration({
      uid: `tg_${tgId}`,
      telegramId: tgId,
      displayName: 'Test Runner',
      username: 'test_runner',
      photoUrl: null,
    });

    const issued1 = issuePendingSignupCode(token1, tgId, '112233', baseNow);
    assert.equal(issued1.sentAtMs, baseNow);
    assert.equal(issued1.expiresAtMs, baseNow + 60_000);

    // Active cooldown immediately after send
    const cooldownStart = getSignupCodeCooldownStatus(tgId, baseNow + 100);
    assert.equal(cooldownStart.active, true);
    assert.equal(cooldownStart.remainingSeconds, 60);

    // Mismatch on wrong digits
    assert.deepEqual(verifyPendingSignupCode(token1, '999999', baseNow + 1000), {
      ok: false,
      reason: 'mismatch',
    });

    // Valid right before 60s boundary (59_999ms elapsed)
    assert.deepEqual(verifyPendingSignupCode(token1, '112233', baseNow + 59_999), {
      ok: true,
    });

    // Expired at 60s boundary (60_000ms elapsed)
    assert.deepEqual(verifyPendingSignupCode(token1, '112233', baseNow + 60_000), {
      ok: false,
      reason: 'expired',
    });
    assert.equal(getSignupCodeCooldownStatus(tgId, baseNow + 60_000).active, false);

    // Resend invalidates previous code and issues new 60s timer
    const issued2 = issuePendingSignupCode(token1, tgId, '445566', baseNow + 60_000);
    assert.equal(issued2.expiresAtMs, baseNow + 120_000);
    assert.deepEqual(verifyPendingSignupCode(token1, '112233', baseNow + 61_000), {
      ok: false,
      reason: 'mismatch',
    });

    // Deleting pending registration does NOT bypass the 60s telegramId cooldown
    deletePendingRegistration(token1);
    token1 = undefined;
    const afterCancel = getSignupCodeCooldownStatus(tgId, baseNow + 70_000);
    assert.equal(afterCancel.active, true);
    assert.equal(afterCancel.remainingSeconds, 50);

    // New registration token after cooldown expires succeeds and consumePendingRegistration clears cooldown
    token2 = createPendingRegistration({
      uid: `tg_${tgId}`,
      telegramId: tgId,
      displayName: 'Test Runner',
      username: 'test_runner',
      photoUrl: null,
    });
    issuePendingSignupCode(token2, tgId, '778899', baseNow + 125_000);
    assert.deepEqual(verifyPendingSignupCode(token2, '778899', baseNow + 130_000), { ok: true });
    const consumed = consumePendingRegistration(token2);
    token2 = undefined;
    assert.equal(consumed?.telegramId, tgId);
    assert.equal(getSignupCodeCooldownStatus(tgId, baseNow + 131_000).active, false);
  } finally {
    deletePendingRegistration(token1);
    deletePendingRegistration(token2);
    clearSignupCodeCooldownForTelegramId(tgId);
  }
});

test('phone number accounts support E.164 lookup, duplicate prevention, and Verify-First code flag', () => {
  const tgA = '91000111222';
  const tgB = '91000111333';
  const phoneA = '+251911223344';
  const phoneB = '+447911123456';
  let pendingToken: string | undefined;

  try {
    // Verify-First pending registration records phoneNumber and flips codeVerified only after code check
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
    assert.equal(getPendingRegistrationEntry(pendingToken)?.codeVerified, false);
    assert.equal(getPendingRegistrationEntry(pendingToken)?.phoneNumber, phoneA);

    issuePendingSignupCode(pendingToken, tgA, '654321', 1_750_000_000_000);
    assert.deepEqual(verifyPendingSignupCode(pendingToken, '654321', 1_750_000_010_000), { ok: true });
    assert.equal(markPendingRegistrationCodeVerified(pendingToken), true);
    assert.equal(getPendingRegistrationEntry(pendingToken)?.codeVerified, true);
    // Code is deleted once verified so it cannot be replayed
    assert.deepEqual(verifyPendingSignupCode(pendingToken, '654321', 1_750_000_011_000), {
      ok: false,
      reason: 'missing',
    });

    const consumed = consumePendingRegistration(pendingToken);
    pendingToken = undefined;
    assert.equal(consumed?.phoneNumber, phoneA);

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
    assert.throws(() =>
      createServerUserAccount({
        telegramId: tgB,
        displayName: 'Other User',
        username: null,
        photoUrl: null,
        phoneNumber: phoneA,
      }),
    );

    // Account B succeeds with distinct phone B
    createServerUserAccount({
      telegramId: tgB,
      displayName: 'Selam UK',
      username: null,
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

    // Updating account B to use A's phone throws duplicate error
    assert.throws(() =>
      updateServerUserAccount({
        telegramId: tgB,
        displayName: 'Selam UK',
        photoUrl: null,
        phoneNumber: phoneA,
      }),
    );
  } finally {
    deletePendingRegistration(pendingToken);
    clearSignupCodeCooldownForTelegramId(tgA);
    deleteServerAccountCompletely(tgA, `tg_${tgA}`);
    deleteServerAccountCompletely(tgB, `tg_${tgB}`);
  }
});

test('normalizeTelegramContactPhone and isTelegramBotNotStartedError strictly validate Telegram contact and DM errors', () => {
  assert.equal(normalizeTelegramContactPhone('+251911223344'), '+251911223344');
  assert.equal(normalizeTelegramContactPhone('251911223344'), '+251911223344');
  assert.equal(normalizeTelegramContactPhone(' +44 7911-123-456 '), '+447911123456');
  assert.equal(normalizeTelegramContactPhone(''), null);
  assert.equal(normalizeTelegramContactPhone('invalid-phone'), null);
  assert.equal(normalizeTelegramContactPhone(null), null);

  assert.equal(isTelegramBotNotStartedError(403, 'Forbidden: bot was blocked by the user'), true);
  assert.equal(isTelegramBotNotStartedError(403), true);
  assert.equal(isTelegramBotNotStartedError(400, 'Bad Request: chat not found'), true);
  assert.equal(isTelegramBotNotStartedError(400, "Forbidden: bot can't initiate conversation with a user"), true);
  assert.equal(isTelegramBotNotStartedError(400, 'Bad Request: user is deactivated'), true);
  assert.equal(isTelegramBotNotStartedError(500, 'Internal Server Error'), false);
  assert.equal(isTelegramBotNotStartedError(429, 'Too Many Requests'), false);
});

test('sendTelegramBotVerificationCode distinguishes missing token, 403 BOT_NOT_STARTED, generic errors, and delivery success', async () => {
  const noToken = await sendTelegramBotVerificationCode({
    chatId: '123456',
    code: '654321',
    botToken: '',
  });
  assert.equal(noToken.delivered, false);
  assert.equal(noToken.errorCode, 'BOT_NOT_CONFIGURED');

  const forbiddenFetch: typeof fetch = async () =>
    new Response(
      JSON.stringify({ ok: false, description: "Forbidden: bot can't initiate conversation with a user" }),
      { status: 403, headers: { 'Content-Type': 'application/json' } },
    );
  const blocked = await sendTelegramBotVerificationCode({
    chatId: '123456',
    code: '654321',
    botToken: '999:FakeToken',
    fetchImpl: forbiddenFetch,
  });
  assert.equal(blocked.delivered, false);
  assert.equal(blocked.fallback, false);
  assert.equal(blocked.botNotStarted, true);
  assert.equal(blocked.httpStatus, 403);
  assert.equal(blocked.errorCode, 'BOT_NOT_STARTED');

  const genericErrFetch: typeof fetch = async () =>
    new Response(
      JSON.stringify({ ok: false, description: 'Internal Server Error' }),
      { status: 500, headers: { 'Content-Type': 'application/json' } },
    );
  const apiErr = await sendTelegramBotVerificationCode({
    chatId: '123456',
    code: '654321',
    botToken: '999:FakeToken',
    fetchImpl: genericErrFetch,
  });
  assert.equal(apiErr.delivered, false);
  assert.equal(apiErr.fallback, false);
  assert.equal(apiErr.botNotStarted, false);
  assert.equal(apiErr.errorCode, 'BOT_API_ERROR');

  let capturedBody: Record<string, unknown> | null = null;
  const okFetch: typeof fetch = async (_url, init) => {
    capturedBody = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };
  const ok = await sendTelegramBotVerificationCode({
    chatId: '777888',
    code: '123456',
    botToken: '999:FakeToken',
    fetchImpl: okFetch,
  });
  assert.equal(ok.delivered, true);
  assert.equal(ok.fallback, false);
  assert.equal(capturedBody?.['chat_id'], '777888');
  assert.ok(String(capturedBody?.['text'] ?? '').includes('123456'));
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

test('phone_to_chat verifiedAt and pending registration contact helpers support bot-first verification and code reuse', () => {
  const tgId = '92000111999';
  const phone1 = '+251911777888';
  const phone2 = '+251911777999';
  const verifiedAt = '2026-12-25T07:00:00.000Z';
  const baseNow = 1_750_100_000_000;
  let token: string | undefined;

  try {
    // Exact UI & bot DM copy constants match requirements
    assert.equal(
      CONTACT_PROMPT_MESSAGE,
      'Tap Open Bot and press Share Phone Number in @bunaboltgame to verify your account.',
    );
    assert.equal(
      BOT_SHARE_PHONE_DM_TEXT,
      'Tap below to share your phone number with Buna Bolt so we can verify your account.',
    );
    assert.equal(
      PHONE_SHARED_MISMATCH_MESSAGE,
      'This number does not match the phone number you shared with @bunaboltgame.',
    );
    assert.equal(
      BOT_NOT_STARTED_MESSAGE,
      'Please start @bunaboltgame on Telegram first before we can send a verification code.',
    );

    // verifiedAt persists and getPhoneToChatMappingByTelegramId looks up by telegramId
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

    // Active signup code metadata: inactive before issue, active within 60s, inactive at/after expiry
    assert.deepEqual(getActivePendingSignupCodeMeta(token, baseNow), {
      active: false,
      sentAtMs: null,
      expiresAtMs: null,
    });
    const issued = issuePendingSignupCode(token, tgId, '334455', baseNow);
    const activeMeta = getActivePendingSignupCodeMeta(token, baseNow + 15_000);
    assert.equal(activeMeta.active, true);
    if (activeMeta.active) {
      assert.equal(activeMeta.sentAtMs, issued.sentAtMs);
      assert.equal(activeMeta.expiresAtMs, issued.expiresAtMs);
    }
    assert.deepEqual(getActivePendingSignupCodeMeta(token, issued.expiresAtMs), {
      active: false,
      sentAtMs: null,
      expiresAtMs: null,
    });
    assert.deepEqual(getActivePendingSignupCodeMeta('missing-token', baseNow), {
      active: false,
      sentAtMs: null,
      expiresAtMs: null,
    });
  } finally {
    deletePendingRegistration(token);
    clearSignupCodeCooldownForTelegramId(tgId);
    deletePhoneToChatByTelegramId(tgId);
  }
});

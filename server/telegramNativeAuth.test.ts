import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import {
  buildTelegramInitialDisplayName,
  DEFAULT_COUNTRY_NAME,
  DEFAULT_PROFILE_ICON_URL,
  formatSignupBotVerificationMessage,
  generateDeleteAccountCaptchaCode,
  getNameChangeCooldownStatus,
  isValidSignupVerificationCodeFormat,
  NAME_CHANGE_COOLDOWN_MS,
  PRESET_AVATARS,
  sanitizeAvatarOrPresetUrl,
  sanitizeAvatarPhotoUrl,
  TELEGRAM_AUTH_ERRORS,
  TELEGRAM_BOT_URL,
  validateDeleteAccountCaptchaInput,
  validateOnboardingAge,
  validateOnboardingCountry,
  validateOnboardingGender,
} from '../src/services/profileHelpers.ts';
import {
  clearLocalSession,
  createLocalUserRecord,
  getLocalSession,
  getLocalUserByTelegramId,
  hasActiveOnboardingSession,
  permanentlyDeleteLocalAccount,
  saveSessionFromUserRecord,
  SESSION_STORAGE_KEY,
  updateLocalUserProfileAndSession,
  USERS_STORAGE_KEY,
  type StorageLike,
} from '../src/services/userStore.ts';
import {
  consumePendingRegistration,
  createPendingRegistration,
  issuePendingSignupCode,
  verifyPendingSignupCode,
} from './oauthHelpers.ts';
import {
  createServerUserAccount,
  deleteServerAccountCompletely,
  deleteServerUserByTelegramId,
  findServerUserByTelegramId,
  getOrInitServerProfile,
  listServerLeaderboard,
  NameChangeCooldownError,
  submitServerLeaderboardRun,
  updateServerUserAccount,
} from './store.ts';
import {
  generateSignupVerificationCode,
  parseUnsafeTelegramWebAppInitData,
  resolveTelegramBotToken,
  resolveTelegramConfig,
  sendTelegramBotVerificationCode,
  verifyTelegramWebAppInitData,
} from './telegramAuth.ts';

function createMemoryStorage(): StorageLike & { dump(): Record<string, string> } {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
    dump: () => Object.fromEntries(map.entries()),
  };
}

function buildSignedInitData(
  user: Record<string, unknown>,
  botToken: string,
  authDateSec: number,
): string {
  const entries: Array<[string, string]> = [
    ['auth_date', String(authDateSec)],
    ['user', JSON.stringify(user)],
  ];
  entries.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  const dataCheckString = entries.map(([k, v]) => `${k}=${v}`).join('\n');
  const secretKey = crypto.createHmac('sha256', 'WebAppData').update(botToken, 'utf8').digest();
  const hash = crypto.createHmac('sha256', secretKey).update(dataCheckString, 'utf8').digest('hex');

  const params = new URLSearchParams(entries);
  params.set('hash', hash);
  return params.toString();
}

test('exact Telegram Native Auth error copy and bot URL are preserved', () => {
  assert.equal(TELEGRAM_BOT_URL, 'https://t.me/bunaboltgame');
  assert.equal(
    TELEGRAM_AUTH_ERRORS.NO_ACCOUNT_FOR_TELEGRAM,
    'No Buna Bolt account found for your Telegram account. Please Sign-Up.',
  );
  assert.equal(
    TELEGRAM_AUTH_ERRORS.ACCOUNT_EXISTS_FOR_TELEGRAM,
    'An account already exists with this Telegram account.',
  );
  assert.equal(DEFAULT_COUNTRY_NAME, 'Ethiopia');
});

test('Complete Profile validation enforces age 5-120, gender, country, and safe avatars', () => {
  assert.deepEqual(validateOnboardingAge('5'), { valid: true, age: 5 });
  assert.deepEqual(validateOnboardingAge(120), { valid: true, age: 120 });
  assert.equal(validateOnboardingAge('4').valid, false);
  assert.equal(validateOnboardingAge('121').valid, false);
  assert.equal(validateOnboardingAge('24.5').valid, false);
  assert.equal(validateOnboardingAge('').valid, false);

  assert.equal(validateOnboardingGender('Male'), 'Male');
  assert.equal(validateOnboardingGender('Female'), 'Female');
  assert.equal(validateOnboardingGender('Other / Prefer not to say'), 'Other / Prefer not to say');
  assert.equal(validateOnboardingGender('Unknown'), null);

  assert.equal(validateOnboardingCountry('Ethiopia'), 'Ethiopia');
  assert.equal(validateOnboardingCountry('United States'), 'United States');
  assert.equal(validateOnboardingCountry('Narnia'), null);

  assert.equal(sanitizeAvatarPhotoUrl('https://t.me/i/userpic/320/test.jpg'), 'https://t.me/i/userpic/320/test.jpg');
  assert.equal(sanitizeAvatarPhotoUrl('javascript:alert(1)'), null);
  assert.equal(sanitizeAvatarPhotoUrl('data:image/svg+xml,<svg/>'), null);
  assert.equal(sanitizeAvatarOrPresetUrl(PRESET_AVATARS[0].dataUrl), PRESET_AVATARS[0].dataUrl);
});

test('buna_bolt_users stores full Telegram profile keyed by telegramId and Sign-Out preserves it', () => {
  const storage = createMemoryStorage();
  const created = createLocalUserRecord(
    {
      telegramId: '987654321',
      displayName: 'Selam Bekele',
      username: 'selam_b',
      photoUrl: PRESET_AVATARS[1].dataUrl,
      age: 25,
      gender: 'Female',
      country: 'Ethiopia',
    },
    storage,
  );

  const loaded = getLocalUserByTelegramId('987654321', storage);
  assert.equal(loaded?.uid, created.uid);
  assert.equal(loaded?.name, 'Selam Bekele');
  assert.equal(loaded?.username, 'selam_b');
  assert.equal(loaded?.age, 25);
  assert.equal(loaded?.gender, 'Female');
  assert.equal(loaded?.country, 'Ethiopia');
  assert.ok(loaded?.createdAt);

  assert.equal(hasActiveOnboardingSession(null), false);

  saveSessionFromUserRecord(created, storage);
  const active = getLocalSession(storage);
  assert.equal(active?.telegramId, '987654321');
  assert.equal(active?.country, 'Ethiopia');
  assert.equal(hasActiveOnboardingSession(active), true);
  assert.ok(storage.dump()[SESSION_STORAGE_KEY]);
  assert.ok(storage.dump()[USERS_STORAGE_KEY]);

  // Sign-Out clears only buna_bolt_session, preserving buna_bolt_users
  clearLocalSession(storage);
  assert.equal(getLocalSession(storage), null);
  assert.equal(storage.dump()[SESSION_STORAGE_KEY], undefined);
  assert.equal(hasActiveOnboardingSession(getLocalSession(storage)), false);
  assert.equal(getLocalUserByTelegramId('987654321', storage)?.name, 'Selam Bekele');
});

test('verifyTelegramWebAppInitData validates signed Telegram Mini App payload for native auth', () => {
  const botToken = '123456:TEST_BOT_TOKEN_SECRET';
  const nowSec = 1_700_000_000;
  const initData = buildSignedInitData(
    {
      id: 424242,
      first_name: 'Abebe',
      last_name: 'Kebede',
      username: 'abebe_k',
      photo_url: 'https://t.me/i/userpic/320/abebe.jpg',
    },
    botToken,
    nowSec,
  );

  const verified = verifyTelegramWebAppInitData(initData, botToken, nowSec + 5);
  assert.equal(verified.telegramId, '424242');
  assert.equal(verified.displayName, 'Abebe Kebede');
  assert.equal(verified.username, 'abebe_k');
  assert.equal(verified.photoUrl, 'https://t.me/i/userpic/320/abebe.jpg');
});

test('DEFAULT_PROFILE_ICON_URL and editable profile helpers sync users, session, and server store', () => {
  assert.equal(DEFAULT_PROFILE_ICON_URL, '/assets/aistudio/image_e072499a.png');

  const storage = createMemoryStorage();
  const initial = createLocalUserRecord(
    {
      telegramId: '5550001',
      displayName: 'Dawit T.',
      username: 'dawit_run',
      photoUrl: PRESET_AVATARS[0].dataUrl,
      age: 22,
      gender: 'Male',
      country: 'Ethiopia',
    },
    storage,
  );
  saveSessionFromUserRecord(initial, storage);

  const edited = updateLocalUserProfileAndSession(
    {
      telegramId: '5550001',
      name: 'Dawit Tesfaye',
      photoUrl: null,
      age: 26,
      gender: 'Other / Prefer not to say',
      country: 'Kenya',
    },
    storage,
  );

  assert.equal(edited.account.name, 'Dawit Tesfaye');
  assert.equal(edited.account.photoUrl, null);
  assert.equal(edited.account.age, 26);
  assert.equal(edited.account.gender, 'Other / Prefer not to say');
  assert.equal(edited.account.country, 'Kenya');
  assert.equal(edited.session.name, 'Dawit Tesfaye');
  assert.equal(edited.session.photoUrl, null);
  assert.equal(edited.session.country, 'Kenya');

  assert.throws(() =>
    updateLocalUserProfileAndSession(
      {
        telegramId: '5550001',
        name: 'Dawit',
        photoUrl: null,
        age: 3,
        gender: 'Male',
        country: 'Ethiopia',
      },
      storage,
    ),
  );

  const testTgId = 'test_profile_edit_user';
  deleteServerUserByTelegramId(testTgId);
  try {
    const serverCreated = createServerUserAccount({
      telegramId: testTgId,
      displayName: 'Runner One',
      username: 'runner_one',
      photoUrl: null,
      age: 20,
      gender: 'Female',
      country: 'Ethiopia',
    });
    assert.equal(serverCreated.displayName, 'Runner One');

    const serverUpdated = updateServerUserAccount({
      telegramId: testTgId,
      displayName: 'Runner Two',
      photoUrl: PRESET_AVATARS[2].dataUrl,
      age: 29,
      gender: 'Male',
      country: 'Canada',
    });
    assert.equal(serverUpdated.displayName, 'Runner Two');
    assert.equal(serverUpdated.photoUrl, PRESET_AVATARS[2].dataUrl);
    assert.equal(serverUpdated.age, 29);
    assert.equal(serverUpdated.gender, 'Male');
    assert.equal(serverUpdated.country, 'Canada');
  } finally {
    deleteServerUserByTelegramId(testTgId);
  }
});

test('6-digit Sign-Up bot verification message, fallback, Bot API sendMessage, and attempt verification', async () => {
  assert.equal(
    formatSignupBotVerificationMessage('042819'),
    "Your Buna Bolt verification code is: 042819. If you didn't request this, you can safely ignore this message.",
  );

  for (let i = 0; i < 10; i++) {
    const generated = generateSignupVerificationCode();
    assert.match(generated, /^\d{6}$/);
    assert.equal(isValidSignupVerificationCodeFormat(generated), true);
  }
  assert.equal(isValidSignupVerificationCodeFormat('12345'), false);
  assert.equal(isValidSignupVerificationCodeFormat('12a456'), false);

  // Clean fallback when no BOT_TOKEN is configured
  const fallbackRes = await sendTelegramBotVerificationCode({
    chatId: '777888999',
    code: '042819',
    botToken: '',
  });
  assert.equal(fallbackRes.delivered, false);
  assert.equal(fallbackRes.fallback, true);
  assert.equal(
    fallbackRes.message,
    "Your Buna Bolt verification code is: 042819. If you didn't request this, you can safely ignore this message.",
  );

  // Telegram Bot API sendMessage when BOT_TOKEN is provided
  let capturedUrl = '';
  let capturedBody = '';
  const mockFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    capturedUrl = String(input);
    capturedBody = String(init?.body ?? '');
    return new Response(JSON.stringify({ ok: true, result: { message_id: 101 } }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as typeof fetch;

  const sentRes = await sendTelegramBotVerificationCode({
    chatId: '777888999',
    code: '042819',
    botToken: '987654:BOT_SECRET_TOKEN',
    fetchImpl: mockFetch,
  });
  assert.equal(sentRes.delivered, true);
  assert.equal(sentRes.fallback, false);
  assert.equal(capturedUrl, 'https://api.telegram.org/bot987654:BOT_SECRET_TOKEN/sendMessage');
  assert.deepEqual(JSON.parse(capturedBody), {
    chat_id: '777888999',
    text: "Your Buna Bolt verification code is: 042819. If you didn't request this, you can safely ignore this message.",
  });

  // Pending signup code verification: match, expiry, max attempts, consume cleanup
  const token = createPendingRegistration({
    uid: 'tg_777888999',
    telegramId: '777888999',
    displayName: 'Dawit',
    username: 'dawit',
    photoUrl: null,
  });

  const baseNow = 1_700_000_000_000;
  issuePendingSignupCode(token, '777888999', '042819', baseNow);

  assert.deepEqual(verifyPendingSignupCode(token, '111111', baseNow + 1000), {
    ok: false,
    reason: 'mismatch',
  });
  assert.deepEqual(verifyPendingSignupCode(token, '042819', baseNow + 15 * 60 * 1000), {
    ok: false,
    reason: 'expired',
  });

  issuePendingSignupCode(token, '777888999', '042819', baseNow);
  assert.deepEqual(verifyPendingSignupCode(token, '042819', baseNow + 2000), { ok: true });

  // Consuming registration clears associated pending code too
  const consumed = consumePendingRegistration(token);
  assert.equal(consumed?.telegramId, '777888999');
  assert.deepEqual(verifyPendingSignupCode(token, '042819', baseNow + 3000), {
    ok: false,
    reason: 'missing',
  });
});

test('Delete Account Captcha generation/validation and permanent local + server purge', () => {
  const challenge = generateDeleteAccountCaptchaCode(4);
  assert.match(challenge, /^[A-Z2-9]{4}$/);
  assert.equal(validateDeleteAccountCaptchaInput(challenge, challenge), true);
  assert.equal(validateDeleteAccountCaptchaInput(challenge, challenge.toLowerCase()), true);
  assert.equal(validateDeleteAccountCaptchaInput(challenge, 'ZZZZ' === challenge ? 'YYYY' : 'ZZZZ'), false);

  // Local deletion clears targeted buna_bolt_users entry & buna_bolt_session while leaving unrelated accounts intact
  const storage = createMemoryStorage();
  const targetUser = createLocalUserRecord(
    {
      telegramId: '111222333',
      displayName: 'Delete Me',
      username: 'delete_me',
      photoUrl: null,
      age: 24,
      gender: 'Male',
      country: 'Ethiopia',
    },
    storage,
  );
  createLocalUserRecord(
    {
      telegramId: '999888777',
      displayName: 'Keep Me',
      username: 'keep_me',
      photoUrl: null,
      age: 28,
      gender: 'Female',
      country: 'Ethiopia',
    },
    storage,
  );
  saveSessionFromUserRecord(targetUser, storage);

  permanentlyDeleteLocalAccount(
    { telegramId: '111222333', uid: targetUser.uid },
    storage,
  );
  assert.equal(getLocalUserByTelegramId('111222333', storage), null);
  assert.equal(getLocalSession(storage), null);
  assert.equal(getLocalUserByTelegramId('999888777', storage)?.name, 'Keep Me');

  // Server deletion removes user, profile, and leaderboard entry
  const testTgId = 'test_delete_account_user';
  const testUid = `tg_${testTgId}`;
  deleteServerAccountCompletely(testTgId, testUid);
  try {
    createServerUserAccount({
      telegramId: testTgId,
      displayName: 'Delete Runner',
      username: 'delete_runner',
      photoUrl: null,
      age: 23,
      gender: 'Male',
      country: 'Ethiopia',
    });
    submitServerLeaderboardRun(testUid, 'Delete Runner', {
      characterId: 'abebe',
      distance: 400,
      multiplier: 2,
      sini: 30,
      rekebots: 2,
      powerups: 1,
    });
    assert.ok(findServerUserByTelegramId(testTgId));
    assert.equal(getOrInitServerProfile(testUid, 'Fallback').uid, testUid);
    assert.ok(listServerLeaderboard(100).some((e) => e.userId === testUid));

    deleteServerAccountCompletely(testTgId, testUid);
    assert.equal(findServerUserByTelegramId(testTgId), null);
    assert.equal(
      listServerLeaderboard(100).some((e) => e.userId === testUid),
      false,
    );
  } finally {
    deleteServerAccountCompletely(testTgId, testUid);
  }
});

test('TELEGRAM_BOT_TOKEN || BOT_TOKEN precedence and preview initDataUnsafe fallback parser', () => {
  assert.equal(
    resolveTelegramBotToken({
      TELEGRAM_BOT_TOKEN: '11111:PRIMARY_TG_TOKEN',
      BOT_TOKEN: '22222:FALLBACK_BOT_TOKEN',
    } as unknown as NodeJS.ProcessEnv),
    '11111:PRIMARY_TG_TOKEN',
  );
  assert.equal(
    resolveTelegramBotToken({
      BOT_TOKEN: '22222:FALLBACK_BOT_TOKEN',
    } as unknown as NodeJS.ProcessEnv),
    '22222:FALLBACK_BOT_TOKEN',
  );
  assert.equal(resolveTelegramBotToken({} as unknown as NodeJS.ProcessEnv), null);

  const cfgFromTg = resolveTelegramConfig({
    TELEGRAM_BOT_TOKEN: '11111:PRIMARY_TG_TOKEN',
    BOT_TOKEN: '22222:FALLBACK_BOT_TOKEN',
  } as unknown as NodeJS.ProcessEnv);
  assert.equal(cfgFromTg.mode, 'bot');
  if (cfgFromTg.mode === 'bot') {
    assert.equal(cfgFromTg.botToken, '11111:PRIMARY_TG_TOKEN');
  }

  // Fallback parses user from raw initData query when token is unset
  const fromInitData = parseUnsafeTelegramWebAppInitData(
    new URLSearchParams({
      user: JSON.stringify({
        id: 888777666,
        first_name: 'Hana',
        last_name: 'Girma',
        username: 'hana_g',
        photo_url: 'javascript:alert(1)',
      }),
    }).toString(),
  );
  assert.equal(fromInitData.telegramId, '888777666');
  assert.equal(fromInitData.displayName, 'Hana Girma');
  assert.equal(fromInitData.username, 'hana_g');
  assert.equal(fromInitData.photoUrl, null);

  // Fallback reads initDataUnsafe.user directly when initData string is empty
  const fromUnsafeUser = parseUnsafeTelegramWebAppInitData('', {
    id: 999111222,
    first_name: 'Biruk',
    username: 'biruk_run',
    photo_url: 'https://t.me/i/userpic/320/biruk.jpg',
  });
  assert.equal(fromUnsafeUser.telegramId, '999111222');
  assert.equal(fromUnsafeUser.displayName, 'Biruk');
  assert.equal(fromUnsafeUser.username, 'biruk_run');
  assert.equal(fromUnsafeUser.photoUrl, 'https://t.me/i/userpic/320/biruk.jpg');

  assert.throws(() => parseUnsafeTelegramWebAppInitData('', null));
});

test('expanded preset avatars keep original 4 IDs, add 10+ icons, and pass sanitization', () => {
  const ids = new Set(PRESET_AVATARS.map((a) => a.id));
  assert.ok(PRESET_AVATARS.length >= 14, `expected >= 14 avatars, got ${PRESET_AVATARS.length}`);
  assert.equal(ids.size, PRESET_AVATARS.length);
  for (const requiredId of [
    'coffee',
    'bolt',
    'runner',
    'star',
    'sini',
    'bean',
    'flame',
    'trophy',
    'crown',
    'lightning_runner',
    'ethiopia',
    'headphones',
    'sneaker',
    'shield',
  ]) {
    assert.ok(ids.has(requiredId), `missing preset avatar id: ${requiredId}`);
  }
  for (const avatar of PRESET_AVATARS) {
    assert.equal(sanitizeAvatarOrPresetUrl(avatar.dataUrl), avatar.dataUrl);
  }
});

test('buildTelegramInitialDisplayName trims first and last names cleanly', () => {
  assert.equal(
    buildTelegramInitialDisplayName({ first_name: ' Abebe ', last_name: ' Bikila ' }),
    'Abebe Bikila',
  );
  assert.equal(buildTelegramInitialDisplayName({ first_name: 'Selam' }), 'Selam');
  assert.equal(buildTelegramInitialDisplayName({ last_name: 'Tesfaye' }), 'Tesfaye');
  assert.equal(buildTelegramInitialDisplayName({}), '');
  assert.equal(buildTelegramInitialDisplayName(null), '');
});

test('7-day name change cooldown is skipped on signup, enforced locally & server-side, and allows non-name edits', () => {
  const baseMs = Date.UTC(2026, 11, 1, 12, 0, 0);
  const oneDayMs = 24 * 60 * 60 * 1000;

  assert.equal(getNameChangeCooldownStatus(undefined, baseMs).locked, false);
  assert.equal(getNameChangeCooldownStatus('not-a-date', baseMs).locked, false);

  const locked2d = getNameChangeCooldownStatus(new Date(baseMs).toISOString(), baseMs + 2 * oneDayMs);
  assert.equal(locked2d.locked, true);
  assert.equal(locked2d.remainingDays, 5);
  assert.equal(
    locked2d.message,
    'You can change your name once every 7 days. Next change available in 5 days.',
  );

  const lockedLastHour = getNameChangeCooldownStatus(
    new Date(baseMs).toISOString(),
    baseMs + NAME_CHANGE_COOLDOWN_MS - 30 * 60 * 1000,
  );
  assert.equal(lockedLastHour.locked, true);
  assert.equal(lockedLastHour.remainingDays, 1);
  assert.equal(
    lockedLastHour.message,
    'You can change your name once every 7 days. Next change available in 1 day.',
  );

  assert.equal(
    getNameChangeCooldownStatus(new Date(baseMs).toISOString(), baseMs + NAME_CHANGE_COOLDOWN_MS).locked,
    false,
  );

  // Local store lifecycle
  const storage = createMemoryStorage();
  const created = createLocalUserRecord(
    {
      telegramId: '7770011',
      displayName: 'Initial Runner',
      username: 'init_run',
      photoUrl: null,
      age: 22,
      gender: 'Male',
      country: 'Ethiopia',
    },
    storage,
  );
  assert.equal(created.lastNameChangedAt, undefined);
  saveSessionFromUserRecord(created, storage);

  // First name edit after signup succeeds and starts 7-day lock
  const firstRename = updateLocalUserProfileAndSession(
    {
      telegramId: '7770011',
      name: 'First Rename',
      photoUrl: null,
      age: 22,
      gender: 'Male',
      country: 'Ethiopia',
    },
    storage,
    baseMs,
  );
  assert.equal(firstRename.account.lastNameChangedAt, new Date(baseMs).toISOString());
  assert.equal(firstRename.session.lastNameChangedAt, new Date(baseMs).toISOString());

  // Non-name edit (photo/age/country) succeeds during cooldown and preserves lastNameChangedAt
  const nonNameEdit = updateLocalUserProfileAndSession(
    {
      telegramId: '7770011',
      name: 'First Rename',
      photoUrl: PRESET_AVATARS[4].dataUrl,
      age: 23,
      gender: 'Male',
      country: 'Kenya',
    },
    storage,
    baseMs + oneDayMs,
  );
  assert.equal(nonNameEdit.account.age, 23);
  assert.equal(nonNameEdit.account.country, 'Kenya');
  assert.equal(nonNameEdit.account.lastNameChangedAt, new Date(baseMs).toISOString());

  // Second name edit within 7 days is rejected
  assert.throws(
    () =>
      updateLocalUserProfileAndSession(
        {
          telegramId: '7770011',
          name: 'Blocked Rename',
          photoUrl: PRESET_AVATARS[4].dataUrl,
          age: 23,
          gender: 'Male',
          country: 'Kenya',
        },
        storage,
        baseMs + 3 * oneDayMs,
      ),
    /Next change available in 4 days/,
  );

  // After 7 days elapse, renaming succeeds and updates lastNameChangedAt
  const unlockedRename = updateLocalUserProfileAndSession(
    {
      telegramId: '7770011',
      name: 'Unlocked Rename',
      photoUrl: PRESET_AVATARS[4].dataUrl,
      age: 23,
      gender: 'Male',
      country: 'Kenya',
    },
    storage,
    baseMs + NAME_CHANGE_COOLDOWN_MS,
  );
  assert.equal(unlockedRename.account.name, 'Unlocked Rename');
  assert.equal(
    unlockedRename.account.lastNameChangedAt,
    new Date(baseMs + NAME_CHANGE_COOLDOWN_MS).toISOString(),
  );

  // Server store lifecycle
  const testTgId = 'test_name_cooldown_user';
  deleteServerUserByTelegramId(testTgId);
  try {
    const srvCreated = createServerUserAccount({
      telegramId: testTgId,
      displayName: 'Server Initial',
      username: 'srv_init',
      photoUrl: null,
      age: 25,
      gender: 'Female',
      country: 'Ethiopia',
    });
    assert.equal(srvCreated.lastNameChangedAt, undefined);

    const srvRenamed = updateServerUserAccount(
      {
        telegramId: testTgId,
        displayName: 'Server Renamed',
        photoUrl: null,
        age: 25,
        gender: 'Female',
        country: 'Ethiopia',
      },
      baseMs,
    );
    assert.equal(srvRenamed.lastNameChangedAt, new Date(baseMs).toISOString());

    const srvOtherEdit = updateServerUserAccount(
      {
        telegramId: testTgId,
        displayName: 'Server Renamed',
        photoUrl: PRESET_AVATARS[10].dataUrl,
        age: 26,
        gender: 'Female',
        country: 'Spain',
      },
      baseMs + 2 * oneDayMs,
    );
    assert.equal(srvOtherEdit.country, 'Spain');
    assert.equal(srvOtherEdit.lastNameChangedAt, new Date(baseMs).toISOString());

    assert.throws(
      () =>
        updateServerUserAccount(
          {
            telegramId: testTgId,
            displayName: 'Server Blocked',
            photoUrl: PRESET_AVATARS[10].dataUrl,
            age: 26,
            gender: 'Female',
            country: 'Spain',
          },
          baseMs + 2 * oneDayMs,
        ),
      NameChangeCooldownError,
    );

    const srvAfter7d = updateServerUserAccount(
      {
        telegramId: testTgId,
        displayName: 'Server Allowed',
        photoUrl: PRESET_AVATARS[10].dataUrl,
        age: 26,
        gender: 'Female',
        country: 'Spain',
      },
      baseMs + NAME_CHANGE_COOLDOWN_MS,
    );
    assert.equal(srvAfter7d.displayName, 'Server Allowed');
    assert.equal(
      srvAfter7d.lastNameChangedAt,
      new Date(baseMs + NAME_CHANGE_COOLDOWN_MS).toISOString(),
    );
  } finally {
    deleteServerUserByTelegramId(testTgId);
  }
});





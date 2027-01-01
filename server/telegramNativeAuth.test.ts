import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const TEMP_STORE_PATH = path.join(os.tmpdir(), `buna-bolt-tg-native-test-${process.pid}.json`);
process.env['BUNA_BOLT_STORE_PATH'] = TEMP_STORE_PATH;
test.after(() => {
  try {
    if (fs.existsSync(TEMP_STORE_PATH)) fs.unlinkSync(TEMP_STORE_PATH);
  } catch {
    // Ignore cleanup errors
  }
});
import {
  buildTelegramInitialDisplayName,
  DEFAULT_COUNTRY_NAME,
  DEFAULT_PROFILE_ICON_URL,
  generateDeleteAccountCaptchaCode,
  getNameChangeCooldownStatus,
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
import { TRANSLATIONS } from '../src/game/i18n.ts';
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
  createSignedSessionToken,
  deleteSessionUser,
  extractBearerToken,
  getSessionUser,
  getSessionUserDetailed,
  saveSessionUser,
} from './oauthHelpers.ts';
import {
  clearActiveAuthToken,
  fetchWithTimeout,
  getActiveAuthToken,
  setActiveAuthToken,
} from '../src/services/network.ts';
import {
  createServerUserAccount,
  deleteServerAccountCompletely,
  deleteServerUserByTelegramId,
  findServerUserByTelegramId,
  findServerUserByUsername,
  getOrInitServerProfile,
  hashPasswordScrypt,
  listServerLeaderboard,
  NameChangeCooldownError,
  resetServerProfileAndScore,
  saveServerProfile,
  submitServerLeaderboardRun,
  updateServerUserAccount,
  verifyPasswordScrypt,
} from './store.ts';
import {
  ResetProgressError,
  resetProgressProfile,
} from '../src/services/progression.ts';
import {
  parseUnsafeTelegramWebAppInitData,
  resolveTelegramBotToken,
  resolveTelegramConfig,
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

  assert.equal(sanitizeAvatarPhotoUrl('https://t.me/i/userpic/320/test.jpg'), null);
  assert.equal(sanitizeAvatarPhotoUrl('javascript:alert(1)'), null);
  assert.equal(sanitizeAvatarPhotoUrl('data:image/svg+xml,<svg/>'), null);
  assert.equal(sanitizeAvatarPhotoUrl('data:image/png;base64,iVBORw0KGgo='), null);
  assert.equal(sanitizeAvatarOrPresetUrl('https://t.me/i/userpic/320/test.jpg'), null);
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
  assert.equal(verified.photoUrl, null);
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
    assert.throws(() =>
      updateLocalUserProfileAndSession(
        {
          telegramId: '5550001',
          name: 'Dawit Tesfaye',
          username: '',
          photoUrl: null,
          age: 26,
          gender: 'Male',
          country: 'Kenya',
        },
        storage,
      ),
    );

    const serverCreated = createServerUserAccount({
      telegramId: testTgId,
      displayName: 'Runner One',
      username: 'runner_one',
      phoneNumber: '+251911555001',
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

test('pending registration token supports direct single-use account creation without OTP', () => {
  const token = createPendingRegistration(
    {
      uid: 'tg_777888999',
      telegramId: '777888999',
      displayName: 'Dawit',
      username: 'dawit',
      photoUrl: null,
    },
    { phoneNumber: '+251911223344', purpose: 'signup' },
  );

  const consumed = consumePendingRegistration(token);
  assert.equal(consumed?.telegramId, '777888999');
  assert.equal(consumed?.phoneNumber, '+251911223344');
  assert.equal(consumePendingRegistration(token), null);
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
      phoneNumber: '+251911334455',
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
  assert.equal(fromUnsafeUser.photoUrl, null);

  assert.throws(() => parseUnsafeTelegramWebAppInitData('', null));
});

test('exact 18 Ethiopian coffee ceremony preset avatars pass sanitization, reject arbitrary SVGs, and keep HS Profile label', () => {
  const expectedIds = [
    'jebena_pour',
    'sini_trio',
    'green_buna_beans',
    'roasted_buna',
    'mitad_roaster',
    'buna_smoke',
    'rekebot_stand',
    'kolo_bowl',
    'chechebsa_flatbread',
    'tena_adam_herb',
    'abujedid_cloth',
    'habesha_trim',
    'coal_brazier',
    'abol_round',
    'tona_round',
    'baraka_round',
    'bolt_jebena',
    'espresso_crema_swirl',
  ];

  assert.equal(PRESET_AVATARS.length, 18);
  const ids = new Set(PRESET_AVATARS.map((a) => a.id));
  assert.equal(ids.size, 18);
  for (const requiredId of expectedIds) {
    assert.ok(ids.has(requiredId), `missing ceremony avatar id: ${requiredId}`);
  }
  for (const avatar of PRESET_AVATARS) {
    assert.ok(avatar.label.trim().length > 0, `empty label for avatar: ${avatar.id}`);
    assert.ok(avatar.dataUrl.startsWith('data:image/svg+xml,'), `invalid svg dataUrl for ${avatar.id}`);
    assert.equal(sanitizeAvatarOrPresetUrl(avatar.dataUrl), avatar.dataUrl);
  }
  assert.equal(
    sanitizeAvatarOrPresetUrl('data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'),
    null,
  );

  // Local and reload round-trip persistence for selected ceremony avatar
  const storage = createMemoryStorage();
  const chosen = PRESET_AVATARS[16]; // bolt_jebena
  const created = createLocalUserRecord(
    {
      telegramId: '888444222',
      displayName: 'Ceremony Tester',
      username: 'ceremony_test',
      photoUrl: chosen.dataUrl,
      age: 26,
      gender: 'Female',
      country: 'Ethiopia',
    },
    storage,
  );
  saveSessionFromUserRecord(created, storage);
  assert.equal(getLocalUserByTelegramId('888444222', storage)?.photoUrl, chosen.dataUrl);
  assert.equal(getLocalSession(storage)?.photoUrl, chosen.dataUrl);

  // Profile screen uses HS across all 8 locales while lobby keeps full High Score label
  for (const code of ['en', 'am', 'es', 'fr', 'de', 'ru', 'zh', 'ar'] as const) {
    assert.equal(TRANSLATIONS[code].highScoreShort, 'HS');
    assert.ok(TRANSLATIONS[code].highScore.length > 0);
  }
  assert.equal(TRANSLATIONS.en.highScore, 'High Score');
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
      phoneNumber: '+251911770011',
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

test('resetServerProfileAndScore resets all gameplay progress and upgrades while preserving account identity', () => {
  const testTgId = '99001122334455';
  const uid = `tg_${testTgId}`;
  try {
    const account = createServerUserAccount({
      telegramId: testTgId,
      displayName: 'Reset Hero',
      username: 'reset_hero_1',
      phoneNumber: '+251911223344',
      passwordHash: 'salt:hash',
      photoUrl: PRESET_AVATARS[0].dataUrl,
      country: 'Ethiopia',
      language: 'en',
    });

    saveServerProfile(uid, account.displayName, {
      totalSini: 1250,
      totalRekebots: 18,
      bestScore: 9800,
      bestDistance: 3200,
      runsCompleted: 14,
      selectedRunner: 'dawit',
      unlockedRunners: ['abebe', 'selam', 'dawit'],
      completedMissionIds: ['m1_distance'],
      powerUpLevels: { buna_magnet: 3, jebena_boost: 2, teff_shield: 4 },
      upgrades: { multiplierSiniTier: 4, surpriseBoxCadenceTier: 3, powerUpAbundanceTier: 5 },
      freeSurpriseBoxes: 5,
      missionStats: {
        totalDistance: 3200,
        totalSini: 1250,
        totalRekebots: 18,
        totalPowerups: 12,
        totalSlides: 22,
        totalJumps: 40,
        bestRunScore: 9800,
      },
    });
    submitServerLeaderboardRun(uid, account.displayName, {
      distance: 3200,
      multiplier: 3,
      sini: 100,
      rekebots: 2,
      powerups: 1,
      characterId: 'dawit',
    });

    const reset = resetServerProfileAndScore(uid, account.displayName);
    assert.equal(reset.totalSini, 0);
    assert.equal(reset.totalRekebots, 0);
    assert.equal(reset.bestScore, 0);
    assert.equal(reset.bestDistance, 0);
    assert.equal(reset.runsCompleted, 0);
    assert.equal(reset.selectedRunner, 'abebe');
    assert.deepEqual(reset.unlockedRunners, ['abebe']);
    assert.deepEqual(reset.completedMissionIds, []);
    assert.deepEqual(reset.powerUpLevels, { buna_magnet: 0, jebena_boost: 0, teff_shield: 0 });
    assert.deepEqual(reset.upgrades, {
      multiplierSiniTier: 0,
      surpriseBoxCadenceTier: 0,
      powerUpAbundanceTier: 0,
    });
    assert.equal(reset.freeSurpriseBoxes, 0);
    assert.equal(
      listServerLeaderboard(10).some((entry) => entry.userId === uid),
      false,
    );

    const preserved = findServerUserByTelegramId(testTgId);
    assert.ok(preserved);
    assert.equal(preserved.uid, uid);
    assert.equal(preserved.username, 'reset_hero_1');
    assert.equal(preserved.phoneNumber, '+251911223344');
    assert.equal(preserved.passwordHash, 'salt:hash');
    assert.equal(preserved.displayName, 'Reset Hero');
    assert.equal(preserved.photoUrl, PRESET_AVATARS[0].dataUrl);
  } finally {
    deleteServerAccountCompletely(testTgId, uid);
  }
});

test('resetProgressProfile preserves local state on server failure and clears only progress caches on 200 ok', async () => {
  const prevStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const prevFetch = globalThis.fetch;
  const mem = new Map<string, string>();
  const fakeStorage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => {
      mem.set(k, v);
    },
    removeItem: (k: string) => {
      mem.delete(k);
    },
    clear: () => mem.clear(),
    key: () => null,
    get length() {
      return mem.size;
    },
  } as Storage;

  Object.defineProperty(globalThis, 'localStorage', {
    value: fakeStorage,
    configurable: true,
    writable: true,
  });

  try {
    mem.set('buna_bolt_profile_v1', JSON.stringify({ uid: 'tg_777', displayName: 'Tester', totalSini: 500, bestScore: 2200, runsCompleted: 3 }));
    mem.set('buna_bolt_pending_profile_v1', JSON.stringify({ uid: 'tg_777' }));
    mem.set('buna_bolt_pending_runs_v1', JSON.stringify([{ uid: 'tg_777' }]));
    mem.set('buna_bolt_leaderboard_cache_v1', JSON.stringify({ weekStartMs: 1, entries: [{ score: 2200 }] }));
    mem.set(SESSION_STORAGE_KEY, JSON.stringify({ uid: 'tg_777', displayName: 'Tester' }));
    mem.set(USERS_STORAGE_KEY, JSON.stringify({ '777': { uid: 'tg_777' } }));
    mem.set('buna_bolt_lang', 'am');
    mem.set('buna_bolt_music_volume', '0.7');

    // 1. Server returns 401 -> ResetProgressError with status/code, local state untouched!
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ ok: false, code: 'NOT_SIGNED_IN', error: 'Not signed in with Telegram' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      })) as typeof fetch;

    await assert.rejects(
      () => resetProgressProfile('tg_777', 'Tester'),
      (err: unknown) => {
        assert.ok(err instanceof ResetProgressError);
        assert.equal(err.status, 401);
        assert.equal(err.code, 'NOT_SIGNED_IN');
        return true;
      },
    );
    assert.equal(JSON.parse(mem.get('buna_bolt_profile_v1')!).totalSini, 500);
    assert.ok(mem.has('buna_bolt_pending_profile_v1'));
    assert.ok(mem.has('buna_bolt_leaderboard_cache_v1'));

    // 2. Server returns 200 { ok: true, profile } -> progress caches cleared, auth & prefs preserved!
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          ok: true,
          profile: {
            uid: 'tg_777',
            displayName: 'Tester',
            totalSini: 0,
            totalRekebots: 0,
            bestScore: 0,
            bestDistance: 0,
            runsCompleted: 0,
            selectedRunner: 'abebe',
            unlockedRunners: ['abebe'],
            completedMissionIds: [],
            missionStats: {
              totalDistance: 0,
              totalSini: 0,
              totalRekebots: 0,
              totalPowerups: 0,
              totalSlides: 0,
              totalJumps: 0,
              bestRunScore: 0,
            },
            powerUpLevels: { buna_magnet: 0, jebena_boost: 0, teff_shield: 0 },
            upgrades: { multiplierSiniTier: 0, surpriseBoxCadenceTier: 0, powerUpAbundanceTier: 0 },
            freeSurpriseBoxes: 0,
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )) as typeof fetch;

    const fresh = await resetProgressProfile('tg_777', 'Tester');
    assert.equal(fresh.totalSini, 0);
    assert.equal(fresh.bestScore, 0);
    assert.deepEqual(fresh.upgrades, {
      multiplierSiniTier: 0,
      surpriseBoxCadenceTier: 0,
      powerUpAbundanceTier: 0,
    });
    assert.equal(JSON.parse(mem.get('buna_bolt_profile_v1')!).bestScore, 0);
    assert.equal(mem.has('buna_bolt_pending_profile_v1'), false);
    assert.equal(mem.has('buna_bolt_pending_runs_v1'), false);
    assert.equal(mem.has('buna_bolt_leaderboard_cache_v1'), false);
    assert.ok(mem.has(SESSION_STORAGE_KEY));
    assert.ok(mem.has(USERS_STORAGE_KEY));
    assert.equal(mem.get('buna_bolt_lang'), 'am');
    assert.equal(mem.get('buna_bolt_music_volume'), '0.7');
  } finally {
    globalThis.fetch = prevFetch;
    if (prevStorage) {
      Object.defineProperty(globalThis, 'localStorage', prevStorage);
    } else {
      delete (globalThis as { localStorage?: Storage }).localStorage;
    }
  }
});

test('DB profile persistence: Sign-Up, Profile Update, Sign-Out/Sign-In round-trip, and scrypt hash continuity', async () => {
  const testTgId = 'test_persist_roundtrip_991';
  const testUid = `tg_${testTgId}`;
  const storePath = TEMP_STORE_PATH;
  deleteServerAccountCompletely(testTgId, testUid);

  try {
    const pwHash = await hashPasswordScrypt('BoltPass99');
    const created = createServerUserAccount({
      telegramId: testTgId,
      displayName: 'Abel Test',
      username: '  Abel_Test  ',
      phoneNumber: '+251911991100',
      passwordHash: pwHash,
      photoUrl: null,
      language: 'am',
    });
    assert.equal(created.username, 'abel_test');
    assert.equal(created.phoneNumber, '+251911991100');
    assert.match(created.passwordHash ?? '', /^[0-9a-f]{32}:[0-9a-f]{128}$/);

    const updated = updateServerUserAccount({
      telegramId: testTgId,
      displayName: 'Abel Runner',
      photoUrl: PRESET_AVATARS[4].dataUrl,
      age: 27,
      gender: 'Male',
      country: 'Ethiopia',
      language: 'es',
    });
    assert.equal(updated.displayName, 'Abel Runner');
    assert.equal(updated.passwordHash, pwHash);

    saveServerProfile(testUid, 'Abel Runner', {
      totalSini: 420,
      totalRekebots: 7,
      bestScore: 15800,
      bestDistance: 3400,
      runsCompleted: 6,
      selectedRunner: 'selam',
      unlockedRunners: ['abebe', 'selam'],
      upgrades: { multiplierSiniTier: 2, surpriseBoxCadenceTier: 1, powerUpAbundanceTier: 3 },
    });

    // Confirm atomic write actually landed on disk
    assert.ok(fs.existsSync(storePath));
    const disk = JSON.parse(fs.readFileSync(storePath, 'utf8')) as {
      users?: Record<string, { username?: string; phoneNumber?: string; passwordHash?: string; displayName?: string; language?: string }>;
      profiles?: Record<string, { bestScore?: number; totalSini?: number; upgrades?: { multiplierSiniTier?: number; surpriseBoxCadenceTier?: number; powerUpAbundanceTier?: number } }>;
    };
    assert.equal(disk.users?.[testTgId]?.username, 'abel_test');
    assert.equal(disk.users?.[testTgId]?.phoneNumber, '+251911991100');
    assert.equal(disk.users?.[testTgId]?.passwordHash, pwHash);
    assert.equal(disk.users?.[testTgId]?.displayName, 'Abel Runner');
    assert.equal(disk.users?.[testTgId]?.language, 'es');
    assert.equal(disk.profiles?.[testUid]?.bestScore, 15800);
    assert.equal(disk.profiles?.[testUid]?.totalSini, 420);
    assert.deepEqual(disk.profiles?.[testUid]?.upgrades, {
      multiplierSiniTier: 2,
      surpriseBoxCadenceTier: 1,
      powerUpAbundanceTier: 3,
    });

    // Simulate Sign-In lookup by normalized username + password verification
    const found = findServerUserByUsername('ABEL_TEST');
    assert.ok(found?.passwordHash);
    assert.equal(await verifyPasswordScrypt('BoltPass99', found.passwordHash), true);
    assert.equal(await verifyPasswordScrypt('WrongPass1', found.passwordHash), false);

    const hydrated = getOrInitServerProfile(found.uid, found.displayName);
    assert.equal(hydrated.bestScore, 15800);
    assert.equal(hydrated.totalSini, 420);
    assert.equal(hydrated.selectedRunner, 'selam');
    assert.deepEqual(hydrated.upgrades, {
      multiplierSiniTier: 2,
      surpriseBoxCadenceTier: 1,
      powerUpAbundanceTier: 3,
    });
  } finally {
    deleteServerAccountCompletely(testTgId, testUid);
  }
});

test('authWrongPassword uses exact English copy and is populated across all 8 languages', () => {
  assert.equal(TRANSLATIONS.en.authWrongPassword, 'Wrong password, try again!');
  const locales = ['en', 'am', 'es', 'fr', 'de', 'ru', 'zh', 'ar'] as const;
  for (const loc of locales) {
    assert.equal(typeof TRANSLATIONS[loc].authWrongPassword, 'string');
    assert.ok(TRANSLATIONS[loc].authWrongPassword.trim().length > 0, `${loc} missing authWrongPassword`);
  }
});

test('persisted hashed sessions survive in-memory restart, extract Bearer tokens, and revoke on delete', () => {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const storePath = TEMP_STORE_PATH;
  assert.equal(extractBearerToken(`Bearer ${rawToken}`), rawToken);
  assert.equal(extractBearerToken(`bearer   ${rawToken}`), rawToken);
  assert.equal(extractBearerToken('Basic abc123'), undefined);
  assert.equal(extractBearerToken('Bearer short'), undefined);

  try {
    saveSessionUser(rawToken, {
      uid: 'tg_999111',
      telegramId: '999111',
      displayName: 'Persist Session Runner',
      username: 'persist_runner',
      photoUrl: null,
    });

    // Disk store must never contain the raw token in plaintext (only SHA-256 hash key).
    const rawDisk = fs.readFileSync(storePath, 'utf8');
    assert.equal(rawDisk.includes(rawToken), false);
    const expectedHash = crypto.createHash('sha256').update(rawToken, 'utf8').digest('hex');
    assert.equal(rawDisk.includes(expectedHash), true);

    // Simulate full process restart by clearing the in-memory session Map.
    const g = globalThis as typeof globalThis & { __oauthSessions?: Map<string, unknown> };
    g.__oauthSessions?.clear();

    const recovered = getSessionUser(rawToken);
    assert.ok(recovered);
    assert.equal(recovered.uid, 'tg_999111');
    assert.equal(recovered.username, 'persist_runner');

    // Revoking deletes from both memory and disk immediately.
    deleteSessionUser(rawToken);
    assert.equal(getSessionUser(rawToken), null);
    g.__oauthSessions?.clear();
    assert.equal(getSessionUser(rawToken), null);
  } finally {
    deleteSessionUser(rawToken);
  }
});

test('fetchWithTimeout attaches Bearer, credentials, initData, and resetProgressProfile silently re-auths on 401', async () => {
  const prevFetch = globalThis.fetch;
  const prevWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const prevStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const prevSessionStorage = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage');

  const mem = new Map<string, string>();
  const fakeStorage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => { mem.set(k, v); },
    removeItem: (k: string) => { mem.delete(k); },
    clear: () => mem.clear(),
    key: () => null,
    get length() { return mem.size; },
  } as Storage;

  const initialToken = 'a'.repeat(64);
  const refreshedToken = 'b'.repeat(64);
  const calls: Array<{ url: string; auth: string | null; initData: string | null; xrw: string | null; creds?: RequestCredentials }> = [];

  try {
    Object.defineProperty(globalThis, 'localStorage', { value: fakeStorage, configurable: true, writable: true });
    Object.defineProperty(globalThis, 'sessionStorage', { value: fakeStorage, configurable: true, writable: true });
    Object.defineProperty(globalThis, 'window', {
      value: {
        location: { origin: 'https://example.test' },
        Telegram: {
          WebApp: {
            platform: 'android',
            initData: 'auth_date=1700000000&user=%7B%22id%22%3A777%7D&hash=' + '0'.repeat(64),
            initDataUnsafe: { user: { id: 777, first_name: 'Tester' } },
          },
        },
        dispatchEvent: () => true,
      },
      configurable: true,
      writable: true,
    });

    setActiveAuthToken(initialToken);
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      const headers = new Headers(init?.headers);
      calls.push({
        url,
        auth: headers.get('Authorization'),
        initData: headers.get('X-Telegram-Init-Data'),
        xrw: headers.get('X-Requested-With'),
        creds: init?.credentials,
      });

      if (url === '/api/profile/reset' && headers.get('Authorization') === `Bearer ${initialToken}`) {
        return new Response(JSON.stringify({ ok: false, code: 'NOT_SIGNED_IN', error: 'Not signed in with Telegram' }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url === '/api/auth/telegram/verify') {
        return new Response(JSON.stringify({
          ok: true,
          accountExists: true,
          sessionToken: refreshedToken,
          user: { uid: 'tg_777', telegramId: '777', displayName: 'Tester', username: 'tester', photoUrl: null },
          account: { uid: 'tg_777', telegramId: '777', displayName: 'Tester', name: 'Tester', username: 'tester', photoUrl: null, createdAt: new Date().toISOString() },
        }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      if (url === '/api/profile/reset' && headers.get('Authorization') === `Bearer ${refreshedToken}`) {
        return new Response(JSON.stringify({
          ok: true,
          profile: {
            uid: 'tg_777',
            displayName: 'Tester',
            totalSini: 0,
            totalRekebots: 0,
            bestScore: 0,
            bestDistance: 0,
            runsCompleted: 0,
            selectedRunner: 'abebe',
            unlockedRunners: ['abebe'],
            completedMissionIds: [],
            missionStats: { totalDistance: 0, totalSini: 0, totalRekebots: 0, totalPowerups: 0, totalSlides: 0, totalJumps: 0, bestRunScore: 0 },
            powerUpLevels: { buna_magnet: 0, jebena_boost: 0, teff_shield: 0 },
            upgrades: { multiplierSiniTier: 0, surpriseBoxCadenceTier: 0, powerUpAbundanceTier: 0 },
            freeSurpriseBoxes: 0,
          },
        }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }) as typeof fetch;

    const ping = await fetchWithTimeout('/api/ping', { method: 'POST' }, 500);
    assert.equal(ping.status, 200);
    assert.equal(calls[0].auth, `Bearer ${initialToken}`);
    assert.equal(calls[0].creds, 'include');
    assert.equal(calls[0].xrw, 'BunaBolt');
    assert.ok(calls[0].initData?.includes('hash='));

    const fresh = await resetProgressProfile('tg_777', 'Tester');
    assert.equal(fresh.bestScore, 0);
    assert.equal(fresh.totalSini, 0);
    assert.equal(fresh.totalRekebots, 0);
    assert.equal(fresh.runsCompleted, 0);
    assert.deepEqual(fresh.upgrades, {
      multiplierSiniTier: 0,
      surpriseBoxCadenceTier: 0,
      powerUpAbundanceTier: 0,
    });
    assert.deepEqual(calls.slice(1).map((c) => c.url), [
      '/api/profile/reset',
      '/api/auth/telegram/verify',
      '/api/profile/reset',
    ]);
    assert.equal(calls[3].auth, `Bearer ${refreshedToken}`);
  } finally {
    clearActiveAuthToken();
    globalThis.fetch = prevFetch;
    if (prevWindow) Object.defineProperty(globalThis, 'window', prevWindow);
    else delete (globalThis as { window?: unknown }).window;
    if (prevStorage) Object.defineProperty(globalThis, 'localStorage', prevStorage);
    else delete (globalThis as { localStorage?: Storage }).localStorage;
    if (prevSessionStorage) Object.defineProperty(globalThis, 'sessionStorage', prevSessionStorage);
    else delete (globalThis as { sessionStorage?: Storage }).sessionStorage;
  }
});

test('HMAC signed session tokens survive memory & persisted session loss, reject tampered/expired/revoked tokens with clear reason codes', () => {
  const user = {
    uid: 'tg_554433221',
    telegramId: '554433221',
    displayName: 'Signed Token Runner',
    username: 'signed_runner',
    photoUrl: null,
  };
  const signedToken = createSignedSessionToken(user, 60_000);
  assert.ok(signedToken.startsWith('v1.'));
  assert.equal(extractBearerToken(`Bearer ${signedToken}`), signedToken);

  try {
    // Even without calling saveSessionUser (simulating container restart / .data wipe), signed token verifies!
    const verified = getSessionUserDetailed(signedToken);
    assert.equal(verified.user?.uid, 'tg_554433221');
    assert.equal(verified.user?.username, 'signed_runner');
    assert.equal(verified.user ? verified.via : null, 'signed_token');

    // Tampered signature rejected
    const tampered = `${signedToken.slice(0, -4)}0000`;
    const tamperedResult = getSessionUserDetailed(tampered);
    assert.equal(tamperedResult.user, null);
    if (!tamperedResult.user) {
      assert.equal(tamperedResult.reason, 'token_signature_invalid');
    }

    // Expired signed token rejected
    const expiredToken = createSignedSessionToken(user, -1000);
    const expiredResult = getSessionUserDetailed(expiredToken);
    assert.equal(expiredResult.user, null);
    if (!expiredResult.user) {
      assert.equal(expiredResult.reason, 'token_expired');
    }

    // Missing and malformed tokens report exact reasons
    const missingResult = getSessionUserDetailed('');
    assert.equal(missingResult.user, null);
    if (!missingResult.user) {
      assert.equal(missingResult.reason, 'missing_token');
    }
    const malformedResult = getSessionUserDetailed('v1.not_valid_token');
    assert.equal(malformedResult.user, null);
    if (!malformedResult.user) {
      assert.equal(malformedResult.reason, 'token_malformed');
    }

    // Revoking via deleteSessionUser invalidates the signed token across memory clears
    saveSessionUser(signedToken, user);
    deleteSessionUser(signedToken);
    const g = globalThis as typeof globalThis & { __oauthSessions?: Map<string, unknown> };
    g.__oauthSessions?.clear();
    const revokedResult = getSessionUserDetailed(signedToken);
    assert.equal(revokedResult.user, null);
    if (!revokedResult.user) {
      assert.equal(revokedResult.reason, 'token_revoked');
    }
  } finally {
    deleteSessionUser(signedToken);
  }
});

test('resetProgressProfile re-hydrates Bearer token via /api/auth/status after reload when active token is null', async () => {
  const prevFetch = globalThis.fetch;
  const prevWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const prevStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const prevSessionStorage = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage');

  const mem = new Map<string, string>();
  const fakeStorage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => { mem.set(k, v); },
    removeItem: (k: string) => { mem.delete(k); },
    clear: () => mem.clear(),
    key: () => null,
    get length() { return mem.size; },
  } as Storage;

  const recoveredToken = `v1.${'c'.repeat(40)}.${'d'.repeat(64)}`;
  const calls: Array<{ url: string; auth: string | null; initData: string | null }> = [];

  try {
    clearActiveAuthToken();
    Object.defineProperty(globalThis, 'localStorage', { value: fakeStorage, configurable: true, writable: true });
    Object.defineProperty(globalThis, 'sessionStorage', { value: fakeStorage, configurable: true, writable: true });
    Object.defineProperty(globalThis, 'window', {
      value: {
        location: { origin: 'https://example.test' },
        Telegram: {
          WebApp: {
            platform: 'ios',
            initData: 'auth_date=1700000000&user=%7B%22id%22%3A888%7D&hash=' + '1'.repeat(64),
            initDataUnsafe: { user: { id: 888, first_name: 'ReloadTester' } },
          },
        },
        dispatchEvent: () => true,
      },
      configurable: true,
      writable: true,
    });

    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      const headers = new Headers(init?.headers);
      calls.push({
        url,
        auth: headers.get('Authorization'),
        initData: headers.get('X-Telegram-Init-Data'),
      });
      if (url === '/api/auth/status') {
        return new Response(
          JSON.stringify({
            connected: true,
            user: { uid: 'tg_888', telegramId: '888', displayName: 'ReloadTester', username: 'reload_tester', photoUrl: null },
            sessionToken: recoveredToken,
            configured: true,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url === '/api/profile/reset') {
        assert.equal(headers.get('Authorization'), `Bearer ${recoveredToken}`);
        assert.equal(headers.get('X-Requested-With'), 'BunaBolt');
        return new Response(
          JSON.stringify({
            ok: true,
            profile: {
              uid: 'tg_888',
              displayName: 'ReloadTester',
              totalSini: 0,
              totalRekebots: 0,
              bestScore: 0,
              bestDistance: 0,
              runsCompleted: 0,
              selectedRunner: 'abebe',
              unlockedRunners: ['abebe'],
              completedMissionIds: [],
              missionStats: { totalDistance: 0, totalSini: 0, totalRekebots: 0, totalPowerups: 0, totalSlides: 0, totalJumps: 0, bestRunScore: 0 },
              powerUpLevels: { buna_magnet: 0, jebena_boost: 0, teff_shield: 0 },
              upgrades: { multiplierSiniTier: 0, surpriseBoxCadenceTier: 0, powerUpAbundanceTier: 0 },
              freeSurpriseBoxes: 0,
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(JSON.stringify({ ok: false }), { status: 404 });
    }) as typeof fetch;

    const reset = await resetProgressProfile('tg_888', 'ReloadTester');
    assert.equal(reset.bestScore, 0);
    assert.equal(getActiveAuthToken(), recoveredToken);
    assert.deepEqual(
      calls.map((c) => c.url),
      ['/api/auth/status', '/api/profile/reset'],
    );
    assert.equal(calls[0].auth, null);
    assert.equal(calls[1].auth, `Bearer ${recoveredToken}`);
    assert.ok(calls[1].initData?.includes('hash='));
  } finally {
    clearActiveAuthToken();
    globalThis.fetch = prevFetch;
    if (prevWindow) Object.defineProperty(globalThis, 'window', prevWindow);
    else delete (globalThis as { window?: unknown }).window;
    if (prevStorage) Object.defineProperty(globalThis, 'localStorage', prevStorage);
    else delete (globalThis as { localStorage?: Storage }).localStorage;
    if (prevSessionStorage) Object.defineProperty(globalThis, 'sessionStorage', prevSessionStorage);
    else delete (globalThis as { sessionStorage?: Storage }).sessionStorage;
  }
});

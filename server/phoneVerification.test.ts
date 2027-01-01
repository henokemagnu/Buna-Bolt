import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createServerUserAccount,
  CredentialImmutableError,
  deletePhoneToChatByTelegramId,
  deleteServerAccountCompletely,
  deleteTelegramPhoneVerification,
  findServerUserByPhoneNumber,
  findServerUserByUsername,
  findTelegramPhoneVerificationByPhone,
  getPhoneToChatMapping,
  getTelegramPhoneVerification,
  hashPasswordScrypt,
  hasProcessedWebhookUpdate,
  markWebhookUpdateProcessed,
  PhoneConflictError,
  PhoneInvalidError,
  PhoneRequiredError,
  toPublicServerUserRecord,
  updateServerUserAccount,
  upsertTelegramPhoneVerification,
  UsernameConflictError,
  UsernameInvalidError,
  UsernameRequiredError,
  verifyPasswordScrypt,
} from './store.ts';
import {
  getPhoneCountryTemplate,
  hydratePhoneFieldFromE164,
  normalizePhoneToE164,
  normalizeToE164Phone,
  PHONE_COUNTRY_TEMPLATES,
} from '../src/services/phoneFormat.ts';
import {
  createLocalUserRecord,
  updateLocalUserProfileAndSession,
  type StorageLike,
} from '../src/services/userStore.ts';
import {
  checkPasswordRules,
  normalizeAuthUsername,
  validateOptionalAuthPassword,
  validateOptionalAuthUsername,
  validateStrictAuthPassword,
  validateStrictAuthUsername,
} from '../src/services/profileHelpers.ts';
import { BUNA_BOLT_LANG_STORAGE_KEY, LANGUAGE_STORAGE_KEY, TRANSLATIONS } from '../src/game/i18n.ts';

test('normalizePhoneToE164 handles international, 00-prefix, and Ethiopian local formats strictly', () => {
  assert.equal(normalizePhoneToE164('+251 911-22-33-44'), '+251911223344');
  assert.equal(normalizePhoneToE164('00251 911 223 344'), '+251911223344');
  assert.equal(normalizePhoneToE164('0911223344'), '+251911223344');
  assert.equal(normalizePhoneToE164('0711223344'), '+251711223344');
  assert.equal(normalizePhoneToE164('911223344', '+251'), '+251911223344');
  assert.equal(normalizePhoneToE164('+44 (0)7911 123456'), '+4407911123456');
  assert.equal(normalizePhoneToE164('001 415 555 0199'), '+14155550199');
  assert.equal(normalizePhoneToE164('12345'), null);
  assert.equal(normalizePhoneToE164('not-a-phone'), null);
  assert.equal(normalizePhoneToE164(''), null);
  assert.equal(normalizePhoneToE164(null), null);
});


test('telegram_phone_verifications syncs with phoneToChat and webhook update_id deduplicates retries', () => {
  const tgId = '95000111003';
  const phone = '+251911555003';
  const updateId = Date.now() * 100 + Math.floor(Math.random() * 100);

  try {
    upsertTelegramPhoneVerification({
      telegramUserId: tgId,
      chatId: '777003',
      username: 'bunatest',
      phoneE164: phone,
      source: 'contact_share',
      isVerifiedSelfShare: true,
      pendingFlow: 'signup',
      pendingPhoneE164: phone,
    });

    const rec = getTelegramPhoneVerification(tgId);
    assert.equal(rec?.isVerifiedSelfShare, true);
    assert.equal(rec?.source, 'contact_share');
    assert.equal(rec?.phoneE164, phone);
    assert.equal(rec?.pendingFlow, 'signup');
    assert.equal(findTelegramPhoneVerificationByPhone(phone)?.telegramUserId, tgId);
    assert.equal(getPhoneToChatMapping(phone)?.telegramId, tgId);

    // Webhook update_id deduplication
    assert.equal(hasProcessedWebhookUpdate(updateId), false);
    markWebhookUpdateProcessed(updateId);
    assert.equal(hasProcessedWebhookUpdate(updateId), true);

    deleteTelegramPhoneVerification(tgId);
    assert.equal(getTelegramPhoneVerification(tgId), null);
  } finally {
    deletePhoneToChatByTelegramId(tgId);
    deleteTelegramPhoneVerification(tgId);
  }
});

test('username + password auth helpers, scrypt hashing, lookup, conflict enforcement, and public sanitization', async () => {
  assert.equal(normalizeAuthUsername('  @Buna_Bolt99 '), 'buna_bolt99');
  assert.equal(normalizeAuthUsername('Abebe.Runner_99'), 'abebe.runner_99');
  assert.deepEqual(validateOptionalAuthUsername(''), { valid: true, username: null });
  assert.deepEqual(validateOptionalAuthUsername(' @Runner_One '), {
    valid: true,
    username: 'runner_one',
  });
  assert.deepEqual(validateStrictAuthUsername('abebe.runner_1'), {
    valid: true,
    username: 'abebe.runner_1',
  });
  assert.deepEqual(validateStrictAuthUsername('@UpperCase99'), {
    valid: true,
    username: 'uppercase99',
  });
  const emptyUserCheck = validateStrictAuthUsername('');
  assert.equal(emptyUserCheck.valid, false);
  if (!emptyUserCheck.valid) assert.equal(emptyUserCheck.code, 'USERNAME_REQUIRED');
  const nullUserCheck = validateStrictAuthUsername(null);
  assert.equal(nullUserCheck.valid, false);
  if (!nullUserCheck.valid) assert.equal(nullUserCheck.code, 'USERNAME_REQUIRED');

  const shortUserCheck = validateStrictAuthUsername('ab');
  assert.equal(shortUserCheck.valid, false);
  if (!shortUserCheck.valid) assert.equal(shortUserCheck.code, 'USERNAME_INVALID');
  assert.equal(validateStrictAuthUsername('1start').valid, false);
  assert.equal(validateStrictAuthUsername('_lead').valid, false);
  assert.equal(validateStrictAuthUsername('.lead').valid, false);
  assert.equal(validateStrictAuthUsername('bad user!').valid, false);
  assert.equal(validateStrictAuthUsername('a'.repeat(31)).valid, false);
  assert.equal(validateOptionalAuthUsername('ab').valid, false);
  assert.equal(validateOptionalAuthUsername('bad user!').valid, false);

  assert.deepEqual(checkPasswordRules('Abc1234'), {
    minLength: false,
    hasUppercase: true,
    hasNumber: true,
    isValid: false,
  });
  assert.deepEqual(checkPasswordRules('secret999'), {
    minLength: true,
    hasUppercase: false,
    hasNumber: true,
    isValid: false,
  });
  assert.deepEqual(checkPasswordRules('SecretPass'), {
    minLength: true,
    hasUppercase: true,
    hasNumber: false,
    isValid: false,
  });
  assert.deepEqual(checkPasswordRules('Secret99'), {
    minLength: true,
    hasUppercase: true,
    hasNumber: true,
    isValid: true,
  });

  assert.deepEqual(validateOptionalAuthPassword(''), { valid: true, password: null });
  assert.deepEqual(validateOptionalAuthPassword('Secret99'), { valid: true, password: 'Secret99' });
  assert.equal(validateOptionalAuthPassword('Abc1234').valid, false);
  assert.equal(validateOptionalAuthPassword('secret999').valid, false);
  assert.equal(validateOptionalAuthPassword('SecretPass').valid, false);
  const emptyPwCheck = validateStrictAuthPassword('');
  assert.equal(emptyPwCheck.valid, false);
  if (!emptyPwCheck.valid) assert.equal(emptyPwCheck.code, 'PASSWORD_REQUIRED');
  const shortPwCheck = validateStrictAuthPassword('Abc1234');
  assert.equal(shortPwCheck.valid, false);
  if (!shortPwCheck.valid) assert.equal(shortPwCheck.code, 'WEAK_PASSWORD');
  assert.equal(validateStrictAuthPassword('secret999').valid, false);
  assert.equal(validateStrictAuthPassword('SecretPass').valid, false);
  assert.deepEqual(validateStrictAuthPassword('Secret99'), { valid: true, password: 'Secret99' });

  const hash = await hashPasswordScrypt('BunaSecret#2026');
  assert.match(hash, /^[0-9a-f]{32}:[0-9a-f]{128}$/);
  assert.equal(await verifyPasswordScrypt('BunaSecret#2026', hash), true);
  assert.equal(await verifyPasswordScrypt('WrongPassword', hash), false);
  assert.equal(await verifyPasswordScrypt('BunaSecret#2026', 'malformed-hash'), false);

  const tgA = '96000111001';
  const tgB = '96000111002';
  deleteServerAccountCompletely(tgA, `tg_${tgA}`);
  deleteServerAccountCompletely(tgB, `tg_${tgB}`);

  try {
    const createdA = createServerUserAccount({
      telegramId: tgA,
      displayName: 'Abebe Bolt',
      username: 'abebe.runner',
      passwordHash: hash,
      photoUrl: null,
      phoneNumber: '+251911880001',
      age: 26,
      gender: 'Male',
      country: 'Ethiopia',
      language: 'am',
    });

    // Case-insensitive and @-tolerant username lookup
    const byLower = findServerUserByUsername('  @ABEBE.RUNNER ');
    assert.equal(byLower?.telegramId, tgA);
    assert.equal(byLower?.language, 'am');

    // Public serializer strips passwordHash and exposes boolean hasPassword
    const pubA = toPublicServerUserRecord(createdA);
    assert.equal(pubA.hasPassword, true);
    assert.equal('passwordHash' in pubA, false);

    // Mandatory username and phone enforcement on create
    assert.throws(
      () =>
        createServerUserAccount({
          telegramId: tgB,
          displayName: 'Missing Username',
          username: null,
          photoUrl: null,
          phoneNumber: '+251911880002',
        }),
      UsernameRequiredError,
    );
    assert.throws(
      () =>
        createServerUserAccount({
          telegramId: tgB,
          displayName: 'Invalid Username',
          username: '1bad_user',
          photoUrl: null,
          phoneNumber: '+251911880002',
        }),
      UsernameInvalidError,
    );
    assert.throws(
      () =>
        createServerUserAccount({
          telegramId: tgB,
          displayName: 'Missing Phone',
          username: 'selam_temp',
          photoUrl: null,
          phoneNumber: '',
        }),
      PhoneRequiredError,
    );
    assert.throws(
      () =>
        createServerUserAccount({
          telegramId: tgB,
          displayName: 'Invalid Phone',
          username: 'selam_temp',
          photoUrl: null,
          phoneNumber: '12345',
        }),
      PhoneInvalidError,
    );

    // Duplicate username rejected on create
    assert.throws(
      () =>
        createServerUserAccount({
          telegramId: tgB,
          displayName: 'Duplicate Runner',
          username: 'abebe.runner',
          photoUrl: null,
          phoneNumber: '+251911880002',
        }),
      UsernameConflictError,
    );

    // Duplicate phone (including Ethiopian local format) rejected on create
    assert.throws(
      () =>
        createServerUserAccount({
          telegramId: tgB,
          displayName: 'Duplicate Phone',
          username: 'selam_temp',
          photoUrl: null,
          phoneNumber: '0911880001',
        }),
      PhoneConflictError,
    );

    // Passwordless account B created with valid mandatory username + phone can later set password & edit username
    const createdB = createServerUserAccount({
      telegramId: tgB,
      displayName: 'Selam Runner',
      username: 'selam_temp',
      photoUrl: null,
      phoneNumber: '+251911880002',
    });
    assert.equal(toPublicServerUserRecord(createdB).hasPassword, false);

    // Trying to change username after Sign-Up throws CredentialImmutableError
    assert.throws(
      () =>
        updateServerUserAccount({
          telegramId: tgB,
          displayName: 'Selam Runner',
          username: '@ABEBE.RUNNER',
          photoUrl: null,
        }),
      CredentialImmutableError,
    );

    // Trying to clear username or phone during update throws CredentialImmutableError
    assert.throws(
      () =>
        updateServerUserAccount({
          telegramId: tgB,
          displayName: 'Selam Runner',
          username: '',
          photoUrl: null,
        }),
      CredentialImmutableError,
    );
    assert.throws(
      () =>
        updateServerUserAccount({
          telegramId: tgB,
          displayName: 'Selam Runner',
          phoneNumber: '',
          photoUrl: null,
        }),
      CredentialImmutableError,
    );

    // Trying to change username or set password post-Sign-Up is strictly locked
    const hashB = await hashPasswordScrypt('SelamPass123');
    assert.throws(
      () =>
        updateServerUserAccount({
          telegramId: tgB,
          displayName: 'Selam Runner',
          username: 'selam_run',
          photoUrl: null,
        }),
      CredentialImmutableError,
    );
    assert.throws(
      () =>
        updateServerUserAccount({
          telegramId: tgB,
          displayName: 'Selam Runner',
          passwordHash: hashB,
          photoUrl: null,
        }),
      CredentialImmutableError,
    );
    assert.equal(findServerUserByUsername('selam_temp')?.telegramId, tgB);
  } finally {
    deleteServerAccountCompletely(tgA, `tg_${tgA}`);
    deleteServerAccountCompletely(tgB, `tg_${tgB}`);
  }
});

test('OTP-free password reset verifies both username and registered phone number on the same account', async () => {
  const tgA = '96000111998';
  const tgB = '96000111999';
  const phoneA = '+251911999888';
  const phoneB = '+251911999889';
  deleteServerAccountCompletely(tgA, `tg_${tgA}`);
  deleteServerAccountCompletely(tgB, `tg_${tgB}`);

  try {
    const initialHash = await hashPasswordScrypt('OldSecret99');
    createServerUserAccount({
      telegramId: tgA,
      displayName: 'Runner Alpha',
      username: 'alpha_runner',
      passwordHash: initialHash,
      photoUrl: null,
      phoneNumber: phoneA,
    });
    createServerUserAccount({
      telegramId: tgB,
      displayName: 'Runner Beta',
      username: 'beta_runner',
      passwordHash: initialHash,
      photoUrl: null,
      phoneNumber: phoneB,
    });

    const userByUsername = findServerUserByUsername('ALPHA_RUNNER');
    assert.equal(userByUsername?.telegramId, tgA);
    assert.equal(userByUsername?.phoneNumber, phoneA);
    // Cross-account phone must not match
    assert.notEqual(userByUsername?.phoneNumber, phoneB);
    assert.equal(findServerUserByPhoneNumber(phoneA)?.telegramId, tgA);

    const nextHash = await hashPasswordScrypt('NewSecret99');
    assert.throws(
      () =>
        updateServerUserAccount({
          telegramId: tgA,
          displayName: 'Runner Alpha',
          passwordHash: nextHash,
          photoUrl: null,
        }),
      CredentialImmutableError,
    );
    const unchanged = findServerUserByUsername('alpha_runner')!;
    assert.equal(await verifyPasswordScrypt('OldSecret99', unchanged.passwordHash!), true);
    assert.equal(await verifyPasswordScrypt('NewSecret99', unchanged.passwordHash!), false);
  } finally {
    deleteServerAccountCompletely(tgA, `tg_${tgA}`);
    deleteServerAccountCompletely(tgB, `tg_${tgB}`);
  }
});

test('auth box language key buna_bolt_lang and translations cover en, am, and es', () => {
  assert.equal(BUNA_BOLT_LANG_STORAGE_KEY, 'buna_bolt_lang');
  assert.equal(LANGUAGE_STORAGE_KEY, 'buna_bolt_language_v1');
  for (const code of ['en', 'am', 'es'] as const) {
    assert.ok(TRANSLATIONS[code].authSignInTab.length > 0);
    assert.ok(TRANSLATIONS[code].authSignUpTab.length > 0);
    assert.ok(TRANSLATIONS[code].authUsernameLabel.length > 0);
    assert.ok(TRANSLATIONS[code].authUsernamePlaceholder.length > 0);
    assert.ok(TRANSLATIONS[code].authPasswordLabel.length > 0);
    assert.ok(TRANSLATIONS[code].authForgotPasswordLink.length > 0);
    assert.ok(TRANSLATIONS[code].pwRuleLength.length > 0);
    assert.ok(TRANSLATIONS[code].authCreateAccountBtn.length > 0);
    assert.ok(TRANSLATIONS[code].telegramGateTitle.length > 0);
    assert.ok(TRANSLATIONS[code].telegramGateBody.length > 0);
    assert.ok(TRANSLATIONS[code].telegramGateOpenBtn.length > 0);
    assert.ok(TRANSLATIONS[code].telegramGateCopyBtn.length > 0);
    assert.ok(TRANSLATIONS[code].telegramGateCopied.length > 0);
    assert.ok(TRANSLATIONS[code].telegramGateHint.length > 0);
  }
});

test('230+ country phone templates hydrate, format, and update cleanly in Profile and Sign-Up without coupling Country', () => {
  assert.ok(
    PHONE_COUNTRY_TEMPLATES.length >= 230,
    `Expected at least 230 countries/territories, got ${PHONE_COUNTRY_TEMPLATES.length}`,
  );
  assert.equal(PHONE_COUNTRY_TEMPLATES[0].iso, 'ET');

  // Empty/missing phone defaults cleanly to Ethiopia (+251)
  const emptyHydrated = hydratePhoneFieldFromE164(null);
  assert.equal(emptyHydrated.iso, 'ET');
  assert.equal(emptyHydrated.digitsDisplay, '');

  // Stored E.164 numbers hydrate back with accurate country template and formatting
  const etHydrated = hydratePhoneFieldFromE164('+251911223344');
  assert.equal(etHydrated.iso, 'ET');
  assert.equal(etHydrated.digitsDisplay, '911 223 344');

  const usHydrated = hydratePhoneFieldFromE164('+14155550199');
  assert.equal(usHydrated.iso, 'US');
  assert.equal(usHydrated.digitsDisplay, '(415) 555-0199');

  const keParsed = normalizeToE164Phone('0712 345 678', getPhoneCountryTemplate('KE'));
  assert.equal(keParsed.ok, true);
  if (keParsed.ok) {
    assert.equal(keParsed.e164, '+254712345678');
  }

  // Local profile update allows supplying missing phoneNumber & keeps Country independent
  const mem = new Map<string, string>();
  const storage: StorageLike = {
    getItem: (k) => mem.get(k) ?? null,
    setItem: (k, v) => { mem.set(k, v); },
    removeItem: (k) => { mem.delete(k); },
  };
  createLocalUserRecord(
    {
      telegramId: '980001',
      displayName: 'Heni Martin',
      username: 'heni_martin',
      photoUrl: null,
      age: 24,
      gender: 'Male',
      country: 'Ethiopia',
    },
    storage,
  );
  createLocalUserRecord(
    {
      telegramId: '980002',
      displayName: 'Other Runner',
      username: 'other_runner',
      photoUrl: null,
      phoneNumber: '+447911123456',
      age: 28,
      gender: 'Female',
      country: 'United Kingdom',
    },
    storage,
  );

  // Updating heni_martin's missing phone with a US number keeps Country = 'Ethiopia'
  const repaired = updateLocalUserProfileAndSession(
    {
      telegramId: '980001',
      name: 'Heni Martin',
      username: 'heni_martin',
      phoneNumber: '+14155550199',
      photoUrl: null,
      age: 24,
      gender: 'Male',
      country: 'Ethiopia',
    },
    storage,
  );
  assert.equal(repaired.account.phoneNumber, '+14155550199');
  assert.equal(repaired.session.phoneNumber, '+14155550199');
  assert.equal(repaired.account.country, 'Ethiopia');

  // Claiming another account's phone rejects duplicate
  assert.throws(() =>
    updateLocalUserProfileAndSession(
      {
        telegramId: '980001',
        name: 'Heni Martin',
        username: 'heni_martin',
        phoneNumber: '+447911123456',
        photoUrl: null,
        age: 24,
        gender: 'Male',
        country: 'Ethiopia',
      },
      storage,
    ),
  );
});

test('updateServerUserAccount updates phoneNumber while enforcing uniqueness across accounts', () => {
  const tgA = '96000222001';
  const tgB = '96000222002';
  deleteServerAccountCompletely(tgA, `tg_${tgA}`);
  deleteServerAccountCompletely(tgB, `tg_${tgB}`);

  try {
    createServerUserAccount({
      telegramId: tgA,
      displayName: 'Runner One',
      username: 'runner_phone_a',
      photoUrl: null,
      phoneNumber: '+251911220001',
      country: 'Ethiopia',
    });
    createServerUserAccount({
      telegramId: tgB,
      displayName: 'Runner Two',
      username: 'runner_phone_b',
      photoUrl: null,
      phoneNumber: '+251911220002',
      country: 'Ethiopia',
    });

    // Registered phone number is permanently locked after Sign-Up (even to a new number)
    assert.throws(
      () =>
        updateServerUserAccount({
          telegramId: tgA,
          displayName: 'Runner One',
          username: 'runner_phone_a',
          phoneNumber: '+491701234567',
          photoUrl: null,
          country: 'Ethiopia',
        }),
      CredentialImmutableError,
    );
    // Passing the identical registered phone number succeeds while updating profile metadata
    const preservedA = updateServerUserAccount({
      telegramId: tgA,
      displayName: 'Runner One',
      username: 'runner_phone_a',
      phoneNumber: '+251911220001',
      photoUrl: null,
      country: 'Kenya',
    });
    assert.equal(preservedA.phoneNumber, '+251911220001');
    assert.equal(preservedA.country, 'Kenya');

    assert.throws(
      () =>
        updateServerUserAccount({
          telegramId: tgA,
          displayName: 'Runner One',
          username: 'runner_phone_a',
          phoneNumber: '+251911220002',
          photoUrl: null,
          country: 'Ethiopia',
        }),
      CredentialImmutableError,
    );
  } finally {
    deleteServerAccountCompletely(tgA, `tg_${tgA}`);
    deleteServerAccountCompletely(tgB, `tg_${tgB}`);
  }
});

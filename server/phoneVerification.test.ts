import test from 'node:test';
import assert from 'node:assert/strict';
import {
  deleteOtpCodeRecord,
  deletePhoneToChatByTelegramId,
  deleteTelegramPhoneVerification,
  findTelegramPhoneVerificationByPhone,
  getOtpCodeRecord,
  getPhoneToChatMapping,
  getTelegramPhoneVerification,
  hasProcessedWebhookUpdate,
  markWebhookUpdateProcessed,
  upsertTelegramPhoneVerification,
} from './store.ts';
import {
  getActiveOtpMeta,
  issueAndSendOtp,
  looksLikePhoneNumber,
  normalizePhoneToE164,
  OTP_MAX_ATTEMPTS,
  OTP_TTL_MS,
  verifyStoredOtp,
} from './telegram/phoneVerification.ts';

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

test('looksLikePhoneNumber distinguishes DM phone numbers from commands and text', () => {
  assert.equal(looksLikePhoneNumber('+251911223344'), true);
  assert.equal(looksLikePhoneNumber('0911 223 344'), true);
  assert.equal(looksLikePhoneNumber('00251911223344'), true);
  assert.equal(looksLikePhoneNumber('/start verify'), false);
  assert.equal(looksLikePhoneNumber('hello buna bolt'), false);
  assert.equal(looksLikePhoneNumber('1234'), false);
});

test('issueAndSendOtp hashes OTP, removes keyboard, enforces resend cooldown only, and handles 403/429', async () => {
  const tgId = '95000111001';
  const phone = '+251911555001';
  const baseNow = 1_750_200_000_000;
  let capturedBody: Record<string, unknown> | null = null;
  let capturedCode = '';

  try {
    const okFetch: typeof fetch = async (_url, init) => {
      capturedBody = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
      const txt = String(capturedBody['text'] ?? '');
      const m = txt.match(/(\d{6})/);
      capturedCode = m ? m[1] : '';
      return new Response(
        JSON.stringify({ ok: true, result: { message_id: 4242 } }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    };

    // First send succeeds immediately and removes custom keyboard
    const first = await issueAndSendOtp({
      telegramUserId: tgId,
      chatId: '777001',
      phoneE164: phone,
      reason: 'auto_after_contact',
      botToken: '999:UnitTestToken',
      fetchImpl: okFetch,
      nowMs: baseNow,
    });
    assert.equal(first.ok, true);
    if (first.ok) {
      assert.equal(first.sentAt, baseNow);
      assert.equal(first.expiresAt, baseNow + OTP_TTL_MS);
      assert.equal(first.cooldownSec, 60);
      assert.equal(first.messageId, 4242);
    }
    assert.match(capturedCode, /^\d{6}$/);
    assert.deepEqual(capturedBody?.['reply_markup'], { remove_keyboard: true });
    assert.ok(String(capturedBody?.['text'] ?? '').includes('Valid for 60 seconds'));

    // Stored record contains hash, never plaintext code
    const stored = getOtpCodeRecord(tgId);
    assert.ok(stored);
    assert.equal(stored!.phoneE164, phone);
    assert.notEqual(stored!.codeHash, capturedCode);
    assert.equal(stored!.codeHash.length, 64);
    assert.equal(stored!.consumedAt, null);

    // Manual resend within 60s is blocked by RATE_LIMITED
    const resendBlocked = await issueAndSendOtp({
      telegramUserId: tgId,
      chatId: '777001',
      phoneE164: phone,
      reason: 'resend',
      botToken: '999:UnitTestToken',
      fetchImpl: okFetch,
      nowMs: baseNow + 10_000,
    });
    assert.equal(resendBlocked.ok, false);
    if (!resendBlocked.ok) {
      assert.equal(resendBlocked.reason, 'RATE_LIMITED');
      assert.equal(resendBlocked.retryAfter, 50);
    }

    // Fresh initial_request bypasses resend cooldown
    const freshSend = await issueAndSendOtp({
      telegramUserId: tgId,
      chatId: '777001',
      phoneE164: phone,
      reason: 'initial_request',
      botToken: '999:UnitTestToken',
      fetchImpl: okFetch,
      nowMs: baseNow + 15_000,
    });
    assert.equal(freshSend.ok, true);

    // 403 maps cleanly to BOT_NOT_STARTED
    const forbidden = await issueAndSendOtp({
      telegramUserId: tgId,
      chatId: '777001',
      phoneE164: phone,
      reason: 'initial_request',
      botToken: '999:UnitTestToken',
      fetchImpl: async () =>
        new Response(
          JSON.stringify({ ok: false, description: 'Forbidden: bot was blocked by the user' }),
          { status: 403 },
        ),
      nowMs: baseNow + 20_000,
    });
    assert.equal(forbidden.ok, false);
    if (!forbidden.ok) {
      assert.equal(forbidden.reason, 'BOT_NOT_STARTED');
    }

    // 429 maps cleanly to RATE_LIMITED with Telegram retry_after
    const tooMany = await issueAndSendOtp({
      telegramUserId: tgId,
      chatId: '777001',
      phoneE164: phone,
      reason: 'initial_request',
      botToken: '999:UnitTestToken',
      fetchImpl: async () =>
        new Response(
          JSON.stringify({
            ok: false,
            description: 'Too Many Requests: retry after 12',
            parameters: { retry_after: 12 },
          }),
          { status: 429 },
        ),
      nowMs: baseNow + 25_000,
    });
    assert.equal(tooMany.ok, false);
    if (!tooMany.ok) {
      assert.equal(tooMany.reason, 'RATE_LIMITED');
      assert.equal(tooMany.retryAfter, 12);
    }
  } finally {
    deleteOtpCodeRecord(tgId);
    deletePhoneToChatByTelegramId(tgId);
  }
});

test('verifyStoredOtp enforces single-use consumedAt, 60s expiry, phone matching, and 5-attempt lockout', async () => {
  const tgId = '95000111002';
  const phone = '+251911555002';
  const baseNow = 1_750_210_000_000;
  let capturedCode = '';

  try {
    const captureFetch: typeof fetch = async (_url, init) => {
      const body = JSON.parse(String(init?.body ?? '{}')) as { text?: string };
      const m = String(body.text ?? '').match(/(\d{6})/);
      capturedCode = m ? m[1] : '';
      return new Response(JSON.stringify({ ok: true, result: { message_id: 101 } }), {
        status: 200,
      });
    };

    await issueAndSendOtp({
      telegramUserId: tgId,
      chatId: '777002',
      phoneE164: phone,
      reason: 'initial_request',
      botToken: '999:UnitTestToken',
      fetchImpl: captureFetch,
      nowMs: baseNow,
    });

    assert.equal(getActiveOtpMeta(tgId, phone, baseNow + 5000).active, true);
    assert.equal(getActiveOtpMeta(tgId, phone, baseNow + OTP_TTL_MS).active, false);

    // Wrong phone rejected
    assert.equal(
      verifyStoredOtp({
        telegramUserId: tgId,
        phoneE164: '+251911999999',
        submittedCode: capturedCode,
        nowMs: baseNow + 1000,
      }).ok,
      false,
    );

    // Valid code succeeds once, replay rejected as consumed
    const ok = verifyStoredOtp({
      telegramUserId: tgId,
      phoneE164: phone,
      submittedCode: capturedCode,
      nowMs: baseNow + 2000,
    });
    assert.deepEqual(ok, { ok: true, phoneE164: phone });
    assert.equal(
      verifyStoredOtp({
        telegramUserId: tgId,
        phoneE164: phone,
        submittedCode: capturedCode,
        nowMs: baseNow + 3000,
      }).ok,
      false,
    );
    const consumedCheck = verifyStoredOtp({
      telegramUserId: tgId,
      phoneE164: phone,
      submittedCode: capturedCode,
      nowMs: baseNow + 3000,
    });
    assert.equal(!consumedCheck.ok && consumedCheck.reason, 'consumed');

    // Issue fresh code and verify 5 failed attempts lock it out
    await issueAndSendOtp({
      telegramUserId: tgId,
      chatId: '777002',
      phoneE164: phone,
      reason: 'initial_request',
      botToken: '999:UnitTestToken',
      fetchImpl: captureFetch,
      nowMs: baseNow + 10_000,
    });
    const wrongCode = capturedCode === '000000' ? '111111' : '000000';
    for (let i = 1; i < OTP_MAX_ATTEMPTS; i++) {
      const attempt = verifyStoredOtp({
        telegramUserId: tgId,
        phoneE164: phone,
        submittedCode: wrongCode,
        nowMs: baseNow + 11_000 + i,
      });
      assert.equal(!attempt.ok && attempt.reason, 'mismatch');
    }
    const lockout = verifyStoredOtp({
      telegramUserId: tgId,
      phoneE164: phone,
      submittedCode: wrongCode,
      nowMs: baseNow + 12_000,
    });
    assert.equal(!lockout.ok && lockout.reason, 'too_many_attempts');

    // Even the right code is blocked once locked out
    const blocked = verifyStoredOtp({
      telegramUserId: tgId,
      phoneE164: phone,
      submittedCode: capturedCode,
      nowMs: baseNow + 12_500,
    });
    assert.equal(!blocked.ok && blocked.reason, 'too_many_attempts');

    // Fresh code expires strictly at 60s
    await issueAndSendOtp({
      telegramUserId: tgId,
      chatId: '777002',
      phoneE164: phone,
      reason: 'initial_request',
      botToken: '999:UnitTestToken',
      fetchImpl: captureFetch,
      nowMs: baseNow + 20_000,
    });
    const expired = verifyStoredOtp({
      telegramUserId: tgId,
      phoneE164: phone,
      submittedCode: capturedCode,
      nowMs: baseNow + 20_000 + OTP_TTL_MS,
    });
    assert.equal(!expired.ok && expired.reason, 'expired');
  } finally {
    deleteOtpCodeRecord(tgId);
    deletePhoneToChatByTelegramId(tgId);
  }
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

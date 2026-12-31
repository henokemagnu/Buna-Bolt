import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const TEMP_STORE_PATH = path.join(os.tmpdir(), `buna-bolt-retention-test-${process.pid}.json`);
process.env['BUNA_BOLT_STORE_PATH'] = TEMP_STORE_PATH;
test.after(() => {
  try {
    if (fs.existsSync(TEMP_STORE_PATH)) fs.unlinkSync(TEMP_STORE_PATH);
  } catch {
    // Ignore cleanup errors
  }
});
import {
  compareLeaderboardEntries,
  createServerDefaultProfile,
  createServerUserAccount,
  deleteServerAccountCompletely,
  findServerUserByTelegramId,
  getOrInitServerProfile,
  listInactivityReminderCandidates,
  listServerLeaderboard,
  mergeLeaderboardEntries,
  recordBotChatStart,
  recordServerUserActivity,
  resetServerProfileAndScore,
  saveServerProfile,
  submitServerLeaderboardRun,
} from './store.ts';
import {
  buildInactivityReminderMessage,
  INACTIVITY_THRESHOLD_MS,
  runInactivityReminderSweep,
} from './inactivityReminder.ts';

const DAY_MS = 24 * 60 * 60 * 1000;

function cleanupIds(ids: string[]) {
  for (const id of ids) {
    deleteServerAccountCompletely(id, `tg_${id}`);
  }
}

test('permanent registered accounts survive Reset All Progress and are removed only on explicit Delete Account', () => {
  const tgId = '981000101';
  const uid = `tg_${tgId}`;
  cleanupIds([tgId]);

  try {
    const t0 = Date.UTC(2026, 0, 10, 12, 0, 0);
    const created = createServerUserAccount(
      {
        telegramId: tgId,
        displayName: 'Permanent Runner',
        username: 'perm_runner_101',
        photoUrl: null,
        phoneNumber: '+251911000101',
        country: 'ET',
      },
      t0,
    );
    assert.equal(created.permanent, true);
    assert.equal(created.lastPlayedAtMs, t0);

    submitServerLeaderboardRun(
      uid,
      'Permanent Runner',
      { runId: 'perm_run_001', distance: 1200, multiplier: 2, sini: 50, rekebots: 5, powerups: 1 },
      t0 + 1000,
    );
    assert.equal(getOrInitServerProfile(uid, 'Permanent Runner').bestScore, 2465);

    // Reset All Progress clears gameplay progress and leaderboard row while preserving permanent account
    const resetMs = t0 + 10 * DAY_MS;
    const resetProfile = resetServerProfileAndScore(uid, 'Permanent Runner', resetMs);
    assert.equal(resetProfile.bestScore, 0);
    assert.equal(resetProfile.totalSini, 0);
    assert.equal(resetProfile.resetAtMs, resetMs);
    assert.equal(findServerUserByTelegramId(tgId)?.permanent, true);
    assert.equal(findServerUserByTelegramId(tgId)?.username, 'perm_runner_101');
    assert.equal(listServerLeaderboard(50).some((e) => e.userId === uid), false);

    // Explicit Delete Account removes user, profile, leaderboard, and bot chat completely
    recordBotChatStart({ chatId: tgId, telegramId: tgId, startedAt: new Date(t0).toISOString() });
    deleteServerAccountCompletely(tgId, uid);
    assert.equal(findServerUserByTelegramId(tgId), null);
  } finally {
    cleanupIds([tgId]);
  }
});

test('stale device cache cannot overwrite newer displayName, runner, or outfit choices or resurrect reset progress', () => {
  const tgId = '981000102';
  const uid = `tg_${tgId}`;
  cleanupIds([tgId]);

  try {
    const t0 = Date.UTC(2026, 1, 1, 10, 0, 0);
    createServerUserAccount(
      {
        telegramId: tgId,
        displayName: 'New Device Name',
        username: 'sync_guard_102',
        photoUrl: null,
        phoneNumber: '+251911000102',
      },
      t0,
    );

    const newerProfile = createServerDefaultProfile(uid, 'New Device Name');
    newerProfile.selectedRunner = 'selam';
    newerProfile.unlockedRunners = ['abebe', 'selam'];
    newerProfile.bestScore = 5000;
    newerProfile.totalSini = 300;
    newerProfile.updatedAtMs = t0 + 5000;
    saveServerProfile(uid, 'New Device Name', newerProfile, t0 + 5000);

    // Stale payload from an older device tries to revert runner/name and lower score
    const staleProfile = createServerDefaultProfile(uid, 'Old Device Name');
    staleProfile.selectedRunner = 'abebe';
    staleProfile.bestScore = 1000;
    staleProfile.totalSini = 40;
    staleProfile.updatedAtMs = t0 + 1000;
    const afterStale = saveServerProfile(uid, 'Old Device Name', staleProfile, t0 + 6000);

    assert.equal(afterStale.displayName, 'New Device Name');
    assert.equal(afterStale.selectedRunner, 'selam');
    assert.equal(afterStale.bestScore, 5000);
    assert.equal(afterStale.totalSini, 300);
    assert.equal(afterStale.updatedAtMs, t0 + 5000);

    // Reset guard prevents pre-reset stale cache from resurrecting wiped progress
    const resetMs = t0 + 20_000;
    resetServerProfileAndScore(uid, 'New Device Name', resetMs);
    const resurrectAttempt = createServerDefaultProfile(uid, 'Ghost Name');
    resurrectAttempt.bestScore = 99999;
    resurrectAttempt.totalSini = 8888;
    resurrectAttempt.updatedAtMs = resetMs - 1000;
    const afterResurrect = saveServerProfile(uid, 'Ghost Name', resurrectAttempt, resetMs + 1000);
    assert.equal(afterResurrect.bestScore, 0);
    assert.equal(afterResurrect.totalSini, 0);
  } finally {
    cleanupIds([tgId]);
  }
});

test('Top 10 leaderboard retains accounts older than 90 days, reconciles profile bestScore, and breaks ties by earliest timestamp', () => {
  const ids = Array.from({ length: 12 }, (_, i) => `9810002${String(i).padStart(2, '0')}`);
  cleanupIds(ids);

  try {
    const oldMs = Date.UTC(2025, 0, 1, 0, 0, 0);
    const nowMs = oldMs + 120 * DAY_MS;

    // Seed 12 registered users with unique scores; top player played 120 days ago
    ids.forEach((tgId, idx) => {
      createServerUserAccount(
        {
          telegramId: tgId,
          displayName: `Runner ${idx}`,
          username: `lb_top_runner_${idx}`,
          photoUrl: null,
          phoneNumber: `+2519110002${String(idx).padStart(2, '0')}`,
        },
        oldMs,
      );
      const distance = 100_000 + (idx === 0 ? 5000 : idx * 100);
      submitServerLeaderboardRun(
        `tg_${tgId}`,
        `Runner ${idx}`,
        { runId: `lb_seed_${idx}`, distance, multiplier: 1, sini: 0, rekebots: 0, powerups: 0 },
        idx === 0 ? oldMs : nowMs,
      );
    });

    const top10 = listServerLeaderboard(10, nowMs);
    assert.equal(top10.length, 10);
    // Registered player #0 from 120 days ago MUST still be #1
    assert.equal(top10[0]?.userId, `tg_${ids[0]}`);
    assert.equal(top10[0]?.score, 105_000);

    // Deterministic tie-breaking: earliest achievement timestamp wins
    const tieA = {
      userId: 'tg_tie_b',
      runnerName: 'Later',
      score: 4000,
      distance: 4000,
      multiplier: 1,
      sini: 0,
      powerups: 0,
      rekebots: 0,
      characterId: 'abebe' as const,
      updatedAtMs: 2000,
    };
    const tieB = {
      ...tieA,
      userId: 'tg_tie_a',
      runnerName: 'Earlier',
      updatedAtMs: 1000,
    };
    assert.ok(compareLeaderboardEntries(tieB, tieA) < 0);
    const merged = mergeLeaderboardEntries([tieA], [tieB], 10, nowMs);
    assert.equal(merged[0]?.userId, 'tg_tie_a');
    assert.equal(merged[1]?.userId, 'tg_tie_b');

    // Profile reconciliation: if a user's profile has a higher bestScore without a leaderboard update,
    // listServerLeaderboard still surfaces it accurately.
    const boostedId = ids[1]!;
    const boostedUid = `tg_${boostedId}`;
    const p = getOrInitServerProfile(boostedUid, 'Runner 1');
    p.bestScore = 200_000;
    p.updatedAtMs = nowMs;
    saveServerProfile(boostedUid, 'Runner 1', p, nowMs);
    const refreshedTop10 = listServerLeaderboard(10, nowMs);
    assert.equal(refreshedTop10[0]?.userId, boostedUid);
    assert.equal(refreshedTop10[0]?.score, 200_000);
  } finally {
    cleanupIds(ids);
  }
});

test('90-day inactivity DM sweep sends reminders, honors 429 retry_after, keeps blocked accounts, and resets on activity', async () => {
  const activeId = '981000301';
  const inactiveSentId = '981000302';
  const inactiveBlockedId = '981000303';
  const inactiveRateLimitedId = '981000304';
  const allIds = [activeId, inactiveSentId, inactiveBlockedId, inactiveRateLimitedId];
  cleanupIds(allIds);

  try {
    const baseMs = Date.UTC(2026, 0, 1, 0, 0, 0);
    const sweepMs = baseMs + INACTIVITY_THRESHOLD_MS + DAY_MS;

    createServerUserAccount(
      { telegramId: activeId, displayName: 'Active', username: 'active_301', photoUrl: null, phoneNumber: '+251911000301' },
      sweepMs - 10 * DAY_MS,
    );
    createServerUserAccount(
      { telegramId: inactiveSentId, displayName: 'Dawit', username: 'inactive_302', photoUrl: null, phoneNumber: '+251911000302' },
      baseMs,
    );
    createServerUserAccount(
      { telegramId: inactiveBlockedId, displayName: 'Blocked', username: 'inactive_303', photoUrl: null, phoneNumber: '+251911000303' },
      baseMs + 1000,
    );
    createServerUserAccount(
      { telegramId: inactiveRateLimitedId, displayName: 'RetryMe', username: 'inactive_304', photoUrl: null, phoneNumber: '+251911000304' },
      baseMs + 2000,
    );
    recordBotChatStart({ chatId: '777302', telegramId: inactiveSentId, startedAt: new Date(baseMs).toISOString() });

    const candidates = listInactivityReminderCandidates(sweepMs, INACTIVITY_THRESHOLD_MS)
      .filter((c) => allIds.includes(c.telegramId));
    assert.deepEqual(
      candidates.map((c) => c.telegramId),
      [inactiveSentId, inactiveBlockedId, inactiveRateLimitedId],
    );
    assert.equal(candidates[0]?.chatId, '777302');
    assert.ok(buildInactivityReminderMessage('Dawit').includes('Buna Bolt'));

    let rlAttempts = 0;
    const sentPayloads: Array<{ chat_id: string; reply_markup?: unknown }> = [];
    const sleepCalls: number[] = [];

    const mockFetch = (async (_url: string | URL | Request, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body || '{}')) as { chat_id: string; reply_markup?: unknown };
      if (body.chat_id === '777302') {
        sentPayloads.push(body);
        return new Response(JSON.stringify({ ok: true, result: { message_id: 1 } }), { status: 200 });
      }
      if (body.chat_id === inactiveBlockedId) {
        return new Response(
          JSON.stringify({ ok: false, description: 'Forbidden: bot was blocked by the user' }),
          { status: 403 },
        );
      }
      if (body.chat_id === inactiveRateLimitedId) {
        rlAttempts += 1;
        if (rlAttempts === 1) {
          return new Response(
            JSON.stringify({ ok: false, description: 'Too Many Requests', parameters: { retry_after: 2 } }),
            { status: 429 },
          );
        }
        sentPayloads.push(body);
        return new Response(JSON.stringify({ ok: true, result: { message_id: 2 } }), { status: 200 });
      }
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }) as typeof fetch;

    const summary = await runInactivityReminderSweep({
      nowMs: sweepMs,
      botToken: '123456:TEST_TOKEN',
      miniAppUrl: 'https://example.com/buna-bolt',
      rateLimitDelayMs: 0,
      sleepImpl: async (ms) => {
        sleepCalls.push(ms);
      },
      fetchImpl: mockFetch,
    });

    assert.equal(summary.sent, 2);
    assert.equal(summary.blocked, 1);
    assert.equal(summary.rateLimited, 0);
    assert.equal(rlAttempts, 2);
    assert.deepEqual(sleepCalls, [2000]);
    assert.equal(sentPayloads.length, 2);

    // Blocked account must remain intact and permanent
    const blockedUser = findServerUserByTelegramId(inactiveBlockedId);
    assert.ok(blockedUser);
    assert.equal(blockedUser?.permanent, true);
    assert.ok(blockedUser?.lastReminderBlockedAt);

    // Re-running sweep in the same inactive cycle must not re-send to already notified/blocked accounts
    const secondSweep = listInactivityReminderCandidates(sweepMs + DAY_MS, INACTIVITY_THRESHOLD_MS)
      .filter((c) => allIds.includes(c.telegramId));
    assert.equal(secondSweep.length, 0);

    // Once the player returns and plays again, reminder eligibility resets for a future 90-day cycle
    recordServerUserActivity(inactiveSentId, sweepMs + 2 * DAY_MS);
    const updatedUser = findServerUserByTelegramId(inactiveSentId);
    assert.equal(updatedUser?.lastInactivityReminderSentAt, undefined);
    const futureCandidates = listInactivityReminderCandidates(
      sweepMs + 2 * DAY_MS + INACTIVITY_THRESHOLD_MS + 1000,
      INACTIVITY_THRESHOLD_MS,
    ).filter((c) => c.telegramId === inactiveSentId);
    assert.equal(futureCandidates.length, 1);
  } finally {
    cleanupIds(allIds);
  }
});

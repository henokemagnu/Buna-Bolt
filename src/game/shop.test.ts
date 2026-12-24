import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getShopPackageById,
  isValidTelegramInvoiceUrl,
  REKEBOT_SHOP_PACKAGES,
  SHOP_PACKAGES,
  SINI_SHOP_PACKAGES,
} from './shop';
import {
  createShopOrder,
  fulfillShopOrder,
  getOrInitServerProfile,
} from '../../server/store';
import { tryOpenTelegramNativeInvoice, type TelegramInvoiceStatus } from '../services/shop';

test('shop catalog separates Sini and Rekebot packs with valid positive Stars prices', () => {
  assert.ok(SINI_SHOP_PACKAGES.length >= 3);
  assert.ok(REKEBOT_SHOP_PACKAGES.length >= 3);
  assert.equal(SINI_SHOP_PACKAGES.length + REKEBOT_SHOP_PACKAGES.length, SHOP_PACKAGES.length);

  assert.deepEqual(
    SINI_SHOP_PACKAGES.map((p) => [p.amount, p.starsPrice]),
    [
      [500, 20],
      [1000, 35],
      [2000, 60],
      [4000, 100],
      [8000, 170],
    ],
  );
  assert.deepEqual(
    REKEBOT_SHOP_PACKAGES.map((p) => [p.amount, p.starsPrice]),
    [
      [5, 50],
      [10, 90],
      [20, 160],
      [40, 290],
      [80, 540],
    ],
  );

  for (const pkg of SHOP_PACKAGES) {
    assert.ok(pkg.amount > 0);
    assert.ok(Number.isInteger(pkg.starsPrice) && pkg.starsPrice > 0);
    assert.equal(getShopPackageById(pkg.id)?.id, pkg.id);
  }
});

test('isValidTelegramInvoiceUrl permits only https://t.me/ URLs', () => {
  assert.equal(isValidTelegramInvoiceUrl('https://t.me/$abc123'), true);
  assert.equal(isValidTelegramInvoiceUrl('https://t.me/mybot?start=inv'), true);
  assert.equal(isValidTelegramInvoiceUrl('http://t.me/$abc123'), false);
  assert.equal(isValidTelegramInvoiceUrl('https://evil.example/$abc123'), false);
  assert.equal(isValidTelegramInvoiceUrl('javascript:alert(1)'), false);
});

test('fulfillShopOrder credits once, rejects mismatches, and blocks charge replays', () => {
  const uid = `tg_shop_test_${Date.now()}`;
  const startProfile = getOrInitServerProfile(uid, 'Shop Tester');
  const orderId = `bb_test_${Date.now()}`;

  createShopOrder({
    orderId,
    uid,
    packageId: 'sini_500',
    starsAmount: 20,
    grantType: 'sini',
    grantAmount: 500,
  });

  // Wrong currency or amount must be rejected without crediting
  const badAmount = fulfillShopOrder({
    orderId,
    telegramChargeId: `chg_bad_${Date.now()}`,
    currency: 'XTR',
    totalAmount: 10,
  });
  assert.equal(badAmount.ok, false);

  const badCurrency = fulfillShopOrder({
    orderId,
    telegramChargeId: `chg_bad_cur_${Date.now()}`,
    currency: 'USD',
    totalAmount: 20,
  });
  assert.equal(badCurrency.ok, false);

  // Valid payment credits exactly once
  const chargeId = `chg_ok_${Date.now()}`;
  const paid = fulfillShopOrder({
    orderId,
    telegramChargeId: chargeId,
    currency: 'XTR',
    totalAmount: 20,
  });
  assert.equal(paid.ok, true);
  assert.equal(paid.profile?.totalSini, startProfile.totalSini + 500);

  // Replay with same charge ID does not double-credit
  const replay = fulfillShopOrder({
    orderId,
    telegramChargeId: chargeId,
    currency: 'XTR',
    totalAmount: 20,
  });
  assert.equal(replay.ok, true);
  assert.equal(replay.alreadyProcessed, true);
  assert.equal(replay.profile?.totalSini, startProfile.totalSini + 500);
});

test('tryOpenTelegramNativeInvoice handles openInvoice callbacks and invoiceClosed events cleanly', () => {
  // Returns false when WebApp.openInvoice is missing
  assert.equal(tryOpenTelegramNativeInvoice('https://t.me/$abc', () => {}, { win: {} }), false);

  // 1. openInvoice callback handles cancelled, failed, and paid once + detaches listener
  for (const terminalStatus of ['cancelled', 'failed', 'paid'] as const) {
    const events: TelegramInvoiceStatus[] = [];
    let attachedListener: ((e: { url?: string; status?: TelegramInvoiceStatus }) => void) | null = null;
    let offCount = 0;

    const opened = tryOpenTelegramNativeInvoice(
      'https://t.me/$inv_1',
      (status) => events.push(status),
      {
        win: {
          Telegram: {
            WebApp: {
              onEvent: (_type, cb) => {
                attachedListener = cb;
              },
              offEvent: (_type, cb) => {
                if (cb === attachedListener) offCount += 1;
              },
              openInvoice: (_url, cb) => {
                cb?.(terminalStatus);
                // Duplicate invoiceClosed event after callback must be ignored
                attachedListener?.({ url: 'https://t.me/$inv_1', status: terminalStatus });
              },
            },
          },
        },
      },
    );

    assert.equal(opened, true);
    assert.deepEqual(events, [terminalStatus]);
    assert.equal(offCount, 1);
  }

  // 2. Handles invoiceClosed event when callback is not invoked directly and ignores unrelated URLs
  const closedEvents: TelegramInvoiceStatus[] = [];
  let listener: ((e: { url?: string; status?: TelegramInvoiceStatus }) => void) | null = null;
  let detached = false;

  const openedViaEvent = tryOpenTelegramNativeInvoice(
    'https://t.me/$inv_2',
    (status) => closedEvents.push(status),
    {
      win: {
        Telegram: {
          WebApp: {
            onEvent: (_type, cb) => {
              listener = cb;
            },
            offEvent: () => {
              detached = true;
            },
            openInvoice: () => {
              // Emits unrelated URL first, then matching cancelled event
              listener?.({ url: 'https://t.me/$other_invoice', status: 'paid' });
              listener?.({ url: 'https://t.me/$inv_2', status: 'cancelled' });
            },
          },
        },
      },
    },
  );

  assert.equal(openedViaEvent, true);
  assert.deepEqual(closedEvents, ['cancelled']);
  assert.equal(detached, true);
});

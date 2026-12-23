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

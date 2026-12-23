import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeLoadingBeans,
  computeLoadingDurationMs,
  GAMEPLAY_HINTS,
  getSiniHeadPose,
  LOADING_BEAN_COUNT,
  MAX_LOADING_DURATION_MS,
  MIN_LOADING_DURATION_MS,
  SINI_EVAPORATION_MS,
} from './loading';

test('loading duration finishes fast on good connections and scales slower on weak/offline networks', () => {
  const fast = computeLoadingDurationMs({
    online: true,
    effectiveType: '4g',
    downlinkMbps: 25,
    rttMs: 25,
    measuredMbps: 30,
    probeLatencyMs: 30,
  });
  const moderate = computeLoadingDurationMs({
    online: true,
    effectiveType: '4g',
    downlinkMbps: 3,
    rttMs: 220,
    measuredMbps: 2.5,
    probeLatencyMs: 260,
  });
  const slow = computeLoadingDurationMs({
    online: true,
    effectiveType: '3g',
    downlinkMbps: 0.7,
    rttMs: 550,
    measuredMbps: 0.6,
    probeLatencyMs: 600,
  });
  const offline = computeLoadingDurationMs({ online: false });

  assert.ok(fast >= MIN_LOADING_DURATION_MS && fast <= 1500);
  assert.ok(moderate >= MIN_LOADING_DURATION_MS && moderate <= MAX_LOADING_DURATION_MS);
  assert.ok(slow >= MIN_LOADING_DURATION_MS && slow <= MAX_LOADING_DURATION_MS);
  assert.equal(offline, MAX_LOADING_DURATION_MS);
  assert.ok(fast < moderate);
  assert.ok(moderate < slow);
});

test('gameplay hints include actionable controls, Auntie, and collectible guidance', () => {
  assert.ok(GAMEPLAY_HINTS.length >= 4);
  for (const hint of GAMEPLAY_HINTS) {
    assert.ok(hint.title.length > 0);
    assert.ok(hint.body.length > 12);
  }
});

test('coffee bean loading bar reveals beans behind tilted Sini and roasts darker from green to espresso', () => {
  const early = computeLoadingBeans(15);
  const earlyVisible = early.filter((b) => b.visible);
  assert.ok(earlyVisible.length >= 1 && earlyVisible.length < LOADING_BEAN_COUNT);

  const mid = computeLoadingBeans(58);
  const midVisible = mid.filter((b) => b.visible);
  assert.ok(midVisible.length > earlyVisible.length);
  // Oldest left-behind bean is noticeably more roasted than the newest bean near the Sini head
  assert.ok(midVisible[0].roastRatio > midVisible[midVisible.length - 1].roastRatio);
  assert.ok(midVisible[midVisible.length - 1].roastRatio < 0.35);

  const done = computeLoadingBeans(100);
  assert.equal(done.filter((b) => b.visible).length, LOADING_BEAN_COUNT);
  for (const bean of done) {
    assert.equal(bean.roastRatio, 1);
  }

  const startPose = getSiniHeadPose(0);
  const midPose = getSiniHeadPose(50);
  const endPose = getSiniHeadPose(100);
  assert.ok(startPose.headPct < midPose.headPct && midPose.headPct < endPose.headPct);
  assert.ok(midPose.tiltDeg < 0);
  assert.equal(SINI_EVAPORATION_MS, 100);
});


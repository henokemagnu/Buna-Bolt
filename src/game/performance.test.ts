import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AdaptiveFpsWatchdog,
  classifyDevicePerformance,
  getProfileForTier,
  loadGraphicsQualityPreference,
  normalizeGraphicsQualityPreference,
  resolveEffectiveProfile,
  saveGraphicsQualityPreference,
} from './performance';
import { LANGUAGE_OPTIONS, TRANSLATIONS } from './i18n';
import { fetchWithTimeout } from '../services/network';
import {
  createDefaultProfile,
  flushPendingCloudSync,
  getPendingProfileSync,
  getQueuedPendingRuns,
  loadCachedLeaderboard,
  queuePendingProfileSync,
  queuePendingRunSubmission,
  saveCachedLeaderboard,
} from '../services/progression';

function installMemoryStorage() {
  const map = new Map<string, string>();
  const mockStorage: Storage = {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    },
  };
  Object.defineProperty(globalThis, 'localStorage', {
    value: mockStorage,
    configurable: true,
    writable: true,
  });
  return map;
}

test('classifyDevicePerformance selects appropriate graphics tiers for software, low, mid, and high hardware', () => {
  const sw = classifyDevicePerformance({
    rendererString: 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device))',
    hardwareConcurrency: 16,
    deviceMemoryGb: 32,
  });
  assert.equal(sw.tier, 'software');
  assert.equal(sw.isSoftwareGl, true);
  assert.equal(sw.shadowsEnabled, false);

  const budgetPhone = classifyDevicePerformance({
    rendererString: 'Mali-G52 MC2',
    hardwareConcurrency: 4,
    deviceMemoryGb: 2,
    viewportWidth: 360,
    viewportHeight: 800,
  });
  assert.equal(budgetPhone.tier, 'low');
  assert.equal(budgetPhone.textureScale, 0.5);
  assert.equal(budgetPhone.shadowMapSize, 512);
  assert.equal(budgetPhone.antialias, false);

  const midLaptop = classifyDevicePerformance({
    rendererString: 'Apple M1',
    hardwareConcurrency: 4,
    deviceMemoryGb: 4,
    viewportWidth: 1280,
    viewportHeight: 720,
  });
  assert.equal(midLaptop.tier, 'mid');
  assert.equal(midLaptop.textureScale, 0.75);

  const desktop = classifyDevicePerformance({
    rendererString: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3070 Direct3D11)',
    hardwareConcurrency: 12,
    deviceMemoryGb: 16,
    viewportWidth: 1920,
    viewportHeight: 1080,
  });
  assert.equal(desktop.tier, 'high');
  assert.equal(desktop.textureScale, 1);
  assert.equal(desktop.shadowMapSize, 1024);
});

test('AdaptiveFpsWatchdog steps down DPR and shadows on sustained frame drops and recovers with hysteresis', () => {
  const high = getProfileForTier('high');
  const watchdog = new AdaptiveFpsWatchdog(high, 2);
  assert.equal(watchdog.getCurrentPixelRatio(), 2);
  assert.equal(watchdog.areShadowsEnabled(), true);

  // Software tier must stay untouched
  const swWatchdog = new AdaptiveFpsWatchdog(getProfileForTier('software'), 2);
  for (let i = 0; i < 80; i++) {
    const res = swWatchdog.recordFrame(0.04, true);
    assert.equal(res.changed, false);
  }

  // Paused frames never downgrade DPR
  for (let i = 0; i < 90; i++) {
    const res = watchdog.recordFrame(0.04, false);
    assert.equal(res.changed, false);
  }

  // Simulate ~30 FPS windows stepping DPR down from 2 -> 1.75 -> 1.5 -> 1.25 -> 1.0, then disabling shadows
  const feedWindow = (fps: number, windows = 1) => {
    const dt = 1 / fps;
    const framesPerWindow = Math.ceil(2.3 * fps);
    let lastUpdate = { changed: false, pixelRatio: watchdog.getCurrentPixelRatio(), shadowsEnabled: watchdog.areShadowsEnabled() };
    for (let w = 0; w < windows; w++) {
      for (let i = 0; i < framesPerWindow; i++) {
        const res = watchdog.recordFrame(dt, true);
        if (res.changed) lastUpdate = res;
      }
    }
    return lastUpdate;
  };

  feedWindow(32, 4);
  assert.equal(watchdog.getCurrentPixelRatio(), 1.0);
  assert.equal(watchdog.areShadowsEnabled(), true);

  // One more severe <36 FPS window hits lowStreak >= 2 at minPixelRatio and disables shadows
  feedWindow(28, 2);
  assert.equal(watchdog.areShadowsEnabled(), false);

  // Sustained 60 FPS past 8s cooldown recovers shadows first, then DPR
  feedWindow(60, 5);
  assert.equal(watchdog.areShadowsEnabled(), true);
  assert.ok(watchdog.getCurrentPixelRatio() > 1.0);

  // applyProfile resets governor dials cleanly when switching preset live
  const lowUpdate = watchdog.applyProfile(getProfileForTier('low'));
  assert.equal(lowUpdate.changed, true);
  assert.equal(lowUpdate.pixelRatio, 1.0);
  assert.equal(lowUpdate.trafficDrawDistance, 120);
  assert.equal(lowUpdate.particleScale, 0.45);
});

test('classifyDevicePerformance respects maxTextureSize and initialFrameTimeMs calibration', () => {
  const smallTex = classifyDevicePerformance({
    rendererString: 'Apple GPU',
    hardwareConcurrency: 8,
    deviceMemoryGb: 8,
    maxTextureSize: 2048,
    viewportWidth: 1280,
    viewportHeight: 720,
  });
  assert.equal(smallTex.tier, 'low');

  const slowInit = classifyDevicePerformance({
    rendererString: 'NVIDIA GeForce RTX 3060',
    hardwareConcurrency: 12,
    deviceMemoryGb: 16,
    maxTextureSize: 8192,
    viewportWidth: 1440,
    viewportHeight: 900,
    initialFrameTimeMs: 26,
  });
  assert.equal(slowInit.tier, 'mid');

  const verySlowInit = classifyDevicePerformance({
    rendererString: 'NVIDIA GeForce RTX 3060',
    hardwareConcurrency: 12,
    deviceMemoryGb: 16,
    maxTextureSize: 8192,
    viewportWidth: 1440,
    viewportHeight: 900,
    initialFrameTimeMs: 36,
  });
  assert.equal(verySlowInit.tier, 'low');
});

test('Graphics quality preference persists safely, keeps software-GL pacing safe, and is localized across all 8 locales', () => {
  installMemoryStorage();
  assert.equal(loadGraphicsQualityPreference(), 'auto');

  saveGraphicsQualityPreference('low');
  assert.equal(loadGraphicsQualityPreference(), 'low');
  assert.equal(normalizeGraphicsQualityPreference('balanced'), 'mid');
  assert.equal(normalizeGraphicsQualityPreference('invalid'), 'auto');

  const swAuto = getProfileForTier('software');
  const swOverridden = resolveEffectiveProfile(swAuto, 'high');
  assert.equal(swOverridden.isSoftwareGl, true);
  assert.equal(swOverridden.pixelRatioCap, 1);
  assert.equal(swOverridden.antialias, false);

  const midAuto = getProfileForTier('mid');
  const lowOverride = resolveEffectiveProfile(midAuto, 'low');
  assert.equal(lowOverride.tier, 'low');
  assert.equal(lowOverride.trafficDensityRatio, 0.5);
  assert.equal(lowOverride.trafficHeadlightPoolEnabled, false);
  assert.equal(lowOverride.backgroundUpdateInterval, 2);

  for (const lang of LANGUAGE_OPTIONS) {
    const t = TRANSLATIONS[lang.code];
    assert.ok(t.graphicsQualityLabel.trim().length > 0, `${lang.code} missing graphicsQualityLabel`);
    assert.ok(t.graphicsAuto.trim().length > 0, `${lang.code} missing graphicsAuto`);
    assert.ok(t.graphicsLow.trim().length > 0, `${lang.code} missing graphicsLow`);
    assert.ok(t.graphicsMid.trim().length > 0, `${lang.code} missing graphicsMid`);
    assert.ok(t.graphicsHigh.trim().length > 0, `${lang.code} missing graphicsHigh`);
  }
});

test('fetchWithTimeout resolves quick requests and rejects timed-out requests', async () => {
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = (async () => new Response(JSON.stringify({ ok: true }), { status: 200 })) as typeof fetch;
    const okResp = await fetchWithTimeout('/api/ping', {}, 500);
    assert.equal(okResp.status, 200);

    globalThis.fetch = ((_input: RequestInfo | URL, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
      })) as typeof fetch;

    await assert.rejects(() => fetchWithTimeout('/api/slow', {}, 25), /timed out/i);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('offline sync queue preserves pending profile and runs until flush succeeds and caches leaderboard', async () => {
  installMemoryStorage();
  const originalFetch = globalThis.fetch;

  try {
    saveCachedLeaderboard([
      {
        userId: 'tg_1',
        runnerName: 'Abebe',
        score: 4200,
        distance: 320,
        multiplier: 2,
        sini: 40,
        powerups: 1,
        rekebots: 2,
        characterId: 'abebe',
        updatedAtMs: Date.now(),
      },
    ]);
    assert.equal(loadCachedLeaderboard().length, 1);

    const profile = {
      ...createDefaultProfile('tg_offline_1', 'Offline Runner'),
      totalSini: 250,
      runsCompleted: 3,
      bestScore: 1800,
    };
    queuePendingProfileSync(profile);
    queuePendingRunSubmission({
      uid: 'tg_offline_1',
      runnerName: 'Offline Runner',
      distance: 150,
      multiplier: 2,
      sini: 30,
      powerups: 1,
      rekebots: 1,
      characterId: 'abebe',
      queuedAt: Date.now(),
    });

    assert.equal(getPendingProfileSync()?.totalSini, 250);
    assert.equal(getQueuedPendingRuns().length, 1);

    // First flush attempt fails (server down) -> queue remains intact
    globalThis.fetch = (async () => new Response('down', { status: 503 })) as typeof fetch;
    const failed = await flushPendingCloudSync('tg_offline_1');
    assert.equal(failed.syncedProfile, false);
    assert.equal(failed.syncedRuns, 0);
    assert.equal(getQueuedPendingRuns().length, 1);

    // Next flush succeeds -> both profile and pending run clear
    const calls: string[] = [];
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      calls.push(String(input));
      return new Response(JSON.stringify({ submitted: true, isNewBest: true }), { status: 200 });
    }) as typeof fetch;

    const ok = await flushPendingCloudSync('tg_offline_1');
    assert.equal(ok.syncedProfile, true);
    assert.equal(ok.syncedRuns, 1);
    assert.equal(getPendingProfileSync(), null);
    assert.equal(getQueuedPendingRuns().length, 0);
    assert.deepEqual(calls, ['/api/profile', '/api/leaderboard']);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

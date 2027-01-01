import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getLocalizedTip,
  LOADING_TIPS,
  LoadingTipCycler,
  normalizeTipLanguage,
  resolveTipLanguage,
  shuffleDeck,
  type LocalizedTipDefinition,
  type SupportedTipLanguage,
} from './loadingTips';
import { GAMEPLAY_HINTS } from './loading';

test('loading tip registry contains 14 curated tips with equal 7:7 banter and mechanics balance', () => {
  assert.equal(LOADING_TIPS.length, 14);

  const banterCount = LOADING_TIPS.filter((t) => t.category === 'banter').length;
  const mechanicsCount = LOADING_TIPS.filter((t) => t.category === 'mechanics').length;
  assert.equal(banterCount, 7);
  assert.equal(mechanicsCount, 7);

  const ids = new Set<string>();
  const supportedLangs: SupportedTipLanguage[] = ['en', 'am', 'es'];

  for (const tip of LOADING_TIPS) {
    assert.ok(tip.id.length > 0);
    assert.ok(!ids.has(tip.id), `Duplicate tip id: ${tip.id}`);
    ids.add(tip.id);

    for (const lang of supportedLangs) {
      const content = tip.translations[lang];
      assert.ok(content, `Missing translation for tip ${tip.id} in ${lang}`);
      assert.ok(content.title.trim().length > 0, `Empty title for ${tip.id} in ${lang}`);
      assert.ok(content.body.trim().length >= 15, `Body too short for ${tip.id} in ${lang}`);

    }
  }
});

test('normalizeTipLanguage maps standard and dialect codes to en, am, and es', () => {
  assert.equal(normalizeTipLanguage('en'), 'en');
  assert.equal(normalizeTipLanguage('en-US'), 'en');
  assert.equal(normalizeTipLanguage('en_GB'), 'en');
  assert.equal(normalizeTipLanguage('eng'), 'en');

  assert.equal(normalizeTipLanguage('am'), 'am');
  assert.equal(normalizeTipLanguage('am-ET'), 'am');
  assert.equal(normalizeTipLanguage('am_ET'), 'am');
  assert.equal(normalizeTipLanguage('amh'), 'am');

  assert.equal(normalizeTipLanguage('es'), 'es');
  assert.equal(normalizeTipLanguage('es-ES'), 'es');
  assert.equal(normalizeTipLanguage('es-MX'), 'es');
  assert.equal(normalizeTipLanguage('esp'), 'es');

  assert.equal(normalizeTipLanguage('fr'), null);
  assert.equal(normalizeTipLanguage('de'), null);
  assert.equal(normalizeTipLanguage('ru'), null);
  assert.equal(normalizeTipLanguage('zh'), null);
  assert.equal(normalizeTipLanguage('ar'), null);
  assert.equal(normalizeTipLanguage(''), null);
  assert.equal(normalizeTipLanguage(null), null);
  assert.equal(normalizeTipLanguage(undefined), null);
});

test('resolveTipLanguage enforces strict four-tier precedence hierarchy', () => {
  // 1. Explicit player setting wins over everything
  assert.equal(
    resolveTipLanguage({
      explicitLanguage: 'am',
      profileLanguage: 'es',
      telegramLanguage: 'en',
    }),
    'am',
  );

  assert.equal(
    resolveTipLanguage({
      explicitLanguage: 'es',
      profileLanguage: 'am',
      telegramLanguage: 'en',
    }),
    'es',
  );

  // 2. Synced account profile wins when explicit setting is missing or invalid
  assert.equal(
    resolveTipLanguage({
      explicitLanguage: null,
      profileLanguage: 'am',
      telegramLanguage: 'es',
    }),
    'am',
  );

  // 3. Telegram Mini App user.language_code is honored when no explicit or profile setting exists
  assert.equal(
    resolveTipLanguage({
      explicitLanguage: null,
      profileLanguage: null,
      telegramLanguage: 'es-MX',
    }),
    'es',
  );

  assert.equal(
    resolveTipLanguage({
      explicitLanguage: null,
      profileLanguage: null,
      telegramLanguage: 'am_ET',
    }),
    'am',
  );

  // 4. Languages outside EN, AM, and ES fall back directly to English
  assert.equal(
    resolveTipLanguage({
      explicitLanguage: 'fr',
      profileLanguage: 'de',
      telegramLanguage: 'ru',
    }),
    'en',
  );

  // 5. Default fallback to English when all params are undefined or null
  assert.equal(
    resolveTipLanguage({
      explicitLanguage: null,
      profileLanguage: null,
      telegramLanguage: null,
    }),
    'en',
  );
});

test('getLocalizedTip returns matched language content or defaults to English', () => {
  const sample: LocalizedTipDefinition = {
    id: 'sample_tip',
    category: 'banter',
    translations: {
      en: { title: 'English Title', body: 'English Body' },
      am: { title: 'የአማርኛ ርዕስ', body: 'የአማርኛ ይዘት' },
      es: { title: 'Título en Español', body: 'Cuerpo en Español' },
    },
  };

  assert.equal(getLocalizedTip(sample, 'am').title, 'የአማርኛ ርዕስ');
  assert.equal(getLocalizedTip(sample, 'es').title, 'Título en Español');
  assert.equal(getLocalizedTip(sample, 'en').title, 'English Title');
});

test('LoadingTipCycler serves all tips without back-to-back repeats across deck reshuffles', () => {
  const cycler = new LoadingTipCycler(LOADING_TIPS);
  assert.equal(cycler.getRemainingInDeck(), 14);

  // Peek returns top item without consuming it
  const peeked = cycler.peek();
  assert.ok(peeked && peeked.id);
  assert.equal(cycler.getRemainingInDeck(), 14);

  // Run through two full 14-tip cycles (28 steps total)
  const servedIds: string[] = [];
  for (let i = 0; i < 28; i++) {
    const tip = cycler.next();
    assert.ok(tip && tip.id);
    if (servedIds.length > 0) {
      const prevId = servedIds[servedIds.length - 1];
      assert.notEqual(
        tip.id,
        prevId,
        `Consecutive repeat detected at step ${i}: ${tip.id}`,
      );
    }
    servedIds.push(tip.id);
  }

  // First 14 steps must contain all 14 unique tips
  const first14 = new Set(servedIds.slice(0, 14));
  assert.equal(first14.size, 14);

  // Next 14 steps must also contain all 14 unique tips
  const second14 = new Set(servedIds.slice(14, 28));
  assert.equal(second14.size, 14);
});

test('shuffleDeck performs valid Fisher-Yates permutation', () => {
  const deck = shuffleDeck(10);
  assert.equal(deck.length, 10);
  const set = new Set(deck);
  assert.equal(set.size, 10);
  for (let i = 0; i < 10; i++) {
    assert.ok(set.has(i));
  }
});

test('backward-compatible GAMEPLAY_HINTS maps 14 localized tips in English', () => {
  assert.equal(GAMEPLAY_HINTS.length, 14);
  for (const hint of GAMEPLAY_HINTS) {
    assert.ok(hint.id.length > 0);
    assert.ok(hint.title.length > 0);
    assert.ok(hint.body.length >= 15);
  }
});

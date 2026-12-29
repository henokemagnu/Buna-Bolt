import test from 'node:test';
import assert from 'node:assert/strict';
import { LANGUAGE_OPTIONS, TRANSLATIONS } from './i18n';

test('Pause exit confirmation dialog translations cover all 8 locales and exact English copy', () => {
  const en = TRANSLATIONS.en;
  assert.equal(en.pauseConfirmRestartTitle, 'Restart Run?');
  assert.equal(en.pauseConfirmMenuTitle, 'Return to Main Menu?');
  assert.equal(
    en.pauseConfirmWarningBody,
    'Everything achieved in this current run (score, distance, Sinis, and active progress) will be lost. Are you sure you want to continue?',
  );
  assert.equal(en.cancel, 'Cancel');
  assert.equal(en.pauseConfirmProceed, 'Proceed');

  for (const lang of LANGUAGE_OPTIONS) {
    const t = TRANSLATIONS[lang.code];
    assert.ok(t.pauseConfirmRestartTitle.trim().length > 0, `${lang.code} missing pauseConfirmRestartTitle`);
    assert.ok(t.pauseConfirmMenuTitle.trim().length > 0, `${lang.code} missing pauseConfirmMenuTitle`);
    assert.ok(t.pauseConfirmWarningBody.trim().length > 0, `${lang.code} missing pauseConfirmWarningBody`);
    assert.ok(t.cancel.trim().length > 0, `${lang.code} missing cancel`);
    assert.ok(t.pauseConfirmProceed.trim().length > 0, `${lang.code} missing pauseConfirmProceed`);
  }
});

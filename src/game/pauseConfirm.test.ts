import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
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

test('PauseExitConfirmModal renders Proceed on the left and Cancel on the right with preserved handlers', () => {
  const source = fs.readFileSync(new URL('../components/Modals.tsx', import.meta.url), 'utf8');
  const modalStart = source.indexOf('export function PauseExitConfirmModal');
  assert.ok(modalStart >= 0, 'PauseExitConfirmModal must exist');
  const modalSlice = source.slice(modalStart, modalStart + 2600);

  const footerIdx = modalSlice.indexOf('<div dir="ltr" className="flex gap-2.5">');
  const proceedIdx = modalSlice.indexOf('data-testid="pause-confirm-proceed"');
  const cancelIdx = modalSlice.indexOf('data-testid="pause-confirm-cancel"');

  assert.ok(footerIdx >= 0, 'footer must lock dir="ltr" so button sides never flip');
  assert.ok(proceedIdx > footerIdx, 'Proceed button must be inside footer');
  assert.ok(cancelIdx > proceedIdx, 'Proceed must render before (left of) Cancel');
  assert.ok(
    modalSlice.slice(proceedIdx, cancelIdx).includes('onClick={onProceed}'),
    'Proceed must stay wired to onProceed',
  );
  assert.ok(
    modalSlice.slice(cancelIdx, cancelIdx + 300).includes('onClick={onCancel}'),
    'Cancel must stay wired to onCancel',
  );
});

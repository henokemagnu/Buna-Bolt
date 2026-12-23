import assert from 'node:assert/strict';
import test from 'node:test';
import { computePortraitFrame, PORTRAIT_MAX_ASPECT } from './portrait';

test('desktop PC landscape viewport stays strictly framed in 9:16 portrait', () => {
  const frame = computePortraitFrame(1440, 900);
  assert.equal(frame.displayH, 900);
  assert.equal(Math.round(frame.displayW), 506);
  assert.equal(frame.scale, 1);
  assert.ok(frame.displayW / frame.displayH <= PORTRAIT_MAX_ASPECT + 0.0001);
  assert.equal(frame.isLetterboxed, true);
});

test('tablet landscape and portrait viewports both enforce portrait proportions', () => {
  const ipadLandscape = computePortraitFrame(1024, 768);
  assert.equal(ipadLandscape.displayH, 768);
  assert.equal(Math.round(ipadLandscape.displayW), 432);
  assert.equal(ipadLandscape.scale, 1);
  assert.equal(ipadLandscape.isLetterboxed, true);

  const ipadPortrait = computePortraitFrame(768, 1024);
  assert.equal(ipadPortrait.displayH, 1024);
  assert.equal(Math.round(ipadPortrait.displayW), 576);
  assert.equal(ipadPortrait.scale, 1);
  assert.equal(ipadPortrait.isLetterboxed, true);
});

test('mobile portrait viewport fills edge-to-edge without letterboxing', () => {
  const phone = computePortraitFrame(390, 844);
  assert.equal(phone.displayW, 390);
  assert.equal(phone.displayH, 844);
  assert.equal(phone.layoutW, 390);
  assert.equal(phone.layoutH, 844);
  assert.equal(phone.scale, 1);
  assert.equal(phone.isLetterboxed, false);
});

test('rotated mobile landscape viewport remains upright 9:16 portrait via clean scaling', () => {
  const rotatedPhone = computePortraitFrame(844, 390);
  assert.equal(rotatedPhone.displayH, 390);
  assert.ok(rotatedPhone.displayW < rotatedPhone.displayH);
  assert.ok(rotatedPhone.displayW / rotatedPhone.displayH <= PORTRAIT_MAX_ASPECT + 0.0001);
  assert.equal(rotatedPhone.layoutW, 360);
  assert.equal(rotatedPhone.layoutH, 640);
  assert.ok(rotatedPhone.scale < 1);
  assert.equal(rotatedPhone.isLetterboxed, true);
});

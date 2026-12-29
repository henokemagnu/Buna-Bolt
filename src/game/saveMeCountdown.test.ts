import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeReviveSpend,
  isObstacleInReviveClearZone,
  MAX_REVIVES_PER_RUN,
  resolvePostCountdownInvulnerability,
  RESUME_COUNTDOWN_SECONDS,
  REVIVE_INVULNERABILITY_SECONDS,
  shouldAnimateReviveEffectsForState,
  shouldFreezeSimulationForState,
  shouldIgnoreObstacleCollision,
} from './rules';

test('Shared resuming state freezes world simulation while keeping Save Me shockwave VFX active', () => {
  assert.equal(RESUME_COUNTDOWN_SECONDS, 3);
  assert.equal(shouldFreezeSimulationForState('paused'), true);
  assert.equal(shouldFreezeSimulationForState('saveme'), true);
  assert.equal(shouldFreezeSimulationForState('resuming'), true);
  assert.equal(shouldFreezeSimulationForState('playing'), false);

  assert.equal(shouldAnimateReviveEffectsForState('paused'), false);
  assert.equal(shouldAnimateReviveEffectsForState('saveme'), false);
  assert.equal(shouldAnimateReviveEffectsForState('resuming'), true);
  assert.equal(shouldAnimateReviveEffectsForState('playing'), true);
});

test('Post-countdown grace period activates 1.8s invulnerability only for Save Me! revives', () => {
  assert.ok(REVIVE_INVULNERABILITY_SECONDS >= 1.5 && REVIVE_INVULNERABILITY_SECONDS <= 2.0);
  assert.equal(REVIVE_INVULNERABILITY_SECONDS, 1.8);

  const fromSaveMe = resolvePostCountdownInvulnerability(true);
  assert.equal(fromSaveMe.invulnerabilityTimer, REVIVE_INVULNERABILITY_SECONDS);
  assert.equal(fromSaveMe.pendingReviveGrace, false);
  assert.equal(shouldIgnoreObstacleCollision(fromSaveMe.invulnerabilityTimer), true);

  const fromPause = resolvePostCountdownInvulnerability(false);
  assert.equal(fromPause.invulnerabilityTimer, 0);
  assert.equal(fromPause.pendingReviveGrace, false);
  assert.equal(shouldIgnoreObstacleCollision(fromPause.invulnerabilityTimer), false);
});

test('Save Me! escalation 1-2-4-8-16 max 5 and shockwave clear zone remain intact', () => {
  assert.equal(MAX_REVIVES_PER_RUN, 5);
  const expectedCosts = [1, 2, 4, 8, 16];
  expectedCosts.forEach((cost, used) => {
    const spend = computeReviveSpend(cost, 0, 0, used);
    assert.equal(spend.canAfford, true);
    assert.equal(spend.cost, cost);
    assert.equal(spend.deductFromBanked, cost);
  });
  const exhausted = computeReviveSpend(100, 0, 0, 5);
  assert.equal(exhausted.canAfford, false);

  assert.equal(isObstacleInReviveClearZone(0), true);
  assert.equal(isObstacleInReviveClearZone(-20), true);
  assert.equal(isObstacleInReviveClearZone(-60), false);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

// Headless canvas mock for Node.js test environment
if (typeof (globalThis as unknown as { document?: unknown }).document === 'undefined') {
  const stubCanvas = {
    width: 256,
    height: 256,
    getContext: () => ({
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      fillRect: () => {},
      strokeRect: () => {},
      clearRect: () => {},
      beginPath: () => {},
      moveTo: () => {},
      lineTo: () => {},
      bezierCurveTo: () => {},
      quadraticCurveTo: () => {},
      closePath: () => {},
      fill: () => {},
      stroke: () => {},
      ellipse: () => {},
      arc: () => {},
      save: () => {},
      restore: () => {},
      scale: () => {},
      rotate: () => {},
      translate: () => {},
      setTransform: () => {},
      createLinearGradient: () => ({ addColorStop: () => {} }),
      createRadialGradient: () => ({ addColorStop: () => {} }),
      putImageData: () => {},
      createImageData: (w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    }),
  };
  (globalThis as unknown as { document: unknown }).document = {
    createElement: (tag: string) => {
      if (tag === 'canvas') return stubCanvas;
      return {};
    },
  };
}

import { createRunnerRig, animateRunnerRig } from './models';
import { createAddisKitchenStage } from './kitchen';
import { RUNNER_CHARACTERS } from './types';
import { createScalarSpring, KITCHEN_RUNNER_START_X, KITCHEN_RUNNER_START_Y, KITCHEN_RUNNER_START_Z, stepScalarSpring } from './cutscene';
import {
  advanceLobbyHeistState,
  applyLobbyHeistPose,
  clampHeistDt,
  createLobbyHeistState,
  LOBBY_HEIST_CYCLE_DURATION,
  LOBBY_MAX_DT,
  LOBBY_SMIRK_DURATION,
  resetLobbyHeistState,
} from './lobbyHeistIk';
import type { WorldTextures } from './textures';

function makeStubTexture(isColor = false): THREE.CanvasTexture {
  const tex = new THREE.DataTexture(new Uint8Array([180, 140, 90, 255]), 1, 1);
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex as unknown as THREE.CanvasTexture;
}

function makeStubWorldTextures(): WorldTextures {
  return {
    contactShadowMap: makeStubTexture(false),
    rekebotGlowMap: makeStubTexture(true),
    abebeLinenMap: makeStubTexture(true),
    burlap: {
      albedoVariants: [makeStubTexture(true), makeStubTexture(true), makeStubTexture(true)],
      normalMap: makeStubTexture(false),
      roughnessMap: makeStubTexture(false),
      aoMap: makeStubTexture(false),
      twineMap: makeStubTexture(true),
      twineNormalMap: makeStubTexture(false),
      twineRoughnessMap: makeStubTexture(false),
      palletMap: makeStubTexture(true),
      palletNormalMap: makeStubTexture(false),
      palletRoughnessMap: makeStubTexture(false),
      palletAoMap: makeStubTexture(false),
    },
    agelgel: {
      leatherMap: makeStubTexture(true),
      leatherNormalMap: makeStubTexture(false),
      leatherRoughnessMap: makeStubTexture(false),
      leatherAoMap: makeStubTexture(false),
      wovenRimMap: makeStubTexture(true),
      wovenRimNormalMap: makeStubTexture(false),
      wovenRimRoughnessMap: makeStubTexture(false),
      rawhideMap: makeStubTexture(true),
      rawhideNormalMap: makeStubTexture(false),
      rawhideRoughnessMap: makeStubTexture(false),
    },
  } as unknown as WorldTextures;
}

test('RunnerRig includes right hip pocketBulge mesh group with spring bounds', () => {
  const textures = makeStubWorldTextures();
  const abebeChar = RUNNER_CHARACTERS.find((c) => c.id === 'abebe')!;
  const rig = createRunnerRig(abebeChar, textures);

  assert.ok(rig.pocketBulge instanceof THREE.Group, 'pocketBulge must be a THREE.Group on RunnerRig');
  assert.equal(rig.pocketBulge.name, 'pocket_bulge');
  assert.ok(rig.pocketBulge.parent === rig.hips, 'pocketBulge must be child of hips');

  // Verify position on right trouser seam
  assert.ok(rig.pocketBulge.position.x > 0.18, 'pocketBulge should sit on the right hip (x > 0.18)');
  assert.ok(rig.pocketBulge.children.length > 0, 'pocketBulge must contain cloth bulge mesh');

  // Verify spring step dynamics
  const spring = createScalarSpring(0);
  spring.velocity += 3.4;
  const bounced = stepScalarSpring(spring, 0, 18, 0.58, 0.016);
  assert.ok(bounced > 0, 'spring step should yield positive initial bulge bounce');
  assert.ok(Number.isFinite(bounced), 'spring bounce must be finite');
});

test('animateRunnerRig activates asymmetric evil smirk and camera lock on smirkAmount', () => {
  const textures = makeStubWorldTextures();
  const abebeChar = RUNNER_CHARACTERS.find((c) => c.id === 'abebe')!;
  const rig = createRunnerRig(abebeChar, textures);
  const face = rig.faceRig;
  assert.ok(face, 'Abebe must have faceRig');

  // 1. Smirk expression active (smirkAmount = 1.0)
  for (let f = 0; f < 10; f++) {
    animateRunnerRig(rig, {
      mode: 'idle',
      emoteId: null,
      time: 1.0 + f * 0.016,
      runCycle: 0,
      laneVelocity: 0,
      runnerY: 0,
      collisionElapsed: 0,
      introProgress: 0,
      smirkAmount: 1.0,
      hasShield: false,
      hasNitro: false,
    });
  }

  // Right eyebrow arched noticeably higher than left
  assert.ok(
    face.state.rBrowY > face.state.lBrowY,
    `right brow (${face.state.rBrowY}) should be arched higher than left (${face.state.lBrowY})`,
  );
  // Asymmetric eyebrow rotations (one curious/arched, one angled down)
  assert.ok(face.state.rBrowRot > 0.15, 'right brow should be rotated high');
  assert.ok(face.state.lBrowRot < -0.05, 'left brow should be angled downward');

  // Asymmetric mouth smirk tilt (right corner raised)
  assert.ok(face.state.mouthAngle < -0.08, 'mouthAngle should curl right corner upward (negative Z rot)');
  assert.ok(face.mouthGroup.rotation.z < -0.08, 'mouthGroup rotation.z should reflect mouthAngle');
  assert.ok(face.state.mouthSmile > 0.9, 'mouthSmile should be high confidence grin');

  // Half-lidded sly squint
  assert.ok(face.state.rLidClose > 0.25, 'right eyelid should have half-closed sly squint');

  // 2. Transition back to neutral idle smile (smirkAmount = 0.0)
  for (let f = 0; f < 25; f++) {
    animateRunnerRig(rig, {
      mode: 'idle',
      emoteId: null,
      time: 2.0 + f * 0.016,
      runCycle: 0,
      laneVelocity: 0,
      runnerY: 0,
      collisionElapsed: 0,
      introProgress: 0,
      smirkAmount: 0.0,
      hasShield: false,
      hasNitro: false,
    });
  }

  // Expression returns to symmetric warm smile
  assert.ok(Math.abs(face.state.rBrowY - face.state.lBrowY) < 0.01, 'eyebrows should return to symmetric rest');
  assert.ok(Math.abs(face.state.mouthAngle) < 0.04, 'mouthAngle should return near flat 0');
});

test('createAddisKitchenStage incorporates authentic Ethiopian kitchen items', () => {
  const textures = makeStubWorldTextures();
  const stage = createAddisKitchenStage(2, textures);
  assert.ok(stage.group instanceof THREE.Group, 'kitchen stage must be a THREE.Group');

  // Search stage group children for traditional culinary items
  let foundJebenaBrazier = false;
  let foundMukecha = false;
  let foundTieredSiniRack = false;
  let foundLargeMesob = false;

  stage.group.traverse((child) => {
    // Jebena / Midija identification: cylinder or sphere with scale near coffee station
    if (child instanceof THREE.Mesh) {
      const geo = child.geometry;
      if (geo instanceof THREE.LatheGeometry && geo.parameters.points?.length > 10) {
        // Mukecha flared pedestal mortar uses a 14-point lathe profile
        foundMukecha = true;
      }
      if (geo instanceof THREE.ConeGeometry && geo.parameters.radius > 0.35) {
        // Large Mesob peaked Kubet lid
        foundLargeMesob = true;
      }
    }
    if (child instanceof THREE.Group) {
      if (child.name === 'kitchen_mukecha_mortar') {
        foundMukecha = true;
        const distToJonya2 = Math.hypot(child.position.x - 1.98, child.position.z - 1.16);
        assert.ok(distToJonya2 > 0.72, `Mukecha must clear jonya_2_mid (got ${distToJonya2.toFixed(2)}m)`);
        assert.ok(child.position.x < 0.35, 'Mukecha must stay clear of stove (minX=0.55)');
      }
      if (child.position.x > 3.0 && child.position.z > 1.0 && child.children.length >= 6) {
        // Sini rack group location
        foundTieredSiniRack = true;
      }
      if (child.children.some((c) => c instanceof THREE.Mesh && c.geometry instanceof THREE.CylinderGeometry && c.geometry.parameters.radiusTop > 0.16)) {
        // Midija brazier cylinder body
        foundJebenaBrazier = true;
      }
    }
  });

  assert.ok(foundJebenaBrazier, 'traditional clay Midija brazier and Jebena must be present in kitchen');
  assert.ok(foundMukecha, 'carved wooden Mukecha mortar and Zenezena pestle must be present');
  assert.ok(foundTieredSiniRack, 'tiered wooden Sini cup display rack must be present');
  assert.ok(foundLargeMesob, 'large traditional woven Mesob dining basket must be present');

  // Verify clean update and disposal
  stage.update(0.016, 1.0);
  stage.reset();
  stage.dispose();
});

test('all three jonya sacks are grounded flush on FLOOR_Y with zero floor bean mound', () => {
  const textures = makeStubWorldTextures();
  const stage = createAddisKitchenStage(2, textures);

  const sackNames = ['jonya_sack_1_hero', 'jonya_sack_2_mid', 'jonya_sack_3_ground'];
  const foundSacks = new Map<string, THREE.Object3D>();
  let foundTearAnchor = false;
  let floorBeanCount = 0;

  stage.group.traverse((obj) => {
    if (sackNames.includes(obj.name)) foundSacks.set(obj.name, obj);
    if (obj.name === 'jonya_tear_anchor') foundTearAnchor = true;
    // Detect any stray resting bean cluster sitting directly on the kitchen floor outside tearGroup
    if (
      obj instanceof THREE.Mesh &&
      obj.geometry instanceof THREE.SphereGeometry &&
      Math.abs(obj.position.y - 0.042) < 0.005 &&
      obj.parent?.name !== 'jonya_tear_group'
    ) {
      floorBeanCount += 1;
    }
  });

  assert.equal(foundSacks.size, 3, 'all 3 jonya sacks must exist by name');
  for (const [name, sack] of foundSacks) {
    assert.ok(Math.abs(sack.position.y - 0.03) < 0.001, `${name} must sit flush on FLOOR_Y=0.03 (got ${sack.position.y})`);
    assert.ok(Math.abs(sack.rotation.x) < 0.001 && Math.abs(sack.rotation.z) < 0.001, `${name} must be flat upright on floor (no floating tilt)`);
  }
  assert.equal(floorBeanCount, 0, 'zero stray floor bean decals/mounds may exist beneath sacks');
  assert.ok(foundTearAnchor, 'hero jonya must expose jonya_tear_anchor');

  const tearPos = stage.getTearAnchorWorldPos(new THREE.Vector3());
  assert.ok(Number.isFinite(tearPos.x) && Number.isFinite(tearPos.y) && Number.isFinite(tearPos.z));
  assert.ok(tearPos.y > 0.5 && tearPos.y < 0.9, `tearAnchor y=${tearPos.y} should be on upper shoulder`);

  // Verify flap toggle & clearLobbyBeans execute cleanly
  stage.setTearFlapOpen(1.0);
  stage.update(0.016, 1.0);
  stage.clearLobbyBeans();
  stage.dispose();
});

test('RunnerRig exposes pocketAnchor, pocketSlitMesh, and wrist-parented palmBeanCluster', () => {
  const textures = makeStubWorldTextures();
  const abebeChar = RUNNER_CHARACTERS.find((c) => c.id === 'abebe')!;
  const rig = createRunnerRig(abebeChar, textures);

  assert.equal(rig.pocketAnchor.name, 'pocket_anchor');
  assert.equal(rig.pocketAnchor.parent, rig.hips);
  assert.equal(rig.pocketSlitMesh.name, 'pocket_slit_lip');
  assert.equal(rig.pocketSlitMesh.parent, rig.hips);
  assert.equal(rig.palmBeanCluster.name, 'palm_bean_cluster');
  assert.equal(rig.palmBeanCluster.parent, rig.rightWrist);
  assert.equal(rig.palmBeanCluster.visible, false, 'palmBeanCluster must start hidden');
  assert.ok(rig.palmBeanCluster.children.length >= 9, 'palmBeanCluster should be a cohesive cluster of beans');
});

test('contact-locked 2-bone IK reaches tearAnchor and pocketAnchor with finite joints and strict bean visibility', () => {
  const textures = makeStubWorldTextures();
  const abebeChar = RUNNER_CHARACTERS.find((c) => c.id === 'abebe')!;
  const rig = createRunnerRig(abebeChar, textures);
  rig.root.position.set(KITCHEN_RUNNER_START_X, KITCHEN_RUNNER_START_Y, KITCHEN_RUNNER_START_Z);

  const stage = createAddisKitchenStage(2, textures);
  const tearPos = stage.getTearAnchorWorldPos(new THREE.Vector3());

  const state = createLobbyHeistState();
  const wristWorld = new THREE.Vector3();
  const pocketWorld = new THREE.Vector3();
  let minTearErr = Infinity;
  let minPocketErr = Infinity;
  let sawPalmVisibleInScoop = false;
  let sawPalmVisibleInTransfer = false;
  let sawPalmHiddenInApproach = false;
  let sawPalmHiddenAfterSeat = false;
  let sawTug = false;
  let sawDeposit = false;

  const dt = 0.02;
  const steps = Math.ceil(LOBBY_HEIST_CYCLE_DURATION / dt);
  for (let i = 0; i < steps; i++) {
    const events = advanceLobbyHeistState(state, dt);
    applyLobbyHeistPose(rig, state, events, tearPos, i * dt);
    rig.root.updateWorldMatrix(true, true);
    rig.rightWrist.getWorldPosition(wristWorld);
    rig.pocketAnchor.getWorldPosition(pocketWorld);

    assert.ok(Number.isFinite(wristWorld.x) && Number.isFinite(wristWorld.y) && Number.isFinite(wristWorld.z), 'wrist world pos must stay finite');
    assert.ok(Number.isFinite(rig.rightElbow.rotation.x), 'elbow flexion must stay finite');
    assert.ok(Number.isFinite(rig.leftKnee.rotation.x) && Number.isFinite(rig.rightKnee.rotation.x), 'knee flexion must stay finite');

    if (events.phase === 'approach_tear') {
      if (!rig.palmBeanCluster.visible) sawPalmHiddenInApproach = true;
      assert.equal(rig.palmBeanCluster.visible, false, 'palm beans must stay hidden during approach');
    }
    if (events.tugFired) sawTug = true;
    if (events.depositFired) sawDeposit = true;
    if (events.phase === 'scoop_capture') {
      minTearErr = Math.min(minTearErr, wristWorld.distanceTo(tearPos));
      if (rig.palmBeanCluster.visible) sawPalmVisibleInScoop = true;
    }
    if (events.phase === 'transfer_arc') {
      assert.equal(rig.palmBeanCluster.visible, true, 'palm beans must stay attached & visible during transfer arc');
      sawPalmVisibleInTransfer = true;
    }
    if (events.phase === 'pocket_seat') {
      minPocketErr = Math.min(minPocketErr, wristWorld.distanceTo(pocketWorld));
      if (events.phaseTime > 0.45 && !rig.palmBeanCluster.visible) {
        sawPalmHiddenAfterSeat = true;
      }
    }
  }

  assert.ok(sawTug, 'tug event must fire during cycle');
  assert.ok(sawDeposit, 'deposit event must fire during cycle');
  assert.ok(sawPalmHiddenInApproach, 'palm beans hidden during approach');
  assert.ok(sawPalmVisibleInScoop, 'palm beans appear during scoop capture');
  assert.ok(sawPalmVisibleInTransfer, 'palm beans remain visible during transfer arc');
  assert.ok(sawPalmHiddenAfterSeat, 'palm beans disappear right as hand clears pocket rim');
  assert.ok(
    minTearErr < 0.025,
    `rightWrist must contact tearAnchor accurately (minErr=${minTearErr.toFixed(4)}m)`,
  );
  assert.ok(
    minPocketErr < 0.02,
    `rightWrist must contact pocketAnchor accurately (minErr=${minPocketErr.toFixed(4)}m)`,
  );

  // Verify reset restores clean idle state
  resetLobbyHeistState(state);
  assert.equal(state.completedCycles, 0);
  assert.equal(state.mode, 'stealing');
  stage.dispose();
});

test('lobbyHeistIk clamps extreme frame delta spikes and enforces 5-cycle 2.0s evil smirk cadence', () => {
  assert.equal(clampHeistDt(2.0), LOBBY_MAX_DT);
  assert.equal(clampHeistDt(-0.5), 0);
  assert.equal(clampHeistDt(Number.NaN), 0);

  const state = createLobbyHeistState();
  // Frame spike of 2.0s must only advance 0.05s (no skipped phases or instant smirk)
  advanceLobbyHeistState(state, 2.0);
  assert.ok(Math.abs(state.cycleElapsed - LOBBY_MAX_DT) < 1e-6);
  assert.equal(state.mode, 'stealing');

  // Simulate 11 full cycles including 2 smirk pauses (cycle 5 and cycle 10)
  resetLobbyHeistState(state);
  let smirkEntries = 0;
  let prevMode: 'stealing' | 'smirking' = 'stealing';
  let maxSmirkFrames = 0;
  let curSmirkFrames = 0;

  const dt = 0.05;
  const totalSimSeconds = 11 * LOBBY_HEIST_CYCLE_DURATION + 2 * LOBBY_SMIRK_DURATION + 0.5;
  for (let t = 0; t < totalSimSeconds; t += dt) {
    const ev = advanceLobbyHeistState(state, dt);
    const curMode: 'stealing' | 'smirking' = ev.phase === 'smirking' ? 'smirking' : 'stealing';
    if (curMode === 'smirking' && prevMode === 'stealing') smirkEntries += 1;
    if (ev.phase === 'smirking') {
      curSmirkFrames += 1;
      assert.equal(ev.palmBeansVisible, false, 'palm beans must stay hidden while smirking');
    } else {
      maxSmirkFrames = Math.max(maxSmirkFrames, curSmirkFrames);
      curSmirkFrames = 0;
    }
    prevMode = curMode;
  }

  assert.equal(smirkEntries, 2, 'expected exactly 2 smirk triggers at cycle 5 and cycle 10');
  assert.ok(maxSmirkFrames * dt >= LOBBY_SMIRK_DURATION - 0.1, 'each smirk must last ~2.0s');
});

test('lobbyHeistIk resets head roll and keeps smooth continuity across pocket_seat, smirking, and approach_tear', () => {
  const textures = makeStubWorldTextures();
  const abebeChar = RUNNER_CHARACTERS.find((c) => c.id === 'abebe')!;
  const rig = createRunnerRig(abebeChar, textures);
  rig.root.position.set(KITCHEN_RUNNER_START_X, KITCHEN_RUNNER_START_Y, KITCHEN_RUNNER_START_Z);
  const stage = createAddisKitchenStage(2, textures);
  const tearPos = stage.getTearAnchorWorldPos(new THREE.Vector3());
  const state = createLobbyHeistState();

  const makeEv = (phase: 'approach_tear' | 'pocket_seat' | 'smirking', phaseTime: number) => ({
    phase,
    phaseTime,
    tearFlapOpen: 0,
    tugFired: false,
    depositFired: false,
    palmBeansVisible: false,
    palmBeansScale: 0,
    pocketBulgeValue: 0.5,
    smirkAmount: phase === 'smirking' ? Math.sin(phaseTime * Math.PI) : 0,
    cycleCompleted: false,
  });

  // Residual head roll from an emote/idle frame must be zeroed in both branches
  rig.head.rotation.z = 0.24;
  applyLobbyHeistPose(rig, state, makeEv('pocket_seat', 1.0), tearPos, 0);
  const seatEnd = {
    hipsX: rig.hips.position.x,
    hipsY: rig.hips.position.y,
    torsoX: rig.torso.rotation.x,
    torsoY: rig.torso.rotation.y,
    headX: rig.head.rotation.x,
    headY: rig.head.rotation.y,
    headZ: rig.head.rotation.z,
  };
  assert.equal(seatEnd.headZ, 0);

  rig.head.rotation.z = -0.18;
  applyLobbyHeistPose(rig, state, makeEv('smirking', 0.0), tearPos, 0);
  assert.equal(rig.head.rotation.z, 0);
  assert.ok(Math.abs(rig.hips.position.x - seatEnd.hipsX) < 0.005);
  assert.ok(Math.abs(rig.hips.position.y - seatEnd.hipsY) < 0.005);
  assert.ok(Math.abs(rig.torso.rotation.x - seatEnd.torsoX) < 0.005);
  assert.ok(Math.abs(rig.torso.rotation.y - seatEnd.torsoY) < 0.005);
  assert.ok(Math.abs(rig.head.rotation.x - seatEnd.headX) < 0.005);
  assert.ok(Math.abs(rig.head.rotation.y - seatEnd.headY) < 0.005);

  applyLobbyHeistPose(rig, state, makeEv('approach_tear', 0.0), tearPos, 0);
  assert.equal(rig.head.rotation.z, 0);
  assert.ok(Math.abs(rig.head.rotation.x - seatEnd.headX) < 0.005);
  assert.ok(Math.abs(rig.head.rotation.y - seatEnd.headY) < 0.005);
  stage.dispose();
});

test('lobby loop runs IK every frame without stride flicker and info button does not overlap Settings', async () => {
  const { readFileSync } = await import('node:fs');
  const worldSrc = readFileSync('src/game/world.ts', 'utf8');
  assert.ok(!worldSrc.includes('lobbyIkFrameAccum'), 'lobbyIkFrameAccum skip caused 30 Hz pose flicker and must stay removed');
  assert.ok(worldSrc.includes('startupProbeWarmup < 24'), 'startupProbe must skip initial shader warmup frames');
  assert.ok(worldSrc.includes('renderer.shadowMap.type !== nextShadowType'), 'shadowMap.type must only update when changed');

  const titleSrc = readFileSync('src/components/TitleOverlay.tsx', 'utf8');
  const infoBtnBlock = titleSrc.slice(titleSrc.indexOf('lobby-info-btn'), titleSrc.indexOf('aria-label={t.settings}'));
  assert.ok(!infoBtnBlock.includes('after:-inset-1.5'), 'info button must not expand 6px horizontally across the Settings gap');
  assert.ok(infoBtnBlock.includes('after:-inset-x-0.5'), 'info button should keep non-overlapping horizontal inset');
});

test('kitchen tabletop props sit flush with zero pairwise overlap, trim is non-coplanar, and closed door clears jambs', () => {
  const textures = makeStubWorldTextures();
  const stage = createAddisKitchenStage(2, textures);
  stage.group.updateMatrixWorld(true);

  const byName = (n: string) => {
    const obj = stage.group.getObjectByName(n);
    assert.ok(obj, `expected kitchen object named ${n}`);
    return obj!;
  };
  const worldBox = (n: string) => new THREE.Box3().setFromObject(byName(n));

  // 1. All 3 jonya sacks sit flush on FLOOR_Y=0.03
  for (const name of ['jonya_sack_1_hero', 'jonya_sack_2_mid', 'jonya_sack_3_ground']) {
    const box = worldBox(name);
    assert.ok(
      Math.abs(box.min.y - 0.03) < 0.005,
      `${name} bottom (${box.min.y.toFixed(4)}) must sit flush on FLOOR_Y=0.03`,
    );
  }

  // 2. Coffee ceremony table props sit flush on table top and never overlap each other
  const tableBox = worldBox('coffee_low_table');
  assert.ok(Math.abs(tableBox.min.y - 0.03) < 0.005, 'low table must sit flush on floor');
  const propNames = ['coffee_brazier_1', 'coffee_brazier_2', 'coffee_rekebot_tray', 'coffee_sini_rack'];
  const propBoxes = propNames.map((n) => ({ name: n, box: worldBox(n) }));
  for (const { name, box } of propBoxes) {
    assert.ok(
      Math.abs(box.min.y - tableBox.max.y) < 0.015,
      `${name} bottom (${box.min.y.toFixed(4)}) must rest on table top (${tableBox.max.y.toFixed(4)})`,
    );
    assert.ok(
      box.min.x >= tableBox.min.x - 0.02 && box.max.x <= tableBox.max.x + 0.02 &&
      box.min.z >= tableBox.min.z - 0.02 && box.max.z <= tableBox.max.z + 0.02,
      `${name} must stay within table footprint`,
    );
  }
  for (let i = 0; i < propBoxes.length; i++) {
    for (let j = i + 1; j < propBoxes.length; j++) {
      const a = propBoxes[i];
      const b = propBoxes[j];
      const overlapX = Math.min(a.box.max.x, b.box.max.x) - Math.max(a.box.min.x, b.box.min.x);
      const overlapZ = Math.min(a.box.max.z, b.box.max.z) - Math.max(a.box.min.z, b.box.min.z);
      assert.ok(
        !(overlapX > 0.002 && overlapZ > 0.002),
        `${a.name} and ${b.name} must not intersect on tabletop (overlapX=${overlapX.toFixed(3)}, overlapZ=${overlapZ.toFixed(3)})`,
      );
    }
  }

  // 3. Closed door rests latched with positive reveal clearance from both jambs
  assert.equal(stage.doorPhysics.latched, true);
  assert.equal(byName('kitchen_door_pivot').rotation.y, 0);
  const doorLeafBox = worldBox('kitchen_door_leaf');
  const frameFarBox = worldBox('door_frame_far');
  const frameNearBox = worldBox('door_frame_near');
  const frameTopBox = worldBox('door_frame_top');
  assert.ok(doorLeafBox.min.z > frameFarBox.max.z, 'closed door leaf must clear far hinge jamb');
  assert.ok(doorLeafBox.max.z < frameNearBox.min.z, 'closed door leaf must clear near latch jamb');
  assert.ok(
    Math.abs(frameTopBox.max.x - frameFarBox.max.x) >= 0.005,
    'door frame top header must be non-coplanar with side jambs',
  );

  // 4. Right archway top trim is non-coplanar with archway jambs
  const archTopBox = worldBox('arch_top_trim');
  const archBackBox = worldBox('arch_jamb_back');
  assert.ok(
    Math.abs(archTopBox.max.x - archBackBox.max.x) >= 0.005,
    'archway top trim must be non-coplanar with side jambs',
  );

  stage.dispose();
});

test('lobby lifecycle parks Auntie off-frustum, disposes swapped runner rigs, removes lobby modal blur, and guards RUN NOW', async () => {
  const { readFileSync } = await import('node:fs');
  const worldSrc = readFileSync('src/game/world.ts', 'utf8');
  assert.ok(worldSrc.includes('parkAuntieHidden()'), 'Auntie must be parked off-frustum when hidden');
  assert.ok(worldSrc.includes('AUNTIE_HIDDEN_POS_Y = -20'), 'Auntie hidden position must be below kitchen bounds');
  assert.ok(worldSrc.includes('stolenPouch.visible = false;'), 'stolenPouch must start hidden on cold load');
  assert.ok(worldSrc.includes('disposeRigSubtree(prevRig.root)'), 'setRunnerCharacter must dispose superseded rig GPU assets');
  assert.ok(worldSrc.includes('for (const p of particlePool)'), 'clearDynamicEntities must clear leftover particles');

  const modalsSrc = readFileSync('src/components/Modals.tsx', 'utf8');
  assert.ok(!modalsSrc.includes('backdrop-blur-sm'), 'Profile modal must use solid dark scrim without backdrop blur');
  const settingsAndProfileSlice = modalsSrc.slice(modalsSrc.indexOf('export function SettingsModal'));
  assert.ok(!settingsAndProfileSlice.includes("backdropFilter: 'blur("), 'lobby Settings/Profile nested dialogs must not blur WebGL');
  assert.ok(modalsSrc.includes('data-testid="missions-modal-backdrop"'), 'MissionsModal must support outside-tap dismiss');
  assert.ok(modalsSrc.includes('data-testid="leaderboard-modal-backdrop"'), 'LeaderboardModal must support outside-tap dismiss');
  assert.ok(modalsSrc.includes('data-testid="settings-modal-backdrop"'), 'SettingsModal must support guarded outside-tap dismiss');
  assert.ok(modalsSrc.includes('!isProfileDirty'), 'ProfileModal outside-tap dismiss must guard dirty edits');
  assert.ok(modalsSrc.includes('freeBoxTimerRef') && modalsSrc.includes('boxOpenTimerRef') && modalsSrc.includes('phoneFocusTimerRef'), 'modal timeouts must be tracked for unmount cleanup');

  const appSrc = readFileSync('src/App.tsx', 'utf8');
  assert.ok(appSrc.includes('launchLockRef.current'), 'RUN NOW handler must enforce synchronous single-flight launch lock');
  assert.ok(appSrc.includes('openModalRef.current !== null'), 'RUN NOW handler must ignore triggers while a lobby modal is open');
});



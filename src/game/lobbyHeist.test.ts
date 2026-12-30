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
import { createScalarSpring, stepScalarSpring } from './cutscene';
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

test('lobby heist 5-cycle state machine correctly counts and activates 2.0s smirk pause', () => {
  const CYCLE_DUR = 2.4;
  let lobbyHeistState: 'stealing' | 'smirking' = 'stealing';
  let lobbyHeistCycle = 0;
  let lobbyCycleElapsed = 0;
  let lobbySmirkElapsed = 0;
  let smirkTriggerCount = 0;

  // Simulate 12 completed stealing cycles (should trigger smirks on cycle 5 and cycle 10)
  const dt = 0.05;
  const totalSimSeconds = 35.0;
  let simTime = 0;

  while (simTime < totalSimSeconds) {
    simTime += dt;
    if (lobbyHeistState === 'smirking') {
      lobbySmirkElapsed += dt;
      if (lobbySmirkElapsed >= 2.0) {
        lobbyHeistState = 'stealing';
        lobbyCycleElapsed = 0;
      }
    } else {
      lobbyCycleElapsed += dt;
      if (lobbyCycleElapsed >= CYCLE_DUR) {
        lobbyCycleElapsed = 0;
        lobbyHeistCycle += 1;
        if (lobbyHeistCycle % 5 === 0) {
          lobbyHeistState = 'smirking';
          lobbySmirkElapsed = 0;
          smirkTriggerCount += 1;
        }
      }
    }
  }

  assert.ok(lobbyHeistCycle >= 10, `expected at least 10 completed cycles, got ${lobbyHeistCycle}`);
  assert.equal(smirkTriggerCount, 2, 'expected exactly 2 smirk triggers (at cycle 5 and 10)');
});

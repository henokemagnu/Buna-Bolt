import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createRunnerRig } from './models';
import { RUNNER_CHARACTERS } from './types';
import type { WorldTextures } from './textures';

function makeStubTexture(isColor = false): THREE.CanvasTexture {
  const tex = new THREE.DataTexture(new Uint8Array([220, 210, 190, 255]), 1, 1);
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex as unknown as THREE.CanvasTexture;
}

function makeStubWorldTextures(): WorldTextures {
  const c = makeStubTexture(true);
  const d = makeStubTexture(false);
  return {
    contactShadowMap: d,
    tibebMap: c,
    royalTibebMap: c,
    kemisTibebMap: c,
    shemmaMap: c,
    abebeLinenMap: c,
    abebeChestBibMap: c,
    abebeChestBibBump: d,
    abebeChestBibMetal: d,
    abebeCuffMap: c,
    abebeCuffBump: d,
    abebeCuffMetal: d,
    abebeWatchDialMap: c,
    shoeTreadMap: c,
    shoeTreadBump: d,
    abebeShoeLeatherMap: c,
    abebeShoeLeatherBump: d,
    abebeShoeSuedeMap: c,
    abebeShoeTibebMap: c,
    abebeShoeEyestayMap: c,
    abebeShoeToePerfMap: c,
    abebeShoeTongueMap: c,
    abebeShoeFlagTabMap: c,
    abebeShoeSoleMap: c,
    abebeShoeSoleBump: d,
    abebeStreetFleeceMap: c,
    abebeStreetFleeceBump: d,
    abebeStreetTibebMap: c,
    abebeStreetTibebBump: d,
    abebeStreetShoeLeatherMap: c,
    abebeStreetShoeTongueMap: c,
    abebeStreetShoeSoleMap: c,
    abebePlumLinenMap: c,
    abebePlumLinenBump: d,
    abebePlumTibebMap: c,
    abebePlumTibebBump: d,
    abebePlumStoleMap: c,
    abebePlumShoeLeatherMap: c,
    abebePlumShoeSuedeMap: c,
    abebePlumShoeTongueMap: c,
    abebePlumShoeSoleMap: c,
    sefedPowerUpMap: c,
    sefedPowerUpBump: d,
  } as unknown as WorldTextures;
}

test('Abebe Ethiopian court sneakers preserve exact sole contact bounds and rich multi-part geometry', () => {
  const textures = makeStubWorldTextures();
  const abebeChar = RUNNER_CHARACTERS.find((c) => c.id === 'abebe');
  assert.ok(abebeChar, 'abebe character should exist');

  const rig = createRunnerRig(abebeChar, textures);
  rig.root.updateMatrixWorld(true);

  for (const legRig of [rig.leftLegRig, rig.rightLegRig]) {
    assert.equal(legRig.soleBottomOffset, -0.118, 'sneaker soleBottomOffset must remain -0.118');
    assert.equal(legRig.ballLocalZ, 0.102, 'sneaker ballLocalZ must remain 0.102');

    // Measure local bounding box of midsoleGroup relative to ankle origin (neutral pose)
    legRig.midsoleGroup.updateMatrixWorld(true);
    const invAnkle = new THREE.Matrix4().copy(legRig.ankle.matrixWorld).invert();
    const shoeBox = new THREE.Box3();
    legRig.midsoleGroup.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      obj.geometry.computeBoundingBox();
      const bb = obj.geometry.boundingBox;
      if (!bb) return;
      const toAnkle = new THREE.Matrix4().multiplyMatrices(invAnkle, obj.matrixWorld);
      const localBb = bb.clone().applyMatrix4(toAnkle);
      shoeBox.union(localBb);
    });

    assert.ok(
      Math.abs(shoeBox.min.y - -0.118) <= 0.003,
      `Abebe sneaker lowest outsole point ${shoeBox.min.y.toFixed(4)} should match -0.118`,
    );
    assert.ok(
      shoeBox.max.y >= 0.04 && shoeBox.max.y <= 0.065,
      `Abebe sneaker heel pull-tab top ${shoeBox.max.y.toFixed(4)} should rise cleanly above collar`,
    );

    // Ensure rich Ethiopian court sneaker meshes exist (cupsole, outsole, suede, tibeb, tongue, pull tab, laces, toe perf)
    let meshCount = 0;
    legRig.midsoleGroup.traverse((obj) => {
      if (obj instanceof THREE.Mesh) meshCount++;
    });
    assert.ok(meshCount >= 28, `Expected >= 28 articulated sneaker sub-meshes per foot, got ${meshCount}`);
  }

  assert.ok(rig.nitroOutlineMeshes.length > 0, 'Jebena Nitro silhouette outline meshes should be collected');
});

test('Abebe outfit_2 high-top streetwear sneakers preserve -0.118m sole bounds and ankle collar', () => {
  const textures = makeStubWorldTextures();
  const abebeChar = RUNNER_CHARACTERS.find((c) => c.id === 'abebe');
  assert.ok(abebeChar, 'abebe character should exist');

  const rig = createRunnerRig(abebeChar, textures, 'outfit_2');
  rig.root.updateMatrixWorld(true);

  for (const legRig of [rig.leftLegRig, rig.rightLegRig]) {
    assert.equal(legRig.soleBottomOffset, -0.118);
    assert.equal(legRig.ballLocalZ, 0.102);

    legRig.midsoleGroup.updateMatrixWorld(true);
    const invAnkle = new THREE.Matrix4().copy(legRig.ankle.matrixWorld).invert();
    const shoeBox = new THREE.Box3();
    legRig.midsoleGroup.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      obj.geometry.computeBoundingBox();
      const bb = obj.geometry.boundingBox;
      if (!bb) return;
      const toAnkle = new THREE.Matrix4().multiplyMatrices(invAnkle, obj.matrixWorld);
      shoeBox.union(bb.clone().applyMatrix4(toAnkle));
    });

    assert.ok(
      Math.abs(shoeBox.min.y - -0.118) <= 0.003,
      `Streetwear high-top min.y (${shoeBox.min.y.toFixed(4)}) must remain -0.118`,
    );
    assert.ok(
      shoeBox.max.y >= 0.04 && shoeBox.max.y <= 0.065,
      `Streetwear high-top max.y (${shoeBox.max.y.toFixed(4)}) must fit cleanly`,
    );

    // High-top ankle cuff + tibeb rim + tongue extension live cleanly on cuffLagPivot
    assert.ok(legRig.cuffLagPivot && legRig.cuffLagPivot.children.length >= 3);
  }
});

test('Abebe outfit_3 Royal Plum low-top sneakers preserve -0.118m sole bounds and tailored ankle cuffs', () => {
  const textures = makeStubWorldTextures();
  const abebeChar = RUNNER_CHARACTERS.find((c) => c.id === 'abebe');
  assert.ok(abebeChar, 'abebe character should exist');

  const rig = createRunnerRig(abebeChar, textures, 'outfit_3');
  rig.root.updateMatrixWorld(true);

  for (const legRig of [rig.leftLegRig, rig.rightLegRig]) {
    assert.equal(legRig.soleBottomOffset, -0.118);
    assert.equal(legRig.ballLocalZ, 0.102);

    legRig.midsoleGroup.updateMatrixWorld(true);
    const invAnkle = new THREE.Matrix4().copy(legRig.ankle.matrixWorld).invert();
    const shoeBox = new THREE.Box3();
    legRig.midsoleGroup.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      obj.geometry.computeBoundingBox();
      const bb = obj.geometry.boundingBox;
      if (!bb) return;
      const toAnkle = new THREE.Matrix4().multiplyMatrices(invAnkle, obj.matrixWorld);
      shoeBox.union(bb.clone().applyMatrix4(toAnkle));
    });

    assert.ok(
      Math.abs(shoeBox.min.y - -0.118) <= 0.003,
      `Royal Plum low-top min.y (${shoeBox.min.y.toFixed(4)}) must remain -0.118`,
    );
    assert.ok(
      shoeBox.max.y >= 0.04 && shoeBox.max.y <= 0.065,
      `Royal Plum low-top max.y (${shoeBox.max.y.toFixed(4)}) must fit cleanly`,
    );
    assert.ok(legRig.cuffLagPivot && legRig.cuffLagPivot.children.length >= 2);
  }
});

test('Selam and Dawit sneaker rigs continue building cleanly with preserved sole offsets', () => {
  const textures = makeStubWorldTextures();
  for (const id of ['selam', 'dawit'] as const) {
    const char = RUNNER_CHARACTERS.find((c) => c.id === id);
    assert.ok(char, `${id} character should exist`);
    const rig = createRunnerRig(char, textures);
    assert.equal(rig.leftLegRig.soleBottomOffset, -0.118);
    assert.equal(rig.rightLegRig.soleBottomOffset, -0.118);
  }
});

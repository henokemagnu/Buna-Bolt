import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  applyStackedBurlapVariant,
  createStackedBurlapObstacle,
  disposeStackedBurlapCache,
} from './burlapModel';
import { doesRunnerCollideWithObstacle, LANE_POSITIONS } from './rules';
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
  } as unknown as WorldTextures;
}

test('stacked burlap obstacle has zero vertical gaps, fits lane hitbox, uses 4-map PBR, and pools cleanly', () => {
  const textures = makeStubWorldTextures();
  const group = createStackedBurlapObstacle(textures, 0);
  group.updateMatrixWorld(true);

  const sackMeshes = group.userData.sackMeshes as THREE.Mesh[];
  assert.equal(sackMeshes.length, 9, 'expected 9 cross-stacked burlap sacks');

  // Verify every sack has full attributes required for PBR normal + AO + tangents
  for (const mesh of sackMeshes) {
    const geo = mesh.geometry;
    assert.ok(geo.getAttribute('position'), 'sack missing position');
    assert.ok(geo.getAttribute('normal'), 'sack missing normal');
    assert.ok(geo.getAttribute('uv'), 'sack missing uv');
    assert.ok(geo.getAttribute('uv2'), 'sack missing uv2 for aoMap');
    assert.ok(geo.getAttribute('tangent'), 'sack missing tangent for normalMap');
  }

  // Verify pallet + sack tier vertical continuity (zero floating gaps)
  const palletMesh = group.children[1] as THREE.Mesh;
  const palletBox = new THREE.Box3().setFromObject(palletMesh);
  assert.ok(palletBox.min.y >= -0.005 && palletBox.min.y <= 0.015, 'pallet should sit flush on ground y=0');

  const sackBoxes = sackMeshes.map((m) => new THREE.Box3().setFromObject(m));
  // Tiers: [0,1] -> [2,3] -> [4,5] -> [6,7] -> [8]
  const tierBounds = [
    { minY: Math.min(sackBoxes[0].min.y, sackBoxes[1].min.y), maxY: Math.max(sackBoxes[0].max.y, sackBoxes[1].max.y) },
    { minY: Math.min(sackBoxes[2].min.y, sackBoxes[3].min.y), maxY: Math.max(sackBoxes[2].max.y, sackBoxes[3].max.y) },
    { minY: Math.min(sackBoxes[4].min.y, sackBoxes[5].min.y), maxY: Math.max(sackBoxes[4].max.y, sackBoxes[5].max.y) },
    { minY: Math.min(sackBoxes[6].min.y, sackBoxes[7].min.y), maxY: Math.max(sackBoxes[6].max.y, sackBoxes[7].max.y) },
    { minY: sackBoxes[8].min.y, maxY: sackBoxes[8].max.y },
  ];

  // Bottom tier rests directly on pallet deck without floating gap
  assert.ok(tierBounds[0].minY <= palletBox.max.y + 0.002, 'tier 1 sacks must touch pallet deck');
  for (let t = 1; t < tierBounds.length; t++) {
    assert.ok(
      tierBounds[t].minY <= tierBounds[t - 1].maxY + 0.002,
      `tier ${t + 1} must rest flush on tier ${t} with zero floating gap`,
    );
  }

  // Overall physical obstacle silhouette bounds (pallet + sacks + twine, excluding soft ground shadow disc)
  const physicalBox = new THREE.Box3();
  for (let i = 1; i < group.children.length; i++) {
    physicalBox.expandByObject(group.children[i]);
  }
  assert.ok(
    Math.abs(physicalBox.min.x) <= 0.85 && Math.abs(physicalBox.max.x) <= 0.85,
    `width [${physicalBox.min.x.toFixed(3)}, ${physicalBox.max.x.toFixed(3)}] exceeds lane halfWidth 0.85`,
  );
  assert.ok(
    Math.abs(physicalBox.min.z) <= 0.72 && Math.abs(physicalBox.max.z) <= 0.72,
    `depth [${physicalBox.min.z.toFixed(3)}, ${physicalBox.max.z.toFixed(3)}] exceeds lane halfDepth 0.72`,
  );
  assert.ok(
    physicalBox.max.y >= 2.0 && physicalBox.max.y < 2.45,
    `stack height ${physicalBox.max.y.toFixed(3)} should sit around 2.0m-2.4m`,
  );

  // Gameplay hitbox checks remain intact
  assert.equal(doesRunnerCollideWithObstacle(LANE_POSITIONS[1], 0, false, 1, 'stacked_burlap', 0), true);
  assert.equal(doesRunnerCollideWithObstacle(LANE_POSITIONS[1], 2.1, false, 1, 'stacked_burlap', 0), true);
  assert.equal(doesRunnerCollideWithObstacle(LANE_POSITIONS[0], 0, false, 1, 'stacked_burlap', 0), false);

  // Material pooling & variant mixing uses all 3 burlap finishes with zero new material allocation
  const usedMaterials = new Set<THREE.Material>();
  for (let preset = 0; preset < 4; preset++) {
    applyStackedBurlapVariant(group, preset);
    sackMeshes.forEach((m) => usedMaterials.add(m.material as THREE.Material));
  }
  assert.equal(usedMaterials.size, 3, 'all 3 mixed burlap PBR materials should be reused');

  for (const mat of usedMaterials) {
    const phys = mat as THREE.MeshPhysicalMaterial;
    assert.ok(phys.map && phys.normalMap && phys.roughnessMap && phys.aoMap, '4-map PBR missing on sack material');
  }

  // Clean GPU disposal verification
  disposeStackedBurlapCache(textures);
});

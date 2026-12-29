import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  animateAgelgelOpen,
  createAgelgelMesh,
  disposeAgelgelCache,
  disposeAgelgelInstanceMaterials,
  resetAgelgelMeshState,
} from './agelgelModel';
import {
  createAgelgelPbrTextures,
  disposeAgelgelPbrTextures,
} from './agelgelTextures';
import { createSurpriseBoxMesh } from './models';
import { TRANSLATIONS } from './i18n';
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

test('createAgelgelMesh assembles multi-part traditional Ethiopian Agelgel with geometry caching and userData rigs', () => {
  const textures = makeStubWorldTextures();
  const agelgel = createAgelgelMesh(textures);
  assert.ok(agelgel instanceof THREE.Group, 'Agelgel should be a THREE.Group');

  // Verify key sub-rig references are populated in userData
  const bowlGroup = agelgel.userData.bowlGroup as THREE.Group | undefined;
  const lidGroup = agelgel.userData.lidGroup as THREE.Group | undefined;
  const harnessGroup = agelgel.userData.harnessGroup as THREE.Group | undefined;
  const carryLoopGroup = agelgel.userData.carryLoopGroup as THREE.Group | undefined;
  const innerCoreMesh = agelgel.userData.innerCoreMesh as THREE.Mesh | undefined;
  const innerCoreMat = agelgel.userData.innerCoreMat as THREE.MeshBasicMaterial | undefined;
  const rimRing = agelgel.userData.rimRing as THREE.Mesh | undefined;
  const glowSprite = agelgel.userData.glowSprite as THREE.Sprite | undefined;
  const shadow = agelgel.userData.shadow as THREE.Mesh | undefined;

  assert.ok(bowlGroup, 'missing bowlGroup in userData');
  assert.ok(lidGroup, 'missing lidGroup in userData');
  assert.ok(harnessGroup, 'missing harnessGroup in userData');
  assert.ok(carryLoopGroup, 'missing carryLoopGroup in userData');
  assert.ok(innerCoreMesh, 'missing innerCoreMesh in userData');
  assert.ok(innerCoreMat, 'missing innerCoreMat in userData');
  assert.ok(rimRing, 'missing rimRing in userData');
  assert.ok(glowSprite, 'missing glowSprite in userData');
  assert.ok(shadow, 'missing shadow in userData');

  // Verify sub-component counts:
  // bowlGroup: bowlMesh, bowlStitchMesh, wovenCollarMesh, bowlAnchorsMesh, innerCoreMesh
  assert.ok(bowlGroup.children.length >= 4, 'bowlGroup should contain bowl, stitching, collar, and anchors');
  // lidGroup: lidMesh, lidStitchMesh, harnessGroup (which contains lidHarnessMesh and carryLoopGroup)
  assert.ok(lidGroup.children.length >= 3, 'lidGroup should contain lid, stitching, and harness');

  // Verify initial state
  assert.equal(innerCoreMesh.visible, false, 'innerCoreMesh should be invisible before opening');
  assert.equal(innerCoreMat.opacity, 0.0, 'innerCoreMat opacity should be 0.0 initially');

  // Verify geometry cache reuse across multiple instantiations
  const agelgel2 = createAgelgelMesh(textures);
  const bowlMesh1 = bowlGroup.children[0] as THREE.Mesh;
  const bowlMesh2 = (agelgel2.userData.bowlGroup as THREE.Group).children[0] as THREE.Mesh;
  assert.equal(bowlMesh1.geometry, bowlMesh2.geometry, 'geometries should be shared across instances via cache');

  // createSurpriseBoxMesh delegates directly to createAgelgelMesh
  const surpriseBox = createSurpriseBoxMesh(textures);
  assert.ok(surpriseBox.userData.bowlGroup, 'createSurpriseBoxMesh must return valid Agelgel');

  // Teardown
  disposeAgelgelInstanceMaterials(agelgel);
  disposeAgelgelInstanceMaterials(agelgel2);
  disposeAgelgelInstanceMaterials(surpriseBox);
  disposeAgelgelCache(textures);
});

test('animateAgelgelOpen and resetAgelgelMeshState handle pickup/opening sequence smoothly', () => {
  const textures = makeStubWorldTextures();
  const agelgel = createAgelgelMesh(textures);
  const lidGroup = agelgel.userData.lidGroup as THREE.Group;
  const harnessGroup = agelgel.userData.harnessGroup as THREE.Group;
  const carryLoopGroup = agelgel.userData.carryLoopGroup as THREE.Group;
  const innerCoreMesh = agelgel.userData.innerCoreMesh as THREE.Mesh;
  const innerCoreMat = agelgel.userData.innerCoreMat as THREE.MeshBasicMaterial;

  // Phase 1: progress 0.25 (straps begin lifting and slackening)
  animateAgelgelOpen(agelgel, 0.25);
  assert.ok(harnessGroup.position.y > 0, 'harnessGroup should lift upwards during opening');
  assert.ok(carryLoopGroup.rotation.x < 0, 'carryLoop should tilt as straps loosen');

  // Phase 2: progress 0.50 (lid lifts & tilts back, inner reward core reveals & flaring)
  animateAgelgelOpen(agelgel, 0.5);
  assert.ok(lidGroup.position.y > 0.15, 'lid should be elevated significantly');
  assert.ok(lidGroup.position.z < 0, 'lid should tilt/offset backwards');
  assert.ok(innerCoreMesh.visible, 'inner core should be visible during reveal phase');
  assert.ok(innerCoreMat.opacity > 0.2, 'inner core should flare brightly');

  // Phase 3: progress 1.0 (settles and fades out)
  animateAgelgelOpen(agelgel, 1.0);
  assert.ok(agelgel.scale.x <= 0.2, 'whole agelgel should shrink down near zero at finish');
  assert.ok(innerCoreMat.opacity <= 0.05, 'inner core should fade out');

  // Reset: restore pristine initial state
  resetAgelgelMeshState(agelgel);
  assert.equal(lidGroup.position.y, 0, 'lid position Y should be reset to 0');
  assert.equal(lidGroup.position.z, 0, 'lid position Z should be reset to 0');
  assert.equal(lidGroup.rotation.x, 0, 'lid rotation X should be reset to 0');
  assert.equal(harnessGroup.position.y, 0, 'harness position Y should be reset to 0');
  assert.equal(innerCoreMesh.visible, false, 'innerCoreMesh should be hidden again');
  assert.equal(innerCoreMat.opacity, 0, 'innerCoreMat opacity should be 0');
  assert.ok(Math.abs(agelgel.scale.x - 1.06) < 0.001, 'agelgel scale should be restored to 1.06');

  // Teardown
  disposeAgelgelInstanceMaterials(agelgel);
  disposeAgelgelCache(textures);
});

test('createAgelgelPbrTextures generates 10 procedural textures with correct color spaces and wrap modes', () => {
  // Mock canvas and 2D context for headless unit testing
  const stubCanvas = { width: 256, height: 256 } as unknown as HTMLCanvasElement;
  const stubCtx = {
    createImageData: (w: number, h: number) => ({
      width: w,
      height: h,
      data: new Uint8ClampedArray(w * h * 4),
    }),
    putImageData: () => {},
  } as unknown as CanvasRenderingContext2D;

  const makeCanvas = (w: number, h: number) => ({
    canvas: { width: w, height: h } as HTMLCanvasElement,
    ctx: stubCtx,
  });

  const tuneTex = (tex: THREE.CanvasTexture, isColor = false) => {
    if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };

  const pbr = createAgelgelPbrTextures(makeCanvas, tuneTex);

  // Verify all 10 maps exist
  assert.ok(pbr.leatherMap, 'leatherMap missing');
  assert.ok(pbr.leatherNormalMap, 'leatherNormalMap missing');
  assert.ok(pbr.leatherRoughnessMap, 'leatherRoughnessMap missing');
  assert.ok(pbr.leatherAoMap, 'leatherAoMap missing');
  assert.ok(pbr.wovenRimMap, 'wovenRimMap missing');
  assert.ok(pbr.wovenRimNormalMap, 'wovenRimNormalMap missing');
  assert.ok(pbr.wovenRimRoughnessMap, 'wovenRimRoughnessMap missing');
  assert.ok(pbr.rawhideMap, 'rawhideMap missing');
  assert.ok(pbr.rawhideNormalMap, 'rawhideNormalMap missing');
  assert.ok(pbr.rawhideRoughnessMap, 'rawhideRoughnessMap missing');

  // Verify SRGBColorSpace on albedo textures
  assert.equal(pbr.leatherMap.colorSpace, THREE.SRGBColorSpace, 'leatherMap must be sRGB');
  assert.equal(pbr.wovenRimMap.colorSpace, THREE.SRGBColorSpace, 'wovenRimMap must be sRGB');
  assert.equal(pbr.rawhideMap.colorSpace, THREE.SRGBColorSpace, 'rawhideMap must be sRGB');

  // Verify repeat wraps on normal/roughness data maps
  assert.equal(pbr.leatherMap.wrapS, THREE.RepeatWrapping);
  assert.equal(pbr.wovenRimNormalMap.wrapS, THREE.RepeatWrapping);

  // Clean disposal without errors
  disposeAgelgelPbrTextures(pbr);
});

test('i18n dictionary supports Ethiopian Agelgel across all 8 supported languages', () => {
  const supportedLocales = ['en', 'am', 'es', 'fr', 'de', 'ru', 'zh', 'ar'] as const;
  for (const locale of supportedLocales) {
    const dict = TRANSLATIONS[locale];
    assert.ok(dict, `dictionary missing for ${locale}`);
    assert.ok(dict.tabSurpriseBox && dict.tabSurpriseBox.length > 0, `tabSurpriseBox missing in ${locale}`);
    assert.ok(dict.agelgelFullTitle && dict.agelgelFullTitle.length > 0, `agelgelFullTitle missing in ${locale}`);
    assert.ok(dict.openSurpriseBox && dict.openSurpriseBox.length > 0, `openSurpriseBox missing in ${locale}`);
    assert.ok(dict.surpriseBoxHint && dict.surpriseBoxHint.length > 0, `surpriseBoxHint missing in ${locale}`);
    assert.ok(dict.upgradeSurpriseTitle && dict.upgradeSurpriseTitle.length > 0, `upgradeSurpriseTitle missing in ${locale}`);

    // Verify presence of "Agelgel" or Amharic "አገልግል" in the key labels
    const hasAgelgelRef =
      dict.agelgelFullTitle.includes('Agelgel') ||
      dict.agelgelFullTitle.includes('አገልግል');
    assert.ok(hasAgelgelRef, `agelgelFullTitle in ${locale} should reference Agelgel or አገልግል`);
  }
});

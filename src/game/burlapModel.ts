import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { WorldTextures } from './textures';

interface SackSpec {
  length: number;
  height: number;
  width: number;
  cinchU: number | null;
  seed: number;
}

interface SackGeometryBundle {
  sackGeo: THREE.BufferGeometry;
  twineGeo: THREE.BufferGeometry | null;
}

interface StackedBurlapCache {
  sackMaterials: [
    THREE.MeshPhysicalMaterial,
    THREE.MeshPhysicalMaterial,
    THREE.MeshPhysicalMaterial,
  ];
  twineMaterial: THREE.MeshStandardMaterial;
  palletMaterial: THREE.MeshStandardMaterial;
  shadowMaterial: THREE.MeshBasicMaterial;
  palletGeo: THREE.BufferGeometry;
  shadowGeo: THREE.CircleGeometry;
  sackBundles: {
    L1: SackGeometryBundle;
    L2: SackGeometryBundle;
    L3: SackGeometryBundle;
    L4: SackGeometryBundle;
    Crown: SackGeometryBundle;
  };
}

const stackedBurlapCacheMap = new WeakMap<WorldTextures, StackedBurlapCache>();

// Mix patterns across the 9 sacks in a cross-stacked pile so plain jute,
// red/blue Ethiopian Arabica striped sacks, and green-banded Washed Buna
// sacks appear naturally interleaved in every run.
const STACK_MATERIAL_PRESETS: readonly (readonly [
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
])[] = [
  // Preset 0: Red/Blue export hero + green lower tiers + plain twine crown
  [2, 1, 1, 2, 0, 1, 2, 0, 0],
  // Preset 1: Green Washed Buna stack anchored by red/blue & natural jute
  [1, 2, 2, 0, 2, 1, 0, 2, 1],
  // Preset 2: Traditional twine-bound golden jute base & crown with export stripes
  [0, 0, 1, 2, 0, 1, 1, 2, 2],
  // Preset 3: Warehouse mixed lot pile (all 3 styles interleaved front & center)
  [2, 1, 0, 1, 2, 2, 1, 0, 1],
];

function seededNoise(x: number, y: number, seed: number): number {
  const n = Math.sin(x * 12.9898 + y * 78.233 + seed * 37.719) * 43758.5453;
  return n - Math.floor(n);
}

function evaluatePillowSackPoint(
  u: number,
  theta: number,
  spec: SackSpec,
  out: THREE.Vector3,
): void {
  const halfL = spec.length * 0.5;
  const halfH = spec.height * 0.5;
  const halfW = spec.width * 0.5;

  // Longitudinal envelope: fast swell from pinched stitched seams at u = 0 and u = 1
  const s = Math.sin(Math.PI * u);
  const archY = Math.pow(Math.max(0, s), 0.56);
  const widthProfile = 0.8 + 0.2 * Math.pow(Math.max(0, s), 0.42);

  // Corner "ear" flare near the stitched ends (u close to 0 or 1)
  const endDist = Math.abs(2 * u - 1);
  const earMask = Math.pow(Math.max(0, (endDist - 0.55) / 0.45), 1.6);

  // Cross-section direction: theta=0 bottom (-Y), pi/2 front (+Z), pi top (+Y), 3pi/2 back (-Z)
  const rawY = -Math.cos(theta);
  const rawZ = Math.sin(theta);

  // Gravity compression: bottom settles wider/flatter against lower tier; top bulges organically
  const compY =
    rawY < 0
      ? -Math.pow(Math.abs(rawY), 0.74) * 0.86
      : Math.pow(rawY, 0.88) * 1.04;

  // Side seam flange bump along +/-Z middle line and subtle corner ear curls
  const seamLineMask = Math.exp(-(rawY * rawY) / 0.045);
  const seamLip = seamLineMask * (0.011 + 0.016 * earMask);

  // Subtle organic cloth sag & micro-wrinkles along the belly
  const sag =
    -0.014 * Math.pow(endDist, 2.2) * (1 - Math.abs(rawY) * 0.4) +
    (seededNoise(u * 4.5, Math.sin(theta) * 2.5, spec.seed) - 0.5) * 0.012 * s;

  // Corner ear curl lifts pinched corners slightly like hand-sewn burlap ears
  const cornerCurl =
    earMask *
    0.022 *
    Math.sin(theta * 2 + spec.seed * 1.1) *
    (rawZ >= 0 ? 1 : -0.7);

  // Waist cinch indentation where braided jute twine bites into the fabric
  let cinchScale = 1.0;
  if (spec.cinchU !== null) {
    const dCinch = (u - spec.cinchU) / 0.048;
    const cinchPull = Math.exp(-(dCinch * dCinch));
    cinchScale = 1 - 0.14 * cinchPull;
  }

  // Slight pinched end overhang along X at very tips
  const x = (u - 0.5) * spec.length + earMask * 0.018 * (u < 0.5 ? -1 : 1) * seamLineMask;
  const y =
    compY * halfH * archY * cinchScale +
    sag +
    cornerCurl;
  const z =
    (rawZ * halfW * widthProfile * (1 + 0.11 * earMask) + (rawZ >= 0 ? seamLip : -seamLip)) *
    cinchScale;

  out.set(x, y, z);
}

function buildPillowSackGeometry(spec: SackSpec): SackGeometryBundle {
  const uSteps = 26;
  const vSteps = 20;
  const cols = uSteps + 1;
  const rows = vSteps + 1;
  const vertCount = cols * rows;

  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const pt = new THREE.Vector3();

  for (let i = 0; i <= uSteps; i++) {
    const u = i / uSteps;
    for (let j = 0; j <= vSteps; j++) {
      const v = j / vSteps;
      const theta = v * Math.PI * 2;
      evaluatePillowSackPoint(u, theta, spec, pt);

      const idx = i * rows + j;
      positions[idx * 3] = pt.x;
      positions[idx * 3 + 1] = pt.y;
      positions[idx * 3 + 2] = pt.z;

      uvs[idx * 2] = u;
      uvs[idx * 2 + 1] = v;
    }
  }

  const indices: number[] = [];
  for (let i = 0; i < uSteps; i++) {
    for (let j = 0; j < vSteps; j++) {
      const a = i * rows + j;
      const b = (i + 1) * rows + j;
      const c = i * rows + (j + 1);
      const d = (i + 1) * rows + (j + 1);
      // Outward CCW winding (+u x +v)
      indices.push(a, b, d);
      indices.push(a, d, c);
    }
  }

  const sackGeo = new THREE.BufferGeometry();
  sackGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  sackGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  sackGeo.setAttribute('uv2', new THREE.BufferAttribute(new Float32Array(uvs), 2));
  sackGeo.setIndex(indices);
  sackGeo.computeVertexNormals();
  sackGeo.computeTangents();

  if (spec.cinchU === null) {
    return { sackGeo, twineGeo: null };
  }

  // Build braided twine waist loop + top shoulder knot + loose frayed tails
  const twineParts: THREE.BufferGeometry[] = [];
  const loopPts: THREE.Vector3[] = [];
  const loopSegs = 28;
  const ropeRadius = 0.0145;
  const samplePt = new THREE.Vector3();

  for (let k = 0; k < loopSegs; k++) {
    const theta = (k / loopSegs) * Math.PI * 2;
    evaluatePillowSackPoint(spec.cinchU, theta, spec, samplePt);
    const radial = Math.hypot(samplePt.y, samplePt.z) || 1;
    // Sit snugly inside the indented groove with slight radial proud relief
    const push = ropeRadius * 0.58;
    loopPts.push(
      new THREE.Vector3(
        samplePt.x + Math.sin(theta * 3) * 0.004,
        samplePt.y + (samplePt.y / radial) * push,
        samplePt.z + (samplePt.z / radial) * push,
      ),
    );
  }
  const waistCurve = new THREE.CatmullRomCurve3(loopPts, true);
  twineParts.push(new THREE.TubeGeometry(waistCurve, 32, ropeRadius, 6, true));

  // Secondary slightly offset parallel cord wrap
  const wrapPts = loopPts.map(
    (p, idx) =>
      new THREE.Vector3(
        p.x + 0.022 + Math.cos(idx * 0.7) * 0.003,
        p.y * 1.01,
        p.z * 1.01,
      ),
  );
  const wrapCurve = new THREE.CatmullRomCurve3(wrapPts, true);
  twineParts.push(new THREE.TubeGeometry(wrapCurve, 28, ropeRadius * 0.78, 5, true));

  // Top-front knot & two frayed hanging tails over the +Z shoulder (visible to runner)
  const knotAnchor = new THREE.Vector3();
  evaluatePillowSackPoint(spec.cinchU, Math.PI * 0.72, spec, knotAnchor);
  const knotGeo = new THREE.SphereGeometry(0.026, 7, 6);
  knotGeo.translate(knotAnchor.x + 0.01, knotAnchor.y + 0.012, knotAnchor.z + 0.012);
  twineParts.push(knotGeo);

  const midFront = new THREE.Vector3();
  const lowFront = new THREE.Vector3();
  evaluatePillowSackPoint(spec.cinchU, Math.PI * 0.52, spec, midFront);
  evaluatePillowSackPoint(spec.cinchU, Math.PI * 0.34, spec, lowFront);

  const tail1Curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(knotAnchor.x + 0.01, knotAnchor.y + 0.012, knotAnchor.z + 0.014),
    new THREE.Vector3(midFront.x + 0.05, midFront.y + 0.01, midFront.z + 0.028),
    new THREE.Vector3(lowFront.x + 0.08, lowFront.y - 0.02, lowFront.z + 0.036),
  ]);
  twineParts.push(new THREE.TubeGeometry(tail1Curve, 10, 0.011, 5, false));

  const tail2Curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(knotAnchor.x + 0.005, knotAnchor.y + 0.014, knotAnchor.z + 0.014),
    new THREE.Vector3(knotAnchor.x - 0.06, knotAnchor.y + 0.022, knotAnchor.z + 0.024),
    new THREE.Vector3(midFront.x - 0.09, midFront.y + 0.025, midFront.z + 0.034),
  ]);
  twineParts.push(new THREE.TubeGeometry(tail2Curve, 10, 0.0095, 5, false));

  // Normalize attributes across all twine parts and weld into indexed geometry for tangents
  for (const part of twineParts) {
    if (!part.getAttribute('uv2') && part.getAttribute('uv')) {
      part.setAttribute('uv2', part.getAttribute('uv').clone());
    }
  }
  const mergedRaw = mergeGeometries(twineParts, false);
  for (const part of twineParts) part.dispose();

  const twineGeo = mergeVertices(mergedRaw, 1e-4);
  mergedRaw.dispose();
  if (!twineGeo.getAttribute('uv2') && twineGeo.getAttribute('uv')) {
    twineGeo.setAttribute('uv2', twineGeo.getAttribute('uv').clone());
  }
  twineGeo.computeVertexNormals();
  twineGeo.computeTangents();

  return { sackGeo, twineGeo };
}

function buildChamferedPlank(width: number, height: number, depth: number): THREE.BufferGeometry {
  const hw = width * 0.5;
  const hh = height * 0.5;
  const bevel = Math.min(0.005, hh * 0.25);

  const shape = new THREE.Shape();
  shape.moveTo(-hw + bevel, -hh);
  shape.lineTo(hw - bevel, -hh);
  shape.lineTo(hw, -hh + bevel);
  shape.lineTo(hw, hh - bevel);
  shape.lineTo(hw - bevel, hh);
  shape.lineTo(-hw + bevel, hh);
  shape.lineTo(-hw, hh - bevel);
  shape.lineTo(-hw, -hh + bevel);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.02, depth - bevel * 2),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 1,
    curveSegments: 1,
  });
  geo.translate(0, 0, -(depth - bevel * 2) * 0.5);

  // Planar top-projected UVs sized nicely to pallet wood grain
  const pos = geo.getAttribute('position');
  const uv = geo.getAttribute('uv');
  if (pos && uv) {
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i);
      const py = pos.getY(i);
      const pz = pos.getZ(i);
      uv.setXY(i, (px + 0.85) / 1.7, (pz + py * 0.5 + 0.72) / 1.44);
    }
    uv.needsUpdate = true;
  }
  return geo;
}

function buildSlattedPalletGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const palletW = 1.66;
  const palletD = 1.38;

  // 6 chamfered top deck slats (y = 0.104..0.140)
  const deckZ = [-0.575, -0.345, -0.115, 0.115, 0.345, 0.575];
  for (const z of deckZ) {
    const slat = buildChamferedPlank(palletW, 0.036, 0.185);
    slat.translate(0, 0.122, z);
    parts.push(slat);
  }

  // 3 longitudinal stringer beams (y = 0.024..0.104) with notched forklift bays
  const stringerX = [-0.68, 0, 0.68];
  const blockZ = [-0.52, 0, 0.52];
  for (const sx of stringerX) {
    // Upper continuous stringer rail
    const rail = buildChamferedPlank(0.095, 0.03, palletD - 0.02);
    rail.translate(sx, 0.09, 0);
    parts.push(rail);

    // 3 notched heavy spacer blocks per stringer (leaves realistic side forklift windows)
    for (const bz of blockZ) {
      const block = buildChamferedPlank(0.098, 0.056, 0.24);
      block.translate(sx, 0.052, bz);
      parts.push(block);
    }

    // Bottom skid runner board (y = 0.000..0.024)
    const runner = buildChamferedPlank(0.118, 0.024, palletD);
    runner.translate(sx, 0.012, 0);
    parts.push(runner);
  }

  for (const part of parts) {
    if (!part.getAttribute('uv2') && part.getAttribute('uv')) {
      part.setAttribute('uv2', part.getAttribute('uv').clone());
    }
  }

  const mergedRaw = mergeGeometries(parts, false);
  for (const part of parts) part.dispose();

  const indexed = mergeVertices(mergedRaw, 1e-4);
  mergedRaw.dispose();

  // Ensure uv2 covers full pallet top footprint cleanly for contact AO map
  const pos = indexed.getAttribute('position');
  const uv2 = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    uv2[i * 2] = Math.max(0, Math.min(1, (pos.getX(i) + palletW * 0.5) / palletW));
    uv2[i * 2 + 1] = Math.max(0, Math.min(1, (pos.getZ(i) + palletD * 0.5) / palletD));
  }
  indexed.setAttribute('uv2', new THREE.BufferAttribute(uv2, 2));
  indexed.computeVertexNormals();
  indexed.computeTangents();
  return indexed;
}

function getStackedBurlapCache(textures: WorldTextures): StackedBurlapCache {
  const existing = stackedBurlapCacheMap.get(textures);
  if (existing) return existing;

  const pbr = textures.burlap;
  const sackMaterials: [
    THREE.MeshPhysicalMaterial,
    THREE.MeshPhysicalMaterial,
    THREE.MeshPhysicalMaterial,
  ] = [
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: pbr.albedoVariants[0],
      normalMap: pbr.normalMap,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughnessMap: pbr.roughnessMap,
      roughness: 1.0,
      metalness: 0.0,
      aoMap: pbr.aoMap,
      aoMapIntensity: 0.88,
      sheen: 0.42,
      sheenRoughness: 0.85,
      sheenColor: new THREE.Color(0xf6e2b8),
    }),
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: pbr.albedoVariants[1],
      normalMap: pbr.normalMap,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughnessMap: pbr.roughnessMap,
      roughness: 1.0,
      metalness: 0.0,
      aoMap: pbr.aoMap,
      aoMapIntensity: 0.88,
      sheen: 0.42,
      sheenRoughness: 0.85,
      sheenColor: new THREE.Color(0xf6e2b8),
    }),
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: pbr.albedoVariants[2],
      normalMap: pbr.normalMap,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughnessMap: pbr.roughnessMap,
      roughness: 1.0,
      metalness: 0.0,
      aoMap: pbr.aoMap,
      aoMapIntensity: 0.88,
      sheen: 0.42,
      sheenRoughness: 0.85,
      sheenColor: new THREE.Color(0xf6e2b8),
    }),
  ];

  const twineMaterial = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: pbr.twineMap,
    normalMap: pbr.twineNormalMap,
    normalScale: new THREE.Vector2(1.25, 1.25),
    roughnessMap: pbr.twineRoughnessMap,
    roughness: 1.0,
    metalness: 0.0,
  });

  const palletMaterial = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: pbr.palletMap,
    normalMap: pbr.palletNormalMap,
    normalScale: new THREE.Vector2(1.05, 1.05),
    roughnessMap: pbr.palletRoughnessMap,
    roughness: 1.0,
    metalness: 0.02,
    aoMap: pbr.palletAoMap,
    aoMapIntensity: 0.92,
  });

  const shadowMaterial = new THREE.MeshBasicMaterial({
    map: textures.contactShadowMap,
    transparent: true,
    depthWrite: false,
    opacity: 0.56,
  });

  const cache: StackedBurlapCache = {
    sackMaterials,
    twineMaterial,
    palletMaterial,
    shadowMaterial,
    palletGeo: buildSlattedPalletGeometry(),
    shadowGeo: new THREE.CircleGeometry(1.18, 18),
    sackBundles: {
      L1: buildPillowSackGeometry({ length: 1.54, height: 0.48, width: 0.64, cinchU: 0.36, seed: 11 }),
      L2: buildPillowSackGeometry({ length: 1.28, height: 0.48, width: 0.74, cinchU: 0.62, seed: 23 }),
      L3: buildPillowSackGeometry({ length: 1.44, height: 0.47, width: 0.62, cinchU: 0.38, seed: 37 }),
      L4: buildPillowSackGeometry({ length: 1.16, height: 0.45, width: 0.68, cinchU: null, seed: 53 }),
      Crown: buildPillowSackGeometry({ length: 1.24, height: 0.43, width: 0.72, cinchU: 0.35, seed: 71 }),
    },
  };

  stackedBurlapCacheMap.set(textures, cache);
  return cache;
}

export function applyStackedBurlapVariant(group: THREE.Group, variantIdx: number): void {
  const cache = group.userData.burlapCache as StackedBurlapCache | undefined;
  const sackMeshes = group.userData.sackMeshes as THREE.Mesh[] | undefined;
  if (!cache || !sackMeshes) return;

  const safePreset =
    STACK_MATERIAL_PRESETS[((Math.floor(variantIdx) % STACK_MATERIAL_PRESETS.length) + STACK_MATERIAL_PRESETS.length) % STACK_MATERIAL_PRESETS.length];
  for (let i = 0; i < sackMeshes.length; i++) {
    const matIdx = safePreset[i % safePreset.length] ?? 0;
    sackMeshes[i].material = cache.sackMaterials[matIdx] ?? cache.sackMaterials[0];
  }
}

export function createStackedBurlapObstacle(
  textures: WorldTextures,
  variantIdx = 0,
): THREE.Group {
  const cache = getStackedBurlapCache(textures);
  const group = new THREE.Group();

  // Soft ground contact shadow anchored beneath pallet
  const shadow = new THREE.Mesh(cache.shadowGeo, cache.shadowMaterial);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.016;
  group.add(shadow);

  // Weathered slatted timber pallet base (y = 0..0.140)
  const palletMesh = new THREE.Mesh(cache.palletGeo, cache.palletMaterial);
  palletMesh.castShadow = true;
  palletMesh.receiveShadow = true;
  group.add(palletMesh);

  // 4-layer cross-stacked pile + top hero crown sack (9 sacks, zero gaps, <= 1.66m x 1.38m x ~2.13m)
  const placements: ReadonlyArray<{
    bundle: SackGeometryBundle;
    pos: readonly [number, number, number];
    rotY: number;
    rotZ?: number;
    withTwine: boolean;
  }> = [
    // Tier 1 (resting flush on pallet deck y = 0.140)
    { bundle: cache.sackBundles.L1, pos: [0, 0.355, -0.315], rotY: 0.038, withTwine: false },
    { bundle: cache.sackBundles.L1, pos: [0, 0.355, 0.315], rotY: -0.045, withTwine: true },
    // Tier 2 (cross-stacked 90° along Z)
    { bundle: cache.sackBundles.L2, pos: [-0.37, 0.755, 0], rotY: Math.PI / 2 + 0.052, withTwine: false },
    { bundle: cache.sackBundles.L2, pos: [0.37, 0.755, 0], rotY: Math.PI / 2 - 0.042, withTwine: true },
    // Tier 3 (cross-stacked along X)
    { bundle: cache.sackBundles.L3, pos: [0, 1.15, -0.285], rotY: -0.055, withTwine: false },
    { bundle: cache.sackBundles.L3, pos: [0, 1.15, 0.285], rotY: 0.048, withTwine: true },
    // Tier 4 (cross-stacked 90° along Z)
    { bundle: cache.sackBundles.L4, pos: [-0.32, 1.535, 0], rotY: Math.PI / 2 - 0.058, withTwine: false },
    { bundle: cache.sackBundles.L4, pos: [0.32, 1.535, 0], rotY: Math.PI / 2 + 0.046, withTwine: false },
    // Tier 5 (Hero crown sack atop pile)
    { bundle: cache.sackBundles.Crown, pos: [0, 1.915, 0], rotY: 0.062, rotZ: 0.018, withTwine: true },
  ];

  const sackMeshes: THREE.Mesh[] = [];
  for (const item of placements) {
    const sackHolder = new THREE.Group();
    sackHolder.position.set(item.pos[0], item.pos[1], item.pos[2]);
    sackHolder.rotation.y = item.rotY;
    if (item.rotZ) sackHolder.rotation.z = item.rotZ;

    const sackMesh = new THREE.Mesh(item.bundle.sackGeo, cache.sackMaterials[0]);
    sackMesh.castShadow = true;
    sackMesh.receiveShadow = true;
    sackHolder.add(sackMesh);
    sackMeshes.push(sackMesh);

    if (item.withTwine && item.bundle.twineGeo) {
      const twineMesh = new THREE.Mesh(item.bundle.twineGeo, cache.twineMaterial);
      twineMesh.castShadow = true;
      sackHolder.add(twineMesh);
    }

    group.add(sackHolder);
  }

  group.userData.burlapCache = cache;
  group.userData.sackMeshes = sackMeshes;
  applyStackedBurlapVariant(group, variantIdx);
  return group;
}

export function disposeStackedBurlapCache(textures: WorldTextures): void {
  const cache = stackedBurlapCacheMap.get(textures);
  if (!cache) return;
  stackedBurlapCacheMap.delete(textures);

  cache.palletGeo.dispose();
  cache.shadowGeo.dispose();
  Object.values(cache.sackBundles).forEach((bundle) => {
    bundle.sackGeo.dispose();
    bundle.twineGeo?.dispose();
  });

  cache.sackMaterials.forEach((m) => m.dispose());
  cache.twineMaterial.dispose();
  cache.palletMaterial.dispose();
  cache.shadowMaterial.dispose();
}

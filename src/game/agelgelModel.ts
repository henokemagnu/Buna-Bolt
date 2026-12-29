import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { WorldTextures } from './textures';

interface AgelgelCache {
  leatherMat: THREE.MeshStandardMaterial;
  stitchMat: THREE.MeshStandardMaterial;
  wovenRimMat: THREE.MeshStandardMaterial;
  rawhideMat: THREE.MeshStandardMaterial;
  innerCoreMat: THREE.MeshBasicMaterial;
  bowlGeo: THREE.BufferGeometry;
  bowlStitchGeo: THREE.BufferGeometry;
  wovenCollarGeo: THREE.TorusGeometry;
  bowlAnchorsGeo: THREE.BufferGeometry;
  lidGeo: THREE.BufferGeometry;
  lidStitchGeo: THREE.BufferGeometry;
  lidHarnessGeo: THREE.BufferGeometry;
  carryLoopGeo: THREE.BufferGeometry;
  innerCoreGeo: THREE.SphereGeometry;
  rimRingGeo: THREE.TorusGeometry;
  shadowGeo: THREE.CircleGeometry;
}

const agelgelCacheMap = new WeakMap<WorldTextures, AgelgelCache>();

function ensureUv2(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const uv = geo.getAttribute('uv');
  if (uv && !geo.getAttribute('uv2')) {
    geo.setAttribute('uv2', uv.clone());
  }
  return geo;
}

/**
 * Builds a flat leather-strap ribbon geometry along a 3D CatmullRomCurve3,
 * with optional twist along the curve (used for the tall asymmetric carry handle).
 */
function buildRibbonStripGeometry(
  points: THREE.Vector3[],
  width: number,
  thickness: number,
  tubularSegments: number,
  twistAtMid = 0,
  preferredNormal?: THREE.Vector3,
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const ringPts = 6; // Flat beveled strap profile (6-point rounded rectangle)
  const hw = width * 0.5;
  const ht = thickness * 0.5;
  const profile: [number, number][] = [
    [-hw, 0],
    [-hw * 0.72, ht],
    [hw * 0.72, ht],
    [hw, 0],
    [hw * 0.72, -ht],
    [-hw * 0.72, -ht],
  ];

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const tangent = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const binormal = new THREE.Vector3();
  const refUp = preferredNormal ? preferredNormal.clone().normalize() : new THREE.Vector3(0, 1, 0);
  const altUp = new THREE.Vector3(0, 0, 1);

  for (let i = 0; i <= tubularSegments; i++) {
    const u = i / tubularSegments;
    const pt = curve.getPointAt(u);
    curve.getTangentAt(u, tangent).normalize();

    const dot = Math.abs(tangent.dot(refUp));
    const up = dot > 0.92 ? altUp : refUp;
    binormal.crossVectors(tangent, up).normalize();
    normal.crossVectors(binormal, tangent).normalize();

    if (twistAtMid !== 0) {
      const twist = Math.sin(u * Math.PI) * twistAtMid;
      const cosT = Math.cos(twist);
      const sinT = Math.sin(twist);
      const bx = binormal.x * cosT + normal.x * sinT;
      const by = binormal.y * cosT + normal.y * sinT;
      const bz = binormal.z * cosT + normal.z * sinT;
      const nx = -binormal.x * sinT + normal.x * cosT;
      const ny = -binormal.y * sinT + normal.y * cosT;
      const nz = -binormal.z * sinT + normal.z * cosT;
      binormal.set(bx, by, bz);
      normal.set(nx, ny, nz);
    }

    for (let j = 0; j <= ringPts; j++) {
      const [px, py] = profile[j % ringPts];
      positions.push(
        pt.x + binormal.x * px + normal.x * py,
        pt.y + binormal.y * px + normal.y * py,
        pt.z + binormal.z * px + normal.z * py,
      );
      uvs.push(u * 2.5, j / ringPts);
    }
  }

  const stride = ringPts + 1;
  for (let i = 0; i < tubularSegments; i++) {
    for (let j = 0; j < ringPts; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return ensureUv2(geo);
}

function buildStitchRingGeometry(
  count: number,
  radius: number,
  y: number,
  tiltX: number,
  stitchLen: number,
  stitchRadius: number,
): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const baseGeo = new THREE.CapsuleGeometry(stitchRadius, stitchLen, 3, 6);
  for (let i = 0; i < count; i++) {
    const theta = (i / count) * Math.PI * 2;
    const g = baseGeo.clone();
    g.rotateZ(Math.PI / 2);
    g.rotateX(tiltX);
    g.rotateY(-theta + Math.PI / 2);
    g.translate(Math.cos(theta) * radius, y, Math.sin(theta) * radius);
    parts.push(g);
  }
  baseGeo.dispose();
  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  return ensureUv2(merged);
}

function getOrCreateAgelgelCache(textures: WorldTextures): AgelgelCache {
  const existing = agelgelCacheMap.get(textures);
  if (existing) return existing;

  const leatherMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.agelgel.leatherMap,
    normalMap: textures.agelgel.leatherNormalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: textures.agelgel.leatherRoughnessMap,
    aoMap: textures.agelgel.leatherAoMap,
    aoMapIntensity: 0.72,
    roughness: 0.62,
    metalness: 0.04,
    emissive: 0x451a03,
    emissiveIntensity: 0.14,
  });

  const stitchMat = new THREE.MeshStandardMaterial({
    color: 0x2c1408,
    roughness: 0.84,
    metalness: 0.02,
  });

  const wovenRimMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.agelgel.wovenRimMap,
    normalMap: textures.agelgel.wovenRimNormalMap,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughnessMap: textures.agelgel.wovenRimRoughnessMap,
    roughness: 0.84,
    metalness: 0.0,
  });

  const rawhideMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.agelgel.rawhideMap,
    normalMap: textures.agelgel.rawhideNormalMap,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughnessMap: textures.agelgel.rawhideRoughnessMap,
    roughness: 0.76,
    metalness: 0.02,
    emissive: 0x78350f,
    emissiveIntensity: 0.08,
  });

  const innerCoreMat = new THREE.MeshBasicMaterial({
    color: 0xfde047,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  // 1. Lower Bowl Body (deep rounded tapered leather bowl + thick lined interior)
  const bowlProfile: THREE.Vector2[] = [
    new THREE.Vector2(0.0, -0.225),
    new THREE.Vector2(0.14, -0.22),
    new THREE.Vector2(0.24, -0.195),
    new THREE.Vector2(0.325, -0.145),
    new THREE.Vector2(0.382, -0.075),
    new THREE.Vector2(0.414, -0.005),
    new THREE.Vector2(0.424, 0.032),
    new THREE.Vector2(0.416, 0.048),
    new THREE.Vector2(0.392, 0.052),
    new THREE.Vector2(0.372, 0.038),
    new THREE.Vector2(0.352, -0.045),
    new THREE.Vector2(0.285, -0.138),
    new THREE.Vector2(0.16, -0.175),
    new THREE.Vector2(0.0, -0.18),
  ];
  const bowlGeo = ensureUv2(new THREE.LatheGeometry(bowlProfile, 36));
  bowlGeo.computeVertexNormals();

  // Saddle-stitching circling right below the lower bowl rim
  const bowlStitchGeo = buildStitchRingGeometry(34, 0.421, 0.022, 0.35, 0.028, 0.0065);

  // Woven coiled grass collar peeking out along the seam between bowl & lid
  const wovenCollarGeo = new THREE.TorusGeometry(0.392, 0.029, 10, 42);
  wovenCollarGeo.rotateX(Math.PI / 2);
  ensureUv2(wovenCollarGeo);

  // 4 Side Raw-Hide Anchor Tabs fastened onto the lower bowl sides
  const anchorParts: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 4; k++) {
    const theta = (k * Math.PI) / 2 + Math.PI / 4;
    const anchorTab = buildRibbonStripGeometry(
      [
        new THREE.Vector3(0.425, 0.026, 0),
        new THREE.Vector3(0.419, 0.004, 0),
        new THREE.Vector3(0.409, -0.022, 0),
      ],
      0.046,
      0.009,
      6,
      0,
      new THREE.Vector3(1, 0, 0),
    );
    anchorTab.rotateY(theta);
    anchorParts.push(anchorTab);
  }
  const bowlAnchorsGeo = ensureUv2(mergeGeometries(anchorParts, false));
  for (const a of anchorParts) a.dispose();

  // 2. Domed Conical Lid + Overhanging Stitched Flange
  const lidProfile: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.165),
    new THREE.Vector2(0.18, 0.138),
    new THREE.Vector2(0.34, 0.088),
    new THREE.Vector2(0.408, 0.052),
    new THREE.Vector2(0.44, 0.052),
    new THREE.Vector2(0.448, 0.068),
    new THREE.Vector2(0.436, 0.086),
    new THREE.Vector2(0.404, 0.098),
    new THREE.Vector2(0.315, 0.145),
    new THREE.Vector2(0.215, 0.198),
    new THREE.Vector2(0.128, 0.238),
    new THREE.Vector2(0.062, 0.256),
    new THREE.Vector2(0.0, 0.262),
  ];
  const lidGeo = ensureUv2(new THREE.LatheGeometry(lidProfile, 36));
  lidGeo.computeVertexNormals();

  // Lid perimeter saddle-stitching around the brim flange
  const lidStitchGeo = buildStitchRingGeometry(38, 0.432, 0.087, -0.52, 0.026, 0.0062);

  // 3. Lid Raw-Hide Strap Harness (top harness ring + 4 radial straps + keeper loops)
  const harnessParts: THREE.BufferGeometry[] = [];
  const topRing = new THREE.TorusGeometry(0.132, 0.013, 8, 28);
  topRing.rotateX(Math.PI / 2);
  topRing.scale(1.04, 0.62, 0.96);
  topRing.translate(0, 0.237, 0);
  harnessParts.push(ensureUv2(topRing));

  for (let k = 0; k < 4; k++) {
    const theta = (k * Math.PI) / 2 + Math.PI / 4;
    const strap = buildRibbonStripGeometry(
      [
        new THREE.Vector3(0.124, 0.246, 0),
        new THREE.Vector3(0.148, 0.232, 0),
        new THREE.Vector3(0.252, 0.184, 0),
        new THREE.Vector3(0.378, 0.118, 0),
        new THREE.Vector3(0.451, 0.076, 0),
        new THREE.Vector3(0.434, 0.032, 0),
      ],
      0.042,
      0.0085,
      14,
      0,
      new THREE.Vector3(0.35, 1, 0),
    );
    strap.rotateY(theta);
    harnessParts.push(strap);

    // Small raw-hide keeper wrap at the top harness ring junction
    const keeper = new THREE.TorusGeometry(0.018, 0.0055, 6, 12);
    keeper.rotateY(Math.PI / 2);
    keeper.translate(0.134, 0.238, 0);
    keeper.rotateY(theta);
    harnessParts.push(ensureUv2(keeper));
  }
  const lidHarnessGeo = ensureUv2(mergeGeometries(harnessParts, false));
  for (const h of harnessParts) h.dispose();

  // 4. Tall Asymmetric Carrying Strap (matching the reference photo's graceful high loop)
  // Pivoted locally around (0, 0.24, -0.08) so lift/slack animation rotates cleanly
  const carryLoopGeo = buildRibbonStripGeometry(
    [
      new THREE.Vector3(-0.085, 0.0, -0.01),
      new THREE.Vector3(-0.06, 0.18, -0.02),
      new THREE.Vector3(-0.03, 0.36, 0.02),
      new THREE.Vector3(0.01, 0.48, 0.05),
      new THREE.Vector3(0.09, 0.45, 0.02),
      new THREE.Vector3(0.135, 0.31, -0.01),
      new THREE.Vector3(0.125, 0.14, -0.02),
      new THREE.Vector3(0.095, -0.005, -0.01),
    ],
    0.044,
    0.008,
    28,
    0.72, // Natural graceful fold/twist near the top apex like the reference photo
    new THREE.Vector3(0, 0, 1),
  );

  const innerCoreGeo = new THREE.SphereGeometry(0.24, 16, 12);
  const rimRingGeo = new THREE.TorusGeometry(0.62, 0.024, 10, 32);
  const shadowGeo = new THREE.CircleGeometry(0.54, 18);

  const cache: AgelgelCache = {
    leatherMat,
    stitchMat,
    wovenRimMat,
    rawhideMat,
    innerCoreMat,
    bowlGeo,
    bowlStitchGeo,
    wovenCollarGeo,
    bowlAnchorsGeo,
    lidGeo,
    lidStitchGeo,
    lidHarnessGeo,
    carryLoopGeo,
    innerCoreGeo,
    rimRingGeo,
    shadowGeo,
  };

  agelgelCacheMap.set(textures, cache);
  return cache;
}

export function createAgelgelMesh(textures: WorldTextures): THREE.Group {
  const cache = getOrCreateAgelgelCache(textures);
  const group = new THREE.Group();

  // Lower vessel assembly (bowl, recessed stitches, woven straw collar, anchor tabs)
  const bowlGroup = new THREE.Group();
  const bowlMesh = new THREE.Mesh(cache.bowlGeo, cache.leatherMat);
  bowlGroup.add(bowlMesh);

  const bowlStitchMesh = new THREE.Mesh(cache.bowlStitchGeo, cache.stitchMat);
  bowlGroup.add(bowlStitchMesh);

  const wovenCollarMesh = new THREE.Mesh(cache.wovenCollarGeo, cache.wovenRimMat);
  wovenCollarMesh.position.y = 0.049;
  bowlGroup.add(wovenCollarMesh);

  const bowlAnchorsMesh = new THREE.Mesh(cache.bowlAnchorsGeo, cache.rawhideMat);
  bowlGroup.add(bowlAnchorsMesh);

  // Per-instance inner light orb revealed when lid pops open on pickup
  const innerCoreMat = cache.innerCoreMat.clone();
  const innerCoreMesh = new THREE.Mesh(cache.innerCoreGeo, innerCoreMat);
  innerCoreMesh.position.y = -0.02;
  innerCoreMesh.scale.setScalar(0.55);
  innerCoreMesh.visible = false;
  bowlGroup.add(innerCoreMesh);

  group.add(bowlGroup);

  // Domed lid + perimeter stitch + crisscrossing raw-hide harness (lifts cleanly when opened)
  const lidGroup = new THREE.Group();
  const lidMesh = new THREE.Mesh(cache.lidGeo, cache.leatherMat);
  lidGroup.add(lidMesh);

  const lidStitchMesh = new THREE.Mesh(cache.lidStitchGeo, cache.stitchMat);
  lidGroup.add(lidStitchMesh);

  const harnessGroup = new THREE.Group();
  const lidHarnessMesh = new THREE.Mesh(cache.lidHarnessGeo, cache.rawhideMat);
  harnessGroup.add(lidHarnessMesh);

  const carryLoopGroup = new THREE.Group();
  carryLoopGroup.position.set(0, 0.242, -0.088);
  const carryLoopMesh = new THREE.Mesh(cache.carryLoopGeo, cache.rawhideMat);
  carryLoopGroup.add(carryLoopMesh);
  harnessGroup.add(carryLoopGroup);

  lidGroup.add(harnessGroup);
  group.add(lidGroup);

  // Warm rim highlight & aura sprite for strong Addis street readability
  const rimRing = new THREE.Mesh(
    cache.rimRingGeo,
    new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  rimRing.rotation.x = Math.PI / 2.2;
  rimRing.position.y = 0.02;
  group.add(rimRing);

  const glowSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: textures.rekebotGlowMap,
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  glowSprite.position.y = 0.14;
  glowSprite.scale.set(2.1, 2.1, 1);
  group.add(glowSprite);

  const shadowMat = new THREE.MeshBasicMaterial({
    map: textures.contactShadowMap,
    transparent: true,
    depthWrite: false,
    opacity: 0.34,
  });
  const shadow = new THREE.Mesh(cache.shadowGeo, shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.025 - 2.55;
  group.add(shadow);

  group.userData.bowlGroup = bowlGroup;
  group.userData.lidGroup = lidGroup;
  group.userData.harnessGroup = harnessGroup;
  group.userData.carryLoopGroup = carryLoopGroup;
  group.userData.innerCoreMesh = innerCoreMesh;
  group.userData.innerCoreMat = innerCoreMat;
  group.userData.rimRing = rimRing;
  group.userData.glowSprite = glowSprite;
  group.userData.shadow = shadow;
  group.scale.setScalar(1.06);
  return group;
}

export function resetAgelgelMeshState(group: THREE.Group): void {
  group.scale.setScalar(1.06);
  group.rotation.set(0, 0, 0);

  const bowlGroup = group.userData.bowlGroup as THREE.Group | undefined;
  if (bowlGroup) {
    bowlGroup.position.set(0, 0, 0);
    bowlGroup.rotation.set(0, 0, 0);
  }

  const lidGroup = group.userData.lidGroup as THREE.Group | undefined;
  if (lidGroup) {
    lidGroup.position.set(0, 0, 0);
    lidGroup.rotation.set(0, 0, 0);
    lidGroup.scale.setScalar(1);
  }

  const harnessGroup = group.userData.harnessGroup as THREE.Group | undefined;
  if (harnessGroup) {
    harnessGroup.position.set(0, 0, 0);
    harnessGroup.rotation.set(0, 0, 0);
    harnessGroup.scale.setScalar(1);
  }

  const carryLoopGroup = group.userData.carryLoopGroup as THREE.Group | undefined;
  if (carryLoopGroup) {
    carryLoopGroup.position.set(0, 0.242, -0.088);
    carryLoopGroup.rotation.set(0, 0, 0);
    carryLoopGroup.scale.setScalar(1);
  }

  const innerCoreMesh = group.userData.innerCoreMesh as THREE.Mesh | undefined;
  const innerCoreMat = group.userData.innerCoreMat as THREE.MeshBasicMaterial | undefined;
  if (innerCoreMesh) {
    innerCoreMesh.visible = false;
    innerCoreMesh.scale.setScalar(0.55);
  }
  if (innerCoreMat) {
    innerCoreMat.opacity = 0;
  }

  const rimRing = group.userData.rimRing as THREE.Mesh | undefined;
  if (rimRing) {
    rimRing.visible = true;
    rimRing.scale.setScalar(1);
    (rimRing.material as THREE.MeshBasicMaterial).opacity = 0.72;
  }

  const glowSprite = group.userData.glowSprite as THREE.Sprite | undefined;
  if (glowSprite) {
    glowSprite.visible = true;
    glowSprite.scale.set(2.1, 2.1, 1);
    (glowSprite.material as THREE.SpriteMaterial).opacity = 0.85;
  }

  const shadow = group.userData.shadow as THREE.Mesh | undefined;
  if (shadow) {
    shadow.visible = true;
    (shadow.material as THREE.MeshBasicMaterial).opacity = 0.34;
  }
}

/**
 * Animates the Agelgel pickup/open sequence (progress 0 -> 1):
 * - Phase 1 (0 -> 0.30): raw-hide straps lift & slacken slightly as lid pops free
 * - Phase 2 (0.15 -> 0.70): domed lid lifts & tilts back, golden reward core flares bright
 * - Phase 3 (0.70 -> 1.0): whole vessel settles and shrinks cleanly before despawning
 */
export function animateAgelgelOpen(group: THREE.Group, progress: number): void {
  const p = Math.max(0, Math.min(1, progress));
  const lidGroup = group.userData.lidGroup as THREE.Group | undefined;
  const harnessGroup = group.userData.harnessGroup as THREE.Group | undefined;
  const carryLoopGroup = group.userData.carryLoopGroup as THREE.Group | undefined;
  const innerCoreMesh = group.userData.innerCoreMesh as THREE.Mesh | undefined;
  const innerCoreMat = group.userData.innerCoreMat as THREE.MeshBasicMaterial | undefined;
  const glowSprite = group.userData.glowSprite as THREE.Sprite | undefined;
  const rimRing = group.userData.rimRing as THREE.Mesh | undefined;

  const strapP = Math.min(1, p / 0.35);
  const strapEase = 1 - Math.pow(1 - strapP, 2);
  if (harnessGroup) {
    harnessGroup.position.y = strapEase * 0.095;
    harnessGroup.scale.set(1 + strapEase * 0.08, 1 - strapEase * 0.06, 1 + strapEase * 0.08);
  }
  if (carryLoopGroup) {
    carryLoopGroup.rotation.x = -strapEase * 0.42;
    carryLoopGroup.rotation.z = strapEase * 0.14;
  }

  const lidP = Math.max(0, Math.min(1, (p - 0.1) / 0.52));
  const lidEase = 1 - Math.pow(1 - lidP, 3);
  if (lidGroup) {
    lidGroup.position.y = lidEase * 0.48;
    lidGroup.position.z = -lidEase * 0.18;
    lidGroup.rotation.x = -lidEase * 0.54;
  }

  const revealP = Math.max(0, Math.min(1, (p - 0.16) / 0.45));
  const fadeOutP = Math.max(0, (p - 0.68) / 0.32);
  const settleScale = 1.06 * (1 + Math.sin(Math.min(1, p * 1.4) * Math.PI) * 0.18) * (1 - fadeOutP * fadeOutP);
  group.scale.setScalar(Math.max(0.02, settleScale));

  if (innerCoreMesh && innerCoreMat) {
    innerCoreMesh.visible = revealP > 0.01;
    const flare = Math.sin(Math.min(1, revealP) * Math.PI * 0.85);
    innerCoreMesh.scale.setScalar(0.55 + revealP * 1.35);
    innerCoreMat.opacity = Math.max(0, flare * (1 - fadeOutP) * 0.92);
  }

  if (glowSprite) {
    const glowScale = 2.1 + revealP * 1.5;
    glowSprite.scale.set(glowScale, glowScale, 1);
    (glowSprite.material as THREE.SpriteMaterial).opacity = Math.max(0, 0.95 * (1 - fadeOutP));
  }

  if (rimRing) {
    rimRing.scale.setScalar(1 + revealP * 0.65);
    (rimRing.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.85 * (1 - fadeOutP));
  }
}

export function disposeAgelgelCache(textures: WorldTextures): void {
  const cache = agelgelCacheMap.get(textures);
  if (!cache) return;
  cache.leatherMat.dispose();
  cache.stitchMat.dispose();
  cache.wovenRimMat.dispose();
  cache.rawhideMat.dispose();
  cache.innerCoreMat.dispose();
  cache.bowlGeo.dispose();
  cache.bowlStitchGeo.dispose();
  cache.wovenCollarGeo.dispose();
  cache.bowlAnchorsGeo.dispose();
  cache.lidGeo.dispose();
  cache.lidStitchGeo.dispose();
  cache.lidHarnessGeo.dispose();
  cache.carryLoopGeo.dispose();
  cache.innerCoreGeo.dispose();
  cache.rimRingGeo.dispose();
  cache.shadowGeo.dispose();
  agelgelCacheMap.delete(textures);
}

export function disposeAgelgelInstanceMaterials(group: THREE.Group): void {
  const innerCoreMat = group.userData.innerCoreMat as THREE.MeshBasicMaterial | undefined;
  innerCoreMat?.dispose();
  const rimRing = group.userData.rimRing as THREE.Mesh | undefined;
  (rimRing?.material as THREE.Material | undefined)?.dispose();
  const glowSprite = group.userData.glowSprite as THREE.Sprite | undefined;
  (glowSprite?.material as THREE.Material | undefined)?.dispose();
  const shadow = group.userData.shadow as THREE.Mesh | undefined;
  (shadow?.material as THREE.Material | undefined)?.dispose();
}

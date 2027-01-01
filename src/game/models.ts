import * as THREE from 'three';
import type {
  IdleEmoteId,
  ObstacleKind,
  PowerUpType,
  RunnerCharacter,
  RunnerOutfitId,
  SiniMultiplierValue,
} from './types';
import { getOutfitDefinition } from './outfits';
import { computeSefedAuraScale, type AuntieMood, type BajajCrashScenario } from './rules';
import {
  getOutfitClothSafetyLimits,
  type GroundManeuverVariant,
  type JumpVariant,
  type LaneSwitchVariant,
} from './locomotion';
import type { WorldTextures } from './textures';
import {
  applyStackedBurlapVariant,
  createStackedBurlapObstacle,
  disposeStackedBurlapCache,
} from './burlapModel';
import {
  animateAgelgelOpen,
  createAgelgelMesh,
  disposeAgelgelCache,
  disposeAgelgelInstanceMaterials,
  resetAgelgelMeshState,
} from './agelgelModel';

export {
  animateAgelgelOpen,
  applyStackedBurlapVariant,
  createAgelgelMesh,
  disposeAgelgelCache,
  disposeAgelgelInstanceMaterials,
  disposeStackedBurlapCache,
  resetAgelgelMeshState,
};

export interface ArticulatedFingerRig {
  mcp: THREE.Group;
  pip: THREE.Group;
  dip: THREE.Group;
  baseAbduction: number;
  flexWeight: number;
}

export interface ArticulatedHandRig {
  fingers: ArticulatedFingerRig[];
  thumbBase: THREE.Group;
  thumbTip: THREE.Group;
  side: -1 | 1;
  holdsPaddle: boolean;
}

export interface ArticulatedLegRig {
  leg: THREE.Group;
  knee: THREE.Group;
  ankle: THREE.Group;
  gluteCap: THREE.Mesh;
  quadBelly: THREE.Mesh;
  hamstringBelly: THREE.Mesh;
  patella: THREE.Mesh;
  calfBelly: THREE.Mesh;
  achillesTendon: THREE.Mesh;
  cuffLagPivot: THREE.Group | null;
  midsoleGroup: THREE.Group;
  ballPivot: THREE.Group;
  lacePivot: THREE.Group;
  thighLength: number;
  shinLength: number;
  soleBottomOffset: number;
  ballLocalZ: number;
}

function createArticulatedHand(
  wrist: THREE.Group,
  side: -1 | 1,
  skinMat: THREE.Material,
  deepSkinMat: THREE.Material,
  holdsPaddle = false,
): ArticulatedHandRig {
  // Palm faces inward (-side * X) toward body, thumb sits on top (+Z), pinky at bottom (-Z)
  const palm = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.068, 0.078), skinMat);
  palm.position.set(0, -0.032, 0.002);
  wrist.add(palm);

  // Subtle sculpted upper palmar pad & heel of hand so tips never intersect flat plane
  const palmarPad = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 8), deepSkinMat);
  palmarPad.scale.set(0.76, 1.08, 1.48);
  palmarPad.position.set(-side * 0.011, -0.044, 0.002);
  wrist.add(palmarPad);

  const fingerSpecs = [
    { z: 0.028, pLen: 0.029, mLen: 0.022, dLen: 0.016, r: 0.0112, abd: 0.04, w: 0.88 },
    { z: 0.0095, pLen: 0.032, mLen: 0.024, dLen: 0.017, r: 0.0116, abd: 0.012, w: 1.0 },
    { z: -0.0095, pLen: 0.03, mLen: 0.022, dLen: 0.016, r: 0.011, abd: -0.018, w: 1.08 },
    { z: -0.028, pLen: 0.024, mLen: 0.018, dLen: 0.014, r: 0.0098, abd: -0.048, w: 1.16 },
  ];

  const fingers: ArticulatedFingerRig[] = fingerSpecs.map((spec) => {
    const mcp = new THREE.Group();
    mcp.position.set(-side * 0.002, -0.065, spec.z);
    wrist.add(mcp);

    const knuckle = new THREE.Mesh(new THREE.SphereGeometry(spec.r * 1.06, 6, 6), skinMat);
    mcp.add(knuckle);

    const prox = new THREE.Mesh(
      new THREE.CylinderGeometry(spec.r, spec.r * 0.92, spec.pLen, 7),
      skinMat,
    );
    prox.position.y = -spec.pLen * 0.5;
    mcp.add(prox);

    const pip = new THREE.Group();
    pip.position.set(0, -spec.pLen, 0);
    mcp.add(pip);

    const pipJoint = new THREE.Mesh(new THREE.SphereGeometry(spec.r * 0.95, 6, 6), skinMat);
    pip.add(pipJoint);

    const mid = new THREE.Mesh(
      new THREE.CylinderGeometry(spec.r * 0.92, spec.r * 0.84, spec.mLen, 7),
      skinMat,
    );
    mid.position.y = -spec.mLen * 0.5;
    pip.add(mid);

    const dip = new THREE.Group();
    dip.position.set(0, -spec.mLen, 0);
    pip.add(dip);

    const dist = new THREE.Mesh(
      new THREE.CylinderGeometry(spec.r * 0.82, spec.r * 0.72, spec.dLen, 6),
      skinMat,
    );
    dist.position.y = -spec.dLen * 0.5;
    dip.add(dist);

    const tip = new THREE.Mesh(new THREE.SphereGeometry(spec.r * 0.75, 6, 6), deepSkinMat);
    tip.position.y = -spec.dLen;
    dip.add(tip);

    return { mcp, pip, dip, baseAbduction: spec.abd, flexWeight: spec.w };
  });

  // Articulated 2-joint thumb resting lightly against lateral index/middle phalanx
  const thumbBase = new THREE.Group();
  thumbBase.position.set(-side * 0.015, -0.026, 0.036);
  wrist.add(thumbBase);

  const thumbProx = new THREE.Mesh(new THREE.CylinderGeometry(0.0135, 0.0118, 0.028, 7), skinMat);
  thumbProx.position.y = -0.014;
  thumbBase.add(thumbProx);

  const thumbTip = new THREE.Group();
  thumbTip.position.set(0, -0.028, 0);
  thumbBase.add(thumbTip);

  const thumbDist = new THREE.Mesh(new THREE.CylinderGeometry(0.0115, 0.0098, 0.022, 7), skinMat);
  thumbDist.position.y = -0.011;
  thumbTip.add(thumbDist);

  const thumbPad = new THREE.Mesh(new THREE.SphereGeometry(0.01, 6, 6), deepSkinMat);
  thumbPad.position.y = -0.022;
  thumbTip.add(thumbPad);

  return { fingers, thumbBase, thumbTip, side, holdsPaddle };
}

export function animateArticulatedHand(
  hand: ArticulatedHandRig,
  curlNorm: number, // 0 = relaxed semi-open, 1 = athletic sprint curl, >1 = snug tool grip
  splayFactor = 1,
) {
  const { side, holdsPaddle } = hand;
  const c = holdsPaddle ? Math.max(0.95, curlNorm) : curlNorm;

  for (let i = 0; i < hand.fingers.length; i++) {
    const f = hand.fingers[i];
    const fc = THREE.MathUtils.clamp(c * f.flexWeight, 0.15, 1.32);
    // Curl inward toward palm (-side * X) around Z, with subtle inter-finger cascade & spacing
    f.mcp.rotation.z = -side * (fc * 0.56);
    f.mcp.rotation.x = f.baseAbduction * splayFactor * (1 - fc * 0.32);
    f.pip.rotation.z = -side * (fc * 0.88);
    f.dip.rotation.z = -side * (fc * 0.66);
  }

  // Thumb rests softly along the lateral edge of the index/middle middle phalanx
  hand.thumbBase.rotation.x = 0.44 - c * 0.12;
  hand.thumbBase.rotation.z = -side * (0.28 + c * 0.32);
  hand.thumbTip.rotation.z = -side * (0.2 + c * 0.34);
}

interface EthiopianCourtSneakerMaterials {
  suedeMat: THREE.MeshStandardMaterial;
  toePerfMat: THREE.MeshStandardMaterial;
  tibebMat: THREE.MeshStandardMaterial;
  eyestayTrimMat: THREE.MeshStandardMaterial;
  tongueMat: THREE.MeshStandardMaterial;
  laceMat: THREE.MeshStandardMaterial;
  flagTabMat: THREE.MeshStandardMaterial;
  sockLinerMat: THREE.MeshStandardMaterial;
  eyeletMetalMat: THREE.MeshStandardMaterial;
  isHighTop?: boolean;
}

interface LegBuildOptions {
  side: -1 | 1;
  hips: THREE.Group;
  thighLength: number;
  shinLength: number;
  shoeStyle: 'loafer' | 'sneaker' | 'sandal';
  thighMat: THREE.Material;
  calfMat: THREE.Material;
  skinMat: THREE.Material;
  shoeMat: THREE.Material;
  soleMat: THREE.Material;
  trimMat: THREE.Material;
  accentMat: THREE.Material;
  outsoleMat: THREE.Material;
  ethiopianCourtSneaker?: EthiopianCourtSneakerMaterials;
}

function createExtrudedFootSection(
  shape: THREE.Shape,
  height: number,
  bevelSize = 0.002,
  bevelThickness = 0.002,
  normalizeSidewallUVs = false,
  uRepeat = 1,
): THREE.BufferGeometry {
  const innerDepth = Math.max(0.004, height - bevelThickness * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: innerDepth,
    bevelEnabled: bevelSize > 0 && bevelThickness > 0,
    bevelSegments: 2,
    steps: 1,
    bevelSize,
    bevelThickness,
    curveSegments: 14,
  });
  // Extrude spans z in [-bevelThickness, innerDepth + bevelThickness]; rotateX(PI/2) puts top at +bevelThickness, bottom at -(innerDepth + bevelThickness)
  geo.rotateX(Math.PI / 2);
  geo.translate(0, -bevelThickness, 0);
  if (normalizeSidewallUVs) {
    const pos = geo.getAttribute('position');
    const norm = geo.getAttribute('normal');
    const uv = geo.getAttribute('uv');
    if (pos && norm && uv) {
      geo.computeBoundingBox();
      const bb = geo.boundingBox!;
      const hSpan = Math.max(0.001, bb.max.y - bb.min.y);
      const zSpan = Math.max(0.001, bb.max.z - bb.min.z);
      for (let i = 0; i < pos.count; i++) {
        const ny = Math.abs(norm.getY(i));
        if (ny < 0.72) {
          const px = pos.getX(i);
          const pz = pos.getZ(i);
          const uCoord = ((pz - bb.min.z) / zSpan + (px >= 0 ? 0 : 0.5)) * uRepeat;
          const vCoord = (pos.getY(i) - bb.min.y) / hSpan;
          uv.setXY(i, uCoord, THREE.MathUtils.clamp(vCoord, 0.02, 0.98));
        }
      }
      uv.needsUpdate = true;
    }
  }
  geo.computeVertexNormals();
  return geo;
}

function makeRearFootShape(halfW: number, zBack: number, zFront: number, waistPinch = 0.005): THREE.Shape {
  const s = new THREE.Shape();
  const heelR = halfW * 0.9;
  const waistW = halfW - waistPinch;
  s.moveTo(-halfW * 0.96, zFront);
  s.lineTo(-halfW * 0.95, zFront * 0.42);
  s.quadraticCurveTo(-waistW, 0, -heelR, zBack + heelR * 0.55);
  s.quadraticCurveTo(-heelR * 0.72, zBack, 0, zBack);
  s.quadraticCurveTo(heelR * 0.72, zBack, heelR, zBack + heelR * 0.55);
  s.quadraticCurveTo(waistW, 0, halfW * 0.95, zFront * 0.42);
  s.lineTo(halfW * 0.96, zFront);
  s.closePath();
  return s;
}

function makeForeFootShape(halfW: number, zBack: number, zFront: number): THREE.Shape {
  const s = new THREE.Shape();
  const tipStart = zFront * 0.56;
  s.moveTo(-halfW * 0.96, zBack);
  s.lineTo(-halfW * 0.96, tipStart);
  s.quadraticCurveTo(-halfW * 0.92, zFront, 0, zFront);
  s.quadraticCurveTo(halfW * 0.92, zFront, halfW * 0.96, tipStart);
  s.lineTo(halfW * 0.96, zBack);
  s.closePath();
  return s;
}

function createArticulatedLeg(opts: LegBuildOptions): ArticulatedLegRig {
  const {
    side,
    hips,
    thighLength,
    shinLength,
    shoeStyle,
    thighMat,
    calfMat,
    skinMat,
    shoeMat,
    soleMat,
    trimMat,
    accentMat,
    outsoleMat,
    ethiopianCourtSneaker,
  } = opts;

  const leg = new THREE.Group();
  leg.position.set(side * 0.13, -0.05, 0);
  hips.add(leg);

  const gluteCap = new THREE.Mesh(
    new THREE.SphereGeometry(shoeStyle === 'loafer' ? 0.092 : 0.086, 10, 8),
    thighMat,
  );
  gluteCap.scale.set(0.95, 0.9, 1.05);
  gluteCap.position.set(0, -0.025, -0.022);
  leg.add(gluteCap);

  const upperR = shoeStyle === 'loafer' ? 0.094 : 0.088;
  const kneeR = shoeStyle === 'loafer' ? 0.078 : 0.072;
  const upperThigh = new THREE.Mesh(
    new THREE.CylinderGeometry(upperR, kneeR, thighLength + 0.01, 12),
    thighMat,
  );
  upperThigh.position.y = -thighLength * 0.5;
  upperThigh.castShadow = true;
  upperThigh.userData.nitroSilhouette = true;
  leg.add(upperThigh);

  // Anterior quadriceps & posterior hamstring bellies for balanced volume-preserving contraction
  const quadBelly = new THREE.Mesh(
    new THREE.SphereGeometry(shoeStyle === 'loafer' ? 0.078 : 0.074, 10, 10),
    thighMat,
  );
  quadBelly.scale.set(0.96, 1.95, 0.78);
  quadBelly.position.set(0, -thighLength * 0.44, 0.026);
  leg.add(quadBelly);

  const hamstringBelly = new THREE.Mesh(
    new THREE.SphereGeometry(shoeStyle === 'loafer' ? 0.074 : 0.07, 10, 10),
    thighMat,
  );
  hamstringBelly.scale.set(0.92, 1.85, 0.74);
  hamstringBelly.position.set(0, -thighLength * 0.48, -0.024);
  leg.add(hamstringBelly);

  const knee = new THREE.Group();
  knee.position.set(0, -thighLength, 0);
  leg.add(knee);

  const kneeJoint = new THREE.Mesh(
    new THREE.SphereGeometry(shoeStyle === 'loafer' ? 0.077 : 0.068, 10, 10),
    calfMat,
  );
  knee.add(kneeJoint);

  // Sliding patella cap tracks cleanly over knee flexion 90-130 deg without concave collapse
  const patella = new THREE.Mesh(
    new THREE.SphereGeometry(shoeStyle === 'loafer' ? 0.044 : 0.04, 8, 8),
    calfMat,
  );
  patella.scale.set(0.95, 1.15, 0.65);
  patella.position.set(0, -0.005, 0.048);
  knee.add(patella);

  const calfTopR = shoeStyle === 'loafer' ? 0.077 : 0.066;
  const calfBotR = shoeStyle === 'loafer' ? 0.062 : 0.049;
  const shinBase = new THREE.Mesh(
    new THREE.CylinderGeometry(calfTopR, calfBotR, shinLength, 12),
    calfMat,
  );
  shinBase.position.y = -shinLength * 0.5;
  shinBase.castShadow = true;
  shinBase.userData.nitroSilhouette = true;
  knee.add(shinBase);

  // Gastrocnemius calf belly + Achilles tendon insertion above heel counter
  const calfBelly = new THREE.Mesh(
    new THREE.SphereGeometry(shoeStyle === 'loafer' ? 0.066 : 0.058, 10, 10),
    calfMat,
  );
  calfBelly.scale.set(0.94, 1.75, 0.84);
  calfBelly.position.set(0, -shinLength * 0.34, -0.022);
  knee.add(calfBelly);

  const achillesTendon = new THREE.Mesh(
    new THREE.CylinderGeometry(0.022, 0.026, shinLength * 0.42, 8),
    calfMat,
  );
  achillesTendon.position.set(0, -shinLength * 0.76, -0.032);
  knee.add(achillesTendon);

  let cuffLagPivot: THREE.Group | null = null;
  if (shoeStyle === 'loafer') {
    cuffLagPivot = new THREE.Group();
    cuffLagPivot.position.set(0, -shinLength + 0.03, 0);
    knee.add(cuffLagPivot);
    const ankleTrim = new THREE.Mesh(
      new THREE.CylinderGeometry(0.067, 0.069, 0.052, 12),
      trimMat,
    );
    ankleTrim.position.y = -0.01;
    cuffLagPivot.add(ankleTrim);
  } else if (shoeStyle === 'sneaker') {
    cuffLagPivot = new THREE.Group();
    cuffLagPivot.position.set(0, -shinLength + (ethiopianCourtSneaker?.isHighTop ? 0.028 : 0.042), 0);
    knee.add(cuffLagPivot);
    if (ethiopianCourtSneaker?.isHighTop) {
      const highTopCollar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.058, 0.062, 0.064, 14),
        shoeMat,
      );
      highTopCollar.position.y = 0.002;
      highTopCollar.castShadow = true;
      cuffLagPivot.add(highTopCollar);

      const highTopTibebRim = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0595, 0.0605, 0.022, 14, 1, true),
        ethiopianCourtSneaker.tibebMat,
      );
      highTopTibebRim.position.y = 0.018;
      cuffLagPivot.add(highTopTibebRim);

      const highTopFrontTongue = new THREE.Mesh(
        new THREE.BoxGeometry(0.064, 0.046, 0.016),
        ethiopianCourtSneaker.tongueMat,
      );
      highTopFrontTongue.position.set(0, 0.015, 0.054);
      highTopFrontTongue.rotation.x = 0.14;
      cuffLagPivot.add(highTopFrontTongue);
    } else {
      const sockCollar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.054, 0.053, 0.044, 12),
        ethiopianCourtSneaker ? ethiopianCourtSneaker.sockLinerMat : shoeMat,
      );
      sockCollar.position.y = -0.01;
      cuffLagPivot.add(sockCollar);
    }
  }

  const ankle = new THREE.Group();
  ankle.position.set(0, -shinLength, 0);
  knee.add(ankle);

  const ankleJoint = new THREE.Mesh(
    new THREE.SphereGeometry(shoeStyle === 'sandal' ? 0.048 : 0.055, 10, 8),
    shoeStyle === 'sandal' ? skinMat : shoeMat,
  );
  ankle.add(ankleJoint);

  // Midsole/Heel Group compresses subtly on stance impact without folding rigid heel cup
  const midsoleGroup = new THREE.Group();
  ankle.add(midsoleGroup);

  const lacePivot = new THREE.Group();
  const soleBottomOffset = shoeStyle === 'sandal' ? -0.082 : -0.118;
  const ballLocalY = shoeStyle === 'sandal' ? -0.038 : -0.058;
  const ballLocalZ = 0.102;
  const ballPivot = new THREE.Group();
  ballPivot.position.set(0, ballLocalY, ballLocalZ);
  midsoleGroup.add(ballPivot);

  if (shoeStyle === 'loafer') {
    // Firm leather heel counter + padded collar
    const heelCounter = new THREE.Mesh(new THREE.BoxGeometry(0.132, 0.092, 0.105), shoeMat);
    heelCounter.position.set(0, -0.044, -0.012);
    heelCounter.castShadow = true;
    heelCounter.userData.nitroSilhouette = true;
    midsoleGroup.add(heelCounter);

    const collarPad = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.068, 0.032, 12), shoeMat);
    collarPad.position.set(0, 0.002, -0.015);
    midsoleGroup.add(collarPad);

    // Contoured leather midfoot arch + brass Habesha loafer buckle
    const midArch = new THREE.Mesh(new THREE.BoxGeometry(0.134, 0.082, 0.1), shoeMat);
    midArch.position.set(0, -0.052, 0.062);
    midArch.castShadow = true;
    midArch.userData.nitroSilhouette = true;
    midsoleGroup.add(midArch);

    const heelMidOutsole = new THREE.Mesh(
      new THREE.BoxGeometry(0.138, 0.03, 0.175),
      outsoleMat,
    );
    heelMidOutsole.position.set(0, -0.103, 0.022);
    midsoleGroup.add(heelMidOutsole);

    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.094, 0.022, 0.038), accentMat);
    buckle.position.set(0, -0.006, 0.075);
    midsoleGroup.add(buckle);

    lacePivot.position.set(0, -0.004, 0.056);
    midsoleGroup.add(lacePivot);
    const loaferTongue = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.022, 0.042), shoeMat);
    loaferTongue.rotation.x = -0.32;
    loaferTongue.position.set(0, 0.01, -0.008);
    lacePivot.add(loaferTongue);

    // Forefoot toe-box (strictly bends across metatarsal ballPivot)
    const forefootUpper = new THREE.Mesh(new THREE.BoxGeometry(0.132, 0.066, 0.108), shoeMat);
    forefootUpper.position.set(0, -0.012, 0.042);
    forefootUpper.castShadow = true;
    forefootUpper.userData.nitroSilhouette = true;
    ballPivot.add(forefootUpper);

    const toeBumper = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 8), shoeMat);
    toeBumper.scale.set(1.24, 0.62, 0.85);
    toeBumper.position.set(0, -0.018, 0.088);
    ballPivot.add(toeBumper);

    const forefootOutsole = new THREE.Mesh(
      new THREE.BoxGeometry(0.138, 0.028, 0.125),
      outsoleMat,
    );
    forefootOutsole.position.set(0, -0.046, 0.052);
    ballPivot.add(forefootOutsole);

    const ballSoleHinge = new THREE.Mesh(
      new THREE.CylinderGeometry(0.014, 0.014, 0.136, 10),
      outsoleMat,
    );
    ballSoleHinge.rotation.z = Math.PI / 2;
    ballSoleHinge.position.set(0, -0.046, 0);
    ballPivot.add(ballSoleHinge);
  } else if (shoeStyle === 'sneaker' && ethiopianCourtSneaker) {
    const cs = ethiopianCourtSneaker;

    // 1. Rear + Midfoot Sculpted Cupsole & Honey-Gum Outsole (bottom flush at y = -0.118)
    const rearOutsoleGeo = createExtrudedFootSection(
      makeRearFootShape(0.072, -0.068, 0.105, 0.005),
      0.016,
      0.002,
      0.0015,
    );
    const heelMidOutsole = new THREE.Mesh(rearOutsoleGeo, outsoleMat);
    heelMidOutsole.position.y = -0.102;
    heelMidOutsole.castShadow = true;
    midsoleGroup.add(heelMidOutsole);

    const rearMidsoleGeo = createExtrudedFootSection(
      makeRearFootShape(0.071, -0.067, 0.104, 0.005),
      0.034,
      0.002,
      0.002,
      true,
      1.35,
    );
    const cushionedMidsole = new THREE.Mesh(rearMidsoleGeo, soleMat);
    cushionedMidsole.position.y = -0.069;
    cushionedMidsole.castShadow = true;
    cushionedMidsole.userData.nitroSilhouette = true;
    midsoleGroup.add(cushionedMidsole);

    // 2. Smooth Off-White Tumbled Leather Upper Quarter & Heel Body (tapered from collar down to forefoot flex)
    const rearUpperGeo = createExtrudedFootSection(
      makeRearFootShape(0.067, -0.063, 0.102, 0.004),
      0.066,
      0.003,
      0.003,
    );
    {
      const pos = rearUpperGeo.getAttribute('position');
      for (let i = 0; i < pos.count; i++) {
        const py = pos.getY(i);
        const pz = pos.getZ(i);
        if (py > -0.045) {
          const zNorm = THREE.MathUtils.clamp((pz + 0.063) / 0.165, 0, 1);
          const collarDip = Math.sin(THREE.MathUtils.clamp((zNorm - 0.1) * 1.9, 0, Math.PI)) * 0.006;
          const targetTopOffset = THREE.MathUtils.lerp(0, -0.035, Math.pow(zNorm, 1.15)) - collarDip;
          const weight = THREE.MathUtils.clamp((py + 0.045) / 0.045, 0, 1);
          pos.setY(i, py + targetTopOffset * weight);
        }
      }
      pos.needsUpdate = true;
      rearUpperGeo.computeVertexNormals();
    }
    const rearUpper = new THREE.Mesh(rearUpperGeo, shoeMat);
    rearUpper.position.y = -0.005;
    rearUpper.castShadow = true;
    rearUpper.userData.nitroSilhouette = true;
    midsoleGroup.add(rearUpper);

    // 3. Matte Cream-Grey Suede Heel Foxing / Counter Overlay
    const heelSuedeShape = makeRearFootShape(0.069, -0.066, -0.004, 0.002);
    const heelSuedeGeo = createExtrudedFootSection(heelSuedeShape, 0.056, 0.002, 0.002);
    const heelSuedeCounter = new THREE.Mesh(heelSuedeGeo, cs.suedeMat);
    heelSuedeCounter.position.y = -0.015;
    heelSuedeCounter.castShadow = true;
    heelSuedeCounter.userData.nitroSilhouette = true;
    midsoleGroup.add(heelSuedeCounter);

    // 4. Sculpted Padded Low-Top Collar & Soft Off-White Textile Sockliner
    const collarRim = new THREE.Mesh(
      new THREE.TorusGeometry(0.053, 0.015, 10, 18),
      shoeMat,
    );
    collarRim.rotation.x = Math.PI / 2 + 0.12;
    collarRim.scale.set(1.04, 1.3, 0.92);
    collarRim.position.set(0, -0.002, -0.008);
    midsoleGroup.add(collarRim);

    const sockLinerCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.047, 0.047, 0.018, 14),
      cs.sockLinerMat,
    );
    sockLinerCap.scale.set(1.0, 1.0, 1.24);
    sockLinerCap.position.set(0, -0.007, -0.008);
    midsoleGroup.add(sockLinerCap);

    // Raised Achilles heel tab & curved woven Ethiopian tibeb heel patch
    const heelTabBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.046, 0.054, 0.036, 14, 1, false, Math.PI * 0.65, Math.PI * 0.7),
      shoeMat,
    );
    heelTabBase.position.set(0, 0.002, -0.02);
    midsoleGroup.add(heelTabBase);

    const heelTibebPatch = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.06, 0.03, 14, 1, true, Math.PI * 0.66, Math.PI * 0.68),
      cs.tibebMat,
    );
    heelTibebPatch.position.set(0, 0.001, -0.014);
    midsoleGroup.add(heelTibebPatch);

    // Vertical Ethiopian tricolor (Green-Yellow-Red) woven heel pull loop
    const pullCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.01, -0.06),
      new THREE.Vector3(0, 0.036, -0.073),
      new THREE.Vector3(0, 0.05, -0.068),
      new THREE.Vector3(0, 0.034, -0.055),
      new THREE.Vector3(0, 0.012, -0.051),
    ]);
    const pullLoopGeo = new THREE.TubeGeometry(pullCurve, 12, 0.009, 6, false);
    pullLoopGeo.scale(1.35, 1.0, 0.65);
    const heelPullTab = new THREE.Mesh(pullLoopGeo, cs.flagTabMat);
    heelPullTab.castShadow = true;
    midsoleGroup.add(heelPullTab);

    // 5. Diagonal Woven Ethiopian Tibeb Side Quarter Bands (both lateral & medial sides)
    for (const qSide of [-1, 1] as const) {
      const tibebBand = new THREE.Mesh(
        new THREE.BoxGeometry(0.006, 0.038, 0.064),
        cs.tibebMat,
      );
      tibebBand.position.set(qSide * 0.068, -0.047, 0.024);
      tibebBand.rotation.x = -0.84;
      tibebBand.rotation.y = qSide * 0.05;
      midsoleGroup.add(tibebBand);

      // White leather eyestay flap + gold/tricolor embroidered border strip + top eyelet ring
      const eyestayFlap = new THREE.Mesh(
        new THREE.BoxGeometry(0.014, 0.014, 0.088),
        shoeMat,
      );
      eyestayFlap.position.set(qSide * 0.04, -0.019, 0.064);
      eyestayFlap.rotation.x = 0.44;
      eyestayFlap.rotation.z = -qSide * 0.28;
      midsoleGroup.add(eyestayFlap);

      const eyestayEmbroidery = new THREE.Mesh(
        new THREE.BoxGeometry(0.005, 0.014, 0.086),
        cs.eyestayTrimMat,
      );
      eyestayEmbroidery.position.set(qSide * 0.051, -0.026, 0.064);
      eyestayEmbroidery.rotation.x = 0.44;
      eyestayEmbroidery.rotation.z = -qSide * 0.2;
      midsoleGroup.add(eyestayEmbroidery);

      const topEyelet = new THREE.Mesh(
        new THREE.TorusGeometry(0.0042, 0.0014, 6, 10),
        cs.eyeletMetalMat,
      );
      topEyelet.rotation.x = -Math.PI / 2 + 0.44;
      topEyelet.position.set(qSide * 0.036, 0.002, 0.029);
      midsoleGroup.add(topEyelet);
    }

    // 6. Padded White Leather Tongue with Gold Meskel Cross & "ETHIOPIA" Badge
    // Positive rotation.x tilts the -Z crest (where Meskel Cross sits) UP & forward toward camera
    const tongueGroup = new THREE.Group();
    tongueGroup.position.set(0, -0.006, 0.056);
    tongueGroup.rotation.x = 0.64;
    midsoleGroup.add(tongueGroup);

    const tonguePad = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.014, 0.088), shoeMat);
    tonguePad.castShadow = true;
    tongueGroup.add(tonguePad);

    const tongueBadge = new THREE.Mesh(new THREE.PlaneGeometry(0.064, 0.084), cs.tongueMat);
    tongueBadge.rotation.x = -Math.PI / 2;
    tongueBadge.position.y = 0.0076;
    tongueGroup.add(tongueBadge);

    // 7. Criss-Crossing Cream Flat Woven Laces + White Leather Center Keeper Loop
    for (let li = 0; li < 5; li++) {
      const t = li / 4;
      const lz = THREE.MathUtils.lerp(0.095, 0.044, t);
      const ly = THREE.MathUtils.lerp(-0.028, -0.002, t);
      const laceCrossA = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.004, 0.0085), cs.laceMat);
      laceCrossA.position.set(0, ly, lz);
      laceCrossA.rotation.x = 0.56;
      laceCrossA.rotation.y = 0.34;
      midsoleGroup.add(laceCrossA);

      const laceCrossB = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.004, 0.0085), cs.laceMat);
      laceCrossB.position.set(0, ly + 0.002, lz);
      laceCrossB.rotation.x = 0.56;
      laceCrossB.rotation.y = -0.34;
      midsoleGroup.add(laceCrossB);
    }

    const laceKeeper = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.006, 0.024), shoeMat);
    laceKeeper.position.set(0, -0.009, 0.064);
    laceKeeper.rotation.x = 0.56;
    midsoleGroup.add(laceKeeper);

    // Dynamic cream bow loops on lacePivot for realistic sprint whip
    lacePivot.position.set(0, 0.003, 0.042);
    midsoleGroup.add(lacePivot);
    const bowLoopL = new THREE.Mesh(new THREE.TorusGeometry(0.013, 0.0035, 6, 10), cs.laceMat);
    bowLoopL.rotation.set(0.48, 0.42, 0.12);
    bowLoopL.position.set(-0.015, 0.004, 0.003);
    lacePivot.add(bowLoopL);
    const bowLoopR = new THREE.Mesh(new THREE.TorusGeometry(0.013, 0.0035, 6, 10), cs.laceMat);
    bowLoopR.rotation.set(0.48, -0.42, -0.12);
    bowLoopR.position.set(0.015, 0.004, 0.003);
    lacePivot.add(bowLoopR);

    // 8. Forefoot Flexing Zone (inside ballPivot at y = -0.058, z = 0.102)
    // Outsole bottom sits at y = -0.060 (i.e. -0.118 total)
    const foreOutsoleGeo = createExtrudedFootSection(
      makeForeFootShape(0.072, -0.002, 0.115),
      0.016,
      0.002,
      0.0015,
    );
    const forefootOutsole = new THREE.Mesh(foreOutsoleGeo, outsoleMat);
    forefootOutsole.position.y = -0.044;
    forefootOutsole.castShadow = true;
    ballPivot.add(forefootOutsole);

    const foreMidsoleGeo = createExtrudedFootSection(
      makeForeFootShape(0.071, -0.002, 0.113),
      0.034,
      0.002,
      0.002,
      true,
      0.95,
    );
    const forefootMidsole = new THREE.Mesh(foreMidsoleGeo, soleMat);
    forefootMidsole.position.y = -0.011;
    forefootMidsole.castShadow = true;
    forefootMidsole.userData.nitroSilhouette = true;
    ballPivot.add(forefootMidsole);

    // Smooth white leather forefoot core base (gently sloped toward toe tip)
    const foreUpperGeo = createExtrudedFootSection(
      makeForeFootShape(0.066, -0.002, 0.104),
      0.026,
      0.003,
      0.003,
    );
    {
      const pos = foreUpperGeo.getAttribute('position');
      for (let i = 0; i < pos.count; i++) {
        const py = pos.getY(i);
        if (py > -0.01) {
          const zNorm = THREE.MathUtils.clamp(pos.getZ(i) / 0.104, 0, 1);
          pos.setY(i, py - zNorm * 0.007);
        }
      }
      pos.needsUpdate = true;
      foreUpperGeo.computeVertexNormals();
    }
    const forefootUpper = new THREE.Mesh(foreUpperGeo, shoeMat);
    forefootUpper.position.y = 0.014;
    forefootUpper.castShadow = true;
    forefootUpper.userData.nitroSilhouette = true;
    ballPivot.add(forefootUpper);

    // Matte cream-grey suede toe mudguard U-overlay & midfoot side connectors
    const mudguardOuterShape = makeForeFootShape(0.069, 0.002, 0.109);
    const mudguardHole = new THREE.Path();
    mudguardHole.moveTo(-0.045, 0.002);
    mudguardHole.lineTo(-0.045, 0.048);
    mudguardHole.quadraticCurveTo(-0.043, 0.088, 0, 0.088);
    mudguardHole.quadraticCurveTo(0.043, 0.088, 0.045, 0.048);
    mudguardHole.lineTo(0.045, 0.002);
    mudguardHole.closePath();
    mudguardOuterShape.holes.push(mudguardHole);
    const mudguardGeo = createExtrudedFootSection(mudguardOuterShape, 0.029, 0.002, 0.002);
    {
      const pos = mudguardGeo.getAttribute('position');
      for (let i = 0; i < pos.count; i++) {
        const py = pos.getY(i);
        if (py > -0.01) {
          const zNorm = THREE.MathUtils.clamp(pos.getZ(i) / 0.109, 0, 1);
          pos.setY(i, py - zNorm * 0.008);
        }
      }
      pos.needsUpdate = true;
      mudguardGeo.computeVertexNormals();
    }
    const toeMudguard = new THREE.Mesh(mudguardGeo, cs.suedeMat);
    toeMudguard.position.y = 0.017;
    toeMudguard.castShadow = true;
    ballPivot.add(toeMudguard);

    // Vertical suede side connector strips linking mudguard to eyestay throat seam
    for (const qSide of [-1, 1] as const) {
      const connector = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.028, 0.02), cs.suedeMat);
      connector.position.set(qSide * 0.062, 0.018, 0.002);
      connector.rotation.x = -0.25;
      ballPivot.add(connector);
    }

    // Domed white leather toe vamp with punched Ethiopian cross perforation cluster
    const toeVampGeo = new THREE.PlaneGeometry(0.088, 0.08, 8, 8);
    const tvPos = toeVampGeo.getAttribute('position');
    for (let i = 0; i < tvPos.count; i++) {
      const px = tvPos.getX(i) / 0.044;
      const py = tvPos.getY(i) / 0.04;
      const dome = Math.max(0, 1 - (px * px * 0.65 + py * py * 0.65)) * 0.007;
      tvPos.setZ(i, dome);
    }
    toeVampGeo.rotateX(-Math.PI / 2);
    toeVampGeo.computeVertexNormals();
    const toePerfVamp = new THREE.Mesh(toeVampGeo, cs.toePerfMat);
    toePerfVamp.position.set(0, 0.016, 0.045);
    toePerfVamp.rotation.x = 0.1;
    ballPivot.add(toePerfVamp);

    // Seamless metatarsal flex hinge cylinders (zero gap across ballPivot flexion)
    const ballSoleHinge = new THREE.Mesh(
      new THREE.CylinderGeometry(0.009, 0.009, 0.141, 10),
      outsoleMat,
    );
    ballSoleHinge.rotation.z = Math.PI / 2;
    ballSoleHinge.position.set(0, -0.051, 0);
    ballPivot.add(ballSoleHinge);

    const ballMidsoleHinge = new THREE.Mesh(
      new THREE.CylinderGeometry(0.017, 0.017, 0.139, 10),
      soleMat,
    );
    ballMidsoleHinge.rotation.z = Math.PI / 2;
    ballMidsoleHinge.position.set(0, -0.028, 0);
    ballPivot.add(ballMidsoleHinge);

    const ballUpperHinge = new THREE.Mesh(
      new THREE.CylinderGeometry(0.02, 0.02, 0.131, 10),
      shoeMat,
    );
    ballUpperHinge.rotation.z = Math.PI / 2;
    ballUpperHinge.position.set(0, -0.004, 0);
    ballPivot.add(ballUpperHinge);
  } else if (shoeStyle === 'sneaker') {
    // Firm heel cup stabilizer + padded collar & cushioned midsole arch
    const heelCounter = new THREE.Mesh(new THREE.BoxGeometry(0.136, 0.088, 0.102), shoeMat);
    heelCounter.position.set(0, -0.038, -0.014);
    heelCounter.castShadow = true;
    heelCounter.userData.nitroSilhouette = true;
    midsoleGroup.add(heelCounter);

    const heelStabilizer = new THREE.Mesh(new THREE.BoxGeometry(0.142, 0.044, 0.086), soleMat);
    heelStabilizer.position.set(0, -0.062, -0.02);
    midsoleGroup.add(heelStabilizer);

    const collarPad = new THREE.Mesh(new THREE.CylinderGeometry(0.063, 0.068, 0.036, 12), soleMat);
    collarPad.position.set(0, 0.005, -0.016);
    midsoleGroup.add(collarPad);

    const midUpper = new THREE.Mesh(new THREE.BoxGeometry(0.134, 0.072, 0.098), shoeMat);
    midUpper.position.set(0, -0.046, 0.056);
    midUpper.castShadow = true;
    midUpper.userData.nitroSilhouette = true;
    midsoleGroup.add(midUpper);

    const cushionedMidsole = new THREE.Mesh(new THREE.BoxGeometry(0.142, 0.032, 0.168), soleMat);
    cushionedMidsole.position.set(0, -0.086, 0.022);
    midsoleGroup.add(cushionedMidsole);

    const heelMidOutsole = new THREE.Mesh(
      new THREE.BoxGeometry(0.144, 0.018, 0.172),
      outsoleMat,
    );
    heelMidOutsole.position.set(0, -0.109, 0.022);
    midsoleGroup.add(heelMidOutsole);

    // Padded sneaker tongue + dynamic animated shoelace loops & pull-tab
    const tongue = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.032, 0.072), shoeMat);
    tongue.rotation.x = -0.36;
    tongue.position.set(0, 0.006, 0.056);
    midsoleGroup.add(tongue);

    lacePivot.position.set(0, 0.005, 0.068);
    midsoleGroup.add(lacePivot);
    const laceLoopL = new THREE.Mesh(new THREE.TorusGeometry(0.016, 0.004, 6, 10), trimMat);
    laceLoopL.rotation.set(0.35, 0.4, 0);
    laceLoopL.position.set(-0.02, 0.008, 0.008);
    lacePivot.add(laceLoopL);
    const laceLoopR = new THREE.Mesh(new THREE.TorusGeometry(0.016, 0.004, 6, 10), trimMat);
    laceLoopR.rotation.set(0.35, -0.4, 0);
    laceLoopR.position.set(0.02, 0.008, 0.008);
    lacePivot.add(laceLoopR);

    // Forefoot toe-box (bends across metatarsal flex line during toe-off & flight)
    const forefootUpper = new THREE.Mesh(new THREE.BoxGeometry(0.132, 0.06, 0.1), shoeMat);
    forefootUpper.position.set(0, -0.012, 0.042);
    forefootUpper.castShadow = true;
    forefootUpper.userData.nitroSilhouette = true;
    ballPivot.add(forefootUpper);

    const toeBumper = new THREE.Mesh(new THREE.SphereGeometry(0.054, 10, 8), soleMat);
    toeBumper.scale.set(1.24, 0.58, 0.85);
    toeBumper.position.set(0, -0.018, 0.086);
    ballPivot.add(toeBumper);

    const forefootMidsole = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.024, 0.118), soleMat);
    forefootMidsole.position.set(0, -0.036, 0.048);
    ballPivot.add(forefootMidsole);

    const forefootOutsole = new THREE.Mesh(
      new THREE.BoxGeometry(0.143, 0.018, 0.122),
      outsoleMat,
    );
    forefootOutsole.position.set(0, -0.051, 0.05);
    ballPivot.add(forefootOutsole);

    const ballSoleHinge = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.018, 0.141, 10),
      outsoleMat,
    );
    ballSoleHinge.rotation.z = Math.PI / 2;
    ballSoleHinge.position.set(0, -0.042, 0);
    ballPivot.add(ballSoleHinge);

    const ballUpperHinge = new THREE.Mesh(
      new THREE.CylinderGeometry(0.026, 0.026, 0.131, 10),
      shoeMat,
    );
    ballUpperHinge.rotation.z = Math.PI / 2;
    ballUpperHinge.position.set(0, -0.014, 0);
    ballPivot.add(ballUpperHinge);
  } else {
    // Auntie signature dark brown leather sandal with contoured heel cup, cross straps, and flex forefoot
    const heelFoot = new THREE.Mesh(new THREE.BoxGeometry(0.112, 0.05, 0.135), skinMat);
    heelFoot.position.set(0, -0.03, 0.015);
    midsoleGroup.add(heelFoot);

    const heelCup = new THREE.Mesh(new THREE.BoxGeometry(0.122, 0.044, 0.052), shoeMat);
    heelCup.position.set(0, -0.032, -0.046);
    midsoleGroup.add(heelCup);

    const heelMidOutsole = new THREE.Mesh(
      new THREE.BoxGeometry(0.128, 0.028, 0.155),
      outsoleMat,
    );
    heelMidOutsole.position.set(0, -0.068, 0.018);
    heelMidOutsole.castShadow = true;
    midsoleGroup.add(heelMidOutsole);

    const instepStrap = new THREE.Mesh(new THREE.BoxGeometry(0.126, 0.024, 0.048), shoeMat);
    instepStrap.position.set(0, -0.008, 0.042);
    midsoleGroup.add(instepStrap);

    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.022, 0.026), accentMat);
    buckle.position.set(side * 0.062, -0.008, 0.042);
    midsoleGroup.add(buckle);

    lacePivot.position.set(side * 0.058, -0.012, 0.038);
    midsoleGroup.add(lacePivot);
    const strapTail = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.028, 0.018), shoeMat);
    strapTail.position.y = -0.012;
    lacePivot.add(strapTail);

    const forefootSkin = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.042, 0.095), skinMat);
    forefootSkin.position.set(0, -0.006, 0.04);
    ballPivot.add(forefootSkin);

    const frontCrossStrap = new THREE.Mesh(new THREE.BoxGeometry(0.124, 0.024, 0.05), shoeMat);
    frontCrossStrap.position.set(0, 0.004, 0.025);
    ballPivot.add(frontCrossStrap);

    const forefootOutsole = new THREE.Mesh(
      new THREE.BoxGeometry(0.126, 0.026, 0.112),
      outsoleMat,
    );
    forefootOutsole.position.set(0, -0.031, 0.046);
    forefootOutsole.castShadow = true;
    ballPivot.add(forefootOutsole);
  }

  return {
    leg,
    knee,
    ankle,
    gluteCap,
    quadBelly,
    hamstringBelly,
    patella,
    calfBelly,
    achillesTendon,
    cuffLagPivot,
    midsoleGroup,
    ballPivot,
    lacePivot,
    thighLength,
    shinLength,
    soleBottomOffset,
    ballLocalZ,
  };
}

function animateArticulatedLeg(
  rig: ArticulatedLegRig,
  side: -1 | 1,
  hipX: number,
  kneeX: number,
  ankleX: number,
  ballFlexX: number,
  midsoleSquash: number,
  laceWhip: number,
  cuffLagX: number,
  gluteScale = 1,
) {
  // Slight consistent sagittal-valgus knee alignment during stance load; zero bow-leg popping
  const stanceLoad = Math.max(0, 1 - Math.abs(hipX) * 1.4) * Math.max(0, kneeX - 0.35);
  rig.leg.rotation.x = hipX;
  rig.leg.rotation.z = -side * THREE.MathUtils.clamp(stanceLoad * 0.022, 0, 0.025);
  rig.knee.rotation.x = Math.max(0.08, kneeX);
  rig.ankle.rotation.x = ankleX;

  // Balanced, volume-preserving soft-tissue contraction (quad/hamstring/calf/glute) + patella slide
  const flexNorm = THREE.MathUtils.clamp(kneeX / 2.2, 0, 1);
  const rearDrive = Math.max(0, hipX) * 2.2;
  const frontDrive = Math.max(0, -hipX) * 0.72;
  const calfEngage = THREE.MathUtils.clamp(Math.max(0, ankleX) * 0.16 + rearDrive * 0.08, 0, 0.14);
  const quadEngage = THREE.MathUtils.clamp(frontDrive * 0.07 + stanceLoad * 0.08, 0, 0.1);
  const hamEngage = THREE.MathUtils.clamp(flexNorm * 0.09, 0, 0.1);

  rig.gluteCap.scale.set(0.95 + rearDrive * 0.04, 0.9 * gluteScale, 1.05 + rearDrive * 0.09);
  rig.quadBelly.scale.set(0.96 + quadEngage * 0.6, 1.95 - quadEngage * 0.65, 0.78 + quadEngage * 0.9);
  rig.hamstringBelly.scale.set(0.92 + hamEngage * 0.5, 1.85 - hamEngage * 0.55, 0.74 + hamEngage * 0.85);
  rig.patella.position.set(0, -0.004 - flexNorm * 0.015, 0.048 + flexNorm * 0.011);
  rig.calfBelly.scale.set(0.94 + calfEngage * 0.75, 1.75 - calfEngage * 0.65, 0.84 + calfEngage * 1.1);
  rig.achillesTendon.scale.set(1, 1, 1 + calfEngage * 0.8);

  if (rig.cuffLagPivot) {
    rig.cuffLagPivot.rotation.x = cuffLagX;
  }

  // Shock-absorbing midsole compression & metatarsal forefoot bend
  const sy = 1 - midsoleSquash * 0.065;
  const sxz = 1 + midsoleSquash * 0.035;
  rig.midsoleGroup.scale.set(sxz, sy, sxz);
  rig.ballPivot.rotation.x = ballFlexX;
  rig.lacePivot.rotation.x = laceWhip;
}

function updateFootShadowDisc(
  shadowMesh: THREE.Mesh,
  legRig: ArticulatedLegRig,
  side: -1 | 1,
  pelvisY: number,
  runnerY: number,
  hipX: number,
  kneeX: number,
  ankleX: number,
) {
  const shinAngle = hipX + kneeX;
  const footAngle = shinAngle + ankleX;
  const ankleZ =
    -legRig.thighLength * Math.sin(hipX) - legRig.shinLength * Math.sin(shinAngle);
  const ankleY =
    pelvisY -
    0.05 -
    legRig.thighLength * Math.cos(hipX) -
    legRig.shinLength * Math.cos(shinAngle);
  const ballZ = ankleZ + legRig.ballLocalZ * Math.cos(footAngle) - legRig.soleBottomOffset * Math.sin(footAngle);
  const ballY =
    runnerY +
    ankleY +
    legRig.soleBottomOffset * Math.cos(footAngle) -
    legRig.ballLocalZ * Math.sin(footAngle);
  const clearance = Math.max(0, ballY);
  const opacity = THREE.MathUtils.clamp(0.62 - clearance * 1.45, 0.08, 0.62);
  const scale = THREE.MathUtils.clamp(1.05 - clearance * 0.9, 0.55, 1.05);
  shadowMesh.position.set(side * 0.13, 0.022, ballZ);
  shadowMesh.scale.set(scale, scale * 1.25, 1);
  (shadowMesh.material as THREE.MeshBasicMaterial).opacity = opacity;
}

export interface AbebeFaceRig {
  leftEyeGroup: THREE.Group;
  rightEyeGroup: THREE.Group;
  leftPupilGroup: THREE.Group;
  rightPupilGroup: THREE.Group;
  leftUpperLid: THREE.Mesh;
  rightUpperLid: THREE.Mesh;
  leftShutter: THREE.Mesh;
  rightShutter: THREE.Mesh;
  leftLowerLid: THREE.Mesh;
  rightLowerLid: THREE.Mesh;
  leftBrow: THREE.Mesh;
  rightBrow: THREE.Mesh;
  mouthGroup: THREE.Group;
  upperLip: THREE.Mesh;
  lowerLip: THREE.Mesh;
  teeth: THREE.Mesh;
  mouthCavity: THREE.Mesh;
  mustacheGroup: THREE.Group;
  // Persistent expression & blink damping state
  state: {
    lastTime: number;
    blinkTimer: number;
    blinkAmount: number;
    lLidClose: number;
    rLidClose: number;
    lLowerRise: number;
    rLowerRise: number;
    eyeScaleY: number;
    pupilScale: number;
    pupilX: number;
    pupilY: number;
    lBrowY: number;
    rBrowY: number;
    lBrowRot: number;
    rBrowRot: number;
    mouthOpen: number;
    mouthWidth: number;
    mouthSmile: number; // +1 smile, 0 flat, -1 frown/panic
    mouthAngle: number; // asymmetric smirk tilt angle (rad)
    teethVis: number;
    mustacheLift: number;
  };
}

export interface RunnerRig {
  root: THREE.Group;
  hips: THREE.Group;
  pocketBulge: THREE.Group;
  pocketAnchor: THREE.Object3D;
  pocketSlitMesh: THREE.Mesh;
  palmBeanCluster: THREE.Group;
  torso: THREE.Group;
  thorax: THREE.Group;
  head: THREE.Group;
  hairBouncePivot: THREE.Group | null;
  tunicSkirtPivot: THREE.Group | null;
  netelaTailPivot: THREE.Group | null;
  faceRig: AbebeFaceRig | null;
  leftClavicle: THREE.Group;
  rightClavicle: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftElbow: THREE.Group;
  rightElbow: THREE.Group;
  leftWrist: THREE.Group;
  rightWrist: THREE.Group;
  leftHand: ArticulatedHandRig;
  rightHand: ArticulatedHandRig;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftKnee: THREE.Group;
  rightKnee: THREE.Group;
  leftAnkle: THREE.Group;
  rightAnkle: THREE.Group;
  leftLegRig: ArticulatedLegRig;
  rightLegRig: ArticulatedLegRig;
  leftBlush: THREE.Mesh;
  rightBlush: THREE.Mesh;
  blushMat: THREE.MeshStandardMaterial;
  shieldAura: THREE.Group;
  nitroFlames: THREE.Group;
  contactShadow: THREE.Mesh;
  leftFootShadow: THREE.Mesh;
  rightFootShadow: THREE.Mesh;
  nitroBodyMaterials: { mat: THREE.Material; origTransparent: boolean; origOpacity: number }[];
  nitroOutlineMeshes: THREE.Mesh[];
  nitroOutlineMat: THREE.MeshBasicMaterial;
  nitroGlowMat: THREE.MeshBasicMaterial;
  nitroActive: boolean;
  outfitId: RunnerOutfitId;
  headTopLocalY: number;
}

export function createRunnerRig(
  char: RunnerCharacter,
  textures: WorldTextures,
  outfitId: RunnerOutfitId = 'default',
): RunnerRig {
  const root = new THREE.Group();
  const isAbebe = char.id === 'abebe';
  const outfit = getOutfitDefinition(char.id, outfitId);
  const isAltOutfit = outfit.id !== 'default';
  const isAbebeStreetwear = isAbebe && outfit.id === 'outfit_2';
  const isAbebeRoyalPlum = isAbebe && outfit.id === 'outfit_3';

  const streetFleeceMap = isAbebeStreetwear ? (textures.abebeStreetFleeceMap ?? null) : null;
  const streetFleeceBump = isAbebeStreetwear ? (textures.abebeStreetFleeceBump ?? null) : null;
  const streetTibebSourceMap = isAbebeStreetwear
    ? (textures.abebeStreetTibebMap ?? textures.tibebMap ?? null)
    : null;
  const streetTibebLongMap = streetTibebSourceMap ? streetTibebSourceMap.clone() : null;
  if (streetTibebLongMap) {
    streetTibebLongMap.wrapS = THREE.RepeatWrapping;
    streetTibebLongMap.wrapT = THREE.ClampToEdgeWrapping;
    streetTibebLongMap.repeat.set(2.2, 1);
    streetTibebLongMap.needsUpdate = true;
  }
  const streetTibebBump = isAbebeStreetwear ? (textures.abebeStreetTibebBump ?? null) : null;

  const plumLinenMap = isAbebeRoyalPlum ? (textures.abebePlumLinenMap ?? null) : null;
  const plumLinenBump = isAbebeRoyalPlum ? (textures.abebePlumLinenBump ?? null) : null;
  const plumTibebSourceMap = isAbebeRoyalPlum
    ? (textures.abebePlumTibebMap ?? textures.tibebMap ?? null)
    : null;
  const plumTibebLongMap = plumTibebSourceMap ? plumTibebSourceMap.clone() : null;
  if (plumTibebLongMap) {
    plumTibebLongMap.wrapS = THREE.RepeatWrapping;
    plumTibebLongMap.wrapT = THREE.ClampToEdgeWrapping;
    plumTibebLongMap.repeat.set(2.4, 1);
    plumTibebLongMap.needsUpdate = true;
  }
  const plumTibebBump = isAbebeRoyalPlum ? (textures.abebePlumTibebBump ?? null) : null;
  const plumStoleSourceMap = isAbebeRoyalPlum
    ? (textures.abebePlumStoleMap ?? plumTibebSourceMap)
    : null;

  const skinMat = new THREE.MeshStandardMaterial({
    color: char.skinColor,
    roughness: isAbebe ? 0.52 : 0.62,
    metalness: 0.03,
  });
  const deepSkinMat = new THREE.MeshStandardMaterial({
    color: isAbebe ? 0x3e2010 : char.skinColor,
    roughness: 0.65,
  });
  const shirtMat = new THREE.MeshStandardMaterial({
    color: isAbebeStreetwear
      ? (streetFleeceMap ? 0xffffff : 0x1b1a1f)
      : isAbebeRoyalPlum
        ? (plumLinenMap ? 0xffffff : 0x4b2458)
        : isAbebe
          ? (isAltOutfit ? outfit.shirtColor : 0xffffff)
          : outfit.shirtColor,
    map: isAbebeStreetwear
      ? streetFleeceMap
      : isAbebeRoyalPlum
        ? plumLinenMap
        : isAbebe
          ? textures.abebeLinenMap
          : null,
    bumpMap: isAbebeStreetwear ? streetFleeceBump : isAbebeRoyalPlum ? plumLinenBump : null,
    bumpScale: isAbebeStreetwear ? 0.012 : isAbebeRoyalPlum ? 0.011 : 0,
    roughness: isAbebeStreetwear ? 0.88 : isAbebeRoyalPlum ? 0.88 : isAbebe ? 0.85 : 0.72,
    metalness: isAbebeStreetwear ? 0.03 : 0.02,
  });
  const innerTeeMat = isAbebeStreetwear
    ? new THREE.MeshStandardMaterial({
        color: streetFleeceMap ? 0xe5e3ea : 0x151418,
        map: streetFleeceMap,
        bumpMap: streetFleeceBump,
        bumpScale: 0.008,
        roughness: 0.92,
        metalness: 0.02,
      })
    : shirtMat;
  const streetTibebMat = isAbebeStreetwear
    ? new THREE.MeshStandardMaterial({
        color: textures.abebeStreetTibebMap ? 0xffffff : 0xd4ad54,
        map: streetTibebSourceMap,
        bumpMap: streetTibebBump,
        bumpScale: 0.02,
        roughness: 0.6,
        metalness: 0.14,
      })
    : null;
  const streetTibebLongMat = isAbebeStreetwear
    ? new THREE.MeshStandardMaterial({
        color: textures.abebeStreetTibebMap ? 0xffffff : 0xd4ad54,
        map: streetTibebLongMap ?? streetTibebSourceMap,
        bumpMap: streetTibebBump,
        bumpScale: 0.02,
        roughness: 0.6,
        metalness: 0.14,
      })
    : null;
  const plumTibebMat = isAbebeRoyalPlum
    ? new THREE.MeshStandardMaterial({
        color: textures.abebePlumTibebMap ? 0xffffff : 0xd2a657,
        map: plumTibebSourceMap,
        bumpMap: plumTibebBump,
        bumpScale: 0.018,
        roughness: 0.68,
        metalness: 0.08,
        side: THREE.DoubleSide,
      })
    : null;
  const plumTibebLongMat = isAbebeRoyalPlum
    ? new THREE.MeshStandardMaterial({
        color: textures.abebePlumTibebMap ? 0xffffff : 0xd2a657,
        map: plumTibebLongMap ?? plumTibebSourceMap,
        bumpMap: plumTibebBump,
        bumpScale: 0.018,
        roughness: 0.68,
        metalness: 0.08,
        side: THREE.DoubleSide,
      })
    : null;
  const plumStoleMat = isAbebeRoyalPlum
    ? new THREE.MeshStandardMaterial({
        color: plumStoleSourceMap ? 0xffffff : 0x4b2458,
        map: plumStoleSourceMap,
        bumpMap: plumLinenBump,
        bumpScale: 0.012,
        roughness: 0.82,
        metalness: 0.05,
        side: THREE.DoubleSide,
      })
    : null;
  const tibebSashMat = new THREE.MeshStandardMaterial({
    color: isAbebe
      ? (isAltOutfit ? outfit.accentColor : 0xf6ebd2)
      : (isAltOutfit ? outfit.accentColor : 0xffffff),
    map: isAbebe ? textures.abebeCuffMap : textures.tibebMap,
    bumpMap: isAbebe ? textures.abebeCuffBump : null,
    bumpScale: isAbebe ? 0.024 : 0,
    metalnessMap: isAbebe ? textures.abebeCuffMetal : null,
    metalness: isAbebe ? 0.54 : 0,
    roughness: isAbebe ? 0.44 : 0.76,
  });
  const abebeChestBibMat =
    isAbebe && !isAbebeStreetwear && !isAbebeRoyalPlum
      ? new THREE.MeshStandardMaterial({
          color: isAltOutfit ? outfit.accentColor : 0xf4e8ce,
          map: textures.abebeChestBibMap,
          bumpMap: textures.abebeChestBibBump,
          bumpScale: 0.032,
          metalnessMap: textures.abebeChestBibMetal,
          metalness: 0.56,
          roughness: 0.44,
          alphaTest: 0.35,
          side: THREE.DoubleSide,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -1,
        })
      : null;
  const goldTrimMat = new THREE.MeshStandardMaterial({
    color: isAbebeStreetwear
      ? 0xd4ad54
      : isAbebeRoyalPlum
        ? 0xd2a657
        : isAltOutfit
          ? outfit.accessoryColor
          : isAbebe
            ? 0xe0b248
            : 0xf59e0b,
    emissive: 0x78350f,
    emissiveIntensity: isAbebe ? 0.08 : 0.18,
    roughness: isAbebe ? 0.22 : 0.26,
    metalness: isAbebe ? 0.88 : 0.78,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: isAbebeStreetwear
      ? (streetFleeceMap ? 0xf2f0f6 : 0x18171b)
      : isAbebeRoyalPlum
        ? (plumLinenMap ? 0xe5d6ed : 0x421f4d)
        : isAbebe
          ? (isAltOutfit ? outfit.pantsColor : 0xffffff)
          : outfit.pantsColor,
    map: isAbebeStreetwear
      ? streetFleeceMap
      : isAbebeRoyalPlum
        ? plumLinenMap
        : isAbebe
          ? textures.abebeLinenMap
          : null,
    bumpMap: isAbebeStreetwear ? streetFleeceBump : isAbebeRoyalPlum ? plumLinenBump : null,
    bumpScale: isAbebeStreetwear ? 0.014 : isAbebeRoyalPlum ? 0.012 : 0,
    roughness: isAbebeStreetwear || isAbebeRoyalPlum ? 0.9 : 0.86,
    metalness: 0.02,
  });
  const shoeMat = new THREE.MeshStandardMaterial({
    color: isAbebeStreetwear
      ? (textures.abebeStreetShoeLeatherMap ? 0xffffff : 0x1c1b20)
      : isAbebeRoyalPlum
        ? (textures.abebePlumShoeLeatherMap ? 0xffffff : 0x4a2359)
        : isAbebe
          ? (isAltOutfit ? 0xf5eee0 : 0xffffff)
          : 0xf8fafc,
    map: isAbebeStreetwear
      ? (textures.abebeStreetShoeLeatherMap ?? null)
      : isAbebeRoyalPlum
        ? (textures.abebePlumShoeLeatherMap ?? null)
        : isAbebe
          ? (textures.abebeShoeLeatherMap ?? null)
          : null,
    bumpMap: isAbebe ? (textures.abebeShoeLeatherBump ?? null) : null,
    bumpScale: isAbebe ? 0.008 : 0,
    roughness: isAbebeRoyalPlum ? 0.56 : isAbebe ? 0.42 : 0.4,
    metalness: 0.04,
  });
  const soleMat = new THREE.MeshStandardMaterial({
    color: isAbebeStreetwear
      ? (textures.abebeStreetShoeSoleMap ? 0xffffff : 0x1b1a1e)
      : isAbebeRoyalPlum
        ? (textures.abebePlumShoeSoleMap ? 0xffffff : 0x3c1b48)
        : isAbebe
          ? (isAltOutfit ? outfit.accentColor : 0xffffff)
          : outfit.accentColor,
    map: isAbebeStreetwear
      ? (textures.abebeStreetShoeSoleMap ?? null)
      : isAbebeRoyalPlum
        ? (textures.abebePlumShoeSoleMap ?? null)
        : isAbebe
          ? (textures.abebeShoeSoleMap ?? null)
          : null,
    bumpMap: isAbebe ? (textures.abebeShoeSoleBump ?? null) : null,
    bumpScale: isAbebe ? 0.012 : 0,
    roughness: isAbebeRoyalPlum ? 0.78 : isAbebeStreetwear ? 0.64 : 0.56,
  });
  const outsoleMat = new THREE.MeshStandardMaterial({
    color: isAbebeStreetwear ? 0x141317 : isAbebeRoyalPlum ? 0x2a1134 : isAbebe ? 0xa86730 : 0x374151,
    map: textures.shoeTreadMap,
    bumpMap: textures.shoeTreadBump,
    bumpScale: 0.02,
    roughness: isAbebe ? 0.84 : 0.86,
  });
  const abebeSneakerMaterials: EthiopianCourtSneakerMaterials | undefined = isAbebe
    ? isAbebeStreetwear
      ? {
          suedeMat: new THREE.MeshStandardMaterial({
            color: 0x17161a,
            map: textures.abebeShoeSuedeMap ?? null,
            roughness: 0.92,
            metalness: 0.02,
          }),
          toePerfMat: new THREE.MeshStandardMaterial({
            color: 0x1d1c21,
            map: textures.abebeShoeToePerfMap ?? null,
            bumpMap: textures.abebeShoeLeatherBump ?? null,
            bumpScale: 0.006,
            roughness: 0.44,
            metalness: 0.04,
          }),
          tibebMat: streetTibebMat!,
          eyestayTrimMat: new THREE.MeshStandardMaterial({
            color: 0x26242b,
            roughness: 0.54,
            metalness: 0.16,
          }),
          tongueMat: new THREE.MeshStandardMaterial({
            color: textures.abebeStreetShoeTongueMap ? 0xffffff : 0x1b1a1f,
            map: textures.abebeStreetShoeTongueMap ?? null,
            bumpMap: textures.abebeShoeLeatherBump ?? null,
            bumpScale: 0.005,
            roughness: 0.44,
            metalness: 0.14,
          }),
          laceMat: new THREE.MeshStandardMaterial({
            color: 0x17161b,
            roughness: 0.86,
            metalness: 0.02,
          }),
          flagTabMat: streetTibebMat!,
          sockLinerMat: new THREE.MeshStandardMaterial({
            color: 0x161519,
            roughness: 0.92,
            metalness: 0.01,
          }),
          eyeletMetalMat: new THREE.MeshStandardMaterial({
            color: 0xd4ad54,
            roughness: 0.26,
            metalness: 0.85,
          }),
          isHighTop: true,
        }
      : isAbebeRoyalPlum
        ? {
            suedeMat: new THREE.MeshStandardMaterial({
              color: textures.abebePlumShoeSuedeMap ? 0xffffff : 0x3a1946,
              map: textures.abebePlumShoeSuedeMap ?? textures.abebeShoeSuedeMap ?? null,
              roughness: 0.9,
              metalness: 0.02,
            }),
            toePerfMat: new THREE.MeshStandardMaterial({
              color: textures.abebePlumShoeLeatherMap ? 0xffffff : 0x4a2359,
              map: textures.abebePlumShoeLeatherMap ?? textures.abebeShoeToePerfMap ?? null,
              bumpMap: textures.abebeShoeLeatherBump ?? null,
              bumpScale: 0.007,
              roughness: 0.54,
              metalness: 0.03,
            }),
            tibebMat: plumTibebMat!,
            eyestayTrimMat: plumTibebMat!,
            tongueMat: new THREE.MeshStandardMaterial({
              color: textures.abebePlumShoeTongueMap ? 0xffffff : 0x4a2359,
              map: textures.abebePlumShoeTongueMap ?? null,
              bumpMap: textures.abebeShoeLeatherBump ?? null,
              bumpScale: 0.005,
              roughness: 0.52,
              metalness: 0.1,
            }),
            laceMat: new THREE.MeshStandardMaterial({
              color: 0x472156,
              roughness: 0.84,
              metalness: 0.02,
            }),
            flagTabMat: plumTibebMat!,
            sockLinerMat: new THREE.MeshStandardMaterial({
              color: 0x34163f,
              roughness: 0.9,
              metalness: 0.01,
            }),
            eyeletMetalMat: new THREE.MeshStandardMaterial({
              color: 0xd2a657,
              roughness: 0.28,
              metalness: 0.84,
            }),
            isHighTop: false,
          }
        : {
            suedeMat: new THREE.MeshStandardMaterial({
              color: 0xffffff,
              map: textures.abebeShoeSuedeMap ?? null,
              roughness: 0.92,
              metalness: 0.02,
            }),
            toePerfMat: new THREE.MeshStandardMaterial({
              color: 0xffffff,
              map: textures.abebeShoeToePerfMap ?? null,
              bumpMap: textures.abebeShoeLeatherBump ?? null,
              bumpScale: 0.006,
              roughness: 0.42,
              metalness: 0.04,
            }),
            tibebMat: new THREE.MeshStandardMaterial({
              color: isAltOutfit ? outfit.accentColor : 0xffffff,
              map: textures.abebeShoeTibebMap ?? null,
              roughness: 0.78,
              metalness: 0.12,
            }),
            eyestayTrimMat: new THREE.MeshStandardMaterial({
              color: isAltOutfit ? outfit.accessoryColor : 0xffffff,
              map: textures.abebeShoeEyestayMap ?? null,
              roughness: 0.55,
              metalness: 0.34,
            }),
            tongueMat: new THREE.MeshStandardMaterial({
              color: 0xffffff,
              map: textures.abebeShoeTongueMap ?? null,
              bumpMap: textures.abebeShoeLeatherBump ?? null,
              bumpScale: 0.005,
              roughness: 0.44,
              metalness: 0.14,
            }),
            laceMat: new THREE.MeshStandardMaterial({
              color: 0xf1ece0,
              roughness: 0.84,
              metalness: 0.02,
            }),
            flagTabMat: new THREE.MeshStandardMaterial({
              color: 0xffffff,
              map: textures.abebeShoeFlagTabMap ?? null,
              roughness: 0.8,
              metalness: 0.04,
            }),
            sockLinerMat: new THREE.MeshStandardMaterial({
              color: 0xf1ede3,
              roughness: 0.9,
              metalness: 0.01,
            }),
            eyeletMetalMat: new THREE.MeshStandardMaterial({
              color: isAltOutfit ? outfit.accessoryColor : 0xd9b35b,
              roughness: 0.28,
              metalness: 0.82,
            }),
          }
    : undefined;
  const hairMat = new THREE.MeshStandardMaterial({
    color: 0x151110,
    roughness: 0.96,
  });
  const hatMat = new THREE.MeshStandardMaterial({
    color: outfit.hatColor,
    roughness: 0.5,
  });

  // Grounding contact shadow disc + per-foot active tread shadows
  const contactShadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.56, 24),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadowMap,
      transparent: true,
      depthWrite: false,
      opacity: 0.45,
    }),
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.02;
  root.add(contactShadow);

  const makeFootShadow = () => {
    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(0.22, 16),
      new THREE.MeshBasicMaterial({
        map: textures.contactShadowMap,
        transparent: true,
        depthWrite: false,
        opacity: 0.55,
      }),
    );
    disc.rotation.x = -Math.PI / 2;
    disc.position.y = 0.022;
    root.add(disc);
    return disc;
  };
  const leftFootShadow = makeFootShadow();
  const rightFootShadow = makeFootShadow();

  const hips = new THREE.Group();
  hips.position.y = 0.938;
  root.add(hips);

  // Pelvis
  const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.2, 0.28), pantsMat);
  pelvis.castShadow = true;
  hips.add(pelvis);

  if (isAbebeStreetwear) {
    const waistband = new THREE.Mesh(new THREE.BoxGeometry(0.452, 0.048, 0.292), pantsMat);
    waistband.position.y = 0.082;
    hips.add(waistband);

    for (const dx of [-0.036, 0.036] as const) {
      const cord = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0055, 0.0055, 0.115, 6),
        innerTeeMat,
      );
      cord.position.set(dx, 0.02, 0.145);
      cord.rotation.z = dx < 0 ? 0.12 : -0.12;
      hips.add(cord);

      const aglet = new THREE.Mesh(
        new THREE.CylinderGeometry(0.007, 0.007, 0.018, 6),
        goldTrimMat,
      );
      aglet.position.set(dx * 1.15, -0.042, 0.147);
      hips.add(aglet);
    }
  }

  // Elastic pants pocket bulge on right hip seam (driven by spring on bean deposit)
  const pocketBulge = new THREE.Group();
  pocketBulge.name = 'pocket_bulge';
  pocketBulge.position.set(0.224, -0.045, 0.04);
  const pocketBulgeMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.068, 12, 10),
    pantsMat,
  );
  pocketBulgeMesh.scale.set(0.72, 1.18, 0.92);
  pocketBulgeMesh.castShadow = true;
  pocketBulge.add(pocketBulgeMesh);
  pocketBulge.scale.set(0.01, 0.01, 0.01);
  hips.add(pocketBulge);

  // Subtle dark recessed trouser pocket slit lip at the right hip entrance
  const pocketSlitMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.016, 0.022, 0.135),
    new THREE.MeshStandardMaterial({
      color: 0x292524,
      roughness: 0.95,
      metalness: 0.0,
    }),
  );
  pocketSlitMesh.name = 'pocket_slit_lip';
  pocketSlitMesh.position.set(0.224, 0.044, 0.048);
  pocketSlitMesh.rotation.x = 0.24;
  pocketSlitMesh.visible = false;
  hips.add(pocketSlitMesh);

  // Exact IK target anchor for right hip trouser pocket opening
  const pocketAnchor = new THREE.Object3D();
  pocketAnchor.name = 'pocket_anchor';
  pocketAnchor.position.set(0.232, 0.036, 0.052);
  hips.add(pocketAnchor);

  if (isAbebeRoyalPlum && plumTibebMat) {
    const waistband = new THREE.Mesh(new THREE.BoxGeometry(0.454, 0.052, 0.294), pantsMat);
    waistband.position.y = 0.082;
    waistband.castShadow = true;
    hips.add(waistband);

    // Subtle trouser front pleats & brass waist button
    for (const px of [-0.086, 0.086] as const) {
      const pleat = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.105, 0.01), pantsMat);
      pleat.position.set(px, 0.006, 0.144);
      hips.add(pleat);
    }
    const waistButton = new THREE.Mesh(
      new THREE.CylinderGeometry(0.009, 0.009, 0.01, 10),
      goldTrimMat,
    );
    waistButton.rotation.x = Math.PI / 2;
    waistButton.position.set(0.022, 0.082, 0.149);
    hips.add(waistButton);

    // Tibeb-trimmed belt loops framing waistband around front, hips & back
    const beltLoopGroup = new THREE.Group();
    beltLoopGroup.name = 'outfit_acc_plum_belt_loops';
    const loopPositions: readonly [number, number, number][] = [
      [-0.105, 0.082, 0.151],
      [0.105, 0.082, 0.151],
      [-0.228, 0.082, 0.02],
      [-0.115, 0.082, -0.15],
      [0.115, 0.082, -0.15],
    ];
    for (const [lx, ly, lz] of loopPositions) {
      const isSide = Math.abs(lx) > 0.2;
      const loopMesh = new THREE.Mesh(
        new THREE.BoxGeometry(isSide ? 0.012 : 0.022, 0.056, isSide ? 0.024 : 0.012),
        plumTibebMat,
      );
      loopMesh.position.set(lx, ly, lz);
      beltLoopGroup.add(loopMesh);
    }
    hips.add(beltLoopGroup);
  }

  let tunicSkirtPivot: THREE.Group | null = null;
  if (isAbebe && !isAbebeStreetwear && !isAbebeRoyalPlum) {
    // Crisp straight-cut white cotton-linen tunic hem with distinct side vents/slits over white trousers
    tunicSkirtPivot = new THREE.Group();
    tunicSkirtPivot.position.y = 0.08;
    hips.add(tunicSkirtPivot);

    // Upper closed hip-band joining lower waist seamlessly
    const tunicHipBand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.242, 0.258, 0.11, 20),
      shirtMat,
    );
    tunicHipBand.scale.set(1.1, 1, 0.72);
    tunicHipBand.position.y = -0.02;
    tunicHipBand.castShadow = true;
    tunicSkirtPivot.add(tunicHipBand);

    // Front & back flat-draped tunic panels leaving clean side slits at both hips
    const makeVentPanel = (zSign: 1 | -1) => {
      const panelGeo = new THREE.BoxGeometry(0.49, 0.21, 0.046);
      const panel = new THREE.Mesh(panelGeo, shirtMat);
      panel.position.set(0, -0.155, zSign * 0.152);
      panel.rotation.x = zSign * -0.06;
      panel.castShadow = true;
      tunicSkirtPivot!.add(panel);

      // Clean subtle stitched bottom hem fold
      const hemLip = new THREE.Mesh(
        new THREE.BoxGeometry(0.494, 0.02, 0.052),
        shirtMat,
      );
      hemLip.position.set(0, -0.255, zSign * 0.158);
      tunicSkirtPivot!.add(hemLip);
    };
    makeVentPanel(1);
    makeVentPanel(-1);
  }

  // Torso hip-hinge pivot (handles 12 deg anterior sprint lean from hip joints)
  const torso = new THREE.Group();
  torso.position.y = 0.08;
  hips.add(torso);

  const lowerWaist = new THREE.Mesh(
    new THREE.CylinderGeometry(isAbebe ? 0.246 : 0.195, isAbebe ? 0.248 : 0.185, 0.28, 18),
    isAbebeStreetwear ? innerTeeMat : shirtMat,
  );
  lowerWaist.scale.set(isAbebe ? 1.04 : 1.06, 1, isAbebe ? 0.66 : 0.66);
  lowerWaist.position.y = 0.13;
  lowerWaist.castShadow = true;
  torso.add(lowerWaist);

  if (isAbebeStreetwear && streetTibebLongMat) {
    const hoodieRibHem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.264, 0.268, 0.066, 20),
      shirtMat,
    );
    hoodieRibHem.scale.set(1.06, 1, 0.68);
    hoodieRibHem.position.y = 0.036;
    hoodieRibHem.castShadow = true;
    torso.add(hoodieRibHem);

    const hoodieHemTibeb = new THREE.Mesh(
      new THREE.CylinderGeometry(0.268, 0.27, 0.038, 20, 1, true),
      streetTibebLongMat,
    );
    hoodieHemTibeb.name = 'outfit_acc_street_hem_tibeb';
    hoodieHemTibeb.scale.set(1.06, 1, 0.68);
    hoodieHemTibeb.position.y = 0.032;
    torso.add(hoodieHemTibeb);
  }

  // Upper Thorax / Ribcage pivot (counter-rotates 10-25 deg against pelvic yaw)
  const thorax = new THREE.Group();
  thorax.position.y = 0.2;
  torso.add(thorax);

  const chest = new THREE.Mesh(
    new THREE.BoxGeometry(
      isAbebeStreetwear ? 0.472 : isAbebe ? 0.5 : 0.48,
      isAbebeStreetwear ? 0.405 : isAbebe ? 0.42 : 0.4,
      isAbebeStreetwear ? 0.294 : isAbebe ? 0.31 : 0.29,
    ),
    isAbebeStreetwear ? innerTeeMat : shirtMat,
  );
  chest.position.y = 0.18;
  chest.castShadow = true;
  thorax.add(chest);

  let netelaTailPivot: THREE.Group | null = null;
  if (isAbebeStreetwear && streetTibebMat && streetTibebLongMat) {
    // Inner matte black crew-neck tee collar & bold horizontal embroidered tibeb chest band
    const teeCollar = new THREE.Mesh(
      new THREE.TorusGeometry(0.112, 0.018, 8, 20),
      innerTeeMat,
    );
    teeCollar.rotation.x = Math.PI / 2;
    teeCollar.position.set(0, 0.388, 0.004);
    thorax.add(teeCollar);

    const teeTibebBand = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.064, 0.014),
      streetTibebMat,
    );
    teeTibebBand.name = 'outfit_acc_street_tee_tibeb';
    teeTibebBand.position.set(0, 0.23, 0.151);
    thorax.add(teeTibebBand);

    // Open charcoal fleece zip hoodie rear back + open front left/right lapels
    const hoodieBack = new THREE.Mesh(
      new THREE.BoxGeometry(0.514, 0.422, 0.15),
      shirtMat,
    );
    hoodieBack.position.set(0, 0.182, -0.088);
    hoodieBack.castShadow = true;
    thorax.add(hoodieBack);

    const zipToothMat = new THREE.MeshStandardMaterial({
      color: 0x52525b,
      roughness: 0.35,
      metalness: 0.72,
    });

    ([-1, 1] as const).forEach((s) => {
      const panel = new THREE.Mesh(
        new THREE.BoxGeometry(0.188, 0.422, 0.312),
        shirtMat,
      );
      panel.position.set(s * 0.168, 0.182, 0.012);
      panel.castShadow = true;
      thorax.add(panel);

      // Shoulder cap blending open hoodie into full sleeves
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.094, 12, 10), shirtMat);
      cap.scale.set(1.0, 0.92, 1.05);
      cap.position.set(s * 0.268, 0.312, 0);
      thorax.add(cap);

      // Subtle metallic zipper edge track
      const zipTrack = new THREE.Mesh(
        new THREE.BoxGeometry(0.009, 0.415, 0.012),
        zipToothMat,
      );
      zipTrack.position.set(s * 0.074, 0.182, 0.166);
      thorax.add(zipTrack);

      // Lower front kangaroo pocket welt
      const welt = new THREE.Mesh(
        new THREE.BoxGeometry(0.11, 0.092, 0.012),
        shirtMat,
      );
      welt.position.set(s * 0.164, 0.044, 0.169);
      thorax.add(welt);

      // Hoodie drawstring cords tipped with gold aglets
      const drawcord = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0055, 0.0055, 0.145, 6),
        innerTeeMat,
      );
      drawcord.position.set(s * 0.056, 0.315, 0.164);
      drawcord.rotation.z = s * -0.05;
      thorax.add(drawcord);

      const drawAglet = new THREE.Mesh(
        new THREE.CylinderGeometry(0.007, 0.007, 0.02, 6),
        goldTrimMat,
      );
      drawAglet.position.set(s * 0.06, 0.236, 0.165);
      thorax.add(drawAglet);
    });

    // Wide vertical woven tibeb front zipper placket border on Abebe's left panel (+X viewer right)
    const frontTibebPlacket = new THREE.Mesh(
      new THREE.BoxGeometry(0.418, 0.056, 0.016),
      streetTibebLongMat,
    );
    frontTibebPlacket.name = 'outfit_acc_street_placket';
    frontTibebPlacket.rotation.z = Math.PI / 2;
    frontTibebPlacket.position.set(0.104, 0.182, 0.171);
    thorax.add(frontTibebPlacket);

    // Hood worn DOWN behind collar/shoulders so curly high-top fade remains completely clear
    const hoodGroup = new THREE.Group();
    hoodGroup.name = 'outfit_acc_street_hood';

    const hoodCowl = new THREE.Mesh(
      new THREE.TorusGeometry(0.15, 0.044, 10, 22),
      shirtMat,
    );
    hoodCowl.rotation.x = Math.PI / 2 + 0.34;
    hoodCowl.scale.set(1.12, 0.96, 0.88);
    hoodCowl.position.set(0, 0.382, -0.032);
    hoodCowl.castShadow = true;
    hoodGroup.add(hoodCowl);

    const hoodBackPouch = new THREE.Mesh(
      new THREE.SphereGeometry(0.178, 16, 12),
      shirtMat,
    );
    hoodBackPouch.scale.set(1.14, 0.68, 0.64);
    hoodBackPouch.position.set(0, 0.33, -0.172);
    hoodBackPouch.rotation.x = -0.36;
    hoodBackPouch.castShadow = true;
    hoodGroup.add(hoodBackPouch);

    const hoodTibebRim = new THREE.Mesh(
      new THREE.TorusGeometry(0.158, 0.017, 8, 22),
      streetTibebLongMat,
    );
    hoodTibebRim.rotation.x = Math.PI / 2 + 0.36;
    hoodTibebRim.scale.set(1.14, 1.0, 0.84);
    hoodTibebRim.position.set(0, 0.388, -0.044);
    hoodGroup.add(hoodTibebRim);

    thorax.add(hoodGroup);
  } else if (isAbebeRoyalPlum && plumTibebMat && plumTibebLongMat) {
    // Royal Plum Linen Henley Shirt: Mandarin collar with woven tibeb lining, buttoned placket & chest pocket band
    const collarGroup = new THREE.Group();
    collarGroup.name = 'outfit_acc_plum_collar';

    const collarOuter = new THREE.Mesh(
      new THREE.CylinderGeometry(0.118, 0.132, 0.08, 20, 1, true, 0.36, Math.PI * 2 - 0.72),
      shirtMat,
    );
    collarOuter.material = shirtMat.clone();
    collarOuter.material.side = THREE.DoubleSide;
    collarOuter.position.y = 0.41;
    collarOuter.castShadow = true;
    collarGroup.add(collarOuter);

    const collarTibebInner = new THREE.Mesh(
      new THREE.CylinderGeometry(0.114, 0.126, 0.074, 20, 1, true, 0.36, Math.PI * 2 - 0.72),
      plumTibebLongMat,
    );
    collarTibebInner.position.y = 0.41;
    collarGroup.add(collarTibebInner);

    ([-1, 1] as const).forEach((s) => {
      const collarEdge = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.078, 0.024), shirtMat);
      collarEdge.position.set(s * 0.045, 0.41, 0.112);
      collarEdge.rotation.y = s * -0.26;
      collarGroup.add(collarEdge);
    });
    thorax.add(collarGroup);

    const throatNotch = new THREE.Mesh(
      new THREE.BoxGeometry(0.05, 0.076, 0.014),
      deepSkinMat,
    );
    throatNotch.position.set(0, 0.398, 0.092);
    thorax.add(throatNotch);

    const shoulderYoke = new THREE.Mesh(
      new THREE.CylinderGeometry(0.254, 0.254, 0.082, 18),
      shirtMat,
    );
    shoulderYoke.scale.set(1.04, 1, 0.64);
    shoulderYoke.position.set(0, 0.358, 0);
    thorax.add(shoulderYoke);

    ([-1, 1] as const).forEach((s) => {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.092, 12, 10), shirtMat);
      cap.scale.set(1.0, 0.92, 1.05);
      cap.position.set(s * 0.265, 0.312, 0);
      thorax.add(cap);
    });

    // Center buttoned Henley half-placket with woven tibeb trim & 4 sculpted horn buttons
    const placketGroup = new THREE.Group();
    placketGroup.name = 'outfit_acc_plum_placket';
    const placketStrip = new THREE.Mesh(
      new THREE.BoxGeometry(0.235, 0.036, 0.014),
      plumTibebLongMat,
    );
    placketStrip.rotation.z = Math.PI / 2;
    placketStrip.position.set(0, 0.262, 0.156);
    placketGroup.add(placketStrip);

    const buttonMat = new THREE.MeshStandardMaterial({
      color: 0x2b1a12,
      roughness: 0.36,
      metalness: 0.18,
    });
    for (const by of [0.356, 0.304, 0.252, 0.2] as const) {
      const btn = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0085, 0.0085, 0.01, 10),
        buttonMat,
      );
      btn.rotation.x = Math.PI / 2;
      btn.position.set(0, by, 0.165);
      placketGroup.add(btn);
    }
    thorax.add(placketGroup);

    // Horizontal tibeb chest-pocket band on Abebe's left chest (+X viewer right, clear of placket)
    const chestBandGroup = new THREE.Group();
    chestBandGroup.name = 'outfit_acc_plum_chest_band';
    const pocketBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.205, 0.056, 0.008),
      shirtMat,
    );
    pocketBody.position.set(0.128, 0.228, 0.154);
    chestBandGroup.add(pocketBody);

    const pocketTibebBand = new THREE.Mesh(
      new THREE.BoxGeometry(0.208, 0.044, 0.012),
      plumTibebMat,
    );
    pocketTibebBand.position.set(0.128, 0.254, 0.157);
    chestBandGroup.add(pocketTibebBand);
    thorax.add(chestBandGroup);

    // Straight tailored shirt hem ring overlapping trouser waistband slightly
    const shirtHem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.256, 0.262, 0.058, 20),
      shirtMat,
    );
    shirtHem.scale.set(1.04, 1, 0.67);
    shirtHem.position.y = -0.155;
    shirtHem.castShadow = true;
    thorax.add(shirtHem);

    // Subtle back yoke seam line
    const backYoke = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.012, 0.008),
      pantsMat,
    );
    backYoke.position.set(0, 0.312, -0.155);
    thorax.add(backYoke);

    // Mount damped rear stole pivot cleanly on the -X shoulder blade (100% clear of +X heist arm)
    netelaTailPivot = new THREE.Group();
    netelaTailPivot.position.set(-0.154, 0.352, -0.168);
    thorax.add(netelaTailPivot);
  } else if (isAbebe && abebeChestBibMat) {
    // Crisp white standing split mandarin collar (front V-gap showing throat skin!)
    const collarGeo = new THREE.CylinderGeometry(
      0.118,
      0.134,
      0.095,
      20,
      1,
      true,
      0.32,
      Math.PI * 2 - 0.64,
    );
    const collarMat = shirtMat.clone();
    collarMat.side = THREE.DoubleSide;
    const collar = new THREE.Mesh(collarGeo, collarMat);
    collar.position.y = 0.415;
    collar.castShadow = true;
    thorax.add(collar);

    // Thickened rolled white collar lip bars framing the front split opening
    ([-1, 1] as const).forEach((s) => {
      const collarEdge = new THREE.Mesh(new THREE.BoxGeometry(0.017, 0.094, 0.026), shirtMat);
      collarEdge.position.set(s * 0.044, 0.415, 0.114);
      collarEdge.rotation.y = s * -0.26;
      thorax.add(collarEdge);
    });

    // Subtle dark throat V-notch backing inside the open mandarin collar
    const throatNotch = new THREE.Mesh(
      new THREE.BoxGeometry(0.052, 0.078, 0.014),
      deepSkinMat,
    );
    throatNotch.position.set(0, 0.402, 0.094);
    thorax.add(throatNotch);

    // Soft tailored white shoulder drape seam rounding the upper torso silhouette
    const shoulderYoke = new THREE.Mesh(
      new THREE.CylinderGeometry(0.256, 0.256, 0.085, 18),
      shirtMat,
    );
    shoulderYoke.scale.set(1.04, 1, 0.64);
    shoulderYoke.position.set(0, 0.36, 0);
    thorax.add(shoulderYoke);

    // Soft rounded shoulder caps so the short sleeves blend naturally off the chest
    ([-1, 1] as const).forEach((s) => {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.092, 12, 10), shirtMat);
      cap.scale.set(1.0, 0.92, 1.05);
      cap.position.set(s * 0.265, 0.312, 0);
      thorax.add(cap);
    });

    // Ornate Gold/Bronze/Silver-Beaded U-Bib & Deep V-Pointed Chest Embroidery Overlay
    const bibGeo = new THREE.PlaneGeometry(0.49, 0.47, 10, 6);
    const bibPos = bibGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < bibPos.count; i++) {
      const vx = bibPos.getX(i);
      const vy = bibPos.getY(i);
      // Gently bow forward across the chest center and hug the shoulders at top
      const normX = vx / 0.245;
      const bow = (1 - normX * normX) * 0.014 + Math.max(0, (vy - 0.12) * 0.04);
      bibPos.setZ(i, bow);
    }
    bibGeo.computeVertexNormals();
    const chestBib = new THREE.Mesh(bibGeo, abebeChestBibMat);
    chestBib.position.set(0, 0.155, 0.159);
    thorax.add(chestBib);

    // Raised crisp white concealed center placket strip framed by thin metallic gold piping
    const centerPlacket = new THREE.Mesh(
      new THREE.BoxGeometry(0.028, 0.275, 0.012),
      shirtMat,
    );
    centerPlacket.position.set(0, 0.252, 0.172);
    thorax.add(centerPlacket);

    [-0.016, 0.016].forEach((gx) => {
      const pipe = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.278, 0.014), goldTrimMat);
      pipe.position.set(gx, 0.252, 0.172);
      thorax.add(pipe);
    });

    // Clean vertical back center stitch pleat (contemporary white Habesha tunic back)
    const backPleat = new THREE.Mesh(
      new THREE.BoxGeometry(0.014, 0.36, 0.008),
      new THREE.MeshStandardMaterial({ color: 0xe6e4dd, roughness: 0.9 }),
    );
    backPleat.position.set(0, 0.17, -0.156);
    thorax.add(backPleat);
  } else {
    // Woven Ethiopian tibeb diagonal sash
    const sash = new THREE.Mesh(new THREE.BoxGeometry(0.51, 0.12, 0.31), tibebSashMat);
    sash.position.y = 0.11;
    sash.rotation.z = 0.42;
    thorax.add(sash);
  }

  // Cervical Head group (mounted to thorax, counter-rotates vertically to keep gaze horizon-locked)
  const head = new THREE.Group();
  head.position.y = 0.41;
  thorax.add(head);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.098, 0.12, 12), skinMat);
  neck.position.y = 0.02;
  head.add(neck);

  let abebeFaceRig: AbebeFaceRig | null = null;
  if (isAbebe) {
    // --- Sculpted Portrait Likeness for Abebe ---
    // 1. Sculpted oblong head + strong tapered jawline + warm smiling cheekbones
    const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.208, 22, 18), skinMat);
    cranium.scale.set(0.95, 1.12, 1.02);
    cranium.position.y = 0.245;
    cranium.castShadow = true;
    head.add(cranium);

    const jaw = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.138, 0.155, 18), skinMat);
    jaw.scale.set(0.96, 1.0, 0.96);
    jaw.position.set(0, 0.145, 0.024);
    jaw.castShadow = true;
    head.add(jaw);

    const chin = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 12), skinMat);
    chin.scale.set(1.04, 0.8, 0.92);
    chin.position.set(0, 0.072, 0.056);
    head.add(chin);

    [-0.098, 0.098].forEach((cx) => {
      const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 10), skinMat);
      cheek.scale.set(1.12, 0.82, 0.86);
      cheek.position.set(cx, 0.194, 0.142);
      head.add(cheek);
    });

    // 2. Sculpted Ears (naturally tucked close to head silhouette)
    ([-1, 1] as const).forEach((side) => {
      const earRim = new THREE.Mesh(
        new THREE.TorusGeometry(0.04, 0.014, 8, 14),
        skinMat,
      );
      earRim.scale.set(0.58, 1.15, 0.72);
      earRim.position.set(side * 0.192, 0.222, -0.015);
      earRim.rotation.y = side * 0.18;
      head.add(earRim);

      const earBowl = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 8), deepSkinMat);
      earBowl.scale.set(0.5, 1.0, 0.78);
      earBowl.position.set(side * 0.186, 0.222, -0.015);
      head.add(earBowl);
    });

    // 3. Seamless Textured Curly High-Top Fade Hair (tightly buzzed temples + rich curly crown)
    const fadeCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.208, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.5),
      hairMat,
    );
    fadeCap.scale.set(0.97, 1.08, 1.04);
    fadeCap.position.set(0, 0.27, -0.008);
    head.add(fadeCap);

    // Tapered temple/back fade strip connecting crown to sideburns
    [-0.175, 0.175].forEach((sx) => {
      const sideFade = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.14, 0.18), hairMat);
      sideFade.position.set(sx, 0.28, -0.025);
      head.add(sideFade);
    });

    // Seamless curly crown mass on micro-bounce pivot
    const hairBouncePivot = new THREE.Group();
    hairBouncePivot.position.set(0, 0.36, 0);
    head.add(hairBouncePivot);

    const highTopBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.165, 0.188, 0.135, 18),
      hairMat,
    );
    highTopBase.scale.set(0.96, 1.0, 1.04);
    highTopBase.position.set(0, 0.065, 0.002);
    highTopBase.castShadow = true;
    hairBouncePivot.add(highTopBase);

    const curlOffsets: [number, number, number, number][] = [
      [0, 0.49, 0.02, 0.056],
      [-0.075, 0.485, 0.045, 0.052],
      [0.075, 0.485, 0.045, 0.052],
      [-0.115, 0.468, 0.01, 0.048],
      [0.115, 0.468, 0.01, 0.048],
      [-0.075, 0.48, -0.065, 0.052],
      [0.075, 0.48, -0.065, 0.052],
      [0, 0.486, 0.1, 0.05],
      [-0.068, 0.475, 0.105, 0.048],
      [0.068, 0.475, 0.105, 0.048],
      [-0.118, 0.445, 0.075, 0.044],
      [0.118, 0.445, 0.075, 0.044],
      [0, 0.482, -0.1, 0.052],
      [0, 0.445, 0.142, 0.044],
    ];
    for (const [hx, hy, hz, hr] of curlOffsets) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(hr, 10, 8), hairMat);
      puff.scale.set(1.08, 0.85, 1.08);
      puff.position.set(hx, hy - 0.36, hz);
      hairBouncePivot.add(puff);
    }

    // 4. Articulated Expressive Almond Eyes, Upper/Lower Eyelids, Shutters & Natural Eyebrows
    const eyeWhiteMat = new THREE.MeshBasicMaterial({ color: 0xfaf6f0 });
    const irisMat = new THREE.MeshBasicMaterial({ color: 0x160c08 });
    const catchlightMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const lidMat = new THREE.MeshStandardMaterial({ color: 0x2f170b, roughness: 0.7 });
    const mouthCavityMat = new THREE.MeshBasicMaterial({ color: 0x3b120d });

    const makeEye = (ex: number) => {
      const eyeGroup = new THREE.Group();
      eyeGroup.position.set(ex, 0.248, 0.184);
      head.add(eyeGroup);

      const eyeSocket = new THREE.Mesh(new THREE.SphereGeometry(0.037, 10, 8), deepSkinMat);
      eyeSocket.scale.set(1.25, 0.74, 0.5);
      eyeSocket.position.set(0, 0, -0.01);
      eyeGroup.add(eyeSocket);

      const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.031, 12, 10), eyeWhiteMat);
      sclera.scale.set(1.24, 0.62, 0.52);
      eyeGroup.add(sclera);

      const pupilGroup = new THREE.Group();
      pupilGroup.position.set(0, 0, 0.013);
      eyeGroup.add(pupilGroup);

      const iris = new THREE.Mesh(new THREE.SphereGeometry(0.021, 10, 10), irisMat);
      iris.scale.set(1.0, 0.9, 0.52);
      pupilGroup.add(iris);

      const glint = new THREE.Mesh(new THREE.SphereGeometry(0.0068, 6, 6), catchlightMat);
      glint.position.set(0.007, 0.005, 0.01);
      pupilGroup.add(glint);

      // Skin-toned eyelid shutter cap that descends smoothly on blinks, winks & squints
      const shutter = new THREE.Mesh(new THREE.SphereGeometry(0.034, 12, 10), skinMat);
      shutter.scale.set(1.24, 0.01, 0.42);
      shutter.position.set(0, 0.016, 0.011);
      shutter.visible = false;
      eyeGroup.add(shutter);

      const upperLid = new THREE.Mesh(
        new THREE.TorusGeometry(0.033, 0.0075, 6, 12, Math.PI),
        lidMat,
      );
      upperLid.scale.set(1.22, 0.65, 0.72);
      upperLid.position.set(0, 0.005, 0.012);
      eyeGroup.add(upperLid);

      const lowerLid = new THREE.Mesh(
        new THREE.TorusGeometry(0.031, 0.005, 6, 12, Math.PI),
        skinMat,
      );
      lowerLid.scale.set(1.2, 0.45, 0.68);
      lowerLid.rotation.z = Math.PI;
      lowerLid.position.set(0, -0.014, 0.009);
      eyeGroup.add(lowerLid);

      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.084, 0.015, 0.022), hairMat);
      brow.position.set(ex, 0.294, 0.194);
      brow.rotation.z = ex < 0 ? 0.09 : -0.09;
      head.add(brow);

      return { eyeGroup, pupilGroup, upperLid, shutter, lowerLid, brow };
    };
    const leftEye = makeEye(-0.072);
    const rightEye = makeEye(0.072);

    // 5. Sculpted Broad-Bridged Nose & Distinct Nostril Wings
    const noseBridge = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.074, 0.044), skinMat);
    noseBridge.position.set(0, 0.232, 0.204);
    noseBridge.rotation.x = -0.18;
    head.add(noseBridge);

    const noseTip = new THREE.Mesh(new THREE.SphereGeometry(0.031, 12, 10), skinMat);
    noseTip.scale.set(1.18, 0.86, 1.05);
    noseTip.position.set(0, 0.192, 0.222);
    head.add(noseTip);

    [-0.029, 0.029].forEach((nx) => {
      const nostril = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), skinMat);
      nostril.position.set(nx, 0.186, 0.208);
      head.add(nostril);
    });

    // 6. Articulated Expressive Mouth Group (Lips, Teeth Arc & Inner Cavity)
    const upperLipMat = new THREE.MeshStandardMaterial({ color: 0x4b2717, roughness: 0.55 });
    const lowerLipMat = new THREE.MeshStandardMaterial({ color: 0x7a442d, roughness: 0.45 });
    const teethMat = new THREE.MeshStandardMaterial({ color: 0xfefcf8, roughness: 0.2 });

    const mouthGroup = new THREE.Group();
    mouthGroup.position.set(0, 0.134, 0.192);
    head.add(mouthGroup);

    const mouthCavity = new THREE.Mesh(
      new THREE.SphereGeometry(0.042, 12, 10),
      mouthCavityMat,
    );
    mouthCavity.scale.set(1.1, 0.01, 0.45);
    mouthCavity.position.set(0, 0, -0.004);
    mouthCavity.visible = false;
    mouthGroup.add(mouthCavity);

    const upperLip = new THREE.Mesh(
      new THREE.TorusGeometry(0.068, 0.009, 8, 16, Math.PI * 0.78),
      upperLipMat,
    );
    upperLip.position.set(0, 0.011, 0.003);
    upperLip.rotation.z = Math.PI * 0.11;
    mouthGroup.add(upperLip);

    const teeth = new THREE.Mesh(
      new THREE.CylinderGeometry(0.056, 0.056, 0.018, 16, 1, false, -Math.PI * 0.34, Math.PI * 0.68),
      teethMat,
    );
    teeth.scale.set(1.0, 1, 0.68);
    teeth.position.set(0, 0.003, -0.002);
    mouthGroup.add(teeth);

    const lowerLip = new THREE.Mesh(
      new THREE.TorusGeometry(0.065, 0.0135, 8, 16, Math.PI * 0.84),
      lowerLipMat,
    );
    lowerLip.position.set(0, -0.011, 0.001);
    lowerLip.rotation.z = Math.PI * 1.08;
    mouthGroup.add(lowerLip);

    // 7. Trimmed Mustache, Jawline Beard & Chin Goatee (matching reference look)
    const mustacheGroup = new THREE.Group();
    mustacheGroup.position.set(0, 0.158, 0.2);
    head.add(mustacheGroup);

    ([-1, 1] as const).forEach((s) => {
      const stache = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.0075, 0.044, 4, 8),
        hairMat,
      );
      stache.rotation.z = s * 1.3;
      stache.rotation.y = s * -0.25;
      stache.position.set(s * 0.027, 0.002, -0.004);
      mustacheGroup.add(stache);
    });

    const jawBeard = new THREE.Mesh(
      new THREE.TorusGeometry(0.148, 0.015, 8, 18, Math.PI * 1.08),
      hairMat,
    );
    jawBeard.position.set(0, 0.118, 0.05);
    jawBeard.rotation.x = 1.18;
    jawBeard.rotation.z = Math.PI * 0.96;
    head.add(jawBeard);

    const chinBeard = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 10), hairMat);
    chinBeard.scale.set(1.05, 0.6, 0.82);
    chinBeard.position.set(0, 0.066, 0.076);
    head.add(chinBeard);

    abebeFaceRig = {
      leftEyeGroup: leftEye.eyeGroup,
      rightEyeGroup: rightEye.eyeGroup,
      leftPupilGroup: leftEye.pupilGroup,
      rightPupilGroup: rightEye.pupilGroup,
      leftUpperLid: leftEye.upperLid,
      rightUpperLid: rightEye.upperLid,
      leftShutter: leftEye.shutter,
      rightShutter: rightEye.shutter,
      leftLowerLid: leftEye.lowerLid,
      rightLowerLid: rightEye.lowerLid,
      leftBrow: leftEye.brow,
      rightBrow: rightEye.brow,
      mouthGroup,
      upperLip,
      lowerLip,
      teeth,
      mouthCavity,
      mustacheGroup,
      state: {
        lastTime: 0,
        blinkTimer: 2.8,
        blinkAmount: 0,
        lLidClose: 0,
        rLidClose: 0,
        lLowerRise: 0,
        rLowerRise: 0,
        eyeScaleY: 1,
        pupilScale: 1,
        pupilX: 0,
        pupilY: 0,
        lBrowY: 0,
        rBrowY: 0,
        lBrowRot: 0.09,
        rBrowRot: -0.09,
        mouthOpen: 0.15,
        mouthWidth: 1,
        mouthSmile: 0.8,
        mouthAngle: 0,
        teethVis: 0.8,
        mustacheLift: 0,
      },
    };
  } else {
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.22, 18, 16), skinMat);
    skull.position.y = 0.22;
    skull.castShadow = true;
    head.add(skull);

    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.23, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
      hairMat,
    );
    hair.position.y = 0.24;
    head.add(hair);

    // Stylized headband / cap
    const capBand = new THREE.Mesh(new THREE.TorusGeometry(0.215, 0.038, 10, 22), hatMat);
    capBand.rotation.x = Math.PI / 2;
    capBand.position.y = 0.31;
    head.add(capBand);

    // Expressive eyes
    const eyeWhiteMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const pupilMat = new THREE.MeshBasicMaterial({ color: 0x111827 });
    [-0.075, 0.075].forEach((ex) => {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 10), eyeWhiteMat);
      eye.position.set(ex, 0.24, 0.19);
      head.add(eye);
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 8), pupilMat);
      pupil.position.set(ex, 0.24, 0.218);
      head.add(pupil);
    });
  }

  // Rosy cheek blush meshes (revealed & pulsed when clicked in lobby)
  const blushMat = new THREE.MeshStandardMaterial({
    color: 0xff5a82,
    emissive: 0xe11d48,
    emissiveIntensity: 0.6,
    roughness: 0.48,
    transparent: true,
    opacity: 0,
  });
  const makeBlushCheek = (side: -1 | 1) => {
    const blush = new THREE.Mesh(new THREE.SphereGeometry(0.044, 12, 10), blushMat);
    blush.scale.set(1.35, 0.72, 0.42);
    if (isAbebe) {
      blush.position.set(side * 0.105, 0.194, 0.188);
    } else {
      blush.position.set(side * 0.102, 0.185, 0.192);
    }
    blush.visible = false;
    head.add(blush);
    return blush;
  };
  const leftBlush = makeBlushCheek(-1);
  const rightBlush = makeBlushCheek(1);

  const runnerHairPivot: THREE.Group | null = isAbebe
    ? (head.children.find((c) => c instanceof THREE.Group) as THREE.Group | undefined) ?? null
    : null;

  // Articulated Arms: Clavicle (scapular lift) -> Shoulder -> Elbow (60-105 deg) -> Wrist + curled hand
  const makeArm = (side: -1 | 1) => {
    const clavicle = new THREE.Group();
    clavicle.position.set(side * 0.16, 0.29, 0);
    thorax.add(clavicle);

    const arm = new THREE.Group();
    arm.position.set(side * 0.15, 0, 0);
    clavicle.add(arm);

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.23, 0);
    arm.add(elbow);

    const wrist = new THREE.Group();
    wrist.position.set(0, -0.23, 0);
    elbow.add(wrist);

    if (isAbebeStreetwear && streetTibebMat) {
      // Matching full-length charcoal fleece hoodie sleeves on both arms + woven tibeb wrist cuffs
      const upperSleeve = new THREE.Mesh(
        new THREE.CylinderGeometry(0.088, 0.075, 0.228, 14),
        shirtMat,
      );
      upperSleeve.position.y = -0.115;
      upperSleeve.castShadow = true;
      arm.add(upperSleeve);

      const elbowJoint = new THREE.Mesh(new THREE.SphereGeometry(0.072, 10, 10), shirtMat);
      elbow.add(elbowJoint);

      const forearmSleeve = new THREE.Mesh(
        new THREE.CylinderGeometry(0.07, 0.058, 0.175, 14),
        shirtMat,
      );
      forearmSleeve.position.y = -0.09;
      forearmSleeve.castShadow = true;
      elbow.add(forearmSleeve);

      const wristCuff = new THREE.Mesh(
        new THREE.CylinderGeometry(0.059, 0.057, 0.05, 16),
        streetTibebMat,
      );
      wristCuff.name = 'outfit_acc_street_cuffs';
      wristCuff.position.y = -0.188;
      wristCuff.castShadow = true;
      elbow.add(wristCuff);

      const bareWristBridge = new THREE.Mesh(
        new THREE.CylinderGeometry(0.046, 0.044, 0.036, 10),
        skinMat,
      );
      bareWristBridge.position.y = -0.216;
      elbow.add(bareWristBridge);

      if (side === 1) {
        const watchGroup = new THREE.Group();
        watchGroup.position.set(0, -0.215, 0);
        elbow.add(watchGroup);

        const strap = new THREE.Mesh(
          new THREE.TorusGeometry(0.048, 0.0085, 8, 20),
          goldTrimMat,
        );
        strap.rotation.x = Math.PI / 2;
        watchGroup.add(strap);

        const caseGroup = new THREE.Group();
        caseGroup.position.set(0.048, 0, 0.01);
        caseGroup.rotation.z = -Math.PI / 2;
        caseGroup.rotation.x = -0.18;
        watchGroup.add(caseGroup);

        const bezel = new THREE.Mesh(
          new THREE.CylinderGeometry(0.028, 0.029, 0.013, 20),
          goldTrimMat,
        );
        caseGroup.add(bezel);

        const dialMat = new THREE.MeshStandardMaterial({
          map: textures.abebeWatchDialMap,
          roughness: 0.22,
          metalness: 0.08,
        });
        const dial = new THREE.Mesh(new THREE.CircleGeometry(0.022, 20), dialMat);
        dial.rotation.x = -Math.PI / 2;
        dial.position.y = 0.007;
        caseGroup.add(dial);
      }
    } else if (isAbebeRoyalPlum && plumTibebMat) {
      // Short plum linen sleeve ending above the elbow + turned-up woven tibeb cuff lining
      const upperSleeve = new THREE.Mesh(
        new THREE.CylinderGeometry(0.09, 0.084, 0.132, 14),
        shirtMat,
      );
      upperSleeve.position.y = -0.064;
      upperSleeve.castShadow = true;
      arm.add(upperSleeve);

      const sleeveTurnedCuff = new THREE.Mesh(
        new THREE.CylinderGeometry(0.087, 0.089, 0.056, 16, 1, true),
        plumTibebMat,
      );
      sleeveTurnedCuff.name = 'outfit_acc_plum_cuffs';
      sleeveTurnedCuff.position.y = -0.15;
      sleeveTurnedCuff.castShadow = true;
      arm.add(sleeveTurnedCuff);

      const sleeveRim = new THREE.Mesh(
        new THREE.TorusGeometry(0.079, 0.008, 6, 16),
        shirtMat,
      );
      sleeveRim.rotation.x = Math.PI / 2;
      sleeveRim.position.y = -0.178;
      arm.add(sleeveRim);

      const lowerUpperArm = new THREE.Mesh(
        new THREE.CylinderGeometry(0.063, 0.06, 0.098, 12),
        skinMat,
      );
      lowerUpperArm.position.y = -0.19;
      arm.add(lowerUpperArm);

      const elbowJoint = new THREE.Mesh(new THREE.SphereGeometry(0.062, 10, 10), skinMat);
      elbow.add(elbowJoint);

      const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.049, 0.24, 12), skinMat);
      forearm.position.y = -0.115;
      forearm.castShadow = true;
      elbow.add(forearm);

      if (side === 1) {
        const watchGroup = new THREE.Group();
        watchGroup.position.set(0, -0.205, 0);
        elbow.add(watchGroup);

        const strap = new THREE.Mesh(
          new THREE.TorusGeometry(0.052, 0.0095, 8, 20),
          goldTrimMat,
        );
        strap.rotation.x = Math.PI / 2;
        watchGroup.add(strap);

        const caseGroup = new THREE.Group();
        caseGroup.position.set(0.052, 0, 0.01);
        caseGroup.rotation.z = -Math.PI / 2;
        caseGroup.rotation.x = -0.18;
        watchGroup.add(caseGroup);

        const bezel = new THREE.Mesh(
          new THREE.CylinderGeometry(0.031, 0.032, 0.014, 20),
          goldTrimMat,
        );
        caseGroup.add(bezel);

        const dialMat = new THREE.MeshStandardMaterial({
          map: textures.abebeWatchDialMap,
          roughness: 0.22,
          metalness: 0.08,
        });
        const dial = new THREE.Mesh(new THREE.CircleGeometry(0.025, 20), dialMat);
        dial.rotation.x = -Math.PI / 2;
        dial.position.y = 0.0076;
        caseGroup.add(dial);
      }
    } else if (isAbebe) {
      // Short crisp white sleeve ending above the elbow + ornate gold/bronze/silver embroidered cuff band
      const upperSleeve = new THREE.Mesh(
        new THREE.CylinderGeometry(0.09, 0.084, 0.135, 14),
        shirtMat,
      );
      upperSleeve.position.y = -0.065;
      upperSleeve.castShadow = true;
      arm.add(upperSleeve);

      const cuffBand = new THREE.Mesh(
        new THREE.CylinderGeometry(0.085, 0.088, 0.082, 16, 1, true),
        tibebSashMat,
      );
      cuffBand.position.y = -0.158;
      cuffBand.castShadow = true;
      arm.add(cuffBand);

      // Subtle inner dark hem ring inside sleeve opening so it never looks paper-thin
      const sleeveRim = new THREE.Mesh(
        new THREE.TorusGeometry(0.078, 0.008, 6, 16),
        shirtMat,
      );
      sleeveRim.rotation.x = Math.PI / 2;
      sleeveRim.position.y = -0.196;
      arm.add(sleeveRim);

      // Articulated bare warm-brown lower upper-arm, elbow, and muscular forearm
      const lowerUpperArm = new THREE.Mesh(
        new THREE.CylinderGeometry(0.063, 0.06, 0.085, 12),
        skinMat,
      );
      lowerUpperArm.position.y = -0.195;
      arm.add(lowerUpperArm);

      const elbowJoint = new THREE.Mesh(new THREE.SphereGeometry(0.062, 10, 10), skinMat);
      elbow.add(elbowJoint);

      const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.049, 0.24, 12), skinMat);
      forearm.position.y = -0.115;
      forearm.castShadow = true;
      elbow.add(forearm);

      // Warm gold wristwatch with crisp white dial on Abebe's left wrist (side === 1)
      if (side === 1) {
        const watchGroup = new THREE.Group();
        watchGroup.position.set(0, -0.205, 0);
        elbow.add(watchGroup);

        const strap = new THREE.Mesh(
          new THREE.TorusGeometry(0.052, 0.0095, 8, 20),
          goldTrimMat,
        );
        strap.rotation.x = Math.PI / 2;
        watchGroup.add(strap);

        const caseGroup = new THREE.Group();
        caseGroup.position.set(0.052, 0, 0.01);
        caseGroup.rotation.z = -Math.PI / 2;
        caseGroup.rotation.x = -0.18;
        watchGroup.add(caseGroup);

        const bezel = new THREE.Mesh(
          new THREE.CylinderGeometry(0.031, 0.032, 0.014, 20),
          goldTrimMat,
        );
        caseGroup.add(bezel);

        const crown = new THREE.Mesh(
          new THREE.CylinderGeometry(0.0045, 0.0045, 0.012, 8),
          goldTrimMat,
        );
        crown.rotation.x = Math.PI / 2;
        crown.position.set(0, 0.001, 0.034);
        caseGroup.add(crown);

        const dialMat = new THREE.MeshStandardMaterial({
          map: textures.abebeWatchDialMap,
          roughness: 0.22,
          metalness: 0.08,
        });
        const dial = new THREE.Mesh(new THREE.CircleGeometry(0.025, 20), dialMat);
        dial.rotation.x = -Math.PI / 2;
        dial.position.y = 0.0076;
        caseGroup.add(dial);
      }
    } else {
      const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.068, 0.23, 12), shirtMat);
      sleeve.position.y = -0.11;
      sleeve.castShadow = true;
      arm.add(sleeve);

      const elbowJoint = new THREE.Mesh(new THREE.SphereGeometry(0.062, 10, 10), skinMat);
      elbow.add(elbowJoint);

      const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.24, 12), skinMat);
      forearm.position.y = -0.115;
      forearm.castShadow = true;
      elbow.add(forearm);
    }

    // Articulated inward-facing athletic runner hand (4 MCP/PIP/DIP fingers + 2-joint thumb)
    const hand = createArticulatedHand(wrist, side, skinMat, deepSkinMat, false);

    return { clavicle, arm, elbow, wrist, hand };
  };
  const leftArmRig = makeArm(-1);
  const rightArmRig = makeArm(1);

  // Compact cohesive cupped coffee-bean cluster parented strictly to the right hand palm
  // Slightly exaggerated for clear readability during the lobby transfer arc (zero floor scatter)
  const palmBeanCluster = new THREE.Group();
  palmBeanCluster.name = 'palm_bean_cluster';
  palmBeanCluster.position.set(-0.042, -0.056, 0.006);
  const palmBeanMat = new THREE.MeshStandardMaterial({
    color: 0x3b1f10,
    roughness: 0.34,
    metalness: 0.08,
  });
  const palmBeanGeo = new THREE.SphereGeometry(0.022, 8, 6);
  const beanOffsets: readonly [number, number, number, number, number][] = [
    [0.0, 0.0, 0.0, 0.2, 0.4],
    [-0.018, 0.016, 0.012, 0.7, 0.1],
    [-0.015, -0.016, 0.015, 0.4, 1.1],
    [-0.012, 0.005, -0.022, 1.2, 0.5],
    [0.012, 0.018, -0.008, 0.3, 0.9],
    [0.012, -0.016, -0.01, 0.9, 0.2],
    [-0.026, -0.002, 0.002, 0.5, 1.4],
    [0.004, 0.024, 0.018, 1.0, 0.3],
    [0.002, -0.024, 0.02, 0.2, 0.8],
    [-0.018, 0.02, -0.016, 0.6, 1.2],
    [-0.016, -0.018, -0.018, 1.1, 0.4],
  ];
  for (let bi = 0; bi < beanOffsets.length; bi++) {
    const [bx, by, bz, rx, ry] = beanOffsets[bi];
    const bm = new THREE.Mesh(palmBeanGeo, palmBeanMat);
    bm.position.set(bx, by, bz);
    bm.rotation.set(rx, ry, bi * 0.35);
    bm.scale.set(1.28, 0.76, 0.88);
    bm.castShadow = true;
    palmBeanCluster.add(bm);
  }
  palmBeanCluster.visible = false;
  rightArmRig.wrist.add(palmBeanCluster);

  // Articulated Legs + Signature Multi-Zone Flexing Footwear (Ethiopian Court Sneakers for Abebe)
  const makeRunnerLeg = (side: -1 | 1) =>
    createArticulatedLeg({
      side,
      hips,
      thighLength: 0.4,
      shinLength: 0.37,
      shoeStyle: 'sneaker',
      thighMat: pantsMat,
      calfMat: isAbebe ? pantsMat : skinMat,
      skinMat,
      shoeMat,
      soleMat,
      trimMat: shirtMat,
      accentMat: goldTrimMat,
      outsoleMat,
      ethiopianCourtSneaker: abebeSneakerMaterials,
    });
  const leftLegRig = makeRunnerLeg(-1);
  const rightLegRig = makeRunnerLeg(1);

  if (isAbebeStreetwear && streetTibebMat && streetTibebLongMat) {
    // Full-length outer-seam vertical tibeb stripes + dual thigh cargo pockets with tibeb flaps
    for (const [side, legRig] of [
      [-1, leftLegRig] as const,
      [1, rightLegRig] as const,
    ]) {
      const thighStripe = new THREE.Mesh(
        new THREE.BoxGeometry(0.365, 0.04, 0.022),
        streetTibebLongMat,
      );
      thighStripe.rotation.z = Math.PI / 2;
      thighStripe.position.set(side * 0.08, -0.2, 0);
      legRig.leg.add(thighStripe);

      const shinStripe = new THREE.Mesh(
        new THREE.BoxGeometry(0.305, 0.036, 0.02),
        streetTibebLongMat,
      );
      shinStripe.rotation.z = Math.PI / 2;
      shinStripe.position.set(side * 0.058, -0.175, 0);
      legRig.knee.add(shinStripe);

      const cargoPocketGroup = new THREE.Group();
      cargoPocketGroup.name = 'outfit_acc_street_cargo_pockets';
      cargoPocketGroup.position.set(side * 0.088, -0.105, 0.012);

      const cargoPouch = new THREE.Mesh(
        new THREE.BoxGeometry(0.032, 0.13, 0.112),
        pantsMat,
      );
      cargoPouch.castShadow = true;
      cargoPocketGroup.add(cargoPouch);

      const cargoFlap = new THREE.Mesh(
        new THREE.BoxGeometry(0.036, 0.032, 0.116),
        pantsMat,
      );
      cargoFlap.position.set(0, 0.054, 0);
      cargoPocketGroup.add(cargoFlap);

      const cargoTibebTrim = new THREE.Mesh(
        new THREE.BoxGeometry(0.038, 0.016, 0.118),
        streetTibebMat,
      );
      cargoTibebTrim.position.set(0, 0.043, 0);
      cargoPocketGroup.add(cargoTibebTrim);

      legRig.leg.add(cargoPocketGroup);
    }
  } else if (isAbebeRoyalPlum && plumTibebLongMat && plumTibebMat) {
    // Continuous vertical woven tibeb side stripe down outer trouser seams + tailored cuffed ankles
    for (const [side, legRig] of [
      [-1, leftLegRig] as const,
      [1, rightLegRig] as const,
    ]) {
      const thighStripe = new THREE.Mesh(
        new THREE.BoxGeometry(0.37, 0.044, 0.022),
        plumTibebLongMat,
      );
      thighStripe.rotation.z = Math.PI / 2;
      thighStripe.position.set(side * 0.08, -0.2, 0);
      legRig.leg.add(thighStripe);

      const shinStripe = new THREE.Mesh(
        new THREE.BoxGeometry(0.31, 0.04, 0.02),
        plumTibebLongMat,
      );
      shinStripe.rotation.z = Math.PI / 2;
      shinStripe.position.set(side * 0.058, -0.17, 0);
      legRig.knee.add(shinStripe);

      if (legRig.cuffLagPivot) {
        const ankleCuffGroup = new THREE.Group();
        ankleCuffGroup.name = 'outfit_acc_plum_ankle_cuffs';
        const cuffFold = new THREE.Mesh(
          new THREE.CylinderGeometry(0.061, 0.063, 0.042, 14),
          pantsMat,
        );
        cuffFold.position.y = 0.016;
        cuffFold.castShadow = true;
        ankleCuffGroup.add(cuffFold);

        const cuffStripeTab = new THREE.Mesh(
          new THREE.BoxGeometry(0.042, 0.041, 0.02),
          plumTibebMat,
        );
        cuffStripeTab.rotation.z = Math.PI / 2;
        cuffStripeTab.position.set(side * 0.057, 0.016, 0);
        ankleCuffGroup.add(cuffStripeTab);

        legRig.cuffLagPivot.add(ankleCuffGroup);
      }
    }
  }

  // Lightweight outfit accessories attached cleanly to skeleton pivots (zero sole/IK drift)
  if (outfit.accessories.length > 0) {
    const accMetalMat = new THREE.MeshStandardMaterial({
      color: outfit.accessoryColor,
      roughness: 0.24,
      metalness: 0.82,
    });
    const accClothMat = new THREE.MeshStandardMaterial({
      color: outfit.accentColor,
      map: textures.tibebMap,
      roughness: 0.72,
      metalness: 0.08,
    });
    const visorLensMat = new THREE.MeshStandardMaterial({
      color:
        outfit.id === 'outfit_3' && char.id === 'dawit'
          ? 0x0ea5e9
          : outfit.id === 'outfit_3'
            ? 0xf59e0b
            : 0x3b1f10,
      roughness: 0.16,
      metalness: 0.45,
      transparent: true,
      opacity: 0.78,
    });

    for (const acc of outfit.accessories) {
      if (acc === 'shawl_collar') {
        const shawlGroup = new THREE.Group();
        shawlGroup.name = 'outfit_acc_shawl_collar';
        const wrap = new THREE.Mesh(
          new THREE.TorusGeometry(0.185, 0.036, 8, 22),
          accClothMat,
        );
        wrap.rotation.x = Math.PI / 2 - 0.16;
        wrap.scale.set(1.22, 0.9, 0.85);
        wrap.position.set(0, 0.382, 0.0);
        wrap.castShadow = true;
        shawlGroup.add(wrap);

        ([-1, 1] as const).forEach((s) => {
          const tail = new THREE.Mesh(
            new THREE.BoxGeometry(0.072, 0.2, 0.02),
            accClothMat,
          );
          tail.position.set(s * 0.138, 0.278, 0.168);
          tail.rotation.z = s * -0.06;
          tail.castShadow = true;
          shawlGroup.add(tail);
        });
        thorax.add(shawlGroup);
      } else if (acc === 'tinted_shades' || acc === 'gold_aviators' || acc === 'sport_visor') {
        const eyewear = new THREE.Group();
        eyewear.name = `outfit_acc_${acc}`;
        const eyeY = isAbebe ? 0.252 : 0.244;
        const eyeZ = isAbebe ? 0.228 : 0.238;
        eyewear.position.set(0, eyeY, eyeZ);

        if (acc === 'sport_visor') {
          const shield = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.05, 0.018), visorLensMat);
          eyewear.add(shield);
          const topBar = new THREE.Mesh(new THREE.BoxGeometry(0.248, 0.012, 0.022), accMetalMat);
          topBar.position.y = 0.026;
          eyewear.add(topBar);
        } else {
          const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.01, 0.012), accMetalMat);
          bridge.position.y = 0.008;
          eyewear.add(bridge);
          ([-1, 1] as const).forEach((s) => {
            const lens = new THREE.Mesh(new THREE.BoxGeometry(0.086, 0.046, 0.012), visorLensMat);
            lens.position.set(s * 0.068, 0, 0);
            eyewear.add(lens);
            const rim = new THREE.Mesh(new THREE.BoxGeometry(0.094, 0.054, 0.009), accMetalMat);
            rim.position.set(s * 0.068, 0, -0.003);
            eyewear.add(rim);
          });
        }
        ([-1, 1] as const).forEach((s) => {
          const temple = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.012, 0.16), accMetalMat);
          temple.position.set(s * 0.122, 0.012, -0.085);
          eyewear.add(temple);
        });
        head.add(eyewear);
      } else if (acc === 'braided_crown' || acc === 'gala_tiara') {
        const crownGroup = new THREE.Group();
        crownGroup.name = `outfit_acc_${acc}`;
        const band = new THREE.Mesh(
          new THREE.TorusGeometry(0.214, 0.024, 8, 22),
          accMetalMat,
        );
        band.rotation.x = Math.PI / 2;
        band.position.y = 0.342;
        crownGroup.add(band);

        if (acc === 'gala_tiara') {
          const crest = new THREE.Mesh(new THREE.OctahedronGeometry(0.036, 0), accMetalMat);
          crest.scale.set(1.1, 1.35, 0.55);
          crest.position.set(0, 0.388, 0.195);
          crownGroup.add(crest);
        }
        head.add(crownGroup);
      } else if (acc === 'backwards_cap') {
        const capGroup = new THREE.Group();
        capGroup.name = 'outfit_acc_backwards_cap';
        const dome = new THREE.Mesh(
          new THREE.SphereGeometry(0.236, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.48),
          hatMat,
        );
        dome.position.y = 0.255;
        dome.castShadow = true;
        capGroup.add(dome);

        const brim = new THREE.Mesh(
          new THREE.CylinderGeometry(0.165, 0.178, 0.018, 14, 1, false, -0.9, 1.8),
          accMetalMat,
        );
        brim.position.set(0, 0.285, -0.155);
        brim.rotation.y = Math.PI;
        brim.rotation.x = 0.18;
        capGroup.add(brim);
        head.add(capGroup);
      } else if (acc === 'wristguards') {
        for (const elbowPivot of [leftArmRig.elbow, rightArmRig.elbow]) {
          const guard = new THREE.Mesh(
            new THREE.CylinderGeometry(0.057, 0.054, 0.065, 12),
            accClothMat,
          );
          guard.name = 'outfit_acc_wristguard';
          guard.position.y = -0.185;
          elbowPivot.add(guard);

          const trim = new THREE.Mesh(
            new THREE.TorusGeometry(0.056, 0.008, 6, 16),
            accMetalMat,
          );
          trim.rotation.x = Math.PI / 2;
          trim.position.y = -0.16;
          elbowPivot.add(trim);
        }
      } else if (acc === 'anklet_bangles') {
        for (const kneePivot of [leftLegRig.knee, rightLegRig.knee]) {
          for (const dy of [-0.308, -0.33]) {
            const bangle = new THREE.Mesh(
              new THREE.TorusGeometry(0.072, 0.009, 8, 18),
              accMetalMat,
            );
            bangle.name = 'outfit_acc_anklet_bangle';
            bangle.rotation.x = Math.PI / 2;
            bangle.position.y = dy;
            kneePivot.add(bangle);
          }
        }
      } else if (acc === 'royal_plum_stole' && plumStoleMat && netelaTailPivot) {
        // Woven plum-and-gold tibeb stole draped cleanly over Abebe's -X shoulder (zero right-arm IK or chest-pocket overlap)
        const stoleGroup = new THREE.Group();
        stoleGroup.name = 'outfit_acc_plum_stole';

        // Contoured shoulder saddle arching over top of left shoulder (-X)
        const shoulderCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(-0.154, 0.195, 0.162),
          new THREE.Vector3(-0.154, 0.295, 0.158),
          new THREE.Vector3(-0.154, 0.392, 0.085),
          new THREE.Vector3(-0.154, 0.402, -0.02),
          new THREE.Vector3(-0.154, 0.352, -0.166),
        ]);
        const saddlePoints = shoulderCurve.getSpacedPoints(18);
        const stripHalfW = 0.048;
        const positions: number[] = [];
        const uvs: number[] = [];
        const indices: number[] = [];

        for (let si = 0; si < saddlePoints.length; si++) {
          const p = saddlePoints[si];
          const t = si / (saddlePoints.length - 1);
          positions.push(p.x - stripHalfW, p.y, p.z);
          positions.push(p.x + stripHalfW, p.y, p.z);
          uvs.push(0, t * 2.1);
          uvs.push(1, t * 2.1);
          if (si < saddlePoints.length - 1) {
            const base = si * 2;
            indices.push(base, base + 2, base + 1);
            indices.push(base + 1, base + 2, base + 3);
          }
        }
        const saddleGeo = new THREE.BufferGeometry();
        saddleGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        saddleGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
        saddleGeo.setIndex(indices);
        saddleGeo.computeVertexNormals();

        const saddleMesh = new THREE.Mesh(saddleGeo, plumStoleMat);
        saddleMesh.castShadow = true;
        stoleGroup.add(saddleMesh);

        // Front woven fringe tassels hanging cleanly off front stole end above waist
        const fringeMat = new THREE.MeshStandardMaterial({
          color: 0xd2a657,
          roughness: 0.78,
          metalness: 0.08,
        });
        const fringePlumMat = new THREE.MeshStandardMaterial({
          color: 0x9c3370,
          roughness: 0.82,
          metalness: 0.04,
        });
        for (let fi = -3; fi <= 3; fi++) {
          const fMesh = new THREE.Mesh(
            new THREE.BoxGeometry(0.0085, 0.032, 0.008),
            fi % 2 === 0 ? fringeMat : fringePlumMat,
          );
          fMesh.position.set(-0.154 + fi * 0.013, 0.178, 0.163);
          stoleGroup.add(fMesh);
        }
        thorax.add(stoleGroup);

        // Damped trailing back panel on netelaTailPivot (swings naturally with run/jump/slide without torso clip)
        const backTailPanel = new THREE.Mesh(
          new THREE.BoxGeometry(0.096, 0.228, 0.012),
          plumStoleMat,
        );
        backTailPanel.position.set(0, -0.112, -0.006);
        backTailPanel.castShadow = true;
        netelaTailPivot.add(backTailPanel);

        for (let fi = -3; fi <= 3; fi++) {
          const backFringe = new THREE.Mesh(
            new THREE.BoxGeometry(0.0085, 0.036, 0.008),
            fi % 2 === 0 ? fringeMat : fringePlumMat,
          );
          backFringe.position.set(fi * 0.013, -0.242, -0.006);
          netelaTailPivot.add(backFringe);
        }
      }
    }
  }

  // Compute exact crown/hat top bound once in head-local coordinates for wardrobe head label projection
  head.updateMatrixWorld(true);
  const invHeadMat = new THREE.Matrix4().copy(head.matrixWorld).invert();
  const headBox = new THREE.Box3();
  const partBox = new THREE.Box3();
  const toHeadMat = new THREE.Matrix4();
  head.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || obj === leftBlush || obj === rightBlush) return;
    obj.geometry.computeBoundingBox();
    if (!obj.geometry.boundingBox) return;
    toHeadMat.multiplyMatrices(invHeadMat, obj.matrixWorld);
    partBox.copy(obj.geometry.boundingBox).applyMatrix4(toHeadMat);
    headBox.union(partBox);
  });
  const headTopLocalY =
    !headBox.isEmpty() && Number.isFinite(headBox.max.y) ? headBox.max.y : 0.52;

  // Sefed (ሰፌድ) Orbiting Shield Aura (only visible when teff_shield active)
  const shieldAura = createSefedPlayerOrbitGroup(textures);
  shieldAura.position.y = 1.05;
  shieldAura.visible = false;
  root.add(shieldAura);

  // Jebena Nitro flame cones
  const nitroFlames = new THREE.Group();
  const flameMat = new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.88 });
  [-0.14, 0.14].forEach((fx) => {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.48, 10), flameMat);
    cone.rotation.x = Math.PI / 2;
    cone.position.set(fx, 0.15, -0.35);
    nitroFlames.add(cone);
  });
  nitroFlames.visible = false;
  hips.add(nitroFlames);

  // Collect runner body meshes & materials for Jebena Nitro 75% opacity + glowing coffee-brown outline
  const bodyMeshes: THREE.Mesh[] = [];
  const seenMats = new Set<THREE.Material>();
  const nitroBodyMaterials: { mat: THREE.Material; origTransparent: boolean; origOpacity: number }[] = [];
  const nitroOutlineMeshes: THREE.Mesh[] = [];
  const nitroOutlineMat = new THREE.MeshBasicMaterial({
    color: 0x5c2e12,
    side: THREE.BackSide,
    transparent: true,
    opacity: 0.94,
    depthWrite: false,
  });
  const nitroGlowMat = new THREE.MeshBasicMaterial({
    color: 0xb86528,
    side: THREE.BackSide,
    transparent: true,
    opacity: 0.48,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  hips.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (obj === leftBlush || obj === rightBlush || obj === pocketSlitMesh) return;
    // Skip nitroFlames and palmBeanCluster subtrees
    let p: THREE.Object3D | null = obj;
    while (p && p !== hips) {
      if (p === nitroFlames || p === palmBeanCluster) return;
      p = p.parent;
    }
    bodyMeshes.push(obj);
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of mats) {
      if (!seenMats.has(mat) && mat !== blushMat) {
        seenMats.add(mat);
        nitroBodyMaterials.push({
          mat,
          origTransparent: mat.transparent,
          origOpacity: mat.opacity,
        });
      }
    }
  });

  const bboxSize = new THREE.Vector3();
  const bboxCenter = new THREE.Vector3();
  for (const mesh of bodyMeshes) {
    const geo = mesh.geometry;
    if (!geo.boundingBox) geo.computeBoundingBox();
    const bb = geo.boundingBox;
    if (!bb) continue;
    bb.getSize(bboxSize);
    // Only outline solid silhouette parts; skip thin flat trim strips, plackets, cuffs, laces, and tiny digits
    const minDim = Math.min(bboxSize.x, bboxSize.y, bboxSize.z);
    if (minDim < 0.095 && !mesh.userData.nitroSilhouette) continue;
    bb.getCenter(bboxCenter);

    const addHull = (thickness: number, mat: THREE.MeshBasicMaterial, order: number) => {
      const sx = 1 + thickness / Math.max(0.06, bboxSize.x * 0.5);
      const sy = 1 + thickness / Math.max(0.06, bboxSize.y * 0.5);
      const sz = 1 + thickness / Math.max(0.06, bboxSize.z * 0.5);
      const hull = new THREE.Mesh(geo, mat);
      hull.scale.set(sx, sy, sz);
      hull.position.set(
        bboxCenter.x * (1 - sx),
        bboxCenter.y * (1 - sy),
        bboxCenter.z * (1 - sz),
      );
      hull.castShadow = false;
      hull.receiveShadow = false;
      hull.renderOrder = order;
      hull.visible = false;
      mesh.add(hull);
      nitroOutlineMeshes.push(hull);
    };

    // Crisp roasted coffee-brown edge + soft glowing coffee-brown outer aura
    addHull(0.016, nitroOutlineMat, 5);
    addHull(0.036, nitroGlowMat, 6);
  }

  return {
    root,
    hips,
    pocketBulge,
    pocketAnchor,
    pocketSlitMesh,
    palmBeanCluster,
    torso,
    thorax,
    head,
    hairBouncePivot: runnerHairPivot,
    tunicSkirtPivot,
    netelaTailPivot,
    faceRig: abebeFaceRig,
    leftClavicle: leftArmRig.clavicle,
    rightClavicle: rightArmRig.clavicle,
    leftArm: leftArmRig.arm,
    rightArm: rightArmRig.arm,
    leftElbow: leftArmRig.elbow,
    rightElbow: rightArmRig.elbow,
    leftWrist: leftArmRig.wrist,
    rightWrist: rightArmRig.wrist,
    leftHand: leftArmRig.hand,
    rightHand: rightArmRig.hand,
    leftLeg: leftLegRig.leg,
    rightLeg: rightLegRig.leg,
    leftKnee: leftLegRig.knee,
    rightKnee: rightLegRig.knee,
    leftAnkle: leftLegRig.ankle,
    rightAnkle: rightLegRig.ankle,
    leftLegRig,
    rightLegRig,
    leftBlush,
    rightBlush,
    blushMat,
    shieldAura,
    nitroFlames,
    contactShadow,
    leftFootShadow,
    rightFootShadow,
    nitroBodyMaterials,
    nitroOutlineMeshes,
    nitroOutlineMat,
    nitroGlowMat,
    nitroActive: false,
    outfitId: outfit.id,
    headTopLocalY,
  };
}

type HermiteKey = readonly [t: number, v: number, mIn: number, mOut: number];

function sampleCyclicHermite(uRaw: number, keys: readonly HermiteKey[]): number {
  const u = ((uRaw % 1) + 1) % 1;
  const n = keys.length;
  let i0 = n - 1;
  for (let i = 0; i < n; i++) {
    if (keys[i][0] <= u) {
      i0 = i;
    } else {
      break;
    }
  }
  const k0 = keys[i0];
  const i1 = (i0 + 1) % n;
  const k1 = keys[i1];
  const t0 = k0[0];
  const t1 = i1 === 0 ? k1[0] + 1 : k1[0];
  const uAdj = i1 === 0 && u < t0 ? u + 1 : u;
  const dt = Math.max(1e-5, t1 - t0);
  const s = (uAdj - t0) / dt;
  const s2 = s * s;
  const s3 = s2 * s;
  const h00 = 2 * s3 - 3 * s2 + 1;
  const h10 = s3 - 2 * s2 + s;
  const h01 = -2 * s3 + 3 * s2;
  const h11 = s3 - s2;
  return h00 * k0[1] + h10 * (k0[3] * dt) + h01 * k1[1] + h11 * (k1[2] * dt);
}

// Pelvis vertical wave calibrated strictly to sole-to-ground kinematics:
// stance sole kisses y=0 from forefoot touch (u=0.00) through midstance load (u=0.10), then launches into flight
const SPRINT_PELVIS_Y: readonly HermiteKey[] = [
  [0.0, 0.892, -0.7, -0.7], // Right forefoot strike (outsole at y=0)
  [0.1, 0.855, 0.0, 0.0], // Impact trough (flat midsole load at y=0)
  [0.23, 0.942, 1.15, 1.35], // Explosive toe-off launch
  [0.35, 1.032, 0.0, 0.0], // Flight Phase 1 airborne apex
  [0.44, 0.952, -1.0, -0.95], // Pre-strike airborne descent
  [0.5, 0.892, -0.7, -0.7], // Left forefoot strike (outsole at y=0)
  [0.6, 0.855, 0.0, 0.0], // Impact trough
  [0.73, 0.942, 1.15, 1.35], // Explosive toe-off launch
  [0.85, 1.032, 0.0, 0.0], // Flight Phase 2 airborne apex
  [0.94, 0.952, -1.0, -0.95], // Pre-strike airborne descent
];

// Pelvic yaw around Y (+ = left hip rotates forward toward +Z, - = right hip rotates forward)
const SPRINT_PELVIS_YAW: readonly HermiteKey[] = [
  [0.0, -0.09, -0.45, -0.35],
  [0.18, -0.135, 0.0, 0.0], // Right hip back at drive / left forward
  [0.38, 0.04, 1.1, 1.1],
  [0.5, 0.09, 0.45, 0.35],
  [0.68, 0.135, 0.0, 0.0], // Left hip back / right forward
  [0.88, -0.04, -1.1, -1.1],
];

// Hip sagittal pitch (- = forward hip flexion up to 77 deg, + = rear extension to -24 deg)
const SPRINT_HIP_X: readonly HermiteKey[] = [
  [0.0, -0.56, 1.25, 2.4], // Forefoot strike ahead of COM
  [0.1, -0.14, 3.8, 3.8], // Midstance weight transfer
  [0.23, 0.42, 1.4, 0.0], // Peak rear drive extension (-24 deg)
  [0.35, 0.05, -2.8, -4.2], // Post-push-off airborne recovery snap
  [0.5, -0.66, -4.4, -4.2], // Thigh whipping past vertical into high tuck
  [0.74, -1.34, -0.6, 0.0], // Peak forward hip flexion (77 deg)
  [0.88, -0.92, 2.4, 2.5], // Pre-strike extension phase
  [0.95, -0.68, 2.2, 1.6], // Descending into midfoot strike
];

// Knee flexion (+ = posterior fold: 35-50 deg load trough, 90-130 deg high heel tuck; zero strike hyperextension)
const SPRINT_KNEE_X: readonly HermiteKey[] = [
  [0.0, 0.62, 0.5, 1.6], // Soft strike absorption (35.5 deg)
  [0.1, 0.8, 0.0, 0.0], // Peak stance impact flexion (46 deg)
  [0.23, 0.28, -2.4, 0.4], // Explosive drive extension
  [0.35, 2.12, 8.5, 2.0], // Snappy heel tuck immediately after toe-off (121 deg)
  [0.52, 2.2, 0.0, -0.4], // Peak tuck under glutes (126 deg)
  [0.74, 1.76, -3.2, -4.5], // Forward knee drive unfolding
  [0.88, 0.78, -5.2, -3.2], // Pre-strike shin whip
  [0.95, 0.54, -0.6, 0.8], // Ready for midfoot landing
];

// Ankle pitch (+ = plantarflexion toe-down push, - = dorsiflexion keeping sole level under forward shin lean)
const SPRINT_ANKLE_X: readonly HermiteKey[] = [
  [0.0, 0.1, -1.6, -5.4], // Forefoot kiss ahead of COM
  [0.1, -0.6, 0.0, 0.0], // Deep elastic dorsiflexion keeping full sole flat at midstance
  [0.23, 0.56, 5.4, 0.0], // Explosive plantarflexion launch
  [0.36, 0.22, -1.2, -0.6], // Flight relaxation
  [0.65, 0.04, -0.3, 0.2], // Swing carry
  [0.88, 0.14, 0.4, 0.0], // Pre-strike forefoot cocking
];

// Forefoot toe-box flex strictly across metatarsophalangeal line (< 0 bends toes UP relative to heel/arch)
const SPRINT_FOREFOOT_FLEX: readonly HermiteKey[] = [
  [0.0, -0.1, 0.8, 0.8], // Light forefoot pre-kiss bend
  [0.1, 0.0, 0.0, 0.0], // Flat full stance load
  [0.23, -0.56, -3.2, 0.0], // Sharp metatarsal push-off crease at launch
  [0.38, -0.22, 1.4, 0.6], // Spring rebound in flight
  [0.74, -0.1, 0.2, 0.1], // High knee carry
  [0.92, -0.14, -0.4, 0.2], // Cocked for forefoot kiss
];

// Midsole shock-absorption squash (1 = max load compression on impact trough, 0 = unloaded rebound)
const SPRINT_MIDSOLE_SQUASH: readonly HermiteKey[] = [
  [0.0, 0.45, 3.5, 4.5],
  [0.1, 1.0, 0.0, 0.0], // Peak load absorption
  [0.22, 0.0, -2.5, 0.0], // Elastic launch rebound
  [0.5, 0.0, 0.0, 0.0],
  [0.92, 0.0, 0.0, 0.0],
];

// Arm sagittal swing (- = forward up to chest-chin height, + = rear drive past hip crease)
const SPRINT_ARM_X: readonly HermiteKey[] = [
  [0.0, -0.18, -3.8, -4.2], // Passing torso forward
  [0.24, -0.96, -0.5, 0.0], // Peak front pump (chest-to-chin height)
  [0.42, -0.35, 3.6, 4.2], // Reversing down through midline
  [0.56, 0.36, 4.0, 3.4], // Driving past hip crease
  [0.74, 0.88, 0.4, 0.0], // Peak rear drive extension
  [0.9, 0.28, -3.8, -4.0], // Snapping forward again
];

// Elbow flexion (-1.25 to -1.96 rad => tight 60-105 deg athletic bend, tighter at front peak)
const SPRINT_ELBOW_X: readonly HermiteKey[] = [
  [0.0, -1.62, -1.2, -1.4],
  [0.24, -1.95, 0.0, 0.0], // Tighter (~70 deg interior / 112 deg flex) at front chest peak
  [0.5, -1.55, 1.4, 1.2],
  [0.74, -1.32, 0.0, 0.0], // Opens slightly (~104 deg interior / 76 deg flex) at rear extension
];

// Finger curl modulation (0 = loose athletic open, 1 = slightly firmer grip near chest peak; sampled with lag)
const SPRINT_FINGER_CURL: readonly HermiteKey[] = [
  [0.0, 0.68, 0.8, 0.8],
  [0.24, 0.86, 0.0, 0.0], // Slightly tighter near front chest-to-chin peak
  [0.5, 0.64, -0.8, -0.8],
  [0.74, 0.48, 0.0, 0.0], // Opens slightly at peak rear extension to relieve tension
];

export interface RunnerAnimInput {
  mode: 'idle' | 'emote' | 'intro' | 'run' | 'jump' | 'slide' | 'collision' | 'drag';
  emoteId: IdleEmoteId | null;
  time: number;
  runCycle: number;
  laneVelocity: number;
  runnerY: number;
  collisionElapsed: number;
  introProgress: number;
  blushAmount?: number;
  hasShield: boolean;
  shieldRemaining?: number;
  hasNitro: boolean;
  // Six-state locomotion transition inputs (all optional for backward compatibility)
  jumpElapsed?: number;
  jumpAirDuration?: number;
  vy?: number;
  landRecovery?: number; // 1 -> 0 decay over 3-5 frames post-touchdown
  slideProgress?: number; // 0 -> 1 across SLIDE_DURATION
  fastDropping?: boolean;
  dodgeProgress?: number; // 0 -> 1 across DODGE_DURATION
  dodgeDir?: -1 | 0 | 1;
  dodgeSettle?: number; // 1 -> 0 overshoot snap-back decay
  stumbleProgress?: number; // 0 -> 1 across STUMBLE_DURATION (0 when inactive)
  stumbleSide?: -1 | 1;
  stumbleJitter?: number; // 0..1 during initial 2-3 frame runner hit-stop jitter
  crashScenario?: BajajCrashScenario | null;
  crashSide?: -1 | 1;
  dragBlend?: number; // 0 -> 1 smooth transition into being dragged by collar
  dragActive?: boolean; // true while actively scraping backward along the road
  dragPitchX?: number; // optional hip tilt override so collar locks to Auntie's fist
  fearAmount?: number; // 0..1 wide-eyed frightened reaction beat when caught by Auntie
  recoilSquash?: number; // 0..1 anticipation squash/lean-back on catch recoil
  shoulderRaise?: number; // 0..1 panic shrug raising clavicles & arms
  centrifugalBank?: number; // additive turn banking lean-in (rad)
  hairLagX?: number;
  hairLagZ?: number;
  clothLagX?: number;
  clothLagZ?: number;
  smirkAmount?: number; // 0..1 mischievous evil smirk override facing player
  jumpVariant?: JumpVariant;
  groundVariant?: GroundManeuverVariant;
  laneVariant?: LaneSwitchVariant;
  locomotionBlend?: number; // 0..1 cross-fade envelope for variant switches
}

function animateAbebeFace(rig: RunnerRig, input: RunnerAnimInput) {
  const face = rig.faceRig;
  if (!face) return;

  const {
    mode,
    emoteId,
    time,
    hasNitro,
    hasShield,
    dodgeDir = 0,
    dodgeProgress = 0,
    stumbleProgress = 0,
    fastDropping = false,
    blushAmount = 0,
    fearAmount = 0,
    smirkAmount = 0,
  } = input;

  const s = face.state;
  const rawDt = s.lastTime === 0 ? 0.016 : time - s.lastTime;
  s.lastTime = time;
  const dt = rawDt > 0 && rawDt < 0.25 ? rawDt : 0.016;

  // Periodic natural blinking (suppressed on shock capture, stumble wince, and effort clench)
  const blinkAllowed =
    mode !== 'collision' &&
    mode !== 'drag' &&
    stumbleProgress <= 0 &&
    mode !== 'slide' &&
    !fastDropping &&
    emoteId !== 'flirty_wink' &&
    emoteId !== 'flirty_heart' &&
    emoteId !== 'eskista_shimmy';

  if (blinkAllowed) {
    s.blinkTimer -= dt;
    if (s.blinkTimer <= -0.14) {
      // Pseudo-varied interval 2.6s..4.8s
      const base = mode === 'idle' || mode === 'emote' ? 2.6 : 3.4;
      s.blinkTimer = base + ((Math.sin(time * 12.3) + 1) * 0.5) * 1.8;
    }
    if (s.blinkTimer < 0) {
      const p = -s.blinkTimer / 0.14;
      s.blinkAmount = Math.sin(Math.min(1, Math.max(0, p)) * Math.PI);
    } else {
      s.blinkAmount = 0;
    }
  } else {
    s.blinkAmount = 0;
    s.blinkTimer = Math.max(0.8, s.blinkTimer);
  }

  // Target expression preset (higher priority states override lower ones)
  let tLLid = 0;
  let tRLid = 0;
  let tLLower = 0;
  let tRLower = 0;
  let tEyeScaleY = 1.0;
  let tPupilScale = 1.0;
  let tPupilX = 0;
  let tPupilY = 0;
  let tLBrowY = 0;
  let tRBrowY = 0;
  let tLBrowRot = 0.09; // +inner up (calm/worried), -inner down (determined/V)
  let tRBrowRot = -0.09;
  let tMouthOpen = 0.25;
  let tMouthWidth = 1.02;
  let tMouthSmile = 0.8;
  let tMouthAngle = 0;
  let tTeeth = 0.85;
  let tMustacheLift = 0;
  let dampSpeed = 12;

  if (mode === 'drag') {
    // Exhausted dizzy grimace while Auntie drags the runner along the road by their collar
    const wobble = Math.sin(time * 9.5) * 0.08;
    tLLid = 0.72 + wobble;
    tRLid = 0.24 - wobble * 0.5;
    tLLower = 0.45;
    tEyeScaleY = 1.05;
    tPupilScale = 0.74;
    tPupilX = Math.sin(time * 4.5) * 0.008;
    tPupilY = 0.005;
    tLBrowY = -0.004;
    tRBrowY = 0.022;
    tLBrowRot = 0.3;
    tRBrowRot = -0.3;
    tMouthOpen = 0.62;
    tMouthWidth = 0.94;
    tMouthSmile = -0.82;
    tTeeth = 0.52;
    tMustacheLift = 0.004;
    dampSpeed = 16;
  } else if (fearAmount > 0.15) {
    // Wide-eyed comic caught-red-handed panic face!
    tLLid = 0;
    tRLid = 0;
    tEyeScaleY = 1.38 + 0.08 * fearAmount;
    tPupilScale = 0.66;
    tPupilX = 0.012 * Math.sin(time * 22);
    tPupilY = 0.004;
    tLBrowY = 0.028;
    tRBrowY = 0.028;
    tLBrowRot = 0.36;
    tRBrowRot = -0.36;
    tMouthOpen = 0.96 * fearAmount;
    tMouthWidth = 0.84;
    tMouthSmile = -0.88;
    tTeeth = 0.55;
    tMustacheLift = 0.008;
    dampSpeed = 28;
  } else if (mode === 'collision') {
    const { collisionElapsed = 0, crashScenario = null } = input;
    if (crashScenario && collisionElapsed >= 0.58) {
      // Dizzy pained wince once settled on the ground after a Bajaj crash
      tLLid = 0.86;
      tRLid = 0.14;
      tLLower = 0.58;
      tEyeScaleY = 1.08;
      tPupilScale = 0.72;
      tPupilX = 0.008;
      tLBrowY = -0.008;
      tRBrowY = 0.022;
      tLBrowRot = -0.28;
      tRBrowRot = -0.3;
      tMouthOpen = 0.72;
      tMouthWidth = 1.06;
      tMouthSmile = -0.78;
      tTeeth = 0.65;
      tMustacheLift = 0.005;
      dampSpeed = 18;
    } else {
      // Wide-eyed anime panic on impact / while looking back at Auntie
      tEyeScaleY = crashScenario ? 1.38 : 1.32;
      tPupilScale = 0.72;
      tPupilX = 0.008;
      tPupilY = 0.003;
      tLBrowY = 0.026;
      tRBrowY = 0.026;
      tLBrowRot = 0.34;
      tRBrowRot = -0.34;
      tMouthOpen = 1.0;
      tMouthWidth = 0.82;
      tMouthSmile = -0.85;
      tTeeth = 0.35;
      tMustacheLift = 0.008;
      dampSpeed = 24;
    }
  } else if (stumbleProgress > 0) {
    // Asymmetric wincing impact grimace ("oof!")
    tLLid = 0.92;
    tRLid = 0;
    tLLower = 0.55;
    tEyeScaleY = 1.24;
    tPupilScale = 0.78;
    tLBrowY = -0.006;
    tRBrowY = 0.026;
    tLBrowRot = -0.34;
    tRBrowRot = -0.28;
    tMouthOpen = 0.84;
    tMouthWidth = 1.12;
    tMouthSmile = -0.65;
    tTeeth = 0.75;
    tMustacheLift = 0.006;
    dampSpeed = 26;
  } else if (hasNitro) {
    // Fierce blazing battle-grin during Jebena Nitro boost
    tLLid = 0.16;
    tRLid = 0.16;
    tEyeScaleY = 0.92;
    tPupilScale = 1.08;
    tLBrowY = -0.015;
    tRBrowY = -0.015;
    tLBrowRot = -0.26;
    tRBrowRot = 0.26;
    tMouthOpen = 0.62;
    tMouthWidth = 1.22;
    tMouthSmile = 1.0;
    tTeeth = 1.0;
    tMustacheLift = 0.005;
    dampSpeed = 16;
  } else if (mode === 'slide' || fastDropping) {
    // Clenched effort squint + gritted determined teeth during 360° roll / slam
    tLLid = 0.72;
    tRLid = 0.72;
    tLLower = 0.62;
    tRLower = 0.62;
    tEyeScaleY = 0.95;
    tLBrowY = -0.016;
    tRBrowY = -0.016;
    tLBrowRot = -0.25;
    tRBrowRot = 0.25;
    tMouthOpen = 0.28;
    tMouthWidth = 1.16;
    tMouthSmile = -0.2;
    tTeeth = 1.0;
    tMustacheLift = 0.002;
    dampSpeed = 22;
  } else if (mode === 'jump') {
    // Wide exhilarated eyes looking slightly upward + joyful shout grin
    tEyeScaleY = 1.26;
    tPupilY = 0.007;
    tPupilScale = 1.04;
    tLBrowY = 0.022;
    tRBrowY = 0.022;
    tLBrowRot = 0.16;
    tRBrowRot = -0.16;
    tMouthOpen = 0.78;
    tMouthWidth = 1.08;
    tMouthSmile = 0.92;
    tTeeth = 0.9;
    tMustacheLift = 0.007;
    dampSpeed = 18;
  } else if (dodgeDir !== 0 && dodgeProgress > 0 && dodgeProgress < 1) {
    // Sharp eyes darting toward target lane + cocked focus brows + bracing smirk
    tPupilX = dodgeDir * 0.012;
    tEyeScaleY = 0.96;
    tLBrowY = dodgeDir < 0 ? 0.014 : -0.008;
    tRBrowY = dodgeDir > 0 ? 0.014 : -0.008;
    tLBrowRot = -0.16;
    tRBrowRot = 0.16;
    tMouthOpen = 0.22;
    tMouthWidth = 0.96;
    tMouthSmile = 0.4;
    tTeeth = 0.45;
    dampSpeed = 20;
  } else if (smirkAmount > 0.05) {
    // Conspiratorial, mischievous evil smirk looking straight at the player
    const sm = Math.min(1, smirkAmount);
    // Asymmetric mocking eyebrows: right brow arched high (+0.024y, +0.32rot), left brow furrowed lower (-0.008y, -0.22rot)
    tLBrowY = -0.008 * sm;
    tRBrowY = 0.025 * sm;
    tLBrowRot = -0.22 * sm;
    tRBrowRot = 0.34 * sm;
    // Sly half-lidded squint
    tLLid = 0.28 * sm;
    tRLid = 0.44 * sm;
    tLLower = 0.32 * sm;
    tRLower = 0.46 * sm;
    tEyeScaleY = 0.94;
    // Direct gaze locking onto camera lens
    tPupilX = 0;
    tPupilY = 0.003 * sm;
    // Asymmetric evil smirk curling upward toward right cheek
    tMouthOpen = 0.22 * sm;
    tMouthWidth = 1.06 + 0.14 * sm;
    tMouthSmile = 0.98;
    tMouthAngle = -0.16 * sm; // curls right corner upward
    tTeeth = 0.95;
    tMustacheLift = 0.008 * sm;
    dampSpeed = 16;
  } else if (mode === 'emote' || blushAmount > 0.2) {
    // Lively playful lobby emote faces tailored to every Ethiopian idle emote
    if (emoteId === 'flirty_shy' || blushAmount > 0.2) {
      tLLid = 0.28;
      tRLid = 0.28;
      tLLower = 0.45;
      tRLower = 0.45;
      tPupilX = 0.008;
      tLBrowY = 0.014;
      tRBrowY = 0.014;
      tLBrowRot = 0.22;
      tRBrowRot = -0.22;
      tMouthOpen = 0.16;
      tMouthWidth = 0.92;
      tMouthSmile = 0.9;
      tTeeth = 0.4;
    } else if (emoteId === 'eskista_shimmy' || emoteId === 'shoulder_pop' || emoteId === 'flirty_heart') {
      tLLid = 0.52;
      tRLid = 0.52;
      tLLower = 0.68;
      tRLower = 0.68;
      tLBrowY = 0.016;
      tRBrowY = 0.016;
      tLBrowRot = 0.14;
      tRBrowRot = -0.14;
      tMouthOpen = 0.72;
      tMouthWidth = 1.18;
      tMouthSmile = 1.0;
      tTeeth = 1.0;
      tMustacheLift = 0.006;
    } else if (emoteId === 'balance_wobble') {
      tEyeScaleY = 1.24;
      tPupilScale = 0.82;
      tLBrowY = 0.022;
      tRBrowY = -0.004;
      tLBrowRot = 0.3;
      tRBrowRot = 0.18;
      tMouthOpen = 0.66;
      tMouthWidth = 0.88;
      tMouthSmile = -0.5;
      tTeeth = 0.55;
    } else if (emoteId === 'buna_sip') {
      tLLid = 0.35;
      tRLid = 0.35;
      tLLower = 0.5;
      tRLower = 0.5;
      tLBrowY = 0.008;
      tRBrowY = 0.008;
      tMouthOpen = 0.14;
      tMouthWidth = 0.78;
      tMouthSmile = 0.65;
      tTeeth = 0.0;
    } else {
      // cheeky_wave & flirty_wink: playful confident wink + big grin
      tLLid = 0.0;
      tRLid = 0.92;
      tRLower = 0.68;
      tLBrowY = 0.015;
      tRBrowY = -0.004;
      tLBrowRot = 0.14;
      tRBrowRot = 0.16;
      tMouthOpen = 0.45;
      tMouthWidth = 1.14;
      tMouthSmile = 1.0;
      tTeeth = 0.95;
      tMustacheLift = 0.004;
    }
    dampSpeed = 14;
  } else if (mode === 'run' || mode === 'intro') {
    // Determined confident sprinter expression (even brighter with Teff shield)
    tLLid = 0.08;
    tRLid = 0.08;
    tEyeScaleY = hasShield ? 1.1 : 0.96;
    tLBrowY = hasShield ? 0.006 : -0.004;
    tRBrowY = hasShield ? 0.006 : -0.004;
    tLBrowRot = hasShield ? -0.1 : -0.16;
    tRBrowRot = hasShield ? 0.1 : 0.16;
    tMouthOpen = hasShield ? 0.4 : 0.24;
    tMouthWidth = hasShield ? 1.12 : 1.04;
    tMouthSmile = hasShield ? 0.98 : 0.72;
    tTeeth = 0.85;
    tMustacheLift = 0.002;
    dampSpeed = 12;
  } else {
    // Relaxed warm confident idle smile
    tEyeScaleY = 1.05;
    tLBrowY = 0.006;
    tRBrowY = 0.006;
    tLBrowRot = 0.09;
    tRBrowRot = -0.09;
    tMouthOpen = 0.32;
    tMouthWidth = 1.08;
    tMouthSmile = 0.95;
    tTeeth = 0.95;
    tMustacheLift = 0.003;
    dampSpeed = 10;
  }

  const alpha = 1 - Math.exp(-dampSpeed * dt);
  s.lLidClose += (tLLid - s.lLidClose) * alpha;
  s.rLidClose += (tRLid - s.rLidClose) * alpha;
  s.lLowerRise += (tLLower - s.lLowerRise) * alpha;
  s.rLowerRise += (tRLower - s.rLowerRise) * alpha;
  s.eyeScaleY += (tEyeScaleY - s.eyeScaleY) * alpha;
  s.pupilScale += (tPupilScale - s.pupilScale) * alpha;
  s.pupilX += (tPupilX - s.pupilX) * alpha;
  s.pupilY += (tPupilY - s.pupilY) * alpha;
  s.lBrowY += (tLBrowY - s.lBrowY) * alpha;
  s.rBrowY += (tRBrowY - s.rBrowY) * alpha;
  s.lBrowRot += (tLBrowRot - s.lBrowRot) * alpha;
  s.rBrowRot += (tRBrowRot - s.rBrowRot) * alpha;
  s.mouthOpen += (tMouthOpen - s.mouthOpen) * alpha;
  s.mouthWidth += (tMouthWidth - s.mouthWidth) * alpha;
  s.mouthSmile += (tMouthSmile - s.mouthSmile) * alpha;
  s.mouthAngle += (tMouthAngle - s.mouthAngle) * alpha;
  s.teethVis += (tTeeth - s.teethVis) * alpha;
  s.mustacheLift += (tMustacheLift - s.mustacheLift) * alpha;

  const lClose = Math.min(1, Math.max(s.lLidClose, s.blinkAmount));
  const rClose = Math.min(1, Math.max(s.rLidClose, s.blinkAmount));

  // Apply eye groups, pupils & eyelid shutters
  face.leftEyeGroup.scale.set(1, s.eyeScaleY, 1);
  face.rightEyeGroup.scale.set(1, s.eyeScaleY, 1);
  face.leftPupilGroup.scale.setScalar(s.pupilScale);
  face.rightPupilGroup.scale.setScalar(s.pupilScale);
  face.leftPupilGroup.position.set(s.pupilX, s.pupilY, 0.013);
  face.rightPupilGroup.position.set(s.pupilX, s.pupilY, 0.013);

  face.leftShutter.visible = lClose > 0.06;
  face.leftShutter.scale.set(1.24, Math.max(0.02, lClose * 0.56), 0.42);
  face.leftShutter.position.y = 0.016 - lClose * 0.016;
  face.leftUpperLid.position.y = 0.005 - lClose * 0.018;
  face.leftLowerLid.position.y = -0.014 + s.lLowerRise * 0.014;

  face.rightShutter.visible = rClose > 0.06;
  face.rightShutter.scale.set(1.24, Math.max(0.02, rClose * 0.56), 0.42);
  face.rightShutter.position.y = 0.016 - rClose * 0.016;
  face.rightUpperLid.position.y = 0.005 - rClose * 0.018;
  face.rightLowerLid.position.y = -0.014 + s.rLowerRise * 0.014;

  // Apply eyebrows
  face.leftBrow.position.y = 0.294 + s.lBrowY;
  face.leftBrow.rotation.z = s.lBrowRot;
  face.rightBrow.position.y = 0.294 + s.rBrowY;
  face.rightBrow.rotation.z = s.rBrowRot;

  // Apply articulated mouth & mustache lift
  face.mouthGroup.scale.set(s.mouthWidth, 1, 1);
  face.mouthGroup.rotation.z = s.mouthAngle;
  const smileSign = s.mouthSmile >= 0 ? 1 : -1;
  face.upperLip.position.y = 0.01 + s.mouthOpen * 0.012;
  face.upperLip.scale.y = smileSign > 0 ? 0.8 + s.mouthSmile * 0.25 : 1.0 - s.mouthSmile * 0.15;
  face.lowerLip.position.y = -0.009 - s.mouthOpen * 0.022;
  face.lowerLip.scale.y = Math.max(0.35, 0.72 + Math.abs(s.mouthSmile) * 0.35);
  face.lowerLip.rotation.z = s.mouthSmile < -0.35 ? Math.PI * 0.08 : Math.PI * 1.08;

  face.teeth.visible = s.teethVis > 0.12;
  face.teeth.scale.set(0.96, Math.max(0.32, s.teethVis * (0.55 + s.mouthOpen * 0.35)), 0.66);
  face.teeth.position.y = 0.006 + s.mouthOpen * 0.004;

  face.mouthCavity.visible = s.mouthOpen > 0.34;
  face.mouthCavity.scale.set(
    s.mouthSmile < -0.5 ? 0.88 : 1.12,
    Math.max(0.08, (s.mouthOpen - 0.26) * 0.88),
    0.45,
  );
  face.mouthCavity.position.y = -0.004 - s.mouthOpen * 0.006;

  face.mustacheGroup.position.y = 0.158 + s.mustacheLift;
}

export function animateRunnerRig(rig: RunnerRig, input: RunnerAnimInput) {
  const {
    mode,
    emoteId,
    time,
    runCycle,
    laneVelocity,
    runnerY,
    collisionElapsed,
    introProgress,
    blushAmount = 0,
    hasShield,
    hasNitro,
    jumpElapsed = 0,
    jumpAirDuration = 0.74,
    vy = 0,
    landRecovery = 0,
    slideProgress = 0,
    fastDropping = false,
    dodgeProgress = 0,
    dodgeDir = 0,
    dodgeSettle = 0,
    stumbleProgress = 0,
    stumbleSide = 1,
    stumbleJitter = 0,
  } = input;

  if (blushAmount > 0.01) {
    rig.leftBlush.visible = true;
    rig.rightBlush.visible = true;
    rig.blushMat.opacity = Math.min(0.88, blushAmount * 0.85);
    const pulse = 0.94 + blushAmount * 0.24 + Math.sin(time * 7.5) * 0.08;
    rig.leftBlush.scale.set(1.35 * pulse, 0.72 * pulse, 0.42);
    rig.rightBlush.scale.set(1.35 * pulse, 0.72 * pulse, 0.42);
  } else {
    rig.leftBlush.visible = false;
    rig.rightBlush.visible = false;
    rig.blushMat.opacity = 0;
  }

  animateAbebeFace(rig, input);

  const sefedScale = computeSefedAuraScale(hasShield, input.shieldRemaining, time);
  rig.shieldAura.visible = hasShield && sefedScale > 0.004;
  if (rig.shieldAura.visible) {
    // Non-stop 360° horizontal orbit around the player's full body
    rig.shieldAura.rotation.y = time * 4.2;
    rig.shieldAura.scale.setScalar(sefedScale);
    const orbitDisc = rig.shieldAura.userData.sefedDisc as THREE.Object3D | undefined;
    if (orbitDisc) {
      // Gentle self-spin & bobbing so the red/green/yellow weave catches light throughout the orbit
      orbitDisc.rotation.y = time * 2.4;
      orbitDisc.position.y = Math.sin(time * 5.2) * 0.08;
    }
    const innerRing = rig.shieldAura.userData.innerRing as THREE.Object3D | undefined;
    if (innerRing) {
      innerRing.rotation.z = -time * 2.2;
    }
  }
  rig.nitroFlames.visible = hasNitro;
  if (hasNitro !== rig.nitroActive) {
    rig.nitroActive = hasNitro;
    for (const entry of rig.nitroBodyMaterials) {
      const nextTransparent = hasNitro ? true : entry.origTransparent;
      const changedTransparency = entry.mat.transparent !== nextTransparent;
      entry.mat.transparent = nextTransparent;
      entry.mat.opacity = hasNitro ? 0.75 : entry.origOpacity;
      if (changedTransparency) {
        entry.mat.needsUpdate = true;
      }
    }
    for (const hull of rig.nitroOutlineMeshes) {
      hull.visible = hasNitro;
    }
  }
  if (hasNitro) {
    rig.nitroFlames.scale.z = 0.85 + Math.sin(time * 32) * 0.35;
    const glowPulse = Math.sin(time * 10);
    rig.nitroOutlineMat.opacity = 0.86 + glowPulse * 0.1;
    rig.nitroGlowMat.opacity = 0.42 + glowPulse * 0.14;
  }

  // Contact shadow shrinks as runner jumps higher
  const shadowScale = Math.max(0.4, 1 - runnerY * 0.18);
  rig.contactShadow.scale.setScalar(shadowScale);
  (rig.contactShadow.material as THREE.MeshBasicMaterial).opacity = Math.max(0.14, 0.45 - runnerY * 0.14);

  // Reset all articulated transforms before applying active pose
  rig.hips.position.set(0, 0.938, 0);
  rig.hips.rotation.set(0, 0, 0);
  rig.torso.rotation.set(0, 0, 0);
  rig.thorax.rotation.set(0, 0, 0);
  rig.head.rotation.set(0, 0, 0);
  rig.leftClavicle.position.y = 0.29;
  rig.rightClavicle.position.y = 0.29;
  rig.leftClavicle.rotation.set(0, 0, 0);
  rig.rightClavicle.rotation.set(0, 0, 0);
  rig.leftArm.rotation.set(0, 0, 0);
  rig.rightArm.rotation.set(0, 0, 0);
  rig.leftElbow.rotation.set(0, 0, 0);
  rig.rightElbow.rotation.set(0, 0, 0);
  rig.leftWrist.rotation.set(0, 0, 0);
  rig.rightWrist.rotation.set(0, 0, 0);
  animateArticulatedHand(rig.leftHand, 0.45, 1);
  animateArticulatedHand(rig.rightHand, 0.45, 1);
  animateArticulatedLeg(rig.leftLegRig, -1, 0, 0.08, 0, 0, 0, 0, 0);
  animateArticulatedLeg(rig.rightLegRig, 1, 0, 0.08, 0, 0, 0, 0, 0);
  rig.leftFootShadow.visible = true;
  rig.rightFootShadow.visible = true;
  if (rig.hairBouncePivot) {
    rig.hairBouncePivot.rotation.set(0, 0, 0);
    rig.hairBouncePivot.scale.set(1, 1, 1);
  }
  if (rig.tunicSkirtPivot) {
    rig.tunicSkirtPivot.rotation.set(0, 0, 0);
  }
  if (rig.netelaTailPivot) {
    rig.netelaTailPivot.rotation.set(0, 0, 0);
  }
  rig.root.scale.set(1, 1, 1);

  if (mode === 'intro') {
    // Crisp celebration jump & double fist pump on spawn/start
    const arc = Math.sin(Math.min(1, introProgress) * Math.PI);
    rig.hips.position.y = 0.938 + arc * 0.55;
    rig.root.rotation.y = Math.PI + arc * Math.PI * 2;
    rig.leftArm.rotation.z = -2.35;
    rig.rightArm.rotation.z = 2.35;
    rig.leftElbow.rotation.x = -0.55;
    rig.rightElbow.rotation.x = -0.55;
    animateArticulatedHand(rig.leftHand, 0.85, 0.85);
    animateArticulatedHand(rig.rightHand, 0.85, 0.85);
    animateArticulatedLeg(rig.leftLegRig, -1, -0.35 * arc, 0.75 * arc, 0.25 * arc, -0.25 * arc, 0, 0.1 * arc, 0);
    animateArticulatedLeg(rig.rightLegRig, 1, 0.25 * arc, 0.45 * arc, 0.35 * arc, -0.35 * arc, 0, 0.1 * arc, 0);
    updateFootShadowDisc(rig.leftFootShadow, rig.leftLegRig, -1, rig.hips.position.y, runnerY, -0.35 * arc, 0.75 * arc, 0.25 * arc);
    updateFootShadowDisc(rig.rightFootShadow, rig.rightLegRig, 1, rig.hips.position.y, runnerY, 0.25 * arc, 0.45 * arc, 0.35 * arc);
    return;
  }

  // Note: Runner faces -Z (away from camera into the street)
  rig.root.rotation.y = Math.PI;

  const outfitLimits = getOutfitClothSafetyLimits(rig.outfitId);
  const applySecondaryOffsets = () => {
    const sq = input.recoilSquash ?? 0;
    const shrug = input.shoulderRaise ?? 0;
    const hLagX = input.hairLagX ?? 0;
    const hLagZ = input.hairLagZ ?? 0;
    const cLagX = input.clothLagX ?? 0;
    const cLagZ = input.clothLagZ ?? 0;

    if (sq > 0.005) {
      rig.root.scale.set(1 + sq * 0.075, 1 - sq * 0.11, 1 + sq * 0.065);
    }
    if (shrug > 0.005) {
      rig.leftClavicle.position.y += shrug * 0.036;
      rig.rightClavicle.position.y += shrug * 0.036;
      rig.leftClavicle.rotation.z += -shrug * 0.12;
      rig.rightClavicle.rotation.z += shrug * 0.12;
    }
    if (rig.hairBouncePivot) {
      rig.hairBouncePivot.rotation.x = THREE.MathUtils.clamp(
        rig.hairBouncePivot.rotation.x + hLagX,
        -outfitLimits.hairPitchMax * 0.65,
        outfitLimits.hairPitchMax,
      );
      rig.hairBouncePivot.rotation.z = THREE.MathUtils.clamp(
        rig.hairBouncePivot.rotation.z + hLagZ,
        -outfitLimits.hairRollMax,
        outfitLimits.hairRollMax,
      );
    }
    if (rig.netelaTailPivot) {
      rig.netelaTailPivot.rotation.x = THREE.MathUtils.clamp(
        rig.netelaTailPivot.rotation.x + cLagX,
        outfitLimits.clothPitchMin,
        outfitLimits.clothPitchMax,
      );
      rig.netelaTailPivot.rotation.z = THREE.MathUtils.clamp(
        rig.netelaTailPivot.rotation.z + cLagZ,
        -outfitLimits.clothRollMax,
        outfitLimits.clothRollMax,
      );
    }
    if (rig.tunicSkirtPivot) {
      rig.tunicSkirtPivot.rotation.x = THREE.MathUtils.clamp(
        rig.tunicSkirtPivot.rotation.x + cLagX * outfitLimits.skirtDampFactor * 0.6,
        -0.22,
        0.34,
      );
      rig.tunicSkirtPivot.rotation.z = THREE.MathUtils.clamp(
        rig.tunicSkirtPivot.rotation.z + cLagZ * outfitLimits.skirtDampFactor * 0.55,
        -outfitLimits.clothRollMax * 0.72,
        outfitLimits.clothRollMax * 0.72,
      );
    }
  };

  if (mode === 'idle') {
    // On Title Screen, face slightly toward the camera with relaxed grounded standing pose
    rig.root.rotation.y = 0.28;
    rig.hips.position.y = 0.938 + Math.sin(time * 2.4) * 0.012 - (input.recoilSquash ?? 0) * 0.08;
    rig.torso.rotation.x = Math.sin(time * 2.4) * 0.03;
    rig.leftArm.rotation.z = -0.14 - (input.shoulderRaise ?? 0) * 0.18;
    rig.rightArm.rotation.z = 0.14 + (input.shoulderRaise ?? 0) * 0.18;
    rig.leftElbow.rotation.x = -0.18 - (input.shoulderRaise ?? 0) * 0.65;
    rig.rightElbow.rotation.x = -0.18 - (input.shoulderRaise ?? 0) * 0.65;
    rig.head.rotation.y = Math.sin(time * 1.1) * 0.16;
    animateArticulatedHand(rig.leftHand, 0.35 + Math.sin(time * 2.4) * 0.05, 1.05 + (input.fearAmount ?? 0) * 0.32);
    animateArticulatedHand(rig.rightHand, 0.35 - Math.sin(time * 2.4) * 0.05, 1.05 + (input.fearAmount ?? 0) * 0.32);
    animateArticulatedLeg(rig.leftLegRig, -1, -0.04, 0.08, -0.04, 0, 0.15, 0, 0);
    animateArticulatedLeg(rig.rightLegRig, 1, -0.04, 0.08, -0.04, 0, 0.15, 0, 0);
    updateFootShadowDisc(rig.leftFootShadow, rig.leftLegRig, -1, rig.hips.position.y, runnerY, -0.04, 0.08, -0.04);
    updateFootShadowDisc(rig.rightFootShadow, rig.rightLegRig, 1, rig.hips.position.y, runnerY, -0.04, 0.08, -0.04);
    applySecondaryOffsets();
    return;
  }

  if (mode === 'emote') {
    rig.root.rotation.y = 0.25;
    rig.hips.position.y = 0.938;
    rig.leftElbow.rotation.x = -0.22;
    rig.rightElbow.rotation.x = -0.22;
    animateArticulatedHand(rig.leftHand, 0.42, 1.05);
    animateArticulatedHand(rig.rightHand, 0.42, 1.05);
    switch (emoteId) {
      case 'eskista_shimmy': {
        // Classic Ethiopian shoulder dance!
        const beat = Math.sin(time * 16);
        rig.thorax.rotation.z = beat * 0.14;
        rig.hips.position.y = 0.945 + Math.abs(beat) * 0.05;
        rig.leftArm.rotation.z = -0.65 - beat * 0.35;
        rig.rightArm.rotation.z = 0.65 - beat * 0.35;
        rig.leftElbow.rotation.x = -0.95;
        rig.rightElbow.rotation.x = -0.95;
        rig.head.rotation.z = -beat * 0.12;
        break;
      }
      case 'buna_sip': {
        rig.rightArm.rotation.x = -0.95 + Math.sin(time * 5) * 0.18;
        rig.rightArm.rotation.z = 0.25;
        rig.rightElbow.rotation.x = -1.25 + Math.sin(time * 5) * 0.15;
        rig.head.rotation.x = -0.18 + Math.sin(time * 5) * 0.1;
        rig.leftArm.rotation.z = -0.22;
        break;
      }
      case 'cheeky_wave': {
        rig.rightArm.rotation.z = 2.45 + Math.sin(time * 10) * 0.25;
        rig.rightElbow.rotation.x = -0.35;
        rig.head.rotation.z = 0.18;
        rig.hips.position.y = 0.945 + Math.abs(Math.sin(time * 5)) * 0.06;
        break;
      }
      case 'balance_wobble': {
        const wobble = Math.sin(time * 7.5);
        rig.hips.rotation.z = wobble * 0.22;
        rig.leftArm.rotation.z = -1.2 + wobble * 0.4;
        rig.rightArm.rotation.z = 1.2 + wobble * 0.4;
        rig.leftLeg.rotation.x = wobble * 0.3;
        rig.leftKnee.rotation.x = 0.35;
        break;
      }
      case 'flirty_wink': {
        // Coy head tilt, left hand on hip, right hand blowing a playful kiss
        const kissWave = Math.sin(time * 5.2);
        rig.hips.position.y = 0.945 + Math.abs(Math.sin(time * 3.2)) * 0.035;
        rig.torso.rotation.z = 0.09;
        rig.head.rotation.z = 0.24;
        rig.head.rotation.y = Math.sin(time * 2.5) * 0.14;
        rig.leftArm.rotation.z = -0.52;
        rig.leftArm.rotation.x = 0.12;
        rig.leftElbow.rotation.z = 0.72;
        rig.rightArm.rotation.x = -1.15 + kissWave * 0.25;
        rig.rightArm.rotation.z = 0.28 - kissWave * 0.14;
        rig.rightElbow.rotation.x = -1.15;
        break;
      }
      case 'flirty_shy': {
        // Bashful sway with hands raised warmly by blushing cheeks
        const sway = Math.sin(time * 4.2);
        rig.hips.rotation.y = sway * 0.18;
        rig.torso.rotation.z = -sway * 0.08;
        rig.head.rotation.x = 0.14;
        rig.head.rotation.y = -sway * 0.22;
        rig.head.rotation.z = sway * 0.16;
        rig.leftArm.rotation.x = -1.05;
        rig.rightArm.rotation.x = -1.05;
        rig.leftElbow.rotation.x = -1.15;
        rig.rightElbow.rotation.x = -1.15;
        rig.leftArm.rotation.z = 0.24;
        rig.rightArm.rotation.z = -0.24;
        rig.leftLeg.rotation.z = -0.06;
        rig.rightLeg.rotation.z = 0.08 + Math.max(0, sway) * 0.12;
        rig.rightKnee.rotation.x = Math.max(0, sway) * 0.25;
        break;
      }
      case 'flirty_heart': {
        // Joyful double-hand heart flourish + bouncy charm hop
        const bounce = Math.abs(Math.sin(time * 5.6));
        rig.hips.position.y = 0.945 + bounce * 0.075;
        rig.head.rotation.z = Math.sin(time * 2.8) * 0.18;
        rig.leftArm.rotation.z = -1.88;
        rig.rightArm.rotation.z = 1.88;
        rig.leftArm.rotation.x = -0.58 + Math.sin(time * 5.6) * 0.14;
        rig.rightArm.rotation.x = -0.58 + Math.sin(time * 5.6) * 0.14;
        rig.leftElbow.rotation.x = -0.85;
        rig.rightElbow.rotation.x = -0.85;
        break;
      }
      case 'shoulder_pop':
      default: {
        const pop = Math.sin(time * 12);
        rig.thorax.rotation.y = pop * 0.25;
        rig.leftArm.rotation.x = pop * 0.5;
        rig.rightArm.rotation.x = -pop * 0.5;
        rig.leftElbow.rotation.x = -0.85;
        rig.rightElbow.rotation.x = -0.85;
        break;
      }
    }
    updateFootShadowDisc(rig.leftFootShadow, rig.leftLegRig, -1, rig.hips.position.y, runnerY, rig.leftLeg.rotation.x, rig.leftKnee.rotation.x, rig.leftAnkle.rotation.x);
    updateFootShadowDisc(rig.rightFootShadow, rig.rightLegRig, 1, rig.hips.position.y, runnerY, rig.rightLeg.rotation.x, rig.rightKnee.rotation.x, rig.rightAnkle.rotation.x);
    return;
  }

  // Compute variant-aware whole-body lateral lane carve bank & redirect twist
  const laneVariant: LaneSwitchVariant = input.laneVariant ?? 'crossover_cut';
  const jumpVariant: JumpVariant = input.jumpVariant ?? 'stride_vault';
  const groundVariant: GroundManeuverVariant = input.groundVariant ?? 'shoulder_roll';
  const maxBankRad =
    laneVariant === 'high_speed_swerve'
      ? 0.51 // ~29 deg high-speed athletic carve
      : laneVariant === 'feint_snap'
        ? 0.46 // ~26 deg sharp hip-check redirect
        : laneVariant === 'aerial_drift'
          ? 0.25 // ~14 deg controlled mid-air lane shift
          : 0.39; // ~22 deg crisp crossover cut
  let bankAngle = input.centrifugalBank ?? 0;
  let bankStrength = Math.min(1, Math.abs(bankAngle) / 0.35);
  let cutTwistYaw = 0;
  if (dodgeDir !== 0 && dodgeProgress > 0 && dodgeProgress < 1) {
    const pDodge = Math.min(1, dodgeProgress);
    bankStrength =
      laneVariant === 'feint_snap'
        ? Math.sin(Math.pow(pDodge, 0.72) * Math.PI * 0.88)
        : Math.sin(pDodge * Math.PI * 0.8);
    bankAngle = dodgeDir * maxBankRad * bankStrength;
    cutTwistYaw =
      dodgeDir *
      bankStrength *
      (laneVariant === 'feint_snap' ? 0.34 : laneVariant === 'high_speed_swerve' ? 0.24 : 0.16);
  } else if (dodgeDir !== 0 && dodgeSettle > 0) {
    const settleAmp = laneVariant === 'feint_snap' ? 0.105 : 0.08;
    bankAngle = -dodgeDir * settleAmp * Math.sin((1 - dodgeSettle) * Math.PI) * dodgeSettle;
    bankStrength = dodgeSettle * 0.3;
    cutTwistYaw = -dodgeDir * settleAmp * dodgeSettle * 0.5;
  } else if (Math.abs(laneVelocity) > 0.25) {
    bankAngle += THREE.MathUtils.clamp(laneVelocity * 0.025, -maxBankRad * 0.82, maxBankRad * 0.82);
    bankStrength = Math.min(1, Math.abs(bankAngle) / Math.max(0.2, maxBankRad));
  }

  if (mode === 'drag') {
    // Dragged flat on back along the asphalt by the shirt collar back to the starting point!
    const dragActive = input.dragActive ?? true;
    const bump = dragActive ? Math.sin(time * 13.5) : Math.sin(time * 3.8) * 0.2;
    const scrapeSwing = dragActive ? Math.sin(time * 6.8) : Math.sin(time * 2.2) * 0.15;
    const pitchX = input.dragPitchX ?? -1.16;

    // Face & chest point upward toward the sky; head points toward +Z right behind Auntie
    rig.root.rotation.y = Math.PI;
    rig.contactShadow.scale.set(1.65, 1.65, 1.65);
    (rig.contactShadow.material as THREE.MeshBasicMaterial).opacity = 0.36;
    (rig.leftFootShadow.material as THREE.MeshBasicMaterial).opacity = 0.16;
    (rig.rightFootShadow.material as THREE.MeshBasicMaterial).opacity = 0.16;

    rig.hips.position.set(0, 0.20 + Math.abs(bump) * (dragActive ? 0.024 : 0.006), 0);
    rig.hips.rotation.set(pitchX + bump * 0.03, scrapeSwing * 0.06, bump * 0.04);

    rig.torso.rotation.set(-0.08 + (dragActive ? Math.abs(bump) * 0.05 : 0.02), scrapeSwing * 0.04, 0);
    rig.thorax.rotation.set(-0.05, 0, -bump * 0.04);

    // Head lifted slightly looking desperately up at Auntie pulling them home
    rig.head.rotation.x = 0.36 + (dragActive ? bump * 0.07 : Math.sin(time * 3.4) * 0.04);
    rig.head.rotation.y = scrapeSwing * 0.22;
    rig.head.rotation.z = bump * 0.06;

    // Left hand clutches helplessly at their own collar; right arm drags limp on the road
    rig.leftClavicle.position.y = 0.31;
    rig.rightClavicle.position.y = 0.265;
    rig.leftArm.rotation.set(-1.62 + bump * 0.05, 0.24, 0.34);
    rig.leftElbow.rotation.set(-1.05, 0, -0.25);
    rig.rightArm.rotation.set(-0.24 + scrapeSwing * 0.1, 0, 1.24 + scrapeSwing * 0.12);
    rig.rightElbow.rotation.set(-0.28, 0, 0);
    animateArticulatedHand(rig.leftHand, 0.85, 0.95);
    animateArticulatedHand(rig.rightHand, 0.18, 1.32);

    // Trailing legs splayed & heels scraping along the asphalt behind them
    rig.leftLeg.rotation.z = -0.16;
    rig.rightLeg.rotation.z = 0.2;
    animateArticulatedLeg(
      rig.leftLegRig,
      -1,
      0.08 + scrapeSwing * 0.07,
      0.18 + Math.max(0, bump) * 0.12,
      0.34,
      0,
      0.1,
      0,
      0,
    );
    animateArticulatedLeg(
      rig.rightLegRig,
      1,
      0.04 - scrapeSwing * 0.07,
      0.14 + Math.max(0, -bump) * 0.1,
      0.28,
      0,
      0.1,
      0,
      0,
    );
    if (rig.hairBouncePivot) rig.hairBouncePivot.rotation.x = 0.22 + bump * 0.12;
    if (rig.tunicSkirtPivot) rig.tunicSkirtPivot.rotation.x = 0.14;
    if (rig.netelaTailPivot) rig.netelaTailPivot.rotation.x = 0.22 + bump * 0.08;
    return;
  }

  if (mode === 'collision') {
    const crashScenario = input.crashScenario ?? null;
    const crashSide: -1 | 1 = input.crashSide ?? 1;

    if (crashScenario) {
      const t = Math.max(0, collisionElapsed);
      const easeOut = (x: number) => 1 - Math.pow(1 - THREE.MathUtils.clamp(x, 0, 1), 3);
      const smooth = (x: number) => {
        const c = THREE.MathUtils.clamp(x, 0, 1);
        return c * c * (3 - 2 * c);
      };
      const whackTwitch = t > 0.62 ? Math.max(0, Math.sin(time * 13.5)) : 0;

      // Grounded shadow softens wide under fallen torso instead of under feet
      rig.contactShadow.scale.set(1.55, 1.55, 1.55);
      (rig.contactShadow.material as THREE.MeshBasicMaterial).opacity = 0.38;

      if (crashScenario === 'frontal') {
        // 1. Head-on Bajaj crash: chest recoil -> parabolic backward tip -> flat-back asphalt slam + bounce
        const recoil = smooth(t / 0.14);
        const fallP = easeOut((t - 0.12) / 0.42);
        const bounce = t > 0.52 && t < 0.78 ? Math.sin(((t - 0.52) / 0.26) * Math.PI) * 0.09 : 0;
        const hop = t > 0.1 && t < 0.52 ? Math.sin(((t - 0.1) / 0.42) * Math.PI) * 0.2 : 0;
        const settle = smooth((t - 0.52) / 0.24);

        rig.hips.position.set(
          0,
          THREE.MathUtils.lerp(0.92, 0.22, fallP) + hop + bounce,
          THREE.MathUtils.lerp(0, -0.58, fallP) - recoil * 0.18 * (1 - fallP),
        );
        rig.hips.rotation.x = THREE.MathUtils.lerp(-0.12 * recoil, -1.52, fallP);
        rig.hips.rotation.z = THREE.MathUtils.lerp(0, 0.06, settle) + whackTwitch * 0.04;

        rig.torso.rotation.x = THREE.MathUtils.lerp(0.42 * recoil * (1 - fallP), 0.06, settle);
        rig.thorax.rotation.z = Math.sin(t * 9) * 0.05 * (1 - settle);
        rig.head.rotation.x = THREE.MathUtils.lerp(-0.34 * recoil, 0.24, fallP) - whackTwitch * 0.1;
        rig.head.rotation.y = Math.sin(t * 6.5) * 0.26 * settle - crashSide * 0.18 * settle;

        // Limbs flop limp wide outward in classic KO sprawl
        rig.leftArm.rotation.set(THREE.MathUtils.lerp(-0.8, -0.25, fallP), 0, THREE.MathUtils.lerp(-0.45, -1.32, fallP));
        rig.rightArm.rotation.set(THREE.MathUtils.lerp(-0.7, -0.15, fallP), 0, THREE.MathUtils.lerp(0.45, 1.44, fallP));
        rig.leftElbow.rotation.x = THREE.MathUtils.lerp(-0.5, -0.35, settle) - whackTwitch * 0.22;
        rig.rightElbow.rotation.x = THREE.MathUtils.lerp(-0.5, -0.25, settle) - whackTwitch * 0.18;
        animateArticulatedHand(rig.leftHand, 0.25, 1.35);
        animateArticulatedHand(rig.rightHand, 0.25, 1.35);

        const lHipX = THREE.MathUtils.lerp(-0.18, -0.14, fallP);
        const rHipX = THREE.MathUtils.lerp(0.18, -0.05, fallP);
        const lKnee = THREE.MathUtils.lerp(0.32, 0.52, fallP) + bounce * 1.4;
        const rKnee = THREE.MathUtils.lerp(0.28, 0.22, fallP) + bounce * 1.1;
        rig.leftLeg.rotation.z = -0.24 * fallP;
        rig.rightLeg.rotation.z = 0.28 * fallP;
        animateArticulatedLeg(rig.leftLegRig, -1, lHipX, lKnee, 0.15, 0, 0.1, 0, 0);
        animateArticulatedLeg(rig.rightLegRig, 1, rHipX, rKnee, 0.18, 0, 0.1, 0, 0);
      } else if (crashScenario === 'side') {
        // 2. Side-swipe lane-dodge crash: shoulder deflection -> lateral corkscrew roll -> side-lying sore-shoulder clutch
        const flyP = easeOut(t / 0.52);
        const bounce = t > 0.5 && t < 0.74 ? Math.sin(((t - 0.5) / 0.24) * Math.PI) * 0.08 : 0;
        const hop = t < 0.5 ? Math.sin((t / 0.5) * Math.PI) * 0.36 : 0;
        const settle = smooth((t - 0.48) / 0.26);

        rig.hips.position.set(
          crashSide * 0.42 * flyP,
          THREE.MathUtils.lerp(0.92, 0.26, flyP) + hop + bounce,
          -0.62 * flyP,
        );
        // Roll onto the impacted side (negative Z puts left/+X side on asphalt, right/-X side facing up)
        rig.hips.rotation.z = -crashSide * 1.44 * flyP + whackTwitch * crashSide * 0.05;
        rig.hips.rotation.y = crashSide * 0.52 * flyP;
        rig.hips.rotation.x = -0.14 * flyP;

        rig.torso.rotation.x = 0.28 * flyP;
        rig.thorax.rotation.y = -crashSide * 0.24 * settle;
        rig.head.rotation.x = -0.28 * settle + whackTwitch * 0.12;
        rig.head.rotation.z = crashSide * 0.32 * settle;
        rig.head.rotation.y = -crashSide * 0.28 * settle;

        // Bottom arm sprawls flat on asphalt, TOP visible arm bends tightly across chest clutching sore shoulder
        const topArm = crashSide > 0 ? rig.rightArm : rig.leftArm;
        const topElbow = crashSide > 0 ? rig.rightElbow : rig.leftElbow;
        const bottomArm = crashSide > 0 ? rig.leftArm : rig.rightArm;
        const bottomElbow = crashSide > 0 ? rig.leftElbow : rig.rightElbow;
        const bSign = crashSide > 0 ? -1 : 1;

        bottomArm.rotation.set(
          THREE.MathUtils.lerp(-0.95, -0.32, settle),
          0,
          bSign * THREE.MathUtils.lerp(0.65, 1.05, settle),
        );
        bottomElbow.rotation.x = THREE.MathUtils.lerp(-0.75, -0.45, settle);

        // Top arm flails slightly in air then tucks closely across chest clutching sore shoulder
        topArm.rotation.set(
          THREE.MathUtils.lerp(-1.15, -0.36, settle),
          0,
          -bSign * THREE.MathUtils.lerp(1.05, 0.25, settle),
        );
        topElbow.rotation.x = THREE.MathUtils.lerp(-0.6, -1.25, settle);
        topElbow.rotation.z = bSign * THREE.MathUtils.lerp(0, 0.55, settle);
        animateArticulatedHand(rig.leftHand, 0.35, 1.15);
        animateArticulatedHand(rig.rightHand, 0.55, 1.15);

        // Curl knees in defensive fetal recoil
        const lHipX = crashSide > 0 ? -0.68 * flyP : -0.92 * flyP;
        const rHipX = crashSide > 0 ? -0.92 * flyP : -0.68 * flyP;
        rig.leftLeg.rotation.z = -0.1 * flyP;
        rig.rightLeg.rotation.z = 0.12 * flyP;
        animateArticulatedLeg(rig.leftLegRig, -1, lHipX, 0.96 * flyP, 0.18, 0, 0.1, 0, 0);
        animateArticulatedLeg(rig.rightLegRig, 1, rHipX, 1.18 * flyP, 0.2, 0, 0.1, 0, 0);
      } else if (crashScenario === 'airborne') {
        // 3. Mid-jump windshield/roof crash: upward tumble flip (1.25 backward flips) -> high slam + bounce -> starfish KO
        const startY = Math.max(0.65, Math.min(1.5, runnerY));
        const flipP = THREE.MathUtils.clamp(t / 0.52, 0, 1);
        const dropArc = Math.sin(flipP * Math.PI) * 0.34;
        const landBounce = t > 0.52 && t < 0.82 ? Math.sin(((t - 0.52) / 0.3) * Math.PI) * 0.15 : 0;
        const bouncePop = t > 0.52 && t < 0.82 ? Math.sin(((t - 0.52) / 0.3) * Math.PI) : 0;
        const settle = smooth((t - 0.52) / 0.25);

        // Smooth 1.25 backward flips (-2.5 * PI): at flipP = 0.5 he is upside-down (-1.25 * PI) mid-tumble!
        const rotX = -Math.PI * 2.5 * smooth(flipP);
        rig.hips.position.set(
          crashSide * 0.12 * flipP,
          THREE.MathUtils.lerp(startY, 0.22, flipP * flipP) + dropArc * (1 - flipP * 0.55) + landBounce,
          -0.62 * flipP,
        );
        rig.hips.rotation.x = flipP >= 1 ? -1.52 : rotX;
        rig.hips.rotation.z = Math.sin(flipP * Math.PI * 2) * 0.32 * (1 - settle) + whackTwitch * 0.05;

        rig.torso.rotation.x = 0.24 * (1 - settle);
        rig.head.rotation.x = 0.22 * settle - whackTwitch * 0.12;
        rig.head.rotation.y = Math.sin(t * 7.5) * 0.32 * settle;

        // Bent windmill flail mid-air -> wide starfish KO sprawl on ground
        const flail = (1 - settle) * Math.sin(t * 18) * 0.45;
        rig.leftArm.rotation.set(
          THREE.MathUtils.lerp(-1.15 + flail, -0.22, settle) - bouncePop * 0.65,
          0,
          THREE.MathUtils.lerp(-1.18, -1.55, settle),
        );
        rig.rightArm.rotation.set(
          THREE.MathUtils.lerp(-1.15 - flail, -0.22, settle) - bouncePop * 0.65,
          0,
          THREE.MathUtils.lerp(1.18, 1.55, settle),
        );
        rig.leftElbow.rotation.x = THREE.MathUtils.lerp(-0.92, -0.22, settle);
        rig.rightElbow.rotation.x = THREE.MathUtils.lerp(-0.78, -0.22, settle);
        animateArticulatedHand(rig.leftHand, 0.12, 1.5);
        animateArticulatedHand(rig.rightHand, 0.12, 1.5);

        rig.leftLeg.rotation.z = -0.44 * Math.max(0.4, settle);
        rig.rightLeg.rotation.z = 0.44 * Math.max(0.4, settle);
        const airKick = (1 - settle) * Math.sin(t * 22) * 0.45;
        animateArticulatedLeg(
          rig.leftLegRig,
          -1,
          THREE.MathUtils.lerp(-0.55 + airKick, -0.15, settle) - bouncePop * 0.35,
          THREE.MathUtils.lerp(0.95, 0.22, settle) + bouncePop * 0.4,
          0.25,
          0,
          0.1,
          0,
          0,
        );
        animateArticulatedLeg(
          rig.rightLegRig,
          1,
          THREE.MathUtils.lerp(-0.2 - airKick, -0.1, settle) - bouncePop * 0.35,
          THREE.MathUtils.lerp(0.65, 0.25, settle) + bouncePop * 0.4,
          0.2,
          0,
          0.1,
          0,
          0,
        );
      } else {
        // 4. Low slide crash: bumper shin stop-short -> flips forward face-down clear of Bajaj -> prone belly sprawl, weak head lift
        const whipP = easeOut(t / 0.34);
        const skidP = easeOut((t - 0.08) / 0.36);
        const bounce = t > 0.36 && t < 0.58 ? Math.sin(((t - 0.36) / 0.22) * Math.PI) * 0.07 : 0;
        const lift = smooth((t - 0.56) / 0.35);

        // Push well back along local -Z (world +Z) so head sits clearly in front of the Bajaj front tire
        rig.hips.position.set(
          -0.08 * skidP,
          THREE.MathUtils.lerp(0.62, 0.27, whipP) + Math.sin(whipP * Math.PI) * 0.24 + bounce,
          THREE.MathUtils.lerp(-0.22, -1.02, skidP),
        );
        // Pitch forward onto belly (+1.52 rad around X)
        rig.hips.rotation.x = THREE.MathUtils.lerp(0.32, 1.52, whipP);
        rig.hips.rotation.z = -0.06 * skidP + whackTwitch * 0.04;

        // Prop chest & lift head up clear of asphalt so dizzy face reads clearly sideways
        rig.torso.rotation.x = -0.26 * skidP - 0.12 * lift;
        rig.head.rotation.x = -0.78 * Math.max(skidP, lift) + whackTwitch * 0.14;
        rig.head.rotation.y = -crashSide * 0.52 * Math.max(skidP * 0.65, lift);

        // One arm stretched bracing forward, other bent closer to chest
        rig.leftArm.rotation.set(-2.12 * skidP - 0.85 * (1 - skidP), 0, -0.52 * skidP);
        rig.rightArm.rotation.set(-1.35 * skidP - 0.85 * (1 - skidP), 0, 0.88 * skidP);
        rig.leftElbow.rotation.x = -0.45;
        rig.rightElbow.rotation.x = -1.05 * skidP - 0.55 * (1 - skidP);
        animateArticulatedHand(rig.leftHand, 0.18, 1.38);
        animateArticulatedHand(rig.rightHand, 0.18, 1.38);

        // Trailing legs splayed behind with left knee hiked sideways
        rig.leftLeg.rotation.z = -0.28 * skidP;
        rig.rightLeg.rotation.z = 0.2 * skidP;
        animateArticulatedLeg(rig.leftLegRig, -1, 0.12, 0.68 * skidP + 0.22, 0.32, 0, 0.1, 0, 0);
        animateArticulatedLeg(rig.rightLegRig, 1, 0.04, 0.22, 0.26, 0, 0.1, 0, 0);
      }

      // Softly fade per-foot shadow discs when fallen flat on asphalt
      (rig.leftFootShadow.material as THREE.MeshBasicMaterial).opacity = 0.18;
      (rig.rightFootShadow.material as THREE.MeshBasicMaterial).opacity = 0.18;
      if (rig.hairBouncePivot) rig.hairBouncePivot.rotation.x = whackTwitch * 0.2;
      return;
    }

    // Standard Auntie-catch collision:
    // Phase 1 (0 -> 0.30s): frontal impact recoil (pelvis back, head/shoulders whip forward into dazed slump)
    // Phase 2 (0.30s+): dynamic panicked capture pose reacting to Auntie's ማማሰያ scolding behind
    const impactPhase = THREE.MathUtils.clamp(collisionElapsed / 0.3, 0, 1);
    const captureBlend = THREE.MathUtils.clamp((collisionElapsed - 0.24) / 0.14, 0, 1);
    const smoothCap = captureBlend * captureBlend * (3 - 2 * captureBlend);
    const whackShock = Math.max(0, Math.sin(time * 13.5)) * smoothCap;

    // Frontal impact recoil values
    const impactY = THREE.MathUtils.lerp(0.92, 0.62, Math.sin(impactPhase * Math.PI * 0.75));
    const impactZ = -0.24 * Math.sin(impactPhase * Math.PI * 0.85);
    const impactTorsoX = 0.56 * Math.sin(impactPhase * Math.PI * 0.9);
    const impactHeadX = 0.44 * Math.sin(impactPhase * Math.PI * 0.9);

    // Panicked capture lock values (heels braced, shoulders slumped, head whipped over right shoulder at Auntie)
    const capY = 0.8 - whackShock * 0.055;
    const capZ = -0.14 - whackShock * 0.07;
    const capTorsoX = 0.12 + whackShock * 0.16;
    const capHeadY = -1.16; // turns head right-rear toward Auntie (at physics.x + 0.62, z = 0.18)
    const capHeadX = -0.14 + whackShock * 0.14;

    rig.hips.position.set(
      THREE.MathUtils.lerp(0, -0.05 + whackShock * 0.03, smoothCap),
      THREE.MathUtils.lerp(impactY, capY, smoothCap),
      THREE.MathUtils.lerp(impactZ, capZ, smoothCap),
    );
    rig.hips.rotation.x = THREE.MathUtils.lerp(0.08 * impactPhase, -0.16, smoothCap);
    rig.hips.rotation.z = THREE.MathUtils.lerp(
      Math.sin(collisionElapsed * 24) * 0.08 * (1 - smoothCap),
      0.09 + whackShock * 0.04,
      smoothCap,
    );
    rig.torso.rotation.x = THREE.MathUtils.lerp(impactTorsoX, capTorsoX, smoothCap);
    rig.thorax.rotation.y = THREE.MathUtils.lerp(0, -0.28, smoothCap);
    rig.thorax.rotation.z = THREE.MathUtils.lerp(0, -0.08 - whackShock * 0.05, smoothCap);

    // Shoulders slump forward in defeat while Auntie scolds
    rig.leftClavicle.position.y = THREE.MathUtils.lerp(0.29, 0.265, smoothCap);
    rig.rightClavicle.position.y = THREE.MathUtils.lerp(0.29, 0.265, smoothCap);

    rig.head.rotation.x = THREE.MathUtils.lerp(impactHeadX, capHeadX, smoothCap);
    rig.head.rotation.y = THREE.MathUtils.lerp(0, capHeadY, smoothCap);
    rig.head.rotation.z = THREE.MathUtils.lerp(0, 0.12, smoothCap);

    // Raised defensive hands with open palms & slightly splayed fingers near chest/shoulder height
    const armRaiseX = THREE.MathUtils.lerp(-0.45, -1.28 - whackShock * 0.18, smoothCap);
    rig.leftArm.rotation.x = armRaiseX;
    rig.rightArm.rotation.x = armRaiseX - 0.08;
    rig.leftArm.rotation.z = THREE.MathUtils.lerp(-0.62, -0.38 - whackShock * 0.08, smoothCap);
    rig.rightArm.rotation.z = THREE.MathUtils.lerp(0.62, 0.34 + whackShock * 0.08, smoothCap);
    rig.leftElbow.rotation.x = THREE.MathUtils.lerp(-0.55, -1.16, smoothCap);
    rig.rightElbow.rotation.x = THREE.MathUtils.lerp(-0.55, -1.1, smoothCap);
    rig.leftWrist.rotation.set(-0.42 * smoothCap, 0, -0.18 * smoothCap);
    rig.rightWrist.rotation.set(-0.42 * smoothCap, 0, 0.18 * smoothCap);

    const openCurl = THREE.MathUtils.lerp(0.35, 0.12, smoothCap);
    const splay = THREE.MathUtils.lerp(1.2, 1.48, smoothCap);
    animateArticulatedHand(rig.leftHand, openCurl, splay);
    animateArticulatedHand(rig.rightHand, openCurl, splay);

    // Uneven heel-braced weight shift
    const lHipX = THREE.MathUtils.lerp(-0.22 * impactPhase, -0.34, smoothCap);
    const rHipX = THREE.MathUtils.lerp(0.24 * impactPhase, -0.18, smoothCap);
    const lKnee = THREE.MathUtils.lerp(0.38, 0.44 + whackShock * 0.12, smoothCap);
    const rKnee = THREE.MathUtils.lerp(0.45, 0.3 + whackShock * 0.1, smoothCap);
    const lAnkle = THREE.MathUtils.lerp(-0.18, -0.36, smoothCap);
    const rAnkle = THREE.MathUtils.lerp(-0.12, -0.3, smoothCap);
    animateArticulatedLeg(rig.leftLegRig, -1, lHipX, lKnee, lAnkle, -0.05, 0.25, 0, 0);
    animateArticulatedLeg(rig.rightLegRig, 1, rHipX, rKnee, rAnkle, -0.05, 0.25, 0, 0);
    updateFootShadowDisc(rig.leftFootShadow, rig.leftLegRig, -1, rig.hips.position.y, 0, lHipX, lKnee, lAnkle);
    updateFootShadowDisc(rig.rightFootShadow, rig.rightLegRig, 1, rig.hips.position.y, 0, rHipX, rKnee, rAnkle);
    if (rig.netelaTailPivot) rig.netelaTailPivot.rotation.x = 0.25 + whackShock * 0.28;
    if (rig.hairBouncePivot) rig.hairBouncePivot.rotation.x = whackShock * 0.22;
    return;
  }

  if (mode === 'slide') {
    const p = THREE.MathUtils.clamp(slideProgress, 0, 1);

    if (groundVariant === 'low_slide') {
      // Baseball-style low-profile slide: drop rapidly, lead leg straight forward,
      // trailing leg folded underneath, forearm/palm brushing near pavement, crisp pop-up exit.
      const dropIn = Math.min(1, p / 0.14);
      const easeIn = 1 - Math.pow(1 - dropIn, 3);
      const popOut = p > 0.76 ? (p - 0.76) / 0.24 : 0;
      const smoothOut = popOut * popOut * (3 - 2 * popOut);
      const lowHold = easeIn * (1 - smoothOut);

      rig.hips.position.set(
        dodgeDir * 0.06 * lowHold,
        THREE.MathUtils.lerp(0.92, 0.38, lowHold),
        THREE.MathUtils.lerp(0, -0.1, lowHold),
      );
      rig.hips.rotation.set(
        THREE.MathUtils.lerp(0.14, -0.78, lowHold),
        THREE.MathUtils.lerp(0, 0.26, lowHold),
        bankAngle * 0.45 + THREE.MathUtils.lerp(0, -0.22, lowHold),
      );
      rig.torso.rotation.set(
        THREE.MathUtils.lerp(0.18, -0.36, lowHold),
        THREE.MathUtils.lerp(0, -0.18, lowHold),
        THREE.MathUtils.lerp(0, 0.12, lowHold),
      );
      rig.thorax.rotation.y = THREE.MathUtils.lerp(0, -0.14, lowHold);
      // Chin up & eyes forward down the Addis boulevard under the banner
      rig.head.rotation.set(THREE.MathUtils.lerp(-0.12, 0.88, lowHold), -0.1 * lowHold, -bankAngle * 0.3);

      // Left arm brushes pavement behind hip for balance; right arm guards chest/ribs
      rig.leftArm.rotation.set(
        THREE.MathUtils.lerp(-0.45, 0.42, lowHold),
        0,
        THREE.MathUtils.lerp(-0.22, -0.92, lowHold),
      );
      rig.leftElbow.rotation.x = THREE.MathUtils.lerp(-0.9, -0.42, lowHold);
      rig.rightArm.rotation.set(
        THREE.MathUtils.lerp(0.25, -0.82, lowHold),
        -0.18 * lowHold,
        THREE.MathUtils.lerp(0.22, 0.56, lowHold),
      );
      rig.rightElbow.rotation.x = THREE.MathUtils.lerp(-0.95, -1.18, lowHold);
      animateArticulatedHand(rig.leftHand, 0.18, 1.25);
      animateArticulatedHand(rig.rightHand, 0.72, 0.92);

      // Lead right leg extended straight low forward; trailing left leg folded neatly underneath
      const leadHip = THREE.MathUtils.lerp(-0.25, -0.68, lowHold);
      const leadKnee = THREE.MathUtils.lerp(0.32, 0.12, lowHold);
      const leadAnkle = THREE.MathUtils.lerp(-0.08, 0.24, lowHold);
      const trailHip = THREE.MathUtils.lerp(0.22, -1.12, lowHold);
      const trailKnee = THREE.MathUtils.lerp(0.45, 1.88, lowHold);
      const trailAnkle = THREE.MathUtils.lerp(-0.12, 0.46, lowHold);
      rig.rightLeg.rotation.z = 0.08 * lowHold;
      rig.leftLeg.rotation.z = -0.34 * lowHold;
      animateArticulatedLeg(rig.rightLegRig, 1, leadHip, leadKnee, leadAnkle, -0.1, 0.35 * lowHold, 0.24 * lowHold, 0.06 * lowHold);
      animateArticulatedLeg(rig.leftLegRig, -1, trailHip, trailKnee, trailAnkle, 0.12, 0.45 * lowHold, 0.12 * lowHold, 0.08 * lowHold);
      updateFootShadowDisc(rig.rightFootShadow, rig.rightLegRig, 1, rig.hips.position.y, runnerY, leadHip, leadKnee, leadAnkle);
      updateFootShadowDisc(rig.leftFootShadow, rig.leftLegRig, -1, rig.hips.position.y, runnerY, trailHip, trailKnee, trailAnkle);
      if (rig.netelaTailPivot) rig.netelaTailPivot.rotation.x = 0.32 * lowHold;
      if (rig.tunicSkirtPivot) rig.tunicSkirtPivot.rotation.x = -0.14 * lowHold;
      applySecondaryOffsets();
      return;
    }

    if (groundVariant === 'asphalt_skid') {
      // Extended high-speed asphalt skid-slide with torso twist counterbalance & recovery stride
      const skidIn = Math.min(1, p / 0.11);
      const popOut = p > 0.78 ? (p - 0.78) / 0.22 : 0;
      const smoothOut = popOut * popOut * (3 - 2 * popOut);
      const hold = (1 - Math.pow(1 - skidIn, 3)) * (1 - smoothOut);
      const roadFlutter = Math.sin(time * 38) * 0.012 * hold;

      rig.hips.position.set(
        dodgeDir * 0.1 * hold,
        THREE.MathUtils.lerp(0.92, 0.43, hold) + roadFlutter,
        THREE.MathUtils.lerp(0, -0.14, hold),
      );
      rig.hips.rotation.set(
        THREE.MathUtils.lerp(0.18, -0.62, hold),
        THREE.MathUtils.lerp(0, -0.34, hold),
        bankAngle * 0.55 + 0.18 * hold,
      );
      rig.torso.rotation.set(
        THREE.MathUtils.lerp(0.24, -0.22, hold),
        THREE.MathUtils.lerp(0, 0.28, hold),
        -0.14 * hold,
      );
      rig.thorax.rotation.y = 0.22 * hold;
      rig.head.rotation.set(0.68 * hold, 0.12 * hold, -bankAngle * 0.35);

      rig.rightArm.rotation.set(0.54 * hold, 0, 1.05 * hold);
      rig.rightElbow.rotation.x = -0.36;
      rig.leftArm.rotation.set(-0.96 * hold, 0.22 * hold, -0.78 * hold);
      rig.leftElbow.rotation.x = -1.12;
      animateArticulatedHand(rig.rightHand, 0.2, 1.32);
      animateArticulatedHand(rig.leftHand, 0.64, 1.02);

      const leadHip = THREE.MathUtils.lerp(-0.22, -0.78, hold);
      const leadKnee = THREE.MathUtils.lerp(0.28, 0.18, hold);
      const trailHip = THREE.MathUtils.lerp(0.26, -0.96, hold);
      const trailKnee = THREE.MathUtils.lerp(0.42, 1.62, hold);
      rig.leftLeg.rotation.z = -0.18 * hold;
      rig.rightLeg.rotation.z = 0.28 * hold;
      animateArticulatedLeg(rig.leftLegRig, -1, leadHip, leadKnee, 0.22 * hold, -0.14, 0.55 * hold, 0.28 * hold, 0.08 * hold);
      animateArticulatedLeg(rig.rightLegRig, 1, trailHip, trailKnee, 0.34 * hold, 0.1, 0.4 * hold, 0.18 * hold, 0.06 * hold);
      updateFootShadowDisc(rig.leftFootShadow, rig.leftLegRig, -1, rig.hips.position.y, runnerY, leadHip, leadKnee, 0.22 * hold);
      updateFootShadowDisc(rig.rightFootShadow, rig.rightLegRig, 1, rig.hips.position.y, runnerY, trailHip, trailKnee, 0.34 * hold);
      if (rig.netelaTailPivot) rig.netelaTailPivot.rotation.x = 0.44 * hold;
      if (rig.tunicSkirtPivot) rig.tunicSkirtPivot.rotation.x = -0.12 * hold;
      rig.root.scale.set(1 + 0.04 * hold, 1 - 0.06 * hold, 1 + 0.05 * hold);
      applySecondaryOffsets();
      return;
    }

    // Forward Shoulder / Combat Roll: diagonal rotation across shoulder girdle
    // (avoids stiff rigid 360-degree disc spin), tucked chin clearance, decisive exit plant.
    const rollIn = Math.min(1, p / 0.13);
    const rollOut = p > 0.74 ? (p - 0.74) / 0.26 : 0;
    const smoothOut = rollOut * rollOut * (3 - 2 * rollOut);
    const tuck = rollIn * (1 - smoothOut);

    const rotProgress = THREE.MathUtils.clamp(p / 0.86, 0, 1);
    const easeRoll = rotProgress < 0.78 ? rotProgress * 1.07 : 0.8346 + (rotProgress - 0.78) * 0.75;
    const rollAngle = Math.min(1, easeRoll) * Math.PI * 2;
    const shoulderBias = Math.sin(Math.min(1, easeRoll) * Math.PI);

    const invertedClearance = Math.max(0, -Math.cos(rollAngle)) * 0.26 * tuck;
    rig.hips.position.y = THREE.MathUtils.lerp(0.88, 0.54, tuck) + invertedClearance;
    rig.hips.rotation.x = rollAngle;
    rig.hips.rotation.y = shoulderBias * 0.46;
    rig.hips.rotation.z = bankAngle * 0.48 + shoulderBias * 0.38;

    rig.torso.rotation.x = THREE.MathUtils.lerp(0.22, 0.58, tuck);
    rig.thorax.rotation.y = -shoulderBias * 0.28;
    rig.head.rotation.x = THREE.MathUtils.lerp(-0.16, 0.82, tuck);
    rig.head.rotation.y = shoulderBias * 0.24;
    rig.head.rotation.z = -bankAngle * 0.32 - shoulderBias * 0.18;

    // Asymmetric diagonal wrap protects the leading shoulder through ground contact
    rig.leftArm.rotation.set(THREE.MathUtils.lerp(-0.52, -1.28, tuck), 0.28 * tuck, -0.22 * tuck);
    rig.rightArm.rotation.set(THREE.MathUtils.lerp(-0.42, -1.48, tuck), -0.34 * tuck, 0.34 * tuck);
    rig.leftElbow.rotation.x = THREE.MathUtils.lerp(-1.25, -1.32, tuck);
    rig.rightElbow.rotation.x = THREE.MathUtils.lerp(-1.25, -1.12, tuck);
    animateArticulatedHand(rig.leftHand, THREE.MathUtils.lerp(0.62, 0.9, tuck), 0.9);
    animateArticulatedHand(rig.rightHand, THREE.MathUtils.lerp(0.55, 0.85, tuck), 0.95);

    const lHip = THREE.MathUtils.lerp(-0.44, -1.7, tuck);
    const rHip = THREE.MathUtils.lerp(0.18, -1.56, tuck);
    const lKnee = THREE.MathUtils.lerp(0.52, 2.16, tuck);
    const rKnee = THREE.MathUtils.lerp(0.4, 2.02, tuck);
    const ankle = THREE.MathUtils.lerp(-0.18, 0.28, tuck);
    animateArticulatedLeg(rig.leftLegRig, -1, lHip, lKnee, ankle, -0.22, smoothOut * 0.68, 0.18 * tuck, 0);
    animateArticulatedLeg(rig.rightLegRig, 1, rHip, rKnee, ankle, -0.22, smoothOut * 0.68, 0.18 * tuck, 0);

    const planted = smoothOut > 0.44;
    rig.leftFootShadow.visible = planted;
    rig.rightFootShadow.visible = planted;
    if (planted) {
      updateFootShadowDisc(rig.leftFootShadow, rig.leftLegRig, -1, rig.hips.position.y, runnerY, lHip, lKnee, ankle);
      updateFootShadowDisc(rig.rightFootShadow, rig.rightLegRig, 1, rig.hips.position.y, runnerY, rHip, rKnee, ankle);
    }
    if (rig.netelaTailPivot) rig.netelaTailPivot.rotation.x = 0.28 * tuck + 0.12;
    rig.root.scale.set(
      THREE.MathUtils.lerp(1, 1.06, tuck),
      THREE.MathUtils.lerp(1, 0.89, tuck),
      THREE.MathUtils.lerp(1, 1.05, tuck),
    );
    applySecondaryOffsets();
    return;
  }

  if (mode === 'jump') {
    // Immediate airborne fast-drop slam tuck when Down cancels a jump mid-air
    if (fastDropping && runnerY > 0.05) {
      rig.hips.position.y = 0.68;
      rig.hips.rotation.y = cutTwistYaw * 0.45;
      rig.hips.rotation.z = bankAngle * 0.65;
      rig.torso.rotation.x = 0.56;
      rig.head.rotation.x = 0.34;
      rig.head.rotation.z = -bankAngle * 0.4;
      rig.leftArm.rotation.set(-1.38, 0.24, -0.24);
      rig.rightArm.rotation.set(-1.38, -0.24, 0.24);
      rig.leftElbow.rotation.x = -1.38;
      rig.rightElbow.rotation.x = -1.38;
      animateArticulatedHand(rig.leftHand, 0.88, 0.88);
      animateArticulatedHand(rig.rightHand, 0.88, 0.88);
      animateArticulatedLeg(rig.leftLegRig, -1, -1.66, 2.18, 0.24, -0.2, 0, 0.22, 0);
      animateArticulatedLeg(rig.rightLegRig, 1, -1.66, 2.18, 0.24, -0.2, 0, 0.22, 0);
      updateFootShadowDisc(rig.leftFootShadow, rig.leftLegRig, -1, rig.hips.position.y, runnerY, -1.66, 2.18, 0.24);
      updateFootShadowDisc(rig.rightFootShadow, rig.rightLegRig, 1, rig.hips.position.y, runnerY, -1.66, 2.18, 0.24);
      if (rig.netelaTailPivot) rig.netelaTailPivot.rotation.x = 0.22;
      rig.root.scale.set(1.06, 0.84, 1.06);
      applySecondaryOffsets();
      return;
    }

    const uJump = THREE.MathUtils.clamp(jumpElapsed / Math.max(0.25, jumpAirDuration), 0, 1);
    const antic = jumpElapsed < 0.045 ? Math.sin((jumpElapsed / 0.045) * Math.PI) : 0;
    const apexBell = Math.exp(-Math.pow((uJump - 0.5) / 0.16, 2));
    const descent = vy < 0 && uJump > 0.58 ? THREE.MathUtils.clamp((uJump - 0.58) / 0.3, 0, 1) : 0;

    let leadHip = THREE.MathUtils.lerp(THREE.MathUtils.lerp(-1.68, -1.46, apexBell), -0.36, descent);
    let leadKnee = THREE.MathUtils.lerp(THREE.MathUtils.lerp(1.74, 1.98, apexBell), 0.48, descent);
    let trailHip = THREE.MathUtils.lerp(THREE.MathUtils.lerp(0.46, -1.06, apexBell), -0.18, descent);
    let trailKnee = THREE.MathUtils.lerp(THREE.MathUtils.lerp(0.62, 1.88, apexBell), 0.38, descent);
    let torsoPitch = THREE.MathUtils.lerp(0.22, 0.08, apexBell) + antic * 0.18;
    let lArmX = -1.26 + descent * 0.55;
    let rArmX = 0.68 - descent * 0.75;
    let lArmZ = -0.34 - (dodgeDir < 0 ? 0 : bankStrength * 0.28);
    let rArmZ = 0.4 + (dodgeDir > 0 ? 0 : bankStrength * 0.28);
    let lElbowX = -1.52 + antic * 0.3;
    let rElbowX = -1.12;
    let hipLift = 0.96;

    if (jumpVariant === 'hurdle_tuck') {
      // High-clearance dual-knee chest tuck + tight arm guard + pitch-forward landing prep
      leadHip = THREE.MathUtils.lerp(THREE.MathUtils.lerp(-1.78, -1.9, apexBell), -0.46, descent);
      leadKnee = THREE.MathUtils.lerp(THREE.MathUtils.lerp(1.94, 2.28, apexBell), 0.62, descent);
      trailHip = THREE.MathUtils.lerp(THREE.MathUtils.lerp(-1.24, -1.72, apexBell), -0.26, descent);
      trailKnee = THREE.MathUtils.lerp(THREE.MathUtils.lerp(1.82, 2.22, apexBell), 0.52, descent);
      torsoPitch = THREE.MathUtils.lerp(0.32, 0.24, apexBell) + descent * 0.16;
      lArmX = -1.32 + descent * 0.4;
      rArmX = -1.18 + descent * 0.35;
      lArmZ = -0.26;
      rArmZ = 0.26;
      lElbowX = -1.62;
      rElbowX = -1.58;
      hipLift = 1.0 + apexBell * 0.06;
    } else if (jumpVariant === 'gap_bound') {
      // Extended horizontal projection leap with wide lead-leg reach & open wingspan balance
      leadHip = THREE.MathUtils.lerp(THREE.MathUtils.lerp(-1.42, -1.28, apexBell), -0.58, descent);
      leadKnee = THREE.MathUtils.lerp(THREE.MathUtils.lerp(0.92, 0.72, apexBell), 0.36, descent);
      trailHip = THREE.MathUtils.lerp(THREE.MathUtils.lerp(0.72, 0.48, apexBell), -0.06, descent);
      trailKnee = THREE.MathUtils.lerp(THREE.MathUtils.lerp(0.48, 0.64, apexBell), 0.44, descent);
      torsoPitch = THREE.MathUtils.lerp(0.28, 0.2, apexBell);
      lArmX = -1.12 + descent * 0.42;
      rArmX = 0.88 - descent * 0.58;
      lArmZ = -0.58;
      rArmZ = 0.64;
      lElbowX = -1.18;
      rElbowX = -0.88;
      hipLift = 0.98;
    } else if (jumpVariant === 'nitro_surge') {
      // Aggressive Jebena nitro launch with wind-tunnel swept arms & sleek forward lean
      leadHip = THREE.MathUtils.lerp(THREE.MathUtils.lerp(-1.58, -1.38, apexBell), -0.44, descent);
      leadKnee = THREE.MathUtils.lerp(THREE.MathUtils.lerp(1.56, 1.72, apexBell), 0.42, descent);
      trailHip = THREE.MathUtils.lerp(THREE.MathUtils.lerp(0.64, 0.22, apexBell), -0.14, descent);
      trailKnee = THREE.MathUtils.lerp(THREE.MathUtils.lerp(0.84, 1.12, apexBell), 0.34, descent);
      torsoPitch = THREE.MathUtils.lerp(0.42, 0.36, apexBell);
      lArmX = 0.56 - descent * 0.35;
      rArmX = 0.62 - descent * 0.35;
      lArmZ = -0.42;
      rArmZ = 0.42;
      lElbowX = -0.68;
      rElbowX = -0.68;
      hipLift = 0.97;
    }

    const leadAnkle = THREE.MathUtils.lerp(0.18, -0.18, descent);
    const trailAnkle = THREE.MathUtils.lerp(0.46, -0.14, descent);

    const lHipFinal = THREE.MathUtils.lerp(trailHip, -0.62, antic);
    const lKneeFinal = THREE.MathUtils.lerp(trailKnee, 1.18, antic);
    const rHipFinal = THREE.MathUtils.lerp(leadHip, -0.62, antic);
    const rKneeFinal = THREE.MathUtils.lerp(leadKnee, 1.18, antic);

    rig.hips.position.y = hipLift - antic * 0.15;
    rig.hips.rotation.z = bankAngle;
    rig.hips.rotation.y = (jumpVariant === 'gap_bound' ? 0.14 : 0.08) * (1 - descent) + cutTwistYaw * 0.45;
    rig.torso.rotation.x = torsoPitch;
    rig.thorax.rotation.y = -0.18 * (1 - descent) - cutTwistYaw * 0.35;
    rig.head.rotation.x = -rig.torso.rotation.x * 0.72;
    rig.head.rotation.z = -bankAngle * 0.58;

    rig.leftArm.rotation.set(lArmX, 0.16, lArmZ);
    rig.rightArm.rotation.set(rArmX, -0.12, rArmZ);
    rig.leftElbow.rotation.x = lElbowX;
    rig.rightElbow.rotation.x = rElbowX;
    rig.leftWrist.rotation.set(0.08, 0, -0.18);
    rig.rightWrist.rotation.set(0.08, 0, 0.14);
    animateArticulatedHand(rig.leftHand, 0.74, 0.96);
    animateArticulatedHand(rig.rightHand, 0.52, 1.08);

    animateArticulatedLeg(rig.leftLegRig, -1, lHipFinal, lKneeFinal, trailAnkle, -0.34 * (1 - descent), 0, 0.24, -0.1);
    animateArticulatedLeg(rig.rightLegRig, 1, rHipFinal, rKneeFinal, leadAnkle, -0.22 * (1 - descent), 0, 0.2, -0.06);
    updateFootShadowDisc(rig.leftFootShadow, rig.leftLegRig, -1, rig.hips.position.y, runnerY, lHipFinal, lKneeFinal, trailAnkle);
    updateFootShadowDisc(rig.rightFootShadow, rig.rightLegRig, 1, rig.hips.position.y, runnerY, rHipFinal, rKneeFinal, leadAnkle);
    if (rig.netelaTailPivot) {
      rig.netelaTailPivot.rotation.x = jumpVariant === 'nitro_surge' ? 0.56 : 0.46;
    }
    if (rig.hairBouncePivot) {
      rig.hairBouncePivot.rotation.x = jumpVariant === 'nitro_surge' ? 0.3 : 0.22;
    }
    rig.root.scale.set(
      THREE.MathUtils.lerp(0.95, 1.07, antic),
      THREE.MathUtils.lerp(1.07, 0.9, antic),
      THREE.MathUtils.lerp(0.96, 1.05, antic),
    );
    applySecondaryOffsets();
    return;
  }

  // Ballistic Double-Flight Sprint Biomechanics synchronized to normalized cycle u in [0, 1)
  const u = ((runCycle / (Math.PI * 2)) % 1 + 1) % 1;
  const uOpp = (u + 0.5) % 1;
  const uLagThorax = (u - 0.045 + 1) % 1;
  const uLagFingers = (u - 0.04 + 1) % 1;
  const uOppLagFingers = (uOpp - 0.04 + 1) % 1;
  const uLagCloth = (u - 0.085 + 1) % 1;
  const uLagHem = (u - 0.055 + 1) % 1;
  const uOppLagHem = (uOpp - 0.055 + 1) % 1;

  // Touchdown deep squash-recovery crouch envelope (pops back to sprint in 3-5 frames)
  const landSq = Math.sin(THREE.MathUtils.clamp(landRecovery, 0, 1) * Math.PI * 0.5);

  // Stumble layer envelope (2-3 frame hit-stop jitter -> knock away from contact -> flail scramble -> 8-12f recovery)
  const hasStumble = stumbleProgress > 0 && stumbleProgress < 1;
  const stumbleWeight = hasStumble
    ? stumbleProgress < 0.14
      ? stumbleProgress / 0.14
      : stumbleProgress < 0.46
        ? 1
        : 1 - Math.pow((stumbleProgress - 0.46) / 0.54, 1.6)
    : 0;
  const recoilPeak = hasStumble ? Math.exp(-Math.pow((stumbleProgress - 0.12) / 0.14, 2)) : 0;

  const pelvisY = Math.max(
    0.76,
    sampleCyclicHermite(u, SPRINT_PELVIS_Y) - landSq * 0.12 - stumbleWeight * 0.06,
  );
  const pelvisYaw = sampleCyclicHermite(u, SPRINT_PELVIS_YAW);
  const thoraxCounterYaw = -sampleCyclicHermite(uLagThorax, SPRINT_PELVIS_YAW) * 2.1; // ~17 deg relative twist lagging pelvic yaw

  // Runner-local 2-3 frame hit-stop jitter (world keeps flowing smoothly!)
  const jitterX = stumbleJitter > 0 ? Math.sin(time * 165) * 0.075 * stumbleJitter : 0;
  const jitterZ = stumbleJitter > 0 ? Math.cos(time * 195) * 0.06 * stumbleJitter : 0;

  // Athletic sprint forward lean (~12 deg = 0.21 rad; slightly more driven under Nitro)
  const sprintLean = hasNitro ? 0.26 : 0.21;

  rig.hips.position.set(jitterX, pelvisY, jitterZ);
  rig.hips.rotation.y = pelvisYaw;
  rig.hips.rotation.z = bankAngle - stumbleSide * 0.32 * stumbleWeight;

  // Pivot forward lean cleanly at the hip hinge rather than curving the lumbar spine rigidly
  rig.torso.rotation.x = sprintLean + (pelvisY - 0.92) * 0.14 + landSq * 0.26 - recoilPeak * 0.34;
  rig.thorax.rotation.y = thoraxCounterYaw + stumbleSide * 0.42 * stumbleWeight;
  rig.thorax.rotation.z = -pelvisYaw * 0.18 - stumbleSide * 0.24 * stumbleWeight;

  // Secondary vertical & yaw head stabilization + dodge counter-roll + stumble head drop
  const pelvicBounceOffset = pelvisY - 0.92;
  rig.head.rotation.x = -rig.torso.rotation.x * 0.88 - pelvicBounceOffset * 0.25 + stumbleWeight * 0.46;
  rig.head.rotation.y = -(pelvisYaw + thoraxCounterYaw) * 0.72;
  rig.head.rotation.z = -bankAngle * 0.58 + stumbleSide * 0.18 * stumbleWeight;

  // Right leg (u) & Left leg (u + 0.5) with anatomical musculature, cuff micro-lag, forefoot flex & midsole shock squash
  const choppyStride = hasStumble ? Math.sin(stumbleProgress * Math.PI * 5) * 0.28 * stumbleWeight : 0;
  const rightHipX = sampleCyclicHermite(u, SPRINT_HIP_X) - landSq * 0.32 + choppyStride;
  const rightKneeX = sampleCyclicHermite(u, SPRINT_KNEE_X) + landSq * 0.68 + Math.max(0, -choppyStride) * 0.45;
  const rightAnkleX = sampleCyclicHermite(u, SPRINT_ANKLE_X) - landSq * 0.24;
  const rightBallFlex = sampleCyclicHermite(u, SPRINT_FOREFOOT_FLEX);
  const rightSquash = Math.min(1, sampleCyclicHermite(u, SPRINT_MIDSOLE_SQUASH) + landSq * 0.7);
  const rightKneeLag = sampleCyclicHermite(uLagHem, SPRINT_KNEE_X);
  const rightLaceWhip = THREE.MathUtils.clamp((rightKneeX - 0.75) * 0.18 - rightSquash * 0.12, -0.15, 0.34);
  const rightCuffLag = (rightKneeLag - rightKneeX) * 0.085;

  const leftHipX = sampleCyclicHermite(uOpp, SPRINT_HIP_X) - landSq * 0.32 - choppyStride * 0.7;
  const leftKneeX = sampleCyclicHermite(uOpp, SPRINT_KNEE_X) + landSq * 0.68 + Math.max(0, choppyStride) * 0.5;
  const leftAnkleX = sampleCyclicHermite(uOpp, SPRINT_ANKLE_X) - landSq * 0.24;
  const leftBallFlex = sampleCyclicHermite(uOpp, SPRINT_FOREFOOT_FLEX);
  const leftSquash = Math.min(1, sampleCyclicHermite(uOpp, SPRINT_MIDSOLE_SQUASH) + landSq * 0.7);
  const leftKneeLag = sampleCyclicHermite(uOppLagHem, SPRINT_KNEE_X);
  const leftLaceWhip = THREE.MathUtils.clamp((leftKneeX - 0.75) * 0.18 - leftSquash * 0.12, -0.15, 0.34);
  const leftCuffLag = (leftKneeLag - leftKneeX) * 0.085;

  // True crossover stride & athletic redirect leg drive during lane cuts
  const isCrossCut = dodgeDir !== 0 && bankStrength > 0.05;
  const crossFactor =
    laneVariant === 'feint_snap'
      ? 0.28
      : laneVariant === 'high_speed_swerve'
        ? 0.22
        : 0.18;
  rig.hips.rotation.y += cutTwistYaw * 0.55;
  rig.thorax.rotation.y -= cutTwistYaw * 0.68;
  rig.rightLeg.rotation.z = isCrossCut
    ? dodgeDir < 0
      ? crossFactor * bankStrength
      : -crossFactor * 0.45 * bankStrength
    : 0;
  rig.leftLeg.rotation.z = isCrossCut
    ? dodgeDir > 0
      ? -crossFactor * bankStrength
      : crossFactor * 0.45 * bankStrength
    : 0;

  animateArticulatedLeg(
    rig.rightLegRig,
    1,
    rightHipX,
    rightKneeX,
    rightAnkleX,
    rightBallFlex,
    rightSquash,
    rightLaceWhip,
    rightCuffLag,
  );
  animateArticulatedLeg(
    rig.leftLegRig,
    -1,
    leftHipX,
    leftKneeX,
    leftAnkleX,
    leftBallFlex,
    leftSquash,
    leftLaceWhip,
    leftCuffLag,
  );
  updateFootShadowDisc(rig.rightFootShadow, rig.rightLegRig, 1, pelvisY, runnerY, rightHipX, rightKneeX, rightAnkleX);
  updateFootShadowDisc(rig.leftFootShadow, rig.leftLegRig, -1, pelvisY, runnerY, leftHipX, leftKneeX, leftAnkleX);

  // Contralateral counter-torque arm pumping + dodge trailing-arm counterbalance + stumble flail
  const rightArmX = sampleCyclicHermite(u, SPRINT_ARM_X);
  const rightElbowX = sampleCyclicHermite(u, SPRINT_ELBOW_X);
  const leftArmX = sampleCyclicHermite(uOpp, SPRINT_ARM_X);
  const leftElbowX = sampleCyclicHermite(uOpp, SPRINT_ELBOW_X);

  const rightFront = Math.max(0, -rightArmX);
  const rightBack = Math.max(0, rightArmX);
  const leftFront = Math.max(0, -leftArmX);
  const leftBack = Math.max(0, leftArmX);

  // Scapular elevation with high knee / forward shoulder drive
  rig.rightClavicle.position.y = 0.29 + rightFront * 0.028 + stumbleWeight * 0.025;
  rig.rightClavicle.rotation.z = rightFront * 0.075;
  rig.leftClavicle.position.y = 0.29 + leftFront * 0.028 + stumbleWeight * 0.025;
  rig.leftClavicle.rotation.z = -leftFront * 0.075;

  // Dodge trailing arm flares outward slightly for counterbalance, leading elbow tucks closer to ribs
  const rDodgeFlare = dodgeDir < 0 ? 0.36 * bankStrength : -0.06 * bankStrength;
  const lDodgeFlare = dodgeDir > 0 ? -0.36 * bankStrength : 0.06 * bankStrength;

  // Stumble flail drives both arms wide outward & upward with uncoordinated open elbows
  const flailWave = Math.sin(stumbleProgress * Math.PI * 6);
  const rightFingerCurl = THREE.MathUtils.lerp(sampleCyclicHermite(uLagFingers, SPRINT_FINGER_CURL), 0.22, stumbleWeight);
  const leftFingerCurl = THREE.MathUtils.lerp(sampleCyclicHermite(uOppLagFingers, SPRINT_FINGER_CURL), 0.22, stumbleWeight);

  rig.rightArm.rotation.x = THREE.MathUtils.lerp(rightArmX, -1.05 + flailWave * 0.35, stumbleWeight);
  rig.rightArm.rotation.y = -rightFront * 0.24;
  rig.rightArm.rotation.z = THREE.MathUtils.lerp(0.06 + rightBack * 0.22 + rDodgeFlare + landSq * 0.26, 1.38 + flailWave * 0.18, stumbleWeight);
  rig.rightElbow.rotation.x = THREE.MathUtils.lerp(rightElbowX, -0.32, stumbleWeight);
  rig.rightWrist.rotation.z = 0.09 + rightFront * 0.14;
  rig.rightWrist.rotation.x = 0.04 + rightFront * 0.08;
  animateArticulatedHand(rig.rightHand, rightFingerCurl, 1.0 - rightFront * 0.18 + stumbleWeight * 0.38);

  rig.leftArm.rotation.x = THREE.MathUtils.lerp(leftArmX, -1.05 - flailWave * 0.35, stumbleWeight);
  rig.leftArm.rotation.y = leftFront * 0.24;
  rig.leftArm.rotation.z = THREE.MathUtils.lerp(-0.06 - leftBack * 0.22 + lDodgeFlare - landSq * 0.26, -1.38 + flailWave * 0.18, stumbleWeight);
  rig.leftElbow.rotation.x = THREE.MathUtils.lerp(leftElbowX, -0.32, stumbleWeight);
  rig.leftWrist.rotation.z = -(0.09 + leftFront * 0.14);
  rig.leftWrist.rotation.x = 0.04 + leftFront * 0.08;
  animateArticulatedHand(rig.leftHand, leftFingerCurl, 1.0 - leftFront * 0.18 + stumbleWeight * 0.38);

  // Subtle squash volume preservation on landing recovery crouch
  if (landSq > 0.01) {
    rig.root.scale.set(1 + landSq * 0.09, 1 - landSq * 0.14, 1 + landSq * 0.07);
  }

  // Snappy micro-delayed secondary bounce on Netela tail, tunic hem, and curly hair crown
  const clothPelvisY = sampleCyclicHermite(uLagCloth, SPRINT_PELVIS_Y);
  const clothBounce = clothPelvisY - 0.92;
  if (rig.netelaTailPivot) {
    rig.netelaTailPivot.rotation.x = Math.max(-0.04, 0.2 + clothBounce * 1.15 + stumbleWeight * 0.38);
    rig.netelaTailPivot.rotation.z = -thoraxCounterYaw * 0.26 - bankAngle * 0.45;
  }
  if (rig.tunicSkirtPivot) {
    const legFlare = Math.max(Math.abs(leftHipX), Math.abs(rightHipX));
    rig.tunicSkirtPivot.rotation.x = -0.08 + clothBounce * 0.65 - legFlare * 0.07;
  }
  if (rig.hairBouncePivot) {
    rig.hairBouncePivot.rotation.x = clothBounce * 0.45 + stumbleWeight * 0.3;
    rig.hairBouncePivot.scale.y = 1 - clothBounce * 0.35;
  }
  applySecondaryOffsets();
  if (rig.netelaTailPivot) {
    rig.netelaTailPivot.rotation.x = THREE.MathUtils.clamp(
      rig.netelaTailPivot.rotation.x,
      outfitLimits.clothPitchMin,
      outfitLimits.clothPitchMax,
    );
    rig.netelaTailPivot.rotation.z = THREE.MathUtils.clamp(
      rig.netelaTailPivot.rotation.z,
      -outfitLimits.clothRollMax,
      outfitLimits.clothRollMax,
    );
  }
}

// --- Collectibles ---

export function createSiniMesh(
  textures: WorldTextures,
  options: { includeShadow?: boolean; sizeScale?: number } = {},
): THREE.Group {
  const { includeShadow = true, sizeScale = 0.75 } = options;
  const group = new THREE.Group();
  const cupRoot = new THREE.Group();

  const porcelainMat = new THREE.MeshPhysicalMaterial({
    color: 0xf4f0e6,
    roughness: 0.16,
    metalness: 0.03,
    clearcoat: 0.85,
    clearcoatRoughness: 0.12,
  });

  const decoratedBellyMat = new THREE.MeshPhysicalMaterial({
    map: textures.siniCupMap,
    bumpMap: textures.siniCupBump,
    bumpScale: 0.015,
    roughness: 0.24,
    metalness: 0.01,
    clearcoat: 0.35,
    clearcoatRoughness: 0.2,
  });

  const bunaLiquidMat = new THREE.MeshPhysicalMaterial({
    color: 0x221712,
    roughness: 0.1,
    metalness: 0.06,
    clearcoat: 0.9,
    clearcoatRoughness: 0.08,
  });

  const goldRimMat = new THREE.MeshPhysicalMaterial({
    color: 0xf6cf65,
    emissive: 0x92400e,
    emissiveIntensity: 0.16,
    roughness: 0.16,
    metalness: 0.78,
    clearcoat: 0.92,
    clearcoatRoughness: 0.1,
  });

  const yellowRimMat = new THREE.MeshPhysicalMaterial({
    color: 0xffe600,
    emissive: 0xffd000,
    emissiveIntensity: 0.36,
    roughness: 0.16,
    metalness: 0.02,
    clearcoat: 0.92,
    clearcoatRoughness: 0.09,
    side: THREE.DoubleSide,
  });

  // 1. Stepped porcelain foot ring (matches the short base pedestal in the reference photo)
  const footPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.155, 0.0),
    new THREE.Vector2(0.162, 0.044),
    new THREE.Vector2(0.158, 0.052),
  ];
  const footGeo = new THREE.LatheGeometry(footPts, 28);
  const footMesh = new THREE.Mesh(footGeo, porcelainMat);
  footMesh.position.y = -0.17;
  cupRoot.add(footMesh);

  // 2. Evenly sampled exterior porcelain belly (exact linear UV v=0..1 up to the collar groove)
  const bellyPts: THREE.Vector2[] = [];
  const bellySteps = 10;
  for (let i = 0; i <= bellySteps; i++) {
    const t = i / bellySteps;
    // Smooth outward-curving cup profile matching the wide rounded Ethiopian Sini belly
    const r = 0.158 + Math.pow(t, 0.58) * 0.138;
    const y = 0.052 + t * 0.253;
    bellyPts.push(new THREE.Vector2(r, y));
  }
  const bellyGeo = new THREE.LatheGeometry(bellyPts, 28);
  const bellyMesh = new THREE.Mesh(bellyGeo, decoratedBellyMat);
  bellyMesh.position.y = -0.17;
  cupRoot.add(bellyMesh);

  // 3a. Bold 3x-taller bright sunshine yellow mouth rim band around the full 360-degree radius
  // Wraps seamlessly from the belly seam (y=0.305) over the rounded crest (y=0.368) down to the coffee edge (y=0.330)
  const yellowBandCurve = new THREE.SplineCurve([
    new THREE.Vector2(0.296, 0.305),
    new THREE.Vector2(0.305, 0.314),
    new THREE.Vector2(0.303, 0.322),
    new THREE.Vector2(0.329, 0.348),
    new THREE.Vector2(0.335, 0.357),
    new THREE.Vector2(0.329, 0.366),
    new THREE.Vector2(0.318, 0.368),
    new THREE.Vector2(0.309, 0.362),
    new THREE.Vector2(0.300, 0.346),
    new THREE.Vector2(0.292, 0.330),
  ]);
  const yellowLipPts = yellowBandCurve.getPoints(22);
  const yellowLipGeo = new THREE.LatheGeometry(yellowLipPts, 32);
  yellowLipGeo.computeVertexNormals();
  const yellowLipMesh = new THREE.Mesh(yellowLipGeo, yellowRimMat);
  yellowLipMesh.position.y = -0.17;
  cupRoot.add(yellowLipMesh);

  // 3b. Smooth glazed cream porcelain inner bowl wall below the coffee line
  const innerBowlPts = [
    new THREE.Vector2(0.292, 0.330),
    new THREE.Vector2(0.282, 0.316),
    new THREE.Vector2(0.215, 0.19),
    new THREE.Vector2(0.0, 0.12),
  ];
  const innerBowlGeo = new THREE.LatheGeometry(innerBowlPts, 28);
  const innerBowlMesh = new THREE.Mesh(innerBowlGeo, porcelainMat);
  innerBowlMesh.position.y = -0.17;
  cupRoot.add(innerBowlMesh);

  // 3c. Subtle beveled metallic gold-luster seam ring framing the bottom of the yellow mouth band
  const collarHighlightRing = new THREE.Mesh(new THREE.TorusGeometry(0.297, 0.0065, 8, 32), goldRimMat);
  collarHighlightRing.rotation.x = Math.PI / 2;
  collarHighlightRing.position.y = 0.135;
  cupRoot.add(collarHighlightRing);

  // 4. Glossy dark-roast Buna liquid inside the rim
  const coffee = new THREE.Mesh(new THREE.CircleGeometry(0.292, 24), bunaLiquidMat);
  coffee.rotation.x = -Math.PI / 2;
  coffee.position.y = 0.16;
  cupRoot.add(coffee);

  const baseCupScale = 1.48 * sizeScale;
  cupRoot.scale.setScalar(baseCupScale);
  group.add(cupRoot);
  group.userData.cupRoot = cupRoot;
  group.userData.baseCupScale = baseCupScale;
  group.userData.rimMat = yellowRimMat;
  group.userData.collarMat = goldRimMat;

  // Optional multiplier aura ring & floating "2x" / "3x" indicator sprite (hidden for 1x default)
  const multRingMat = new THREE.MeshBasicMaterial({
    color: 0xef4444,
    transparent: true,
    opacity: 0.78,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const multRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.46 * sizeScale, 0.022 * sizeScale, 8, 28),
    multRingMat,
  );
  multRing.rotation.x = Math.PI / 2;
  multRing.position.y = 0.08 * sizeScale;
  multRing.visible = false;
  group.add(multRing);
  group.userData.multRing = multRing;
  group.userData.multRingMat = multRingMat;

  const multSpriteMat = new THREE.SpriteMaterial({
    transparent: true,
    depthWrite: false,
  });
  const multSprite = new THREE.Sprite(multSpriteMat);
  multSprite.position.set(0, 0.56 * sizeScale, 0);
  multSprite.scale.set(0.44 * sizeScale, 0.44 * sizeScale, 1);
  multSprite.visible = false;
  group.add(multSprite);
  group.userData.multSprite = multSprite;
  group.userData.multSpriteMat = multSpriteMat;
  group.userData.siniMultiplier = 1;

  // 5. Decoupled soft circular drop shadow projected straight onto the road plane below
  if (includeShadow) {
    const shadowMat = new THREE.MeshBasicMaterial({
      map: textures.contactShadowMap,
      transparent: true,
      depthWrite: false,
      opacity: 0.42,
    });
    const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.52 * sizeScale, 20), shadowMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.025 - 0.72;
    group.add(shadow);
    group.userData.shadow = shadow;
  }

  return group;
}

const multiplierBadgeTexCache = new Map<2 | 3, THREE.CanvasTexture>();

function getSiniMultiplierBadgeTexture(mult: 2 | 3): THREE.CanvasTexture | null {
  const existing = multiplierBadgeTexCache.get(mult);
  if (existing) return existing;
  if (typeof document === 'undefined') return null;

  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const fillBg = mult === 2 ? '#b91c1c' : '#1d4ed8';
  const strokeRing = mult === 2 ? '#fca5a5' : '#93c5fd';

  ctx.clearRect(0, 0, 128, 128);
  ctx.beginPath();
  ctx.arc(64, 64, 48, 0, Math.PI * 2);
  ctx.fillStyle = fillBg;
  ctx.fill();
  ctx.lineWidth = 10;
  ctx.strokeStyle = strokeRing;
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 50px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${mult}x`, 64, 66);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  multiplierBadgeTexCache.set(mult, tex);
  return tex;
}

export function applySiniMeshMultiplier(
  group: THREE.Group,
  multiplier: SiniMultiplierValue = 1,
): void {
  const rimMat = group.userData.rimMat as THREE.MeshPhysicalMaterial | undefined;
  const collarMat = group.userData.collarMat as THREE.MeshPhysicalMaterial | undefined;
  const multRing = group.userData.multRing as THREE.Mesh | undefined;
  const multRingMat = group.userData.multRingMat as THREE.MeshBasicMaterial | undefined;
  const multSprite = group.userData.multSprite as THREE.Sprite | undefined;
  const multSpriteMat = group.userData.multSpriteMat as THREE.SpriteMaterial | undefined;

  group.userData.siniMultiplier = multiplier;

  if (multiplier === 2) {
    if (rimMat) {
      rimMat.color.setHex(0xef4444);
      rimMat.emissive.setHex(0xdc2626);
      rimMat.emissiveIntensity = 0.52;
    }
    if (collarMat) {
      collarMat.color.setHex(0xf87171);
      collarMat.emissive.setHex(0x991b1b);
    }
    if (multRing && multRingMat) {
      multRingMat.color.setHex(0xef4444);
      multRing.visible = true;
    }
    if (multSprite && multSpriteMat) {
      const tex = getSiniMultiplierBadgeTexture(2);
      if (tex && multSpriteMat.map !== tex) {
        multSpriteMat.map = tex;
        multSpriteMat.needsUpdate = true;
      }
      multSprite.visible = Boolean(tex);
    }
    return;
  }

  if (multiplier === 3) {
    if (rimMat) {
      rimMat.color.setHex(0x3b82f6);
      rimMat.emissive.setHex(0x2563eb);
      rimMat.emissiveIntensity = 0.54;
    }
    if (collarMat) {
      collarMat.color.setHex(0x60a5fa);
      collarMat.emissive.setHex(0x1e40af);
    }
    if (multRing && multRingMat) {
      multRingMat.color.setHex(0x3b82f6);
      multRing.visible = true;
    }
    if (multSprite && multSpriteMat) {
      const tex = getSiniMultiplierBadgeTexture(3);
      if (tex && multSpriteMat.map !== tex) {
        multSpriteMat.map = tex;
        multSpriteMat.needsUpdate = true;
      }
      multSprite.visible = Boolean(tex);
    }
    return;
  }

  // Default 1x yellow rim
  if (rimMat) {
    rimMat.color.setHex(0xffe600);
    rimMat.emissive.setHex(0xffd000);
    rimMat.emissiveIntensity = 0.36;
  }
  if (collarMat) {
    collarMat.color.setHex(0xf6cf65);
    collarMat.emissive.setHex(0x92400e);
  }
  if (multRing) multRing.visible = false;
  if (multSprite) multSprite.visible = false;
}

export function createSurpriseBoxMesh(textures: WorldTextures): THREE.Group {
  return createAgelgelMesh(textures);
}

export function createRekebotMesh(textures: WorldTextures): THREE.Group {
  const group = new THREE.Group();

  const honeyWoodMat = new THREE.MeshStandardMaterial({
    map: textures.rekebotHoneyWoodMap,
    emissive: 0xd97706,
    emissiveIntensity: 0.28,
    roughness: 0.42,
    metalness: 0.06,
  });

  const mahoganyMat = new THREE.MeshPhysicalMaterial({
    map: textures.rekebotMahoganyWoodMap,
    emissive: 0xb45309,
    emissiveIntensity: 0.2,
    roughness: 0.26,
    metalness: 0.08,
    clearcoat: 0.65,
    clearcoatRoughness: 0.18,
  });

  const carvedRecessMat = new THREE.MeshStandardMaterial({
    color: 0x3b1a0b,
    roughness: 0.72,
    metalness: 0.02,
  });

  const goldRimMat = new THREE.MeshStandardMaterial({
    color: 0xfde047,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.95,
    roughness: 0.2,
    metalness: 0.82,
  });

  // 1. Recessed natural pale honey wood tray deck (centered cleanly)
  const deck = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.055, 0.54), honeyWoodMat);
  deck.position.y = -0.06;
  group.add(deck);

  // Warm golden edge trim framing the tray deck for crisp rim-light definition
  const deckRim = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.022, 0.58), goldRimMat);
  deckRim.position.y = -0.086;
  group.add(deckRim);

  // 2. Four tall Aksumite corner tower posts (legs below + glowing golden finial caps + carved recesses)
  const postGeo = new THREE.BoxGeometry(0.11, 0.62, 0.11);
  const finialGeo = new THREE.SphereGeometry(0.056, 12, 10);
  const nicheGeo = new THREE.BoxGeometry(0.024, 0.045, 0.014);
  const cornerCoords: [number, number][] = [
    [-0.37, 0.27],
    [0.37, 0.27],
    [-0.37, -0.27],
    [0.37, -0.27],
  ];
  for (const [px, pz] of cornerCoords) {
    const post = new THREE.Mesh(postGeo, honeyWoodMat);
    post.position.set(px, 0.05, pz);
    group.add(post);

    const finial = new THREE.Mesh(finialGeo, goldRimMat);
    finial.scale.set(0.95, 1.35, 0.95);
    finial.position.set(px, 0.36, pz);
    group.add(finial);

    // Carved 3-tier double Aksumite window pairs on outward face
    const zFace = pz > 0 ? pz + 0.052 : pz - 0.052;
    for (let tier = 0; tier < 3; tier++) {
      const ny = -0.14 + tier * 0.125;
      for (const nxOff of [-0.022, 0.022]) {
        const niche = new THREE.Mesh(nicheGeo, carvedRecessMat);
        niche.position.set(px + nxOff, ny, zFace);
        group.add(niche);
      }
    }
  }

  // 3. Carved Gondar-castle front facade wall (+Z) with 3 rounded domed towers & central gabled gate
  const frontWall = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.27, 0.055), mahoganyMat);
  frontWall.position.set(0, 0.02, 0.27);
  group.add(frontWall);

  // Pale honey wood base band along bottom of front castle facade
  const frontBase = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.065, 0.062), honeyWoodMat);
  frontBase.position.set(0, -0.095, 0.272);
  group.add(frontBase);

  // Three projecting rounded Gondar castle turrets with domed caps
  const turretXs = [-0.21, -0.065, 0.175];
  const turretGeo = new THREE.CylinderGeometry(0.055, 0.058, 0.3, 12);
  const turretDomeGeo = new THREE.SphereGeometry(0.055, 12, 8);
  for (const tx of turretXs) {
    const turret = new THREE.Mesh(turretGeo, mahoganyMat);
    turret.position.set(tx, 0.03, 0.285);
    group.add(turret);

    const dome = new THREE.Mesh(turretDomeGeo, goldRimMat);
    dome.scale.set(1, 0.85, 0.85);
    dome.position.set(tx, 0.18, 0.285);
    group.add(dome);
  }

  // Central peaked castle gatehouse & arched dark doorway
  const gatehouse = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.28, 0.065), mahoganyMat);
  gatehouse.position.set(0.055, 0.03, 0.282);
  group.add(gatehouse);

  const gable = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.095, 0.075, 4), goldRimMat);
  gable.rotation.y = Math.PI / 4;
  gable.scale.set(1.15, 0.8, 0.5);
  gable.position.set(0.055, 0.185, 0.282);
  group.add(gable);

  const archDoor = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.075, 0.02), carvedRecessMat);
  archDoor.position.set(0.055, -0.06, 0.312);
  group.add(archDoor);

  // 4. Left & right crenellated castle-battlement mahogany side walls
  const sideRailGeo = new THREE.BoxGeometry(0.052, 0.2, 0.46);
  const merlonGeo = new THREE.BoxGeometry(0.054, 0.065, 0.068);
  for (const sx of [-0.37, 0.37]) {
    const sideWall = new THREE.Mesh(sideRailGeo, mahoganyMat);
    sideWall.position.set(sx, 0.005, 0);
    group.add(sideWall);

    for (let m = -2; m <= 2; m++) {
      const merlon = new THREE.Mesh(merlonGeo, mahoganyMat);
      merlon.position.set(sx, 0.125, m * 0.095);
      group.add(merlon);
    }
  }

  // 5. Elevated smooth mahogany back crossbar
  const backBar = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.075, 0.055), mahoganyMat);
  backBar.position.set(0, 0.17, -0.27);
  group.add(backBar);

  // 6. Glowing warm golden rim-light halo ring + additive radial aura
  const rimRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.56, 0.024, 10, 36),
    new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  rimRing.position.y = 0.04;
  rimRing.rotation.x = Math.PI / 2.2;
  group.add(rimRing);

  const glowSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: textures.rekebotGlowMap,
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  glowSprite.position.y = 0.05;
  glowSprite.scale.set(1.95, 1.95, 1);
  group.add(glowSprite);

  group.userData.rimRing = rimRing;
  group.userData.glowSprite = glowSprite;

  // Compact ceremonial silhouette (slightly smaller than before for crisp air readability)
  group.scale.setScalar(1.04);
  return group;
}

/**
 * Builds a composite multi-part 3D Ethiopian woven Sefed (ሰፌድ) tray.
 * Features coiled cream/gold straw face with bold red/green/yellow stripes,
 * segmented multi-color wrapped rim, center coil button, and top hanging loop.
 */
function createSefedTrayGroup(textures?: WorldTextures, radius = 0.44): THREE.Group {
  const tray = new THREE.Group();

  // Woven coiled straw face material (matte straw roughness contrasting with satin rim cords)
  const faceMat = new THREE.MeshStandardMaterial({
    color: textures ? 0xffffff : 0xead8b1,
    map: textures?.sefedPowerUpMap ?? null,
    bumpMap: textures?.sefedPowerUpBump ?? null,
    bumpScale: 0.02,
    emissive: 0x7c2d12,
    emissiveIntensity: 0.14,
    roughness: 0.84,
    metalness: 0.02,
  });

  // Shallow woven edge cylinder gives crisp thickness from grazing side angles
  const edgeMat = new THREE.MeshStandardMaterial({
    color: 0xd4b986,
    roughness: 0.82,
    metalness: 0.02,
  });
  const core = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 0.034, 32), edgeMat);
  core.rotation.x = Math.PI / 2;
  tray.add(core);

  // Front & back circular woven Sefed faces with centered spiral UV mapping
  const faceGeo = new THREE.CircleGeometry(radius, 36);
  const frontFace = new THREE.Mesh(faceGeo, faceMat);
  frontFace.position.z = 0.018;
  tray.add(frontFace);

  const backFace = new THREE.Mesh(faceGeo, faceMat);
  backFace.position.z = -0.018;
  backFace.rotation.y = Math.PI;
  tray.add(backFace);

  // Multi-colored satin-wrapped outer rim segments (crimson, gold, emerald, plum)
  const rimColors = [0xdc2626, 0xfacc15, 0x059669, 0xa21caf];
  const segArc = (Math.PI * 2) / rimColors.length;
  rimColors.forEach((col, idx) => {
    const rimMat = new THREE.MeshStandardMaterial({
      color: col,
      emissive: col,
      emissiveIntensity: 0.18,
      roughness: 0.42,
      metalness: 0.08,
    });
    const seg = new THREE.Mesh(
      new THREE.TorusGeometry(radius, 0.034, 10, 12, segArc + 0.03),
      rimMat,
    );
    seg.rotation.z = idx * segArc;
    tray.add(seg);
  });

  // Raised center button coil on both sides
  const centerMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xd97706,
    emissiveIntensity: 0.35,
    roughness: 0.35,
    metalness: 0.25,
  });
  const centerGeo = new THREE.TorusGeometry(radius * 0.09, 0.014, 8, 16);
  const centerFront = new THREE.Mesh(centerGeo, centerMat);
  centerFront.position.z = 0.022;
  tray.add(centerFront);
  const centerBack = new THREE.Mesh(centerGeo, centerMat);
  centerBack.position.z = -0.022;
  tray.add(centerBack);

  // Small natural braided hanging loop at the top rim (inspired by traditional Sefed trays)
  const loopMat = new THREE.MeshStandardMaterial({
    color: 0xb91c1c,
    roughness: 0.65,
    metalness: 0.04,
  });
  const loop = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.011, 8, 14), loopMat);
  loop.position.set(0, radius + 0.045, 0);
  tray.add(loop);

  return tray;
}

/**
 * Player rig orbiting Sefed (ሰፌድ) protective aura group.
 * Orbits horizontally 360° around the runner's full body with a warm golden-crimson glow.
 */
function createSefedPlayerOrbitGroup(textures?: WorldTextures): THREE.Group {
  const orbitGroup = new THREE.Group();
  const orbitRadius = 0.96;

  // Faint warm golden-crimson protective shell around the player's body
  const shell = new THREE.Mesh(
    new THREE.SphereGeometry(0.92, 20, 14),
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xdc2626,
      emissiveIntensity: 0.32,
      transparent: true,
      opacity: 0.13,
      depthWrite: false,
      roughness: 0.22,
    }),
  );
  orbitGroup.add(shell);

  // Primary horizontal golden halo orbit ring encircling the player
  const outerRing = new THREE.Mesh(
    new THREE.TorusGeometry(orbitRadius, 0.024, 10, 48),
    new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  outerRing.rotation.x = Math.PI / 2;
  orbitGroup.add(outerRing);

  // Secondary inner crimson glowing ring slightly angled for dynamic 3D energy
  const innerRing = new THREE.Mesh(
    new THREE.TorusGeometry(orbitRadius - 0.05, 0.015, 8, 48),
    new THREE.MeshBasicMaterial({
      color: 0xe11d48,
      transparent: true,
      opacity: 0.62,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  innerRing.rotation.x = Math.PI / 2 - 0.18;
  orbitGroup.add(innerRing);

  // Hero woven Sefed tray orbiting horizontally around the player's body at radius 0.96m
  const sefedDisc = createSefedTrayGroup(textures, 0.41);
  sefedDisc.position.set(orbitRadius, 0, 0);
  sefedDisc.rotation.y = Math.PI / 2;
  orbitGroup.add(sefedDisc);

  // Subtle glowing warm crimson-gold spark gem opposite the Sefed for balanced orbit readability
  const trailOrb = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.085, 1),
    new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  trailOrb.position.set(-orbitRadius, 0, 0);
  orbitGroup.add(trailOrb);

  orbitGroup.userData.sefedDisc = sefedDisc;
  orbitGroup.userData.innerRing = innerRing;
  return orbitGroup;
}

export function createPowerUpMesh(type: PowerUpType, textures?: WorldTextures): THREE.Group {
  const group = new THREE.Group();

  if (type === 'buna_magnet') {
    // Tena Adam (Ruta chalepensis / ጤና አዳም) herb sprig with thin gold stroke outline & soft warm glow
    const stemMat = new THREE.MeshStandardMaterial({
      color: 0x6ea352,
      emissive: 0x2f5a22,
      emissiveIntensity: 0.34,
      roughness: 0.62,
      metalness: 0.04,
    });
    const leafMat = new THREE.MeshStandardMaterial({
      color: 0x76a892, // distinctive glaucous blue-green sage foliage
      emissive: 0x3b6e56,
      emissiveIntensity: 0.38,
      roughness: 0.56,
      metalness: 0.05,
    });
    const youngLeafMat = new THREE.MeshStandardMaterial({
      color: 0x93be82, // lighter fresh inner leaves
      emissive: 0x4f7836,
      emissiveIntensity: 0.38,
      roughness: 0.52,
      metalness: 0.04,
    });
    const flowerMat = new THREE.MeshStandardMaterial({
      color: 0xe5d94c, // chartreuse-yellow blossom buds
      emissive: 0xfacc15,
      emissiveIntensity: 0.62,
      roughness: 0.4,
      metalness: 0.08,
    });
    const goldOutlineMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      side: THREE.BackSide,
    });

    const addOutlinedMesh = (
      parent: THREE.Object3D,
      geo: THREE.BufferGeometry,
      mat: THREE.Material,
      pos: [number, number, number],
      rot: [number, number, number],
      scl: [number, number, number],
      outlineFactor = 1.13,
    ) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(pos[0], pos[1], pos[2]);
      m.rotation.set(rot[0], rot[1], rot[2]);
      m.scale.set(scl[0], scl[1], scl[2]);
      parent.add(m);

      const outline = new THREE.Mesh(geo, goldOutlineMat);
      outline.scale.set(outlineFactor, outlineFactor, outlineFactor);
      m.add(outline);
      return m;
    };

    // Sculpted elongated teardrop leaflet geometry (shared across sprig clusters)
    const leafShape = new THREE.Shape();
    leafShape.moveTo(0, -0.02);
    leafShape.bezierCurveTo(0.068, 0.04, 0.072, 0.16, 0, 0.25);
    leafShape.bezierCurveTo(-0.072, 0.16, -0.068, 0.04, 0, -0.02);
    const leafGeo = new THREE.ExtrudeGeometry(leafShape, {
      depth: 0.026,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.007,
      bevelSegments: 1,
      curveSegments: 8,
    });
    leafGeo.translate(0, 0, -0.013);
    leafGeo.computeVertexNormals();

    const stemGeo = new THREE.CylinderGeometry(0.021, 0.032, 0.62, 7);
    const branchGeo = new THREE.CylinderGeometry(0.014, 0.02, 0.3, 6);
    const budGeo = new THREE.SphereGeometry(0.048, 8, 7);

    const herbGroup = new THREE.Group();
    herbGroup.scale.setScalar(1.22);

    // Main central upright stem + two curved side shoots
    addOutlinedMesh(herbGroup, stemGeo, stemMat, [0, -0.05, 0], [0, 0, 0.05], [1, 1, 1], 1.18);
    addOutlinedMesh(herbGroup, branchGeo, stemMat, [-0.12, 0.02, 0.02], [0.1, 0, 0.68], [1, 1, 1], 1.2);
    addOutlinedMesh(herbGroup, branchGeo, stemMat, [0.12, 0.06, -0.02], [-0.1, 0, -0.64], [1, 1, 1], 1.2);

    // Fanned compound lobe clusters characteristic of Ethiopian Tena Adam
    const addLeafCluster = (
      cx: number,
      cy: number,
      cz: number,
      tiltZ: number,
      tiltX: number,
      clusterScale: number,
      mat: THREE.Material,
    ) => {
      const cluster = new THREE.Group();
      cluster.position.set(cx, cy, cz);
      cluster.rotation.set(tiltX, 0, tiltZ);
      cluster.scale.setScalar(clusterScale);

      const lobes: ReadonlyArray<[number, number, number, number, number]> = [
        [0, 0.01, 0, 0, 1.05],
        [-0.01, 0, 0.01, 0.56, 0.88],
        [0.01, 0, -0.01, -0.56, 0.88],
        [-0.015, -0.02, -0.012, 1.08, 0.72],
        [0.015, -0.02, 0.012, -1.08, 0.72],
      ];
      lobes.forEach(([lx, ly, lz, rz, ls], i) => {
        const rx = i % 2 === 0 ? 0.14 : -0.14;
        addOutlinedMesh(cluster, leafGeo, mat, [lx, ly, lz], [rx, 0.18 * (i - 2), rz], [ls, ls, ls], 1.14);
      });
      herbGroup.add(cluster);
    };

    // Lower broad blue-green clusters
    addLeafCluster(-0.22, -0.08, 0.04, 0.76, 0.18, 0.96, leafMat);
    addLeafCluster(0.22, -0.04, -0.04, -0.74, -0.16, 0.96, leafMat);
    addLeafCluster(0, -0.16, 0.09, 0.12, 0.42, 0.85, leafMat);
    addLeafCluster(0, -0.16, -0.09, -0.12, -0.42, 0.85, leafMat);

    // Mid-height fanned sage rosettes
    addLeafCluster(-0.18, 0.14, -0.03, 0.52, -0.22, 0.88, leafMat);
    addLeafCluster(0.18, 0.16, 0.04, -0.5, 0.22, 0.88, leafMat);

    // Fresh bright-green inner crown foliage
    addLeafCluster(0, 0.21, 0.03, 0.1, 0.2, 0.76, youngLeafMat);
    addLeafCluster(0, 0.21, -0.03, -0.1, -0.2, 0.74, youngLeafMat);

    // Tiny golden-yellow blossom clusters crowning the stem tips (matches ref photo 3)
    const blossomCoords: ReadonlyArray<[number, number, number, number]> = [
      [0, 0.36, 0, 1.05],
      [-0.075, 0.33, 0.045, 0.8],
      [0.075, 0.33, -0.04, 0.8],
      [-0.24, 0.15, 0.03, 0.72],
      [0.24, 0.18, -0.02, 0.72],
    ];
    blossomCoords.forEach(([bx, by, bz, bs]) => {
      addOutlinedMesh(herbGroup, budGeo, flowerMat, [bx, by, bz], [0, 0, 0], [bs, bs, bs], 1.18);
    });

    group.add(herbGroup);

    // Subtle soft golden glow halo behind the sprig
    if (textures) {
      const glowSprite = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: textures.moonGlowMap,
          color: 0xfde047,
          transparent: true,
          opacity: 0.42,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      glowSprite.scale.set(1.38, 1.38, 1);
      glowSprite.position.y = 0.06;
      group.add(glowSprite);
    }
  } else if (type === 'jebena_boost') {
    const clayMat = new THREE.MeshStandardMaterial({
      color: 0x1c1917,
      roughness: 0.45,
      metalness: 0.25,
    });
    const wingMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xca8a04,
      emissiveIntensity: 0.45,
      roughness: 0.2,
      metalness: 0.85,
    });
    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 14), clayMat);
    belly.position.y = -0.05;
    group.add(belly);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 0.35, 12), clayMat);
    neck.position.y = 0.28;
    group.add(neck);
    const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, 0.24, 8), clayMat);
    spout.position.set(0.2, 0.12, 0);
    spout.rotation.z = -0.7;
    group.add(spout);
    [-0.34, 0.34].forEach((wx) => {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.1, 0.05), wingMat);
      wing.position.set(wx, 0.05, 0);
      wing.rotation.z = wx > 0 ? 0.35 : -0.35;
      group.add(wing);
    });
  } else {
    // teff_shield: traditional Ethiopian woven Sefed (ሰፌድ)
    const sefedTray = createSefedTrayGroup(textures, 0.44);
    group.add(sefedTray);
  }

  // All 3 power-ups float high in the air with glowing halo ring & ground lane shadow
  const isSefed = type === 'teff_shield';
  const auraColor = isSefed ? 0xf59e0b : 0xfacc15;
  const haloRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.56, 0.024, 10, 32),
    new THREE.MeshBasicMaterial({
      color: auraColor,
      transparent: true,
      opacity: type === 'buna_magnet' ? 0.56 : 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  haloRing.rotation.x = Math.PI / 2.2;
  group.add(haloRing);
  if (isSefed) {
    const crimsonRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.62, 0.014, 8, 32),
      new THREE.MeshBasicMaterial({
        color: 0xe11d48,
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    crimsonRing.rotation.x = Math.PI / 2.2;
    haloRing.add(crimsonRing);
  }
  group.userData.haloRing = haloRing;

  if (textures) {
    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.42, 18),
      new THREE.MeshBasicMaterial({
        map: textures.contactShadowMap,
        transparent: true,
        depthWrite: false,
        opacity: 0.26,
      }),
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.025 - 2.55;
    group.add(shadow);
    group.userData.shadow = shadow;
  }

  return group;
}

// --- Obstacles (Distinct Readable Silhouettes) ---

interface WovenArchVariantMaterials {
  panelFace: THREE.MeshStandardMaterial;
  panelEdge: THREE.MeshStandardMaterial;
  rimMolding: THREE.MeshStandardMaterial;
  heroMedallionFace: THREE.MeshStandardMaterial;
  heroMedallionRim: THREE.MeshStandardMaterial;
}

interface WovenArchSharedCache {
  panelGeo: THREE.ExtrudeGeometry;
  outerRimGeo: THREE.ExtrudeGeometry;
  pierGeo: THREE.CylinderGeometry;
  plinthGeo: THREE.BoxGeometry;
  plinthCapGeo: THREE.BoxGeometry;
  collarGeo: THREE.CylinderGeometry;
  lintelGeo: THREE.BoxGeometry;
  lintelStripGeo: THREE.BoxGeometry;
  finialBaseGeo: THREE.CylinderGeometry;
  finialOrbGeo: THREE.SphereGeometry;
  medallionPuckGeo: THREE.CylinderGeometry;
  medallionFaceGeo: THREE.CircleGeometry;
  medallionRimGeo: THREE.TorusGeometry;
  pierShadowGeo: THREE.CircleGeometry;
  bridgeShadowGeo: THREE.PlaneGeometry;
  woodMat: THREE.MeshStandardMaterial;
  plinthMat: THREE.MeshStandardMaterial;
  brassMat: THREE.MeshStandardMaterial;
  lintelMat: THREE.MeshStandardMaterial;
  variants: [
    WovenArchVariantMaterials,
    WovenArchVariantMaterials,
    WovenArchVariantMaterials,
    WovenArchVariantMaterials,
  ];
}

const wovenArchCacheMap = new WeakMap<WorldTextures, WovenArchSharedCache>();

function normalizePlanarUVs(geo: THREE.BufferGeometry) {
  geo.computeBoundingBox();
  const bb = geo.boundingBox;
  if (!bb) return;
  const width = Math.max(0.0001, bb.max.x - bb.min.x);
  const height = Math.max(0.0001, bb.max.y - bb.min.y);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  if (!pos || !uv) return;
  for (let i = 0; i < pos.count; i++) {
    const u = (pos.getX(i) - bb.min.x) / width;
    const v = (pos.getY(i) - bb.min.y) / height;
    uv.setXY(i, u, v);
  }
  uv.needsUpdate = true;
}

function getWovenArchCache(textures: WorldTextures): WovenArchSharedCache {
  const existing = wovenArchCacheMap.get(textures);
  if (existing) return existing;

  // Inner clear opening = 2.20m wide (-1.10..+1.10) x 1.45m high (0..1.45)
  // Extruded rounded-top panel starts atop lintel at y = 1.54m and arches up to y = 3.18m
  const panelHalfW = 1.14;
  const panelBaseY = 1.54;
  const archSpringY = 2.04;
  const panelShape = new THREE.Shape();
  panelShape.moveTo(-panelHalfW, panelBaseY);
  panelShape.lineTo(panelHalfW, panelBaseY);
  panelShape.lineTo(panelHalfW, archSpringY);
  panelShape.absarc(0, archSpringY, panelHalfW, 0, Math.PI, false);
  panelShape.closePath();

  const panelGeo = new THREE.ExtrudeGeometry(panelShape, {
    depth: 0.34,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.025,
    bevelSegments: 2,
    curveSegments: 20,
  });
  panelGeo.translate(0, 0, -0.17);
  normalizePlanarUVs(panelGeo);
  panelGeo.computeVertexNormals();

  // Raised braided outer arch rim molding surrounding shoulders & crown
  const outerR = 1.24;
  const innerR = 1.11;
  const rimShape = new THREE.Shape();
  rimShape.moveTo(-outerR, panelBaseY - 0.02);
  rimShape.lineTo(-innerR, panelBaseY - 0.02);
  rimShape.lineTo(-innerR, archSpringY);
  rimShape.absarc(0, archSpringY, innerR, Math.PI, 0, true);
  rimShape.lineTo(innerR, panelBaseY - 0.02);
  rimShape.lineTo(outerR, panelBaseY - 0.02);
  rimShape.lineTo(outerR, archSpringY);
  rimShape.absarc(0, archSpringY, outerR, 0, Math.PI, false);
  rimShape.closePath();

  const outerRimGeo = new THREE.ExtrudeGeometry(rimShape, {
    depth: 0.44,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.02,
    bevelSegments: 2,
    curveSegments: 20,
  });
  outerRimGeo.translate(0, 0, -0.22);
  outerRimGeo.computeVertexNormals();

  // 3D conical relief sefed basket medallion (reused across front & back faces)
  const medallionPuckGeo = new THREE.CylinderGeometry(0.84, 1.0, 0.065, 22);
  medallionPuckGeo.rotateX(Math.PI / 2);
  const medallionFaceGeo = new THREE.CircleGeometry(0.85, 22);
  const medallionRimGeo = new THREE.TorusGeometry(0.95, 0.048, 8, 24);

  const edgePalette = [0x1c100a, 0x7c2d12, 0x4a1d3f, 0x3b1f14] as const;
  const rimColors = [0xd99b26, 0xeab308, 0x0e7490, 0xc86428] as const;
  const medRimColors = [0x14532d, 0x7c2d12, 0x581c4f, 0x3b1f14] as const;

  const makeVariant = (idx: 0 | 1 | 2 | 3): WovenArchVariantMaterials => ({
    panelFace: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.wovenArchMaps[idx],
      bumpMap: textures.wovenArchCoilBump,
      bumpScale: 0.045,
      roughness: 0.88,
      metalness: 0.02,
    }),
    panelEdge: new THREE.MeshStandardMaterial({
      color: edgePalette[idx],
      roughness: 0.92,
      metalness: 0.02,
    }),
    rimMolding: new THREE.MeshStandardMaterial({
      color: rimColors[idx],
      bumpMap: textures.wovenArchCoilBump,
      bumpScale: 0.035,
      roughness: 0.86,
      metalness: 0.06,
    }),
    heroMedallionFace: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.wovenArchMedallionMaps[idx],
      bumpMap: textures.wovenArchCoilBump,
      bumpScale: 0.05,
      roughness: 0.84,
      metalness: 0.03,
    }),
    heroMedallionRim: new THREE.MeshStandardMaterial({
      color: medRimColors[idx],
      roughness: 0.88,
      metalness: 0.04,
    }),
  });

  const cache: WovenArchSharedCache = {
    panelGeo,
    outerRimGeo,
    pierGeo: new THREE.CylinderGeometry(0.072, 0.082, 1.48, 8),
    plinthGeo: new THREE.BoxGeometry(0.24, 0.14, 0.44),
    plinthCapGeo: new THREE.BoxGeometry(0.2, 0.06, 0.36),
    collarGeo: new THREE.CylinderGeometry(0.095, 0.105, 0.07, 8),
    lintelGeo: new THREE.BoxGeometry(2.5, 0.14, 0.5),
    lintelStripGeo: new THREE.BoxGeometry(2.52, 0.036, 0.52),
    finialBaseGeo: new THREE.CylinderGeometry(0.09, 0.12, 0.08, 12),
    finialOrbGeo: new THREE.SphereGeometry(0.072, 12, 10),
    medallionPuckGeo,
    medallionFaceGeo,
    medallionRimGeo,
    pierShadowGeo: new THREE.CircleGeometry(0.32, 14),
    bridgeShadowGeo: new THREE.PlaneGeometry(2.35, 0.86),
    woodMat: new THREE.MeshStandardMaterial({
      color: 0x5c3317,
      roughness: 0.64,
      metalness: 0.04,
    }),
    plinthMat: new THREE.MeshStandardMaterial({
      color: 0x3a2417,
      roughness: 0.78,
      metalness: 0.06,
    }),
    brassMat: new THREE.MeshStandardMaterial({
      color: 0xd99b26,
      roughness: 0.38,
      metalness: 0.72,
    }),
    lintelMat: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.tibebMap,
      roughness: 0.76,
      metalness: 0.04,
    }),
    variants: [makeVariant(0), makeVariant(1), makeVariant(2), makeVariant(3)],
  };

  wovenArchCacheMap.set(textures, cache);
  return cache;
}

export function createObstacleMesh(
  kind: ObstacleKind,
  textures: WorldTextures,
  archVariant = 0,
): THREE.Group {
  const group = new THREE.Group();

  const shadowMat = new THREE.MeshBasicMaterial({
    map: textures.contactShadowMap,
    transparent: true,
    depthWrite: false,
    opacity: 0.5,
  });

  if (kind === 'market_cart') {
    // Low jumpable spice cart (~0.95m tall)
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.8 });
    const sackRedMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.9 });
    const sackGoldMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.9 });
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.7 });

    const bed = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.22, 1.1), woodMat);
    bed.position.y = 0.45;
    bed.castShadow = true;
    group.add(bed);

    [-0.78, 0.78].forEach((wx) => {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.12, 14), wheelMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(wx, 0.32, 0);
      wheel.castShadow = true;
      group.add(wheel);
    });

    const sack1 = new THREE.Mesh(new THREE.SphereGeometry(0.34, 12, 10), sackRedMat);
    sack1.scale.set(1.1, 0.8, 0.95);
    sack1.position.set(-0.38, 0.74, 0);
    sack1.castShadow = true;
    group.add(sack1);

    const sack2 = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), sackGoldMat);
    sack2.scale.set(1.1, 0.85, 0.95);
    sack2.position.set(0.38, 0.74, 0);
    sack2.castShadow = true;
    group.add(sack2);

    const shadow = new THREE.Mesh(new THREE.CircleGeometry(1.05, 16), shadowMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.02;
    group.add(shadow);
  } else if (kind === 'woven_arch') {
    // Sculptural 3D Ethiopian sefed woven arch gate (2.20m clear width x 1.45m clear slide height)
    const cache = getWovenArchCache(textures);
    const initialVariant = cache.variants[((archVariant % 4) + 4) % 4];

    // Extruded beveled rounded-top arch panel (front/back faces + woven edge)
    const panel = new THREE.Mesh(cache.panelGeo, [
      initialVariant.panelFace,
      initialVariant.panelEdge,
    ]);
    panel.castShadow = true;
    panel.receiveShadow = true;
    group.add(panel);

    // Thick raised braided outer arch rim molding
    const outerRim = new THREE.Mesh(cache.outerRimGeo, initialVariant.rimMolding);
    outerRim.castShadow = true;
    outerRim.receiveShadow = true;
    group.add(outerRim);

    // Underside slide-line lintel beam (exact bottom clearance at y = 1.45m)
    const lintel = new THREE.Mesh(cache.lintelGeo, cache.lintelMat);
    lintel.position.y = 1.52;
    lintel.castShadow = true;
    group.add(lintel);

    const lowerBrassStrip = new THREE.Mesh(cache.lintelStripGeo, cache.brassMat);
    lowerBrassStrip.position.y = 1.468;
    group.add(lowerBrassStrip);

    // Carved mahogany side piers + stepped grounded plinths + brass collars (inner edge = ±1.10m)
    ([-1.18, 1.18] as const).forEach((px) => {
      const pier = new THREE.Mesh(cache.pierGeo, cache.woodMat);
      pier.position.set(px, 0.74, 0);
      pier.castShadow = true;
      group.add(pier);

      const plinth = new THREE.Mesh(cache.plinthGeo, cache.plinthMat);
      plinth.position.set(px, 0.07, 0);
      plinth.castShadow = true;
      group.add(plinth);

      const plinthCap = new THREE.Mesh(cache.plinthCapGeo, cache.woodMat);
      plinthCap.position.set(px, 0.17, 0);
      group.add(plinthCap);

      const brassCollar = new THREE.Mesh(cache.collarGeo, cache.brassMat);
      brassCollar.position.set(px, 1.42, 0);
      group.add(brassCollar);

      const pShadow = new THREE.Mesh(cache.pierShadowGeo, shadowMat);
      pShadow.rotation.x = -Math.PI / 2;
      pShadow.position.set(px, 0.018, 0);
      group.add(pShadow);
    });

    // Subtle bridge shadow beneath opening to ground the portal visually
    const bridgeShadowMat = new THREE.MeshBasicMaterial({
      map: textures.contactShadowMap,
      transparent: true,
      depthWrite: false,
      opacity: 0.24,
    });
    const bridgeShadow = new THREE.Mesh(cache.bridgeShadowGeo, bridgeShadowMat);
    bridgeShadow.rotation.x = -Math.PI / 2;
    bridgeShadow.position.y = 0.015;
    group.add(bridgeShadow);

    // Traditional brass crown finial perched on apex
    const finialBase = new THREE.Mesh(cache.finialBaseGeo, cache.woodMat);
    finialBase.position.y = 3.29;
    group.add(finialBase);
    const finialOrb = new THREE.Mesh(cache.finialOrbGeo, cache.brassMat);
    finialOrb.position.y = 3.39;
    group.add(finialOrb);

    // 3D relief sefed woven basket medallions mounted symmetrically on front (+Z) & back (-Z)
    const medPucks: THREE.Mesh[] = [];
    const medFaces: THREE.Mesh[] = [];
    const medRims: THREE.Mesh[] = [];
    const medallionSpecs: ReadonlyArray<{ x: number; y: number; r: number; depthOffset: number }> = [
      { x: 0, y: 2.28, r: 0.44, depthOffset: 0.036 },
      { x: -0.7, y: 1.98, r: 0.26, depthOffset: 0.03 },
      { x: 0.7, y: 1.98, r: 0.26, depthOffset: 0.03 },
      { x: -0.46, y: 2.68, r: 0.2, depthOffset: 0.026 },
      { x: 0.46, y: 2.68, r: 0.2, depthOffset: 0.026 },
    ];

    ([1, -1] as const).forEach((dir) => {
      const baseZ = dir * 0.205;
      medallionSpecs.forEach((spec, sIdx) => {
        const medGroup = new THREE.Group();
        medGroup.position.set(spec.x, spec.y, baseZ + dir * spec.depthOffset);
        medGroup.scale.set(spec.r, spec.r, spec.r * 1.45);
        if (dir === -1) medGroup.rotation.y = Math.PI;

        const puck = new THREE.Mesh(cache.medallionPuckGeo, initialVariant.heroMedallionRim);
        medGroup.add(puck);
        medPucks.push(puck);

        const faceMat =
          sIdx === 0
            ? initialVariant.heroMedallionFace
            : cache.variants[(archVariant + sIdx) % 4].heroMedallionFace;
        const face = new THREE.Mesh(cache.medallionFaceGeo, faceMat);
        face.position.z = 0.035;
        medGroup.add(face);
        medFaces.push(face);

        const rim = new THREE.Mesh(cache.medallionRimGeo, initialVariant.rimMolding);
        rim.position.z = 0.008;
        medGroup.add(rim);
        medRims.push(rim);

        group.add(medGroup);
      });
    });

    // Zero-GC variant swap hook invoked when world loop pulls an arch from the pool
    group.userData.applyArchVariant = (nextIdx: number) => {
      const safeIdx = ((Math.floor(nextIdx) % 4) + 4) % 4;
      const v = cache.variants[safeIdx];
      panel.material = [v.panelFace, v.panelEdge];
      outerRim.material = v.rimMolding;
      for (let i = 0; i < medPucks.length; i++) {
        medPucks[i].material = v.heroMedallionRim;
        medRims[i].material = v.rimMolding;
        const sIdx = i % medallionSpecs.length;
        // Variant 0 (collage) mixes colorful accent medallions across the flanking reliefs
        const faceVariantIdx = safeIdx === 0 ? (safeIdx + sIdx) % 4 : safeIdx;
        medFaces[i].material = cache.variants[faceVariantIdx].heroMedallionFace;
      }
    };
  } else if (kind === 'stacked_burlap') {
    return createStackedBurlapObstacle(textures, archVariant);
  } else {
    // bajaj_parked: Detailed blue & black Bajaj RE 3-wheeler matching the reference photo (facing +Z toward player)
    const bluePaintMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: textures.bajajBodyMap,
      roughness: 0.28,
      metalness: 0.14,
      clearcoat: 0.72,
      clearcoatRoughness: 0.22,
    });
    const blueSolidMat = new THREE.MeshPhysicalMaterial({
      color: 0x007ad0,
      roughness: 0.25,
      metalness: 0.14,
      clearcoat: 0.78,
      clearcoatRoughness: 0.18,
    });
    const matteBlackPlasticMat = new THREE.MeshStandardMaterial({
      color: 0x1c2026,
      roughness: 0.78,
      metalness: 0.08,
    });
    const maskFaceMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.bajajMaskMap,
      roughness: 0.72,
      metalness: 0.12,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const canvasRoofMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.bajajCanvasMap,
      bumpMap: textures.bajajCanvasBump,
      bumpScale: 0.018,
      roughness: 0.94,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });
    const seatVinylMat = new THREE.MeshStandardMaterial({
      color: 0x17191c,
      roughness: 0.68,
      metalness: 0.04,
    });
    const tireRubberMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.bajajTireTreadMap,
      roughness: 0.88,
      metalness: 0.03,
    });
    const rimFaceMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.bajajRimMap,
      roughness: 0.34,
      metalness: 0.62,
    });
    const chromeMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.16,
      metalness: 0.92,
    });
    const windshieldMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: textures.bajajWindshieldMap,
      transparent: true,
      opacity: 0.95,
      roughness: 0.08,
      metalness: 0.05,
      clearcoat: 1.0,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const headlightLensMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.bajajHeadlightMap,
      emissive: 0xfef3c7,
      emissiveMap: textures.bajajHeadlightMap,
      emissiveIntensity: 0.62,
      roughness: 0.14,
      metalness: 0.28,
    });
    const blinkerLensMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.bajajBlinkerMap,
      emissive: 0xf59e0b,
      emissiveMap: textures.bajajBlinkerMap,
      emissiveIntensity: 0.95,
      roughness: 0.2,
      metalness: 0.05,
    });
    const tailLightMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      emissive: 0xef4444,
      emissiveIntensity: 0.75,
      roughness: 0.25,
    });

    // Helper: create a rounded rectangular extrusion centered on X, Y, Z
    const makeRoundedShape = (w: number, h: number, r: number) => {
      const s = new THREE.Shape();
      const hw = w / 2;
      const hh = h / 2;
      s.moveTo(-hw + r, -hh);
      s.lineTo(hw - r, -hh);
      s.quadraticCurveTo(hw, -hh, hw, -hh + r);
      s.lineTo(hw, hh - r);
      s.quadraticCurveTo(hw, hh, hw - r, hh);
      s.lineTo(-hw + r, hh);
      s.quadraticCurveTo(-hw, hh, -hw, hh - r);
      s.lineTo(-hw, -hh + r);
      s.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
      return s;
    };

    // --- 1. Undercarriage Floorboard & Step-In Bay ---
    const floorPan = new THREE.Mesh(
      new THREE.BoxGeometry(1.66, 0.11, 2.74),
      matteBlackPlasticMat,
    );
    floorPan.position.set(0, 0.45, -0.14);
    floorPan.castShadow = true;
    floorPan.receiveShadow = true;
    group.add(floorPan);

    // Subtle blue step sills along open passenger doorways
    for (const side of [-1, 1]) {
      const sill = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.14, 1.06), blueSolidMat);
      sill.position.set(side * 0.80, 0.51, 0.06);
      group.add(sill);

      // Ribbed rubber step pad
      const stepPad = new THREE.Mesh(
        new THREE.BoxGeometry(0.16, 0.03, 0.88),
        matteBlackPlasticMat,
      );
      stepPad.position.set(side * 0.72, 0.52, 0.06);
      group.add(stepPad);
    }

    // --- 2. Lower Sculpted Blue Front Apron & Cowling (with central arch clearing front wheel & fender) ---
    const apronShape = new THREE.Shape();
    apronShape.moveTo(-0.70, 0.0);
    apronShape.quadraticCurveTo(-0.78, 0.14, -0.84, 0.52);
    apronShape.lineTo(-0.86, 1.02);
    apronShape.quadraticCurveTo(-0.86, 1.12, -0.74, 1.14);
    apronShape.lineTo(0.74, 1.14);
    apronShape.quadraticCurveTo(0.86, 1.12, 0.86, 1.02);
    apronShape.lineTo(0.84, 0.52);
    apronShape.quadraticCurveTo(0.78, 0.14, 0.70, 0.0);
    apronShape.lineTo(0.32, 0.0);
    apronShape.quadraticCurveTo(0.28, 0.36, 0, 0.38);
    apronShape.quadraticCurveTo(-0.28, 0.36, -0.32, 0.0);
    apronShape.closePath();

    const apronGeo = new THREE.ExtrudeGeometry(apronShape, {
      depth: 0.38,
      bevelEnabled: true,
      bevelThickness: 0.055,
      bevelSize: 0.045,
      bevelSegments: 3,
      curveSegments: 12,
    });
    const frontApron = new THREE.Mesh(apronGeo, blueSolidMat);
    frontApron.position.set(0, 0.52, 0.96);
    frontApron.castShadow = true;
    frontApron.receiveShadow = true;
    group.add(frontApron);

    // Rounded vertical side cheek fairings wrapping back to door jambs
    for (const side of [-1, 1]) {
      const cheek = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 1.06, 0.60),
        bluePaintMat,
      );
      cheek.position.set(side * 0.78, 1.04, 0.84);
      cheek.castShadow = true;
      group.add(cheek);

      // Molded lower curved lip flanking the front wheel arch
      const cheekArch = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.24, 0.16, 12, 1, false, 0, Math.PI),
        blueSolidMat,
      );
      cheekArch.rotation.z = Math.PI / 2;
      cheekArch.position.set(side * 0.70, 0.58, 1.14);
      group.add(cheekArch);
    }

    // Blue cowl shelf below windshield (holds amber blinkers & washer dots)
    const cowlShelf = new THREE.Mesh(
      new THREE.BoxGeometry(1.74, 0.14, 0.48),
      blueSolidMat,
    );
    cowlShelf.position.set(0, 1.60, 1.24);
    cowlShelf.castShadow = true;
    group.add(cowlShelf);

    // Two tiny silver windshield-washer dots above the RE mask (exact photo detail)
    for (const wx of [-0.06, 0.06]) {
      const washerDot = new THREE.Mesh(
        new THREE.SphereGeometry(0.018, 8, 8),
        chromeMat,
      );
      washerDot.position.set(wx, 1.50, 1.48);
      group.add(washerDot);
    }

    // --- 3. Sculpted Matte-Black Front Mask, RE Badge & Twin Headlights ---
    const maskShape = new THREE.Shape();
    maskShape.moveTo(-0.34, -0.26);
    maskShape.quadraticCurveTo(-0.46, -0.06, -0.68, -0.02);
    maskShape.quadraticCurveTo(-0.84, 0.02, -0.84, 0.18);
    maskShape.lineTo(-0.84, 0.30);
    maskShape.quadraticCurveTo(-0.82, 0.44, -0.64, 0.44);
    maskShape.lineTo(-0.28, 0.42);
    maskShape.quadraticCurveTo(0, 0.36, 0.28, 0.42);
    maskShape.lineTo(0.64, 0.44);
    maskShape.quadraticCurveTo(0.82, 0.44, 0.84, 0.30);
    maskShape.lineTo(0.84, 0.18);
    maskShape.quadraticCurveTo(0.84, 0.02, 0.68, -0.02);
    maskShape.quadraticCurveTo(0.46, -0.06, 0.34, -0.26);
    maskShape.quadraticCurveTo(0, -0.34, -0.34, -0.26);

    const maskGeo = new THREE.ExtrudeGeometry(maskShape, {
      depth: 0.14,
      bevelEnabled: true,
      bevelThickness: 0.035,
      bevelSize: 0.03,
      bevelSegments: 3,
      curveSegments: 12,
    });
    const noseMask = new THREE.Mesh(maskGeo, matteBlackPlasticMat);
    noseMask.position.set(0, 1.06, 1.38);
    noseMask.castShadow = true;
    group.add(noseMask);

    // Crisp RE emblem & horizontal cooling louver faceplate (prevents ExtrudeGeometry UV stretch)
    const reBadgePlate = new THREE.Mesh(
      new THREE.PlaneGeometry(0.64, 0.48),
      maskFaceMat,
    );
    reBadgePlate.position.set(0, 1.13, 1.562);
    group.add(reBadgePlate);

    // Twin round headlights with chrome trim rings & soft warm halos
    for (const side of [-1, 1]) {
      const hx = side * 0.52;
      const hy = 1.27;
      const hz = 1.565;

      const housing = new THREE.Mesh(
        new THREE.CylinderGeometry(0.185, 0.195, 0.07, 20),
        matteBlackPlasticMat,
      );
      housing.rotation.x = Math.PI / 2;
      housing.position.set(hx, hy, hz - 0.025);
      group.add(housing);

      const chromeBezel = new THREE.Mesh(
        new THREE.TorusGeometry(0.162, 0.018, 10, 24),
        chromeMat,
      );
      chromeBezel.position.set(hx, hy, hz + 0.008);
      group.add(chromeBezel);

      const lens = new THREE.Mesh(
        new THREE.CircleGeometry(0.155, 22),
        headlightLensMat,
      );
      lens.position.set(hx, hy, hz + 0.012);
      group.add(lens);

      const halo = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: textures.lampGlowMap,
          color: 0xfef08a,
          transparent: true,
          opacity: 0.42,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      halo.position.set(hx, hy, hz + 0.14);
      halo.scale.set(0.88, 0.88, 1);
      group.add(halo);
    }

    // Subtle amber rectangular turn-signal blinkers at front cowl corners
    for (const side of [-1, 1]) {
      const blinkerFrame = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.115, 0.08),
        matteBlackPlasticMat,
      );
      blinkerFrame.position.set(side * 0.60, 1.575, 1.46);
      group.add(blinkerFrame);

      const blinkerLens = new THREE.Mesh(
        new THREE.PlaneGeometry(0.285, 0.085),
        blinkerLensMat,
      );
      blinkerLens.position.set(side * 0.60, 1.575, 1.503);
      group.add(blinkerLens);

      const blinkerHalo = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: textures.lampGlowMap,
          color: 0xf59e0b,
          transparent: true,
          opacity: 0.34,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      blinkerHalo.position.set(side * 0.60, 1.575, 1.58);
      blinkerHalo.scale.set(0.46, 0.28, 1);
      group.add(blinkerHalo);
    }

    // --- 4. Rear Sculpted Blue Quarter Body & Tail Bumper ---
    const rearBody = new THREE.Mesh(
      new THREE.BoxGeometry(1.78, 0.98, 1.12),
      bluePaintMat,
    );
    rearBody.position.set(0, 0.98, -0.96);
    rearBody.castShadow = true;
    rearBody.receiveShadow = true;
    group.add(rearBody);

    // Tapered rear rounded back panel (engine cover hatch)
    const rearHatch = new THREE.Mesh(
      new THREE.BoxGeometry(1.66, 0.86, 0.16),
      bluePaintMat,
    );
    rearHatch.position.set(0, 0.98, -1.56);
    rearHatch.castShadow = true;
    group.add(rearHatch);

    // Black rear bumper strip & twin red tail lamps
    const rearBumper = new THREE.Mesh(
      new THREE.BoxGeometry(1.80, 0.12, 0.14),
      matteBlackPlasticMat,
    );
    rearBumper.position.set(0, 0.56, -1.62);
    group.add(rearBumper);

    for (const side of [-1, 1]) {
      const tail = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 0.11, 0.06),
        tailLightMat,
      );
      tail.position.set(side * 0.62, 0.88, -1.64);
      group.add(tail);
    }

    // Side structural waist trim connecting front cheeks to rear body
    for (const side of [-1, 1]) {
      const dividerBar = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, 0.065, 1.02),
        blueSolidMat,
      );
      dividerBar.position.set(side * 0.78, 1.24, 0.06);
      group.add(dividerBar);
    }

    // --- 5. Open Cabin Interior (Visible Through Clear Windshield & Sides) ---
    // Interior dashboard console
    const dash = new THREE.Mesh(
      new THREE.BoxGeometry(1.48, 0.24, 0.28),
      matteBlackPlasticMat,
    );
    dash.position.set(0, 1.48, 1.05);
    group.add(dash);

    // Steering column + handlebars
    const steerCol = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.055, 0.65, 10),
      matteBlackPlasticMat,
    );
    steerCol.position.set(0, 1.18, 1.08);
    steerCol.rotation.x = 0.25;
    group.add(steerCol);

    const handlebar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.025, 0.72, 10),
      matteBlackPlasticMat,
    );
    handlebar.rotation.z = Math.PI / 2;
    handlebar.position.set(0, 1.50, 0.98);
    group.add(handlebar);

    // Driver seat + solid support pedestal connecting cleanly to floorboard
    const driverPedestal = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.34, 0.28),
      matteBlackPlasticMat,
    );
    driverPedestal.position.set(0, 0.65, 0.34);
    group.add(driverPedestal);

    const driverSeat = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.12, 0.44),
      seatVinylMat,
    );
    driverSeat.position.set(0, 0.84, 0.36);
    group.add(driverSeat);

    const driverBack = new THREE.Mesh(
      new THREE.BoxGeometry(0.44, 0.42, 0.10),
      seatVinylMat,
    );
    driverBack.position.set(0, 1.08, 0.16);
    driverBack.rotation.x = -0.12;
    group.add(driverBack);

    // Horizontal blue partition rail behind driver
    const partitionBar = new THREE.Mesh(
      new THREE.BoxGeometry(1.48, 0.07, 0.07),
      blueSolidMat,
    );
    partitionBar.position.set(0, 1.24, 0.06);
    group.add(partitionBar);

    const partitionPanel = new THREE.Mesh(
      new THREE.BoxGeometry(1.46, 0.62, 0.06),
      blueSolidMat,
    );
    partitionPanel.position.set(0, 0.84, 0.06);
    group.add(partitionPanel);

    // Rear passenger wide bench seat & tall padded backrest
    const rearBench = new THREE.Mesh(
      new THREE.BoxGeometry(1.56, 0.16, 0.56),
      seatVinylMat,
    );
    rearBench.position.set(0, 0.88, -0.84);
    group.add(rearBench);

    const rearBackrest = new THREE.Mesh(
      new THREE.BoxGeometry(1.54, 0.78, 0.14),
      seatVinylMat,
    );
    rearBackrest.position.set(0, 1.32, -1.16);
    rearBackrest.rotation.x = -0.12;
    group.add(rearBackrest);

    // --- 6. Windshield Frame, Clear Glass, Wiper & Twin Round Mirrors ---
    const wsGroup = new THREE.Group();
    wsGroup.position.set(0, 2.06, 1.29);
    wsGroup.rotation.x = -0.09;
    group.add(wsGroup);

    // Blue A-pillar perimeter frame with rounded corners + window cutout
    const wsFrameShape = makeRoundedShape(1.74, 0.98, 0.14);
    const wsHole = makeRoundedShape(1.48, 0.76, 0.09);
    wsFrameShape.holes.push(wsHole);
    const wsFrameGeo = new THREE.ExtrudeGeometry(wsFrameShape, {
      depth: 0.14,
      bevelEnabled: true,
      bevelThickness: 0.025,
      bevelSize: 0.025,
      bevelSegments: 2,
      curveSegments: 10,
    });
    const wsFrame = new THREE.Mesh(wsFrameGeo, blueSolidMat);
    wsFrame.position.z = -0.07;
    wsFrame.castShadow = true;
    wsGroup.add(wsFrame);

    // Clear tinted windshield glass with black rubber gasket & green corner sticker
    const wsGlass = new THREE.Mesh(
      new THREE.PlaneGeometry(1.52, 0.80),
      windshieldMat,
    );
    wsGlass.position.z = 0.068;
    wsGlass.renderOrder = 4;
    wsGroup.add(wsGlass);

    // Single diagonal black windshield wiper mounted at bottom center-left
    const wiperPivot = new THREE.Group();
    wiperPivot.position.set(-0.24, -0.37, 0.095);
    wiperPivot.rotation.z = -0.82;
    wsGroup.add(wiperPivot);

    const pivotCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.036, 0.035, 10),
      matteBlackPlasticMat,
    );
    pivotCap.rotation.x = Math.PI / 2;
    wiperPivot.add(pivotCap);

    const wiperArm = new THREE.Mesh(
      new THREE.BoxGeometry(0.022, 0.48, 0.018),
      matteBlackPlasticMat,
    );
    wiperArm.position.set(0, 0.24, 0.008);
    wiperPivot.add(wiperArm);

    const wiperBlade = new THREE.Mesh(
      new THREE.BoxGeometry(0.032, 0.46, 0.024),
      matteBlackPlasticMat,
    );
    wiperBlade.position.set(0, 0.56, 0.014);
    wiperPivot.add(wiperBlade);

    // Twin round black side mirrors on curved tubular stalks
    for (const side of [-1, 1]) {
      const stalkCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.84, 2.02, 1.32),
        new THREE.Vector3(side * 0.99, 2.10, 1.35),
        new THREE.Vector3(side * 1.01, 2.28, 1.34),
      ]);
      const stalk = new THREE.Mesh(
        new THREE.TubeGeometry(stalkCurve, 10, 0.016, 8, false),
        matteBlackPlasticMat,
      );
      group.add(stalk);

      const mirrorHead = new THREE.Mesh(
        new THREE.CylinderGeometry(0.115, 0.105, 0.045, 16),
        matteBlackPlasticMat,
      );
      mirrorHead.rotation.x = Math.PI / 2;
      mirrorHead.rotation.y = side * -0.18;
      mirrorHead.position.set(side * 1.01, 2.34, 1.33);
      mirrorHead.castShadow = true;
      group.add(mirrorHead);

      const mirrorGlass = new THREE.Mesh(
        new THREE.CircleGeometry(0.092, 14),
        chromeMat,
      );
      mirrorGlass.rotation.y = Math.PI + side * -0.18;
      mirrorGlass.position.set(side * 1.01, 2.34, 1.305);
      group.add(mirrorGlass);
    }

    // --- 7. Matte-Black Soft-Top Canvas Canopy (Exact Photo Profile) ---
    // Extruded arched roof profile running front-to-back along Z
    const roofProfile = new THREE.Shape();
    roofProfile.moveTo(-0.88, 0.0);
    roofProfile.quadraticCurveTo(-0.82, 0.22, -0.45, 0.24);
    roofProfile.lineTo(0.45, 0.24);
    roofProfile.quadraticCurveTo(0.82, 0.22, 0.88, 0.0);
    roofProfile.lineTo(0.88, -0.09);
    roofProfile.quadraticCurveTo(0.45, -0.06, -0.88, -0.09);
    roofProfile.closePath();

    const roofGeo = new THREE.ExtrudeGeometry(roofProfile, {
      depth: 2.80,
      bevelEnabled: true,
      bevelThickness: 0.05,
      bevelSize: 0.04,
      bevelSegments: 2,
      curveSegments: 10,
    });
    const canvasRoof = new THREE.Mesh(roofGeo, canvasRoofMat);
    canvasRoof.position.set(0, 2.53, -1.48);
    canvasRoof.castShadow = true;
    group.add(canvasRoof);

    // Side upper canopy valance drapes + thin hanging interior side straps
    for (const side of [-1, 1]) {
      const valance = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, 0.22, 2.74),
        canvasRoofMat,
      );
      valance.position.set(side * 0.87, 2.45, -0.08);
      group.add(valance);

      // Vertical fabric side curtains closing the rear quarter corners
      const rearCurtain = new THREE.Mesh(
        new THREE.BoxGeometry(0.07, 1.06, 0.72),
        canvasRoofMat,
      );
      rearCurtain.position.set(side * 0.87, 2.00, -1.16);
      rearCurtain.castShadow = true;
      group.add(rearCurtain);

      // Subtle hanging canvas tie-down straps visible through the open sides
      for (const sz of [0.32, -0.26]) {
        const strap = new THREE.Mesh(
          new THREE.BoxGeometry(0.02, 0.44, 0.045),
          matteBlackPlasticMat,
        );
        strap.position.set(side * 0.80, 2.22, sz);
        strap.rotation.z = side * 0.08;
        group.add(strap);
      }

      // Slim steel canopy support B-pillars
      const bPillar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.022, 0.022, 1.24, 8),
        matteBlackPlasticMat,
      );
      bPillar.position.set(side * 0.80, 1.84, 0.08);
      group.add(bPillar);
    }

    // Rear canvas back panel with wide rectangular window cutout (offset flush cleanly above rear body)
    const backCurtainShape = makeRoundedShape(1.78, 1.08, 0.08);
    const rearWinHole = makeRoundedShape(1.06, 0.44, 0.08);
    backCurtainShape.holes.push(rearWinHole);
    const backCurtainGeo = new THREE.ExtrudeGeometry(backCurtainShape, {
      depth: 0.08,
      bevelEnabled: false,
      curveSegments: 8,
    });
    const backCurtain = new THREE.Mesh(backCurtainGeo, canvasRoofMat);
    backCurtain.position.set(0, 2.01, -1.555);
    backCurtain.castShadow = true;
    group.add(backCurtain);

    // --- 8. Curved Blue Wheel Fenders, Black Mudflaps & 3 Detailed Wheels ---
    const createWheel = (wx: number, wz: number, isFront: boolean) => {
      const wheelGroup = new THREE.Group();
      const radius = 0.37;
      const width = isFront ? 0.25 : 0.23;
      wheelGroup.position.set(wx, radius, wz);

      // Ribbed rubber tire barrel
      const tireDrum = new THREE.Mesh(
        new THREE.CylinderGeometry(radius, radius, width, 24, 1, true),
        tireRubberMat,
      );
      tireDrum.rotation.z = Math.PI / 2;
      tireDrum.castShadow = true;
      wheelGroup.add(tireDrum);

      // Sidewall + pressed silver steel rim faces
      for (const faceSide of [-1, 1]) {
        const face = new THREE.Mesh(
          new THREE.CircleGeometry(radius, 24),
          rimFaceMat,
        );
        face.rotation.y = faceSide === 1 ? Math.PI / 2 : -Math.PI / 2;
        face.position.x = faceSide * (width / 2);
        wheelGroup.add(face);
      }

      // Metallic center bearing cap protrusion
      const hubCap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.055, 0.06, width + 0.04, 12),
        chromeMat,
      );
      hubCap.rotation.z = Math.PI / 2;
      wheelGroup.add(hubCap);

      group.add(wheelGroup);
    };

    // Single front wheel + curved blue fender + black fork + mudflap
    createWheel(0, 1.38, true);

    const frontFork = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.045, 0.42, 10),
      matteBlackPlasticMat,
    );
    frontFork.position.set(0, 0.66, 1.30);
    frontFork.rotation.x = 0.14;
    group.add(frontFork);

    // Build arched fender geometry rotated so open barrel runs along X and arch domes over +Y
    const fenderMat = blueSolidMat.clone();
    fenderMat.side = THREE.DoubleSide;

    const frontFenderGeo = new THREE.CylinderGeometry(
      0.46,
      0.46,
      0.38,
      20,
      1,
      true,
      0.04,
      Math.PI * 0.92,
    );
    frontFenderGeo.rotateZ(Math.PI / 2);
    const frontFender = new THREE.Mesh(frontFenderGeo, fenderMat);
    frontFender.position.set(0, 0.39, 1.38);
    frontFender.castShadow = true;
    group.add(frontFender);

    // Rounded blue front fender end caps/lips for solid sculpted silhouette
    const frontLip = new THREE.Mesh(
      new THREE.TorusGeometry(0.455, 0.025, 8, 20, Math.PI * 0.92),
      blueSolidMat,
    );
    frontLip.rotation.y = Math.PI / 2;
    frontLip.rotation.z = 0.04;
    frontLip.position.set(0.18, 0.39, 1.38);
    group.add(frontLip);
    const frontLipR = frontLip.clone();
    frontLipR.position.x = -0.18;
    group.add(frontLipR);

    // Flared black rubber mudflap behind front wheel
    const frontMudflap = new THREE.Mesh(
      new THREE.BoxGeometry(0.38, 0.32, 0.03),
      matteBlackPlasticMat,
    );
    frontMudflap.position.set(0, 0.25, 0.92);
    frontMudflap.rotation.x = 0.26;
    group.add(frontMudflap);

    // Rear left & right wheels + arched blue fenders + black mudflaps
    const rearFenderGeo = new THREE.CylinderGeometry(
      0.45,
      0.45,
      0.30,
      18,
      1,
      true,
      0.06,
      Math.PI * 0.88,
    );
    rearFenderGeo.rotateZ(Math.PI / 2);

    for (const side of [-1, 1]) {
      const rx = side * 0.82;
      const rz = -1.06;
      createWheel(rx, rz, false);

      // Rear fender flare hugging wheel top
      const rearFender = new THREE.Mesh(rearFenderGeo, fenderMat);
      rearFender.position.set(rx, 0.40, rz);
      rearFender.castShadow = true;
      group.add(rearFender);

      // Black rear mudflap
      const rearMudflap = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.28, 0.03),
        matteBlackPlasticMat,
      );
      rearMudflap.position.set(rx, 0.26, rz - 0.46);
      rearMudflap.rotation.x = -0.14;
      group.add(rearMudflap);
    }

    // Soft grounded contact shadow underneath the Bajaj
    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(2.55, 3.85),
      new THREE.MeshBasicMaterial({
        map: textures.contactShadowMap,
        transparent: true,
        opacity: 0.62,
        depthWrite: false,
      }),
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.set(0, 0.02, -0.10);
    group.add(shadow);
  }

  return group;
}

// --- Cultural Landmarks & Ethiopian Sidewalk Props ---

/**
 * Auntie sitting on a traditional 3-legged Ethiopian Barchuma stool beside a steaming Jebena & Rekebot (Section 7.3)
 */
export function createAuntieBunaCorner(textures: WorldTextures): THREE.Group {
  const group = new THREE.Group();

  const carvedWoodMat = new THREE.MeshStandardMaterial({ color: 0x5c3416, roughness: 0.72 });
  const netelaMat = new THREE.MeshStandardMaterial({ color: 0xfaf7f2, roughness: 0.85 });
  const tibebMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.tibebMap,
    roughness: 0.75,
  });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0x704125, roughness: 0.65 });
  const clayMat = new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.45 });
  const emberMat = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    emissive: 0xf97316,
    emissiveIntensity: 1.8,
  });

  // 1. Traditional 3-legged Ethiopian Barchuma chair (dished round seat + 3 angled legs + cross ring)
  const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.36, 0.1, 18), carvedWoodMat);
  seat.position.y = 0.56;
  seat.castShadow = true;
  group.add(seat);

  for (let i = 0; i < 3; i++) {
    const angle = (i * Math.PI * 2) / 3;
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.035, 0.58, 10), carvedWoodMat);
    leg.position.set(Math.cos(angle) * 0.24, 0.28, Math.sin(angle) * 0.24);
    leg.rotation.z = -Math.cos(angle) * 0.16;
    leg.rotation.x = Math.sin(angle) * 0.16;
    group.add(leg);
  }
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.025, 8, 18), carvedWoodMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.24;
  group.add(ring);

  // 2. Seated Ethiopian Auntie (Emama) in traditional white Netela & headscarf
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.55, 14), netelaMat);
  skirt.position.set(0, 0.78, 0.08);
  group.add(skirt);

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.52, 14), netelaMat);
  torso.position.set(0, 1.12, -0.02);
  torso.castShadow = true;
  group.add(torso);

  const shawlTrim = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.12, 0.36), tibebMat);
  shawlTrim.position.set(0, 1.02, 0.02);
  shawlTrim.rotation.z = 0.18;
  group.add(shawlTrim);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 14, 12), skinMat);
  head.position.set(0, 1.52, 0.02);
  group.add(head);

  const scarf = new THREE.Mesh(new THREE.SphereGeometry(0.205, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), tibebMat);
  scarf.position.set(0, 1.55, 0);
  group.add(scarf);

  // 3. Medija charcoal brazier + clay Jebena coffee pot beside her
  const stove = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.18, 0.28, 12), clayMat);
  stove.position.set(0.75, 0.14, 0.32);
  group.add(stove);

  const coals = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), emberMat);
  coals.scale.y = 0.35;
  coals.position.set(0.75, 0.28, 0.32);
  group.add(coals);

  const emberGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: textures.lampGlowMap,
      color: 0xf97316,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  emberGlow.position.set(0.75, 0.42, 0.32);
  emberGlow.scale.set(1.45, 1.25, 1);
  group.add(emberGlow);

  const jebenaBelly = new THREE.Mesh(new THREE.SphereGeometry(0.18, 14, 12), clayMat);
  jebenaBelly.position.set(0.75, 0.45, 0.32);
  group.add(jebenaBelly);

  const jebenaNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.065, 0.26, 10), clayMat);
  jebenaNeck.position.set(0.75, 0.68, 0.32);
  group.add(jebenaNeck);

  // 4. Grass ceremony mat beneath the Auntie
  const mat = new THREE.Mesh(
    new THREE.BoxGeometry(2.0, 0.03, 1.8),
    new THREE.MeshStandardMaterial({ color: 0x3f6212, roughness: 0.95 }),
  );
  mat.position.set(0.28, 0.018, 0.15);
  group.add(mat);

  return group;
}

/**
 * Ethiopian storefront with wide-open double wooden doors (ground-floor commercial podium)
 */
export function createEthiopianShopfront(
  paletteIdx: number,
  textures: WorldTextures,
): THREE.Group {
  const group = new THREE.Group();
  const wallColors = [0x6f6457, 0x6b4f3d, 0x3b585c, 0x736954];
  const wallMat = new THREE.MeshStandardMaterial({
    color: wallColors[paletteIdx % wallColors.length],
    map: textures.plasterMap,
    roughness: 0.86,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: [0x691616, 0x115429, 0x16388f, 0x7a3908][paletteIdx % 4],
    roughness: 0.52,
    metalness: 0.25,
  });
  const doorMat = new THREE.MeshStandardMaterial({ color: 0x3b2110, roughness: 0.72 });
  const interiorMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.35,
  });
  const tibebMat = new THREE.MeshStandardMaterial({
    color: 0x9aa3b2,
    map: textures.tibebMap,
    roughness: 0.75,
  });
  const signMat = new THREE.MeshStandardMaterial({
    color: [0x14b8a6, 0xf59e0b, 0x3b82f6, 0xef4444][paletteIdx % 4],
    emissive: [0x0d9488, 0xd97706, 0x2563eb, 0xdc2626][paletteIdx % 4],
    emissiveIntensity: 1.15,
    roughness: 0.3,
  });

  // Main ground-floor shop podium
  const body = new THREE.Mesh(new THREE.BoxGeometry(6.4, 4.4, 6.8), wallMat);
  body.position.y = 2.2;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  // Corrugated overhang awning
  const awning = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.22, 1.6), roofMat);
  awning.position.set(0, 3.18, 3.95);
  awning.rotation.x = 0.2;
  group.add(awning);

  // Shop signboard above awning (e.g. Buna Bet / Cafe)
  const signboard = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.62, 0.22), signMat);
  signboard.position.set(0, 3.85, 3.5);
  group.add(signboard);

  // Tibeb border band under podium slab
  const frieze = new THREE.Mesh(new THREE.BoxGeometry(6.5, 0.42, 6.9), tibebMat);
  frieze.position.y = 4.25;
  group.add(frieze);

  // Wide-open doorway alcove + two wooden door leaves swung wide open
  const doorwayInterior = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.5, 0.3), interiorMat);
  doorwayInterior.position.set(0, 1.25, 3.32);
  group.add(doorwayInterior);

  const leftDoor = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.45, 0.12), doorMat);
  leftDoor.position.set(-1.35, 1.23, 3.76);
  leftDoor.rotation.y = -Math.PI * 0.36;
  group.add(leftDoor);

  const rightDoor = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.45, 0.12), doorMat);
  rightDoor.position.set(1.35, 1.23, 3.76);
  rightDoor.rotation.y = Math.PI * 0.36;
  group.add(rightDoor);

  return group;
}

/**
 * Modern Addis Ababa mixed-use mid-rise building:
 * Ground-floor open Ethiopian Buna/retail shopfront topped by 3-6 story Bole-style apartments/offices.
 */
export function createAddisBuilding(
  variantIdx: number,
  textures: WorldTextures,
): THREE.Group {
  const group = new THREE.Group();
  const style = variantIdx % 4;

  // Ground-floor podium: classic Ethiopian shopfront with open wooden doors & Tibeb trim
  const shopBase = createEthiopianShopfront(variantIdx, textures);
  group.add(shopBase);

  const darkCoreMat = new THREE.MeshStandardMaterial({
    color: 0x162032,
    roughness: 0.65,
    metalness: 0.25,
  });
  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0x526076,
    roughness: 0.8,
  });
  const balconyMat = new THREE.MeshStandardMaterial({
    color: 0x4b5870,
    map: textures.modernBalconyMap,
    emissive: 0xfff3cc,
    emissiveMap: textures.modernBalconyEmissiveMap,
    emissiveIntensity: 1.55,
    roughness: 0.64,
    metalness: 0.14,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: style === 1 ? 0x224a78 : 0x334155,
    map: textures.modernGlassMap,
    emissive: 0xfff6d6,
    emissiveMap: textures.modernGlassEmissiveMap,
    emissiveIntensity: 1.65,
    roughness: 0.2,
    metalness: 0.62,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: style === 0 ? 0x243044 : style === 1 ? 0x14b8a6 : style === 2 ? 0xf59e0b : 0x3b82f6,
    emissive: style === 0 ? 0x1e293b : style === 1 ? 0x0d9488 : style === 2 ? 0xd97706 : 0x2563eb,
    emissiveIntensity: style === 0 ? 0.25 : 0.85,
    roughness: 0.4,
    metalness: 0.35,
  });

  if (style === 0) {
    // Tall White Balcony Apartment + Charcoal Dark-Glass Corner Core (Reference Photo 1)
    const towerH = 14.5;
    const upperTower = new THREE.Mesh(new THREE.BoxGeometry(7.2, towerH, 7.6), balconyMat);
    upperTower.position.set(-0.2, 4.4 + towerH / 2, -0.35);
    upperTower.castShadow = true;
    upperTower.receiveShadow = true;
    group.add(upperTower);

    // Charcoal projecting corner bay
    const sideCore = new THREE.Mesh(new THREE.BoxGeometry(3.2, 11.2, 7.9), darkCoreMat);
    sideCore.position.set(2.3, 4.4 + 5.6, -0.2);
    group.add(sideCore);

    // Projecting white balcony slabs
    for (let fy = 6.8; fy < 17.5; fy += 3.1) {
      const ledge = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.24, 8.0), concreteMat);
      ledge.position.set(-0.2, fy, -0.35);
      group.add(ledge);
    }

    const roofParapet = new THREE.Mesh(new THREE.BoxGeometry(7.5, 0.55, 7.9), concreteMat);
    roofParapet.position.set(-0.2, 4.4 + towerH + 0.25, -0.35);
    group.add(roofParapet);
  } else if (style === 1) {
    // Sleek Blue-Green Curtain Wall Office Mid-Rise with Stepped Crown (Reference Photos 1 & 2)
    const towerH = 12.2;
    const mainBlock = new THREE.Mesh(new THREE.BoxGeometry(6.9, towerH, 7.2), glassMat);
    mainBlock.position.set(0, 4.4 + towerH / 2, -0.15);
    mainBlock.castShadow = true;
    group.add(mainBlock);

    // Vertical architectural concrete piers
    [-3.1, 0, 3.1].forEach((px) => {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(0.55, towerH + 0.6, 7.5), concreteMat);
      pier.position.set(px, 4.4 + towerH / 2 + 0.2, -0.15);
      group.add(pier);
    });

    // Stepped rooftop penthouse + subtle spire
    const penthouse = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.2, 4.8), accentMat);
    penthouse.position.set(-0.4, 4.4 + towerH + 1.1, -0.2);
    group.add(penthouse);
  } else if (style === 2) {
    // Warm Sandstone & Recessed Teal Glass Bay Building with Rooftop Dome (Reference Photo 2)
    const towerH = 10.6;
    const mainBlock = new THREE.Mesh(new THREE.BoxGeometry(7.0, towerH, 7.2), balconyMat);
    mainBlock.position.set(0, 4.4 + towerH / 2, -0.2);
    mainBlock.castShadow = true;
    group.add(mainBlock);

    // Vertical glass atrium bay on front face
    const atrium = new THREE.Mesh(new THREE.BoxGeometry(2.6, towerH + 0.8, 0.7), glassMat);
    atrium.position.set(0, 4.4 + towerH / 2, 3.35);
    group.add(atrium);

    const roofTrim = new THREE.Mesh(new THREE.BoxGeometry(7.3, 0.45, 7.5), accentMat);
    roofTrim.position.set(0, 4.4 + towerH + 0.22, -0.2);
    group.add(roofTrim);

    // Rooftop dome accent (from Photo 2!)
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(1.35, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
      new THREE.MeshStandardMaterial({ color: 0xb47b56, roughness: 0.45, metalness: 0.3 }),
    );
    dome.position.set(0, 4.4 + towerH + 0.4, -0.2);
    group.add(dome);
  } else {
    // Stepped Terrace Hotel / Commercial Complex (Reference Photo 5)
    for (let step = 0; step < 3; step++) {
      const w = 7.2 - step * 1.1;
      const h = 3.2;
      const tier = new THREE.Mesh(new THREE.BoxGeometry(w, h, 7.2 - step * 0.8), balconyMat);
      tier.position.set(0, 4.4 + step * h + h / 2, -0.25 - step * 0.35);
      tier.castShadow = true;
      group.add(tier);

      const glowStrip = new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, 0.22, 7.3 - step * 0.8), accentMat);
      glowStrip.position.set(0, 4.4 + (step + 1) * h, -0.25 - step * 0.35);
      group.add(glowStrip);
    }
  }

  return group;
}

/**
 * Iconic Addis Ababa Corridor Gold Lotus Streetlamp (Reference Photos 1, 3, 4, 5)
 */
export function createGoldLotusStreetlamp(textures: WorldTextures): THREE.Group {
  const group = new THREE.Group();
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xe3b444,
    emissive: 0x784f10,
    emissiveIntensity: 0.18,
    metalness: 0.82,
    roughness: 0.24,
  });
  const baseMat = new THREE.MeshStandardMaterial({
    color: 0x5c4217,
    metalness: 0.65,
    roughness: 0.42,
  });
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xfffbeb,
    emissive: 0xfde047,
    emissiveIntensity: 1.9,
    roughness: 0.12,
  });
  const bannerMat = new THREE.MeshStandardMaterial({
    color: 0xfde68a,
    emissive: 0xd97706,
    emissiveIntensity: 0.92,
    roughness: 0.32,
  });

  // Base pedestal
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 0.72, 10), baseMat);
  base.position.y = 0.36;
  group.add(base);

  // Main fluted tapered gold column
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.15, 6.4, 10), goldMat);
  pole.position.y = 3.56;
  pole.castShadow = true;
  group.add(pole);

  // Decorative collar bands
  [2.5, 4.9, 6.45].forEach((cy) => {
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.14, 10), goldMat);
    collar.position.y = cy;
    group.add(collar);
  });

  // Small rectangular illuminated street banner box mounted mid-pole
  const signFrame = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.88, 0.1), goldMat);
  signFrame.position.set(0.42, 4.35, 0);
  group.add(signFrame);
  const signPanel = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.78, 0.12), bannerMat);
  signPanel.position.set(0.42, 4.35, 0);
  group.add(signPanel);

  // Lotus petal arms radiating at top + glowing globes
  for (let i = 0; i < 6; i++) {
    const angle = (i * Math.PI * 2) / 6;
    const armGroup = new THREE.Group();
    armGroup.position.y = 6.6;
    armGroup.rotation.y = angle;

    const petal = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 0.72, 8), goldMat);
    petal.position.set(0.26, 0.3, 0);
    petal.rotation.z = -0.62;
    armGroup.add(petal);

    const lampGlobe = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), bulbMat);
    lampGlobe.scale.set(0.9, 1.35, 0.9);
    lampGlobe.position.set(0.48, 0.62, 0);
    armGroup.add(lampGlobe);

    group.add(armGroup);
  }

  // Central crown finial bulb
  const centerBulb = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 10), bulbMat);
  centerBulb.scale.set(0.95, 1.35, 0.95);
  centerBulb.position.y = 7.36;
  group.add(centerBulb);

  // Warm golden additive halo around the lotus crown
  const crownHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: textures.lampGlowMap,
      color: 0xfde047,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  crownHalo.position.set(0, 7.25, 0);
  crownHalo.scale.set(6.2, 6.2, 1);
  group.add(crownHalo);

  // Warm golden light pool projected softly onto the median and street edge
  const groundPool = new THREE.Mesh(
    new THREE.PlaneGeometry(9.8, 9.8),
    new THREE.MeshBasicMaterial({
      map: textures.lampGlowMap,
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.36,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );
  groundPool.rotation.x = -Math.PI / 2;
  groundPool.position.set(1.6, -0.1, 0);
  group.add(groundPool);

  return group;
}

/**
 * Addis Corridor Palm Tree (Reference Photos 1, 4, 5)
 */
export function createCorridorPalmTree(): THREE.Group {
  const group = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x3e2d1f, roughness: 0.9 });
  const frondMat = new THREE.MeshStandardMaterial({ color: 0x1c4a26, roughness: 0.76 });
  const lightFrondMat = new THREE.MeshStandardMaterial({ color: 0x24572d, roughness: 0.74 });

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.28, 5.2, 10), trunkMat);
  trunk.position.y = 2.6;
  trunk.castShadow = true;
  group.add(trunk);

  // Subtle palm trunk rings
  for (let ry = 1.0; ry <= 4.8; ry += 0.95) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.22 - ry * 0.015, 0.035, 6, 10), trunkMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = ry;
    group.add(ring);
  }

  // Crown of 8 arched fronds
  for (let i = 0; i < 8; i++) {
    const angle = (i * Math.PI * 2) / 8;
    const frondPivot = new THREE.Group();
    frondPivot.position.y = 5.15;
    frondPivot.rotation.y = angle;

    const blade = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.08, 1.95),
      i % 2 === 0 ? frondMat : lightFrondMat,
    );
    blade.position.set(0, 0.14, 0.95);
    blade.rotation.x = 0.34;
    blade.castShadow = true;
    frondPivot.add(blade);

    const tip = new THREE.Mesh(
      new THREE.ConeGeometry(0.2, 0.85, 4),
      i % 2 === 0 ? frondMat : lightFrondMat,
    );
    tip.rotation.x = Math.PI * 0.68;
    tip.position.set(0, -0.25, 2.02);
    frondPivot.add(tip);

    group.add(frondPivot);
  }

  return group;
}

/**
 * Addis Corridor Promenade Conical Pine / Araucaria Tree in Curb Planter (Reference Photo 4)
 */
export function createCorridorPineTree(): THREE.Group {
  const group = new THREE.Group();
  const planterMat = new THREE.MeshStandardMaterial({ color: 0x332924, roughness: 0.88 });
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x362315, roughness: 0.9 });
  const pineMat = new THREE.MeshStandardMaterial({ color: 0x183d22, roughness: 0.8 });

  const planter = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.24, 1.15), planterMat);
  planter.position.y = 0.12;
  group.add(planter);

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 1.35, 8), trunkMat);
  trunk.position.y = 0.78;
  group.add(trunk);

  [
    { y: 1.85, r: 1.05, h: 1.35 },
    { y: 2.75, r: 0.82, h: 1.2 },
    { y: 3.55, r: 0.56, h: 1.05 },
  ].forEach((tier) => {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(tier.r, tier.h, 10), pineMat);
    cone.position.y = tier.y;
    cone.castShadow = true;
    group.add(cone);
  });

  return group;
}

export function createAcaciaTree(): THREE.Group {
  const group = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x3f2917, roughness: 0.88 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x1d4728, roughness: 0.8 });

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.28, 3.4, 10), trunkMat);
  trunk.position.y = 1.7;
  trunk.castShadow = true;
  group.add(trunk);

  const canopy1 = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 1.4, 0.65, 14), leafMat);
  canopy1.position.y = 3.55;
  canopy1.castShadow = true;
  group.add(canopy1);

  const canopy2 = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 0.95, 0.48, 12), leafMat);
  canopy2.position.set(0.4, 4.05, -0.2);
  group.add(canopy2);

  return group;
}

/**
 * Iconic Addis Ababa Distant Skyline (CBE Curved Golden Tower, Modern High-Rises & Highland Ridge)
 * Anchored on the horizon down -Z (Reference Photos 2, 3, 4)
 */
export function createAddisSkyline(textures: WorldTextures): THREE.Group {
  const group = new THREE.Group();

  // Dark midnight highland Entoto ridge silhouette
  const ridgeMat = new THREE.MeshStandardMaterial({
    color: 0x162238,
    roughness: 0.96,
  });
  for (let i = 0; i < 11; i++) {
    const hill = new THREE.Mesh(
      new THREE.CylinderGeometry(24 + (i % 3) * 8, 52 + (i % 4) * 10, 26 + (i % 3) * 8, 9),
      ridgeMat,
    );
    hill.position.set(-190 + i * 38, 10, -238 - (i % 2) * 16);
    group.add(hill);
  }

  // Materials for distant towers with illuminated midnight windows
  const cbeGoldGlassMat = new THREE.MeshStandardMaterial({
    color: 0xc9a227,
    map: textures.modernGlassMap,
    emissive: 0xffd166,
    emissiveMap: textures.modernGlassEmissiveMap,
    emissiveIntensity: 1.6,
    metalness: 0.58,
    roughness: 0.2,
  });
  const blueGlassMat = new THREE.MeshStandardMaterial({
    color: 0x1e3f7a,
    map: textures.modernGlassMap,
    emissive: 0xfff3c4,
    emissiveMap: textures.modernGlassEmissiveMap,
    emissiveIntensity: 1.45,
    metalness: 0.58,
    roughness: 0.24,
  });
  const darkTowerMat = new THREE.MeshStandardMaterial({
    color: 0x121b2b,
    map: textures.modernGlassMap,
    emissive: 0xfef08a,
    emissiveMap: textures.modernGlassEmissiveMap,
    emissiveIntensity: 1.4,
    metalness: 0.52,
    roughness: 0.3,
  });
  const paleTowerMat = new THREE.MeshStandardMaterial({
    color: 0x3b4860,
    map: textures.modernBalconyMap,
    emissive: 0xfef3c7,
    emissiveMap: textures.modernBalconyEmissiveMap,
    emissiveIntensity: 1.55,
    roughness: 0.7,
  });
  const finGoldMat = new THREE.MeshStandardMaterial({
    color: 0xeab308,
    emissive: 0xd97706,
    emissiveIntensity: 0.75,
    metalness: 0.78,
    roughness: 0.2,
  });

  // 1. Iconic Commercial Bank of Ethiopia (CBE) Curved Golden-Glass Tower (Photo 3 hero!)
  const cbeGroup = new THREE.Group();
  cbeGroup.position.set(17, 0, -196);
  const cbeBody = new THREE.Mesh(
    new THREE.CylinderGeometry(5.8, 10.2, 62, 18, 1, false, -Math.PI * 0.45, Math.PI * 0.9),
    cbeGoldGlassMat,
  );
  cbeBody.position.y = 31;
  cbeGroup.add(cbeBody);
  const cbeCore = new THREE.Mesh(new THREE.BoxGeometry(12.5, 62, 9.0), cbeGoldGlassMat);
  cbeCore.position.set(0, 31, -3.2);
  cbeGroup.add(cbeCore);
  [-4.6, -2.3, 0, 2.3, 4.6].forEach((fx) => {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.45, 64, 1.4), finGoldMat);
    fin.position.set(fx, 32, 4.2);
    cbeGroup.add(fin);
  });
  group.add(cbeGroup);

  // 2. Tall Stepped Dark-Charcoal Skyscraper with Amber Trim (Photo 3 center-left hero!)
  const tallDark = new THREE.Mesh(new THREE.BoxGeometry(14, 62, 14), darkTowerMat);
  tallDark.position.set(-4, 31, -206);
  group.add(tallDark);
  const tallCrown = new THREE.Mesh(new THREE.BoxGeometry(9.5, 10, 9.5), finGoldMat);
  tallCrown.position.set(-4, 65, -206);
  group.add(tallCrown);

  // 3. Arched Blue-Glass Landmark Tower (Photo 4 silhouette!)
  const ovalTower = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 8.8, 46, 16), blueGlassMat);
  ovalTower.scale.set(1.15, 1, 0.75);
  ovalTower.position.set(34, 23, -198);
  group.add(ovalTower);

  // 4. Wide Horizontal White Office Slab (Photo 4 center landmark!)
  const wideSlab = new THREE.Mesh(new THREE.BoxGeometry(34, 18, 11), paleTowerMat);
  wideSlab.position.set(-28, 9, -184);
  group.add(wideSlab);

  // 5. Supporting Addis Ababa skyline high-rises across the horizon
  const skylineSpecs: { x: number; z: number; w: number; h: number; mat: THREE.Material }[] = [
    { x: -78, z: -195, w: 15, h: 36, mat: paleTowerMat },
    { x: -56, z: -205, w: 14, h: 48, mat: blueGlassMat },
    { x: -42, z: -196, w: 12, h: 38, mat: darkTowerMat },
    { x: -20, z: -208, w: 15, h: 50, mat: blueGlassMat },
    { x: 52, z: -204, w: 14, h: 42, mat: paleTowerMat },
    { x: 70, z: -196, w: 16, h: 52, mat: blueGlassMat },
    { x: 92, z: -210, w: 16, h: 36, mat: darkTowerMat },
  ];
  for (const spec of skylineSpecs) {
    const tower = new THREE.Mesh(new THREE.BoxGeometry(spec.w, spec.h, spec.w * 0.85), spec.mat);
    tower.position.set(spec.x, spec.h / 2, spec.z);
    group.add(tower);
  }

  return group;
}

/**
 * Iconic Addis Ababa Blue-White Lada Taxi (used for curbside & moving outer-lane traffic)
 */
export function createLadaTaxi(textures: WorldTextures): THREE.Group {
  const group = new THREE.Group();
  const blueMat = new THREE.MeshStandardMaterial({ color: 0x1d5fd6, roughness: 0.3, metalness: 0.42 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.14, metalness: 0.72 });
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.85 });
  const bumperMat = new THREE.MeshStandardMaterial({ color: 0xd1d5db, metalness: 0.75, roughness: 0.25 });
  const headlightMat = new THREE.MeshStandardMaterial({ color: 0xfffbeb, emissive: 0xfde047, emissiveIntensity: 1.8 });
  const taillightMat = new THREE.MeshStandardMaterial({ color: 0xff6b6b, emissive: 0xef4444, emissiveIntensity: 1.65 });

  // Lower blue sedan hull
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.68, 3.85), blueMat);
  body.position.y = 0.54;
  body.castShadow = true;
  group.add(body);

  // Upper white cabin & roof
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.62, 1.98), roofMat);
  cabin.position.set(0, 1.16, -0.1);
  cabin.castShadow = true;
  group.add(cabin);

  // Tinted windshield + side windows band
  const windows = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.44, 1.76), glassMat);
  windows.position.set(0, 1.14, -0.1);
  group.add(windows);

  // Chrome bumpers
  [-1.95, 1.95].forEach((bz) => {
    const bumper = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.13, 0.14), bumperMat);
    bumper.position.set(0, 0.34, bz);
    group.add(bumper);
  });

  // Headlights (+Z) and taillights (-Z)
  [-0.58, 0.58].forEach((hx) => {
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 10), headlightMat);
    lamp.rotation.x = Math.PI / 2;
    lamp.position.set(hx, 0.6, 1.93);
    group.add(lamp);

    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.06), taillightMat);
    tail.position.set(hx, 0.6, -1.94);
    group.add(tail);
  });

  // 4 wheels
  [
    [-0.86, 0.28, 1.15],
    [0.86, 0.28, 1.15],
    [-0.86, 0.28, -1.15],
    [0.86, 0.28, -1.15],
  ].forEach(([wx, wy, wz]) => {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.18, 14), wheelMat);
    w.rotation.z = Math.PI / 2;
    w.position.set(wx, wy, wz);
    group.add(w);
  });

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(1.9, 16),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadowMap,
      transparent: true,
      depthWrite: false,
      opacity: 0.45,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  group.add(shadow);

  return group;
}

/**
 * Addis Ababa White & Blue-Stripe Minibus Taxi with Iconic Roof Luggage Rack (Reference Photos 1 & 2)
 */
export function createAddisMinibus(textures: WorldTextures): THREE.Group {
  const group = new THREE.Group();
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 });
  const blueStripeMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.35, metalness: 0.35 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.15, metalness: 0.72 });
  const rackMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.7, roughness: 0.3 });
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.85 });
  const headMat = new THREE.MeshStandardMaterial({ color: 0xfffbeb, emissive: 0xfde047, emissiveIntensity: 1.8 });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0xff6b6b, emissive: 0xef4444, emissiveIntensity: 1.65 });

  // Lower blue wrap
  const lowerHull = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.88, 4.45), blueStripeMat);
  lowerHull.position.y = 0.71;
  lowerHull.castShadow = true;
  group.add(lowerHull);

  // Upper white cabin
  const upperCab = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.96, 4.25), whiteMat);
  upperCab.position.y = 1.5;
  upperCab.castShadow = true;
  group.add(upperCab);

  // Dark panoramic window wrap
  const windows = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.56, 3.88), glassMat);
  windows.position.set(0, 1.54, 0.08);
  group.add(windows);

  // Iconic chrome roof luggage rack + side rails + crossbars
  const rackFrame = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.12, 2.85), rackMat);
  rackFrame.position.set(0, 2.06, -0.2);
  group.add(rackFrame);
  for (let rz = -1.35; rz <= 0.95; rz += 0.46) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.06, 0.08), wheelMat);
    slat.position.set(0, 2.13, rz);
    group.add(slat);
  }

  // Headlights & taillights
  [-0.64, 0.64].forEach((lx) => {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 0.08), headMat);
    hl.position.set(lx, 0.78, 2.24);
    group.add(hl);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.34, 0.08), tailMat);
    tl.position.set(lx, 0.88, -2.24);
    group.add(tl);
  });

  // 4 wheels
  [
    [-0.9, 0.32, 1.38],
    [0.9, 0.32, 1.38],
    [-0.9, 0.32, -1.38],
    [0.9, 0.32, -1.38],
  ].forEach(([wx, wy, wz]) => {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.2, 14), wheelMat);
    w.rotation.z = Math.PI / 2;
    w.position.set(wx, wy, wz);
    group.add(w);
  });

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(2.2, 16),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadowMap,
      transparent: true,
      depthWrite: false,
      opacity: 0.45,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  group.add(shadow);

  return group;
}

/**
 * Blue & White Addis City Bus (Anbessa / Sheger Corridor Bus from Reference Photo 4)
 */
export function createAddisCityBus(textures: WorldTextures): THREE.Group {
  const group = new THREE.Group();
  const busBlueMat = new THREE.MeshStandardMaterial({ color: 0x0369a1, roughness: 0.34, metalness: 0.32 });
  const busWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x172536, roughness: 0.14, metalness: 0.72 });
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.85 });
  const destMat = new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xf59e0b, emissiveIntensity: 1.4 });
  const busHeadMat = new THREE.MeshStandardMaterial({ color: 0xfffbeb, emissive: 0xfde047, emissiveIntensity: 1.85 });
  const busTailMat = new THREE.MeshStandardMaterial({ color: 0xff6b6b, emissive: 0xef4444, emissiveIntensity: 1.65 });

  const lowerBody = new THREE.Mesh(new THREE.BoxGeometry(2.35, 1.05, 8.2), busBlueMat);
  lowerBody.position.y = 0.92;
  lowerBody.castShadow = true;
  group.add(lowerBody);

  const upperBody = new THREE.Mesh(new THREE.BoxGeometry(2.32, 1.48, 8.15), busWhiteMat);
  upperBody.position.y = 2.18;
  upperBody.castShadow = true;
  group.add(upperBody);

  const windowBand = new THREE.Mesh(new THREE.BoxGeometry(2.36, 0.92, 7.75), glassMat);
  windowBand.position.set(0, 2.08, 0.1);
  group.add(windowBand);

  const destSign = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.24, 0.1), destMat);
  destSign.position.set(0, 2.7, 4.08);
  group.add(destSign);

  [-0.82, 0.82].forEach((bx) => {
    const bhl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.2, 0.08), busHeadMat);
    bhl.position.set(bx, 0.78, 4.12);
    group.add(bhl);
    const btl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 0.08), busTailMat);
    btl.position.set(bx, 0.86, -4.12);
    group.add(btl);
  });

  [
    [-1.12, 0.42, 2.65],
    [1.12, 0.42, 2.65],
    [-1.12, 0.42, -2.35],
    [1.12, 0.42, -2.35],
  ].forEach(([wx, wy, wz]) => {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.26, 14), wheelMat);
    w.rotation.z = Math.PI / 2;
    w.position.set(wx, wy, wz);
    group.add(w);
  });

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(3.4, 16),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadowMap,
      transparent: true,
      depthWrite: false,
      opacity: 0.45,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  group.add(shadow);

  return group;
}

/**
 * Compact Addis Street Sedan / Hatchback (silver, crimson, white, slate) for outer avenue traffic
 */
export function createCitySedan(colorHex: number, textures: WorldTextures): THREE.Group {
  const group = new THREE.Group();
  const paintMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.28, metalness: 0.48 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.14, metalness: 0.72 });
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.85 });
  const headMat = new THREE.MeshStandardMaterial({ color: 0xfffbeb, emissive: 0xfde047, emissiveIntensity: 1.8 });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0xff6b6b, emissive: 0xef4444, emissiveIntensity: 1.65 });

  const hull = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.62, 3.65), paintMat);
  hull.position.y = 0.52;
  hull.castShadow = true;
  group.add(hull);

  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.56, 1.95), paintMat);
  cab.position.set(0, 1.08, -0.15);
  group.add(cab);

  const win = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.42, 1.72), glassMat);
  win.position.set(0, 1.06, -0.15);
  group.add(win);

  [-0.56, 0.56].forEach((lx) => {
    const h = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.06), headMat);
    h.position.set(lx, 0.56, 1.84);
    group.add(h);
    const t = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.06), tailMat);
    t.position.set(lx, 0.58, -1.84);
    group.add(t);
  });

  [
    [-0.84, 0.27, 1.1],
    [0.84, 0.27, 1.1],
    [-0.84, 0.27, -1.1],
    [0.84, 0.27, -1.1],
  ].forEach(([wx, wy, wz]) => {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.18, 12), wheelMat);
    w.rotation.z = Math.PI / 2;
    w.position.set(wx, wy, wz);
    group.add(w);
  });

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(1.75, 14),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadowMap,
      transparent: true,
      depthWrite: false,
      opacity: 0.42,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  group.add(shadow);

  return group;
}

/**
 * Stationary decorative parked Addis blue/white Lada taxi
 */
export function createStationaryParkedTaxi(textures: WorldTextures): THREE.Group {
  return createLadaTaxi(textures);
}

export interface AuntieFaceRig {
  leftEyeGroup: THREE.Group;
  rightEyeGroup: THREE.Group;
  leftPupilGroup: THREE.Group;
  rightPupilGroup: THREE.Group;
  leftUpperLid: THREE.Mesh;
  rightUpperLid: THREE.Mesh;
  leftShutter: THREE.Mesh;
  rightShutter: THREE.Mesh;
  leftLowerLid: THREE.Mesh;
  rightLowerLid: THREE.Mesh;
  leftBrow: THREE.Mesh;
  rightBrow: THREE.Mesh;
  mouthGroup: THREE.Group;
  upperLip: THREE.Mesh;
  lowerLip: THREE.Mesh;
  teeth: THREE.Mesh;
  mouthCavity: THREE.Mesh;
  state: {
    lastTime: number;
    blinkTimer: number;
    blinkAmount: number;
    lLidClose: number;
    rLidClose: number;
    lLowerRise: number;
    rLowerRise: number;
    eyeScaleY: number;
    pupilScale: number;
    pupilX: number;
    pupilY: number;
    lBrowY: number;
    rBrowY: number;
    lBrowRot: number;
    rBrowRot: number;
    mouthOpen: number;
    mouthWidth: number;
    mouthSmile: number;
    teethVis: number;
  };
}

export interface AuntieAnimInput {
  mood?: AuntieMood;
  laneVelocity?: number;
  isJumping?: boolean;
  jumpElapsed?: number;
  jumpAirDuration?: number;
  vy?: number;
  landRecovery?: number;
  isSliding?: boolean;
  slideProgress?: number;
  fastDropping?: boolean;
  dodgeDir?: -1 | 0 | 1;
  dodgeProgress?: number;
  dodgeSettle?: number;
  isSurging?: boolean;
  dragging?: boolean;
  dragActive?: boolean;
  dragCycle?: number;
  lungeLean?: number;
  mamaseyaPitchLag?: number;
  mamaseyaRollLag?: number;
  clothLagX?: number;
  clothLagZ?: number;
}

export interface ChasingAuntieRig {
  root: THREE.Group;
  hips: THREE.Group;
  torso: THREE.Group;
  thorax: THREE.Group;
  head: THREE.Group;
  faceRig: AuntieFaceRig;
  lowBunPivot: THREE.Group;
  kemisSkirtPivot: THREE.Group;
  netelaBackPivot: THREE.Group;
  leftFrontPanelPivot: THREE.Group;
  rightFrontPanelPivot: THREE.Group;
  leftClavicle: THREE.Group;
  rightClavicle: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftElbow: THREE.Group;
  rightElbow: THREE.Group;
  leftWrist: THREE.Group;
  rightWrist: THREE.Group;
  leftHand: ArticulatedHandRig;
  rightHand: ArticulatedHandRig;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftKnee: THREE.Group;
  rightKnee: THREE.Group;
  leftAnkle: THREE.Group;
  rightAnkle: THREE.Group;
  leftLegRig: ArticulatedLegRig;
  rightLegRig: ArticulatedLegRig;
  contactShadow: THREE.Mesh;
  leftFootShadow: THREE.Mesh;
  rightFootShadow: THREE.Mesh;
}

/**
 * Standing, sprinting Ethiopian Auntie replica matching the reference woman:
 * braided hair swept into a low back bun, gold stud earrings & cross necklace,
 * ivory Habesha Kemis with vibrant multi-color Tibeb chest stripe, lower Meskel
 * diamond medallion, white waist sash & embroidered hem, draped fringed Netela
 * shawl, brown leather sandals, and the long wooden ማማሰያ paddle!
 */
export function createChasingAuntieRig(textures: WorldTextures): ChasingAuntieRig {
  const root = new THREE.Group();

  const kemisMat = new THREE.MeshStandardMaterial({
    color: 0xf4efe2,
    map: textures.shemmaMap,
    roughness: 0.88,
  });
  const netelaMat = new THREE.MeshStandardMaterial({
    color: 0xf9f5eb,
    map: textures.shemmaMap,
    roughness: 0.9,
  });
  const kemisTibebMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.kemisTibebMap,
    roughness: 0.65,
  });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0x78462a, roughness: 0.62 });
  const deepSkinMat = new THREE.MeshStandardMaterial({ color: 0x57301b, roughness: 0.68 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x171312, roughness: 0.9 });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xeab308,
    metalness: 0.86,
    roughness: 0.22,
  });
  const cordMat = new THREE.MeshStandardMaterial({ color: 0x181412, roughness: 0.85 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x6b3e1e, roughness: 0.72 });
  const woodDarkMat = new THREE.MeshStandardMaterial({ color: 0x4b2912, roughness: 0.78 });
  const sandalMat = new THREE.MeshStandardMaterial({ color: 0x3b2214, roughness: 0.62 });
  const sandalOutsoleMat = new THREE.MeshStandardMaterial({
    color: 0x2a180e,
    map: textures.shoeTreadMap,
    bumpMap: textures.shoeTreadBump,
    bumpScale: 0.02,
    roughness: 0.86,
  });

  const contactShadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.66, 20),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadowMap,
      transparent: true,
      depthWrite: false,
      opacity: 0.45,
    }),
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.02;
  root.add(contactShadow);

  const makeFootShadow = () => {
    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(0.22, 16),
      new THREE.MeshBasicMaterial({
        map: textures.contactShadowMap,
        transparent: true,
        depthWrite: false,
        opacity: 0.55,
      }),
    );
    disc.rotation.x = -Math.PI / 2;
    disc.position.y = 0.022;
    root.add(disc);
    return disc;
  };
  const leftFootShadow = makeFootShadow();
  const rightFootShadow = makeFootShadow();

  const hips = new THREE.Group();
  hips.position.y = 0.872;
  root.add(hips);

  // 1. Long Habesha Kemis Skirt on snappy trailing bounce pivot + Meskel Diamond + Waist Sash
  const kemisSkirtPivot = new THREE.Group();
  kemisSkirtPivot.position.y = 0.06;
  hips.add(kemisSkirtPivot);

  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.245, 0.41, 0.76, 20), kemisMat);
  skirt.scale.set(0.96, 1, 1.48);
  skirt.position.y = -0.34;
  skirt.castShadow = true;
  kemisSkirtPivot.add(skirt);

  const skirtHem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.405, 0.425, 0.11, 20),
    kemisTibebMat,
  );
  skirtHem.scale.set(0.96, 1, 1.48);
  skirtHem.position.y = -0.68;
  kemisSkirtPivot.add(skirtHem);

  // Front vertical embroidered tilet continuing down upper-mid skirt
  const skirtFrontTilet = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.4, 0.05), kemisTibebMat);
  skirtFrontTilet.position.set(0, -0.18, 0.412);
  skirtFrontTilet.rotation.x = -0.28;
  kemisSkirtPivot.add(skirtFrontTilet);

  // Distinct Meskel cross / diamond embroidered medallion on lower front skirt
  const skirtMedallion = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.04), kemisTibebMat);
  skirtMedallion.position.set(0, -0.5, 0.525);
  skirtMedallion.rotation.z = Math.PI / 4;
  skirtMedallion.rotation.x = -0.26;
  kemisSkirtPivot.add(skirtMedallion);

  // White woven waist sash
  const waistSash = new THREE.Mesh(
    new THREE.CylinderGeometry(0.248, 0.256, 0.085, 18),
    netelaMat,
  );
  waistSash.scale.set(0.96, 1, 1.15);
  waistSash.position.y = 0.07;
  hips.add(waistSash);

  const torso = new THREE.Group();
  torso.position.y = 0.08;
  hips.add(torso);

  // Lower Kemis bodice waist overlap (stays anchored on hip-hinged torso with zero waist gap)
  const lowerBodice = new THREE.Mesh(new THREE.CylinderGeometry(0.236, 0.252, 0.28, 18), kemisMat);
  lowerBodice.position.y = 0.11;
  lowerBodice.castShadow = true;
  torso.add(lowerBodice);

  // Upper Thorax counter-rotation pivot
  const thorax = new THREE.Group();
  thorax.position.y = 0.17;
  torso.add(thorax);

  const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.244, 0.38, 18), kemisMat);
  chest.position.y = 0.17;
  chest.castShadow = true;
  thorax.add(chest);

  // Center chest embroidered vertical tilet stripe
  const chestTilet = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.38, 0.05), kemisTibebMat);
  chestTilet.position.set(0, 0.11, 0.215);
  thorax.add(chestTilet);

  // V-neckline exposed warm skin + embroidered V border + Gold Cross Necklace
  const neckV = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.012, 0.125, 10), skinMat);
  neckV.scale.set(1.02, 1, 0.28);
  neckV.position.set(0, 0.284, 0.206);
  thorax.add(neckV);

  [-1, 1].forEach((side) => {
    const vTrim = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.145, 0.024), kemisTibebMat);
    vTrim.position.set(side * 0.048, 0.288, 0.22);
    vTrim.rotation.z = side * 0.36;
    thorax.add(vTrim);
  });

  const necklaceCord = new THREE.Mesh(
    new THREE.TorusGeometry(0.092, 0.0065, 6, 18, Math.PI * 1.35),
    cordMat,
  );
  necklaceCord.position.set(0, 0.335, 0.068);
  necklaceCord.rotation.x = Math.PI * 0.45;
  necklaceCord.rotation.z = -Math.PI * 0.18;
  thorax.add(necklaceCord);

  const crossVert = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.055, 0.014), goldMat);
  crossVert.position.set(0, 0.268, 0.232);
  thorax.add(crossVert);
  const crossHoriz = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.014, 0.014), goldMat);
  crossHoriz.position.set(0, 0.278, 0.232);
  thorax.add(crossHoriz);

  // 2. Draped Cream Netela Shawl over Both Shoulders on micro-delayed bounce pivots
  const netelaBackPivot = new THREE.Group();
  netelaBackPivot.position.set(0, 0.29, -0.02);
  thorax.add(netelaBackPivot);

  const netelaBackDrape = new THREE.Mesh(
    new THREE.CylinderGeometry(0.248, 0.305, 0.46, 16, 1, true, Math.PI * 0.58, Math.PI * 0.84),
    netelaMat,
  );
  netelaBackDrape.position.set(0, -0.21, 0);
  netelaBackDrape.castShadow = true;
  netelaBackPivot.add(netelaBackDrape);

  const netelaBackHem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.304, 0.312, 0.075, 16, 1, true, Math.PI * 0.58, Math.PI * 0.84),
    kemisTibebMat,
  );
  netelaBackHem.position.set(0, -0.46, 0);
  netelaBackPivot.add(netelaBackHem);

  const frontPanelPivots: THREE.Group[] = [];
  ([-1, 1] as const).forEach((side) => {
    // Draped shoulder fold
    const shoulderWrap = new THREE.Mesh(new THREE.SphereGeometry(0.125, 12, 10), netelaMat);
    shoulderWrap.scale.set(1.05, 0.85, 1.35);
    shoulderWrap.position.set(side * 0.225, 0.29, 0.02);
    thorax.add(shoulderWrap);

    const panelPivot = new THREE.Group();
    panelPivot.position.set(side * 0.205, 0.28, 0.178);
    thorax.add(panelPivot);
    frontPanelPivots.push(panelPivot);

    // Front hanging Netela panel
    const panel = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.58, 0.045), netelaMat);
    panel.position.set(0, -0.26, 0);
    panel.rotation.z = side * -0.06;
    panel.castShadow = true;
    panelPivot.add(panel);

    // Inner colorful Tibeb vertical border along the draped Netela edge
    const border = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.58, 0.05), kemisTibebMat);
    border.position.set(-side * 0.06, -0.26, 0.008);
    border.rotation.z = side * -0.06;
    panelPivot.add(border);

    // Lower embroidered Netela end band + delicate cream fringe tassels
    const lowerBand = new THREE.Mesh(new THREE.BoxGeometry(0.155, 0.075, 0.052), kemisTibebMat);
    lowerBand.position.set(side * 0.01, -0.53, 0);
    panelPivot.add(lowerBand);

    const fringe = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.045, 0.02),
      new THREE.MeshStandardMaterial({ color: 0xfefcf5, roughness: 0.95 }),
    );
    fringe.position.set(side * 0.01, -0.585, 0);
    panelPivot.add(fringe);
  });

  // 3. Head: Sculpted Ethiopian Likeness, Braided Hair + Low Back Bun, Gold Stud Earrings
  const head = new THREE.Group();
  head.position.y = 0.39;
  thorax.add(head);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.076, 0.09, 0.11, 12), skinMat);
  neck.position.y = 0.02;
  head.add(neck);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.195, 20, 16), skinMat);
  skull.scale.set(0.95, 1.09, 1.0);
  skull.position.y = 0.22;
  skull.castShadow = true;
  head.add(skull);

  const jaw = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.128, 0.135, 16), skinMat);
  jaw.position.set(0, 0.13, 0.022);
  head.add(jaw);

  // Warm cheekbones
  [-0.088, 0.088].forEach((cx) => {
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), skinMat);
    cheek.scale.set(1.1, 0.78, 0.84);
    cheek.position.set(cx, 0.185, 0.138);
    head.add(cheek);
  });

  // Sculpted Ears + Gleaming Gold Stud Earrings
  ([-1, 1] as const).forEach((side) => {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.034, 10, 8), skinMat);
    ear.scale.set(0.48, 1.12, 0.78);
    ear.position.set(side * 0.188, 0.205, -0.012);
    head.add(ear);

    const earring = new THREE.Mesh(new THREE.SphereGeometry(0.021, 10, 8), goldMat);
    earring.scale.set(0.8, 1.0, 0.8);
    earring.position.set(side * 0.198, 0.175, -0.005);
    head.add(earring);
  });

  // Braided Cornrow Hair Swept Back + Low Rounded Chignon Bun (NO headscarf)
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.198, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hairMat,
  );
  hairCap.scale.set(0.97, 1.06, 1.04);
  hairCap.position.set(0, 0.24, -0.022);
  hairCap.rotation.x = -0.18;
  head.add(hairCap);

  [-0.1, -0.05, 0, 0.05, 0.1].forEach((bx) => {
    const braidRidge = new THREE.Mesh(
      new THREE.CylinderGeometry(0.017, 0.019, 0.28, 8),
      hairMat,
    );
    braidRidge.rotation.x = Math.PI * 0.42;
    braidRidge.position.set(bx, 0.365 - Math.abs(bx) * 0.3, -0.015);
    head.add(braidRidge);
  });

  const lowBunPivot = new THREE.Group();
  lowBunPivot.position.set(0, 0.155, -0.165);
  head.add(lowBunPivot);

  const lowBun = new THREE.Mesh(new THREE.SphereGeometry(0.095, 14, 12), hairMat);
  lowBun.scale.set(1.12, 0.92, 0.95);
  lowBun.position.set(0, 0, -0.02);
  lowBun.castShadow = true;
  lowBunPivot.add(lowBun);

  // Expressive Cartoon Eyes, Eyelid Shutters, Articulated Brows, Nose & Animated Mouth
  const eyeWhiteMat = new THREE.MeshBasicMaterial({ color: 0xfaf6f0 });
  const irisMat = new THREE.MeshBasicMaterial({ color: 0x160c08 });
  const catchlightMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const lidMat = new THREE.MeshStandardMaterial({ color: 0x2c1409, roughness: 0.72 });
  const mouthCavityMat = new THREE.MeshBasicMaterial({ color: 0x3b120d });
  const lipMat = new THREE.MeshStandardMaterial({ color: 0x612d1a, roughness: 0.44 });
  const teethMat = new THREE.MeshStandardMaterial({ color: 0xfefcf8, roughness: 0.22 });

  const makeAuntieEye = (ex: number) => {
    const eyeGroup = new THREE.Group();
    eyeGroup.position.set(ex, 0.228, 0.172);
    head.add(eyeGroup);

    const socket = new THREE.Mesh(new THREE.SphereGeometry(0.034, 10, 8), deepSkinMat);
    socket.scale.set(1.24, 0.74, 0.5);
    socket.position.set(0, 0, -0.01);
    eyeGroup.add(socket);

    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.029, 12, 10), eyeWhiteMat);
    sclera.scale.set(1.22, 0.64, 0.52);
    eyeGroup.add(sclera);

    const pupilGroup = new THREE.Group();
    pupilGroup.position.set(0, 0, 0.012);
    eyeGroup.add(pupilGroup);

    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.019, 10, 10), irisMat);
    iris.scale.set(1.0, 0.92, 0.52);
    pupilGroup.add(iris);

    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.0062, 6, 6), catchlightMat);
    glint.position.set(0.0062, 0.0046, 0.009);
    pupilGroup.add(glint);

    const shutter = new THREE.Mesh(new THREE.SphereGeometry(0.032, 12, 10), skinMat);
    shutter.scale.set(1.22, 0.01, 0.42);
    shutter.position.set(0, 0.015, 0.011);
    shutter.visible = false;
    eyeGroup.add(shutter);

    const upperLid = new THREE.Mesh(
      new THREE.TorusGeometry(0.031, 0.007, 6, 12, Math.PI),
      lidMat,
    );
    upperLid.scale.set(1.2, 0.64, 0.72);
    upperLid.position.set(0, 0.004, 0.012);
    eyeGroup.add(upperLid);

    const lowerLid = new THREE.Mesh(
      new THREE.TorusGeometry(0.029, 0.0048, 6, 12, Math.PI),
      skinMat,
    );
    lowerLid.scale.set(1.18, 0.45, 0.68);
    lowerLid.rotation.z = Math.PI;
    lowerLid.position.set(0, -0.013, 0.009);
    eyeGroup.add(lowerLid);

    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.076, 0.014, 0.02), hairMat);
    brow.position.set(ex, 0.272, 0.184);
    brow.rotation.z = ex < 0 ? -0.18 : 0.18;
    head.add(brow);

    return { eyeGroup, pupilGroup, upperLid, shutter, lowerLid, brow };
  };
  const leftEye = makeAuntieEye(-0.068);
  const rightEye = makeAuntieEye(0.068);

  const noseTip = new THREE.Mesh(new THREE.SphereGeometry(0.027, 10, 8), skinMat);
  noseTip.scale.set(1.15, 0.85, 1.0);
  noseTip.position.set(0, 0.18, 0.205);
  head.add(noseTip);

  const mouthGroup = new THREE.Group();
  mouthGroup.position.set(0, 0.128, 0.186);
  head.add(mouthGroup);

  const mouthCavity = new THREE.Mesh(new THREE.SphereGeometry(0.036, 12, 10), mouthCavityMat);
  mouthCavity.scale.set(1.06, 0.01, 0.45);
  mouthCavity.position.set(0, 0, -0.004);
  mouthCavity.visible = false;
  mouthGroup.add(mouthCavity);

  // Flattened sculpted upper & lower lips sitting cleanly below the nose
  const upperLip = new THREE.Mesh(
    new THREE.TorusGeometry(0.044, 0.0075, 8, 14, Math.PI * 0.68),
    lipMat,
  );
  upperLip.scale.set(1.02, 0.28, 0.85);
  upperLip.position.set(0, 0.006, 0.004);
  upperLip.rotation.z = Math.PI * 0.16;
  mouthGroup.add(upperLip);

  const teeth = new THREE.Mesh(
    new THREE.CylinderGeometry(0.038, 0.038, 0.013, 14, 1, false, -Math.PI * 0.34, Math.PI * 0.68),
    teethMat,
  );
  teeth.scale.set(0.96, 1, 0.64);
  teeth.position.set(0, 0.002, -0.001);
  mouthGroup.add(teeth);

  const lowerLip = new THREE.Mesh(
    new THREE.TorusGeometry(0.042, 0.0088, 8, 14, Math.PI * 0.72),
    lipMat,
  );
  lowerLip.scale.set(1.02, 0.32, 0.88);
  lowerLip.position.set(0, -0.006, 0.003);
  lowerLip.rotation.z = Math.PI * 1.14;
  mouthGroup.add(lowerLip);

  const faceRig: AuntieFaceRig = {
    leftEyeGroup: leftEye.eyeGroup,
    rightEyeGroup: rightEye.eyeGroup,
    leftPupilGroup: leftEye.pupilGroup,
    rightPupilGroup: rightEye.pupilGroup,
    leftUpperLid: leftEye.upperLid,
    rightUpperLid: rightEye.upperLid,
    leftShutter: leftEye.shutter,
    rightShutter: rightEye.shutter,
    leftLowerLid: leftEye.lowerLid,
    rightLowerLid: rightEye.lowerLid,
    leftBrow: leftEye.brow,
    rightBrow: rightEye.brow,
    mouthGroup,
    upperLip,
    lowerLip,
    teeth,
    mouthCavity,
    state: {
      lastTime: 0,
      blinkTimer: 2.2,
      blinkAmount: 0,
      lLidClose: 0.08,
      rLidClose: 0.08,
      lLowerRise: 0.1,
      rLowerRise: 0.1,
      eyeScaleY: 1.0,
      pupilScale: 1.0,
      pupilX: 0,
      pupilY: 0,
      lBrowY: -0.004,
      rBrowY: -0.004,
      lBrowRot: -0.22,
      rBrowRot: 0.22,
      mouthOpen: 0.22,
      mouthWidth: 1.0,
      mouthSmile: -0.35,
      teethVis: 0.25,
    },
  };

  // 4. Articulated Arms with Embroidered Kemis Cuffs + Long Wooden ማማሰያ (Mamaseya) Paddle
  const makeArm = (side: -1 | 1) => {
    const clavicle = new THREE.Group();
    clavicle.position.set(side * 0.145, 0.265, 0);
    thorax.add(clavicle);

    const arm = new THREE.Group();
    arm.position.set(side * 0.14, 0, 0);
    clavicle.add(arm);

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.22, 0);
    arm.add(elbow);

    const wrist = new THREE.Group();
    wrist.position.set(0, -0.21, 0);
    elbow.add(wrist);

    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.068, 0.22, 10), kemisMat);
    sleeve.position.y = -0.11;
    sleeve.castShadow = true;
    arm.add(sleeve);

    // Colorful embroidered cuff band on Kemis sleeve around elbow
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.073, 0.062, 10), kemisTibebMat);
    cuff.position.y = -0.015;
    elbow.add(cuff);

    const elbowJoint = new THREE.Mesh(new THREE.SphereGeometry(0.056, 10, 8), skinMat);
    elbow.add(elbowJoint);

    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.045, 0.21, 10), skinMat);
    forearm.position.y = -0.11;
    elbow.add(forearm);

    const hand = createArticulatedHand(wrist, side, skinMat, deepSkinMat, side === 1);

    if (side === 1) {
      // Authentic long carved wooden ማማሰያ (Mamaseya) gripped cleanly inside articulated fingers & palm
      const mamaseya = new THREE.Group();
      mamaseya.position.set(-0.016, -0.048, 0.004);
      mamaseya.rotation.x = Math.PI * 0.8;

      const shaft = new THREE.Mesh(
        new THREE.CylinderGeometry(0.02, 0.024, 0.86, 10),
        woodMat,
      );
      shaft.position.y = 0.08;
      shaft.castShadow = true;
      mamaseya.add(shaft);

      const paddleBlade = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 0.27, 0.032),
        woodDarkMat,
      );
      paddleBlade.position.y = 0.56;
      paddleBlade.castShadow = true;
      mamaseya.add(paddleBlade);

      const paddleTip = new THREE.Mesh(
        new THREE.CylinderGeometry(0.068, 0.068, 0.032, 12),
        woodDarkMat,
      );
      paddleTip.rotation.x = Math.PI / 2;
      paddleTip.position.y = 0.68;
      mamaseya.add(paddleTip);

      wrist.add(mamaseya);
    }

    return { clavicle, arm, elbow, wrist, hand };
  };
  const leftArmRig = makeArm(-1);
  const rightArmRig = makeArm(1);

  // 5. Articulated Legs + Dark Brown Leather Sandals peeking out below Kemis hem
  const makeAuntieLeg = (side: -1 | 1) =>
    createArticulatedLeg({
      side,
      hips,
      thighLength: 0.37,
      shinLength: 0.37,
      shoeStyle: 'sandal',
      thighMat: skinMat,
      calfMat: skinMat,
      skinMat,
      shoeMat: sandalMat,
      soleMat: sandalMat,
      trimMat: sandalMat,
      accentMat: goldMat,
      outsoleMat: sandalOutsoleMat,
    });
  const leftLegRig = makeAuntieLeg(-1);
  const rightLegRig = makeAuntieLeg(1);

  return {
    root,
    hips,
    torso,
    thorax,
    head,
    faceRig,
    lowBunPivot,
    kemisSkirtPivot,
    netelaBackPivot,
    leftFrontPanelPivot: frontPanelPivots[0],
    rightFrontPanelPivot: frontPanelPivots[1],
    leftClavicle: leftArmRig.clavicle,
    rightClavicle: rightArmRig.clavicle,
    leftArm: leftArmRig.arm,
    rightArm: rightArmRig.arm,
    leftElbow: leftArmRig.elbow,
    rightElbow: rightArmRig.elbow,
    leftWrist: leftArmRig.wrist,
    rightWrist: rightArmRig.wrist,
    leftHand: leftArmRig.hand,
    rightHand: rightArmRig.hand,
    leftLeg: leftLegRig.leg,
    rightLeg: rightLegRig.leg,
    leftKnee: leftLegRig.knee,
    rightKnee: rightLegRig.knee,
    leftAnkle: leftLegRig.ankle,
    rightAnkle: rightLegRig.ankle,
    leftLegRig,
    rightLegRig,
    contactShadow,
    leftFootShadow,
    rightFootShadow,
  };
}

function animateAuntieFace(
  rig: ChasingAuntieRig,
  time: number,
  mood: AuntieMood,
  scolding: boolean,
  dodgeDir: -1 | 0 | 1,
) {
  const face = rig.faceRig;
  const s = face.state;
  const rawDt = s.lastTime === 0 ? 0.016 : time - s.lastTime;
  s.lastTime = time;
  const dt = rawDt > 0 && rawDt < 0.25 ? rawDt : 0.016;

  // Natural blinking on calm chase & dodge; suppressed during intense shout, jump gasp, slide squint, or scolding
  const blinkAllowed = !scolding && (mood === 'chase' || mood === 'dodge');
  if (blinkAllowed) {
    s.blinkTimer -= dt;
    if (s.blinkTimer <= -0.13) {
      s.blinkTimer = 2.6 + ((Math.sin(time * 9.7 + 1.3) + 1) * 0.5) * 1.8;
    }
    if (s.blinkTimer < 0) {
      s.blinkAmount = Math.sin(THREE.MathUtils.clamp(-s.blinkTimer / 0.13, 0, 1) * Math.PI);
    } else {
      s.blinkAmount = 0;
    }
  } else {
    s.blinkAmount = 0;
    s.blinkTimer = Math.max(0.75, s.blinkTimer);
  }

  let tLLid = 0.08;
  let tRLid = 0.08;
  let tLLower = 0.1;
  let tRLower = 0.1;
  let tEyeScaleY = 1.0;
  let tPupilScale = 1.0;
  let tPupilX = 0;
  let tPupilY = 0;
  let tLBrowY = -0.004;
  let tRBrowY = -0.004;
  let tLBrowRot = -0.22;
  let tRBrowRot = 0.22;
  let tMouthOpen = 0.22;
  let tMouthWidth = 1.0;
  let tMouthSmile = -0.32;
  let tTeeth = 0.25;
  let dampSpeed = 14;

  if (scolding || mood === 'scold') {
    // Dramatic booming scold face synchronized to her ማማሰያ whack beat
    const strike = Math.max(0, Math.sin(time * 13.5));
    tLLid = 0.12 + (1 - strike) * 0.2;
    tRLid = 0.04;
    tLLower = 0.28 + strike * 0.18;
    tRLower = 0.2 + strike * 0.15;
    tEyeScaleY = 1.06 + strike * 0.18;
    tPupilScale = 0.92;
    tPupilX = Math.sin(time * 8.5) * 0.005;
    tLBrowY = -0.015 + strike * 0.006;
    tRBrowY = -0.01 + strike * 0.012;
    tLBrowRot = -0.34;
    tRBrowRot = 0.32;
    tMouthOpen = 0.5 + strike * 0.52;
    tMouthWidth = 1.04 + strike * 0.16;
    tMouthSmile = strike > 0.3 ? -0.78 : 0.45; // shouting on whack, smug smirk between hits
    tTeeth = 0.72 + strike * 0.28;
    dampSpeed = 24;
  } else if (mood === 'surge') {
    // Fierce angry admonishing shout while surging right behind runner
    const pulse = (Math.sin(time * 11.0) + 1) * 0.5;
    tLLid = 0.24;
    tRLid = 0.24;
    tLLower = 0.36;
    tRLower = 0.36;
    tEyeScaleY = 0.94;
    tPupilScale = 0.88;
    tLBrowY = -0.018;
    tRBrowY = -0.018;
    tLBrowRot = -0.36;
    tRBrowRot = 0.36;
    tMouthOpen = 0.78 + pulse * 0.2;
    tMouthWidth = 1.18;
    tMouthSmile = -0.82;
    tTeeth = 0.95;
    dampSpeed = 18;
  } else if (mood === 'jump') {
    // Wide surprised alert eyes + raised brows + gasped "oh!" mouth
    tLLid = 0.0;
    tRLid = 0.0;
    tLLower = 0.0;
    tRLower = 0.0;
    tEyeScaleY = 1.32;
    tPupilScale = 0.88;
    tPupilY = 0.006;
    tLBrowY = 0.026;
    tRBrowY = 0.026;
    tLBrowRot = 0.18;
    tRBrowRot = -0.18;
    tMouthOpen = 0.88;
    tMouthWidth = 0.84;
    tMouthSmile = -0.55;
    tTeeth = 0.38;
    dampSpeed = 22;
  } else if (mood === 'slide') {
    // Clenched effort squint + gritted determined grimace during agile low slide
    tLLid = 0.72;
    tRLid = 0.72;
    tLLower = 0.6;
    tRLower = 0.6;
    tEyeScaleY = 0.92;
    tLBrowY = -0.016;
    tRBrowY = -0.016;
    tLBrowRot = -0.28;
    tRBrowRot = 0.28;
    tMouthOpen = 0.34;
    tMouthWidth = 1.18;
    tMouthSmile = -0.25;
    tTeeth = 1.0;
    dampSpeed = 24;
  } else if (mood === 'dodge') {
    // Sharp eyes darting toward target lane + asymmetric cocked brows + focused smirk
    tPupilX = dodgeDir * 0.012;
    tEyeScaleY = 1.02;
    tLBrowY = dodgeDir < 0 ? 0.016 : -0.01;
    tRBrowY = dodgeDir > 0 ? 0.016 : -0.01;
    tLBrowRot = -0.2;
    tRBrowRot = 0.2;
    tMouthOpen = 0.2;
    tMouthWidth = 0.94;
    tMouthSmile = 0.38;
    tTeeth = 0.4;
    dampSpeed = 22;
  } else {
    // Determined stern chase glare
    tLLid = 0.12;
    tRLid = 0.12;
    tLLower = 0.16;
    tRLower = 0.16;
    tEyeScaleY = 0.96;
    tLBrowY = -0.008;
    tRBrowY = -0.008;
    tLBrowRot = -0.24;
    tRBrowRot = 0.24;
    tMouthOpen = 0.26;
    tMouthWidth = 1.02;
    tMouthSmile = -0.45;
    tTeeth = 0.3;
    dampSpeed = 12;
  }

  const alpha = 1 - Math.exp(-dampSpeed * dt);
  s.lLidClose += (tLLid - s.lLidClose) * alpha;
  s.rLidClose += (tRLid - s.rLidClose) * alpha;
  s.lLowerRise += (tLLower - s.lLowerRise) * alpha;
  s.rLowerRise += (tRLower - s.rLowerRise) * alpha;
  s.eyeScaleY += (tEyeScaleY - s.eyeScaleY) * alpha;
  s.pupilScale += (tPupilScale - s.pupilScale) * alpha;
  s.pupilX += (tPupilX - s.pupilX) * alpha;
  s.pupilY += (tPupilY - s.pupilY) * alpha;
  s.lBrowY += (tLBrowY - s.lBrowY) * alpha;
  s.rBrowY += (tRBrowY - s.rBrowY) * alpha;
  s.lBrowRot += (tLBrowRot - s.lBrowRot) * alpha;
  s.rBrowRot += (tRBrowRot - s.rBrowRot) * alpha;
  s.mouthOpen += (tMouthOpen - s.mouthOpen) * alpha;
  s.mouthWidth += (tMouthWidth - s.mouthWidth) * alpha;
  s.mouthSmile += (tMouthSmile - s.mouthSmile) * alpha;
  s.teethVis += (tTeeth - s.teethVis) * alpha;

  const lClose = Math.min(1, Math.max(s.lLidClose, s.blinkAmount));
  const rClose = Math.min(1, Math.max(s.rLidClose, s.blinkAmount));

  face.leftEyeGroup.scale.set(1, s.eyeScaleY, 1);
  face.rightEyeGroup.scale.set(1, s.eyeScaleY, 1);
  face.leftPupilGroup.scale.setScalar(s.pupilScale);
  face.rightPupilGroup.scale.setScalar(s.pupilScale);
  face.leftPupilGroup.position.set(s.pupilX, s.pupilY, 0.012);
  face.rightPupilGroup.position.set(s.pupilX, s.pupilY, 0.012);

  face.leftShutter.visible = lClose > 0.06;
  face.leftShutter.scale.set(1.22, Math.max(0.02, lClose * 0.56), 0.42);
  face.leftShutter.position.y = 0.015 - lClose * 0.015;
  face.leftUpperLid.position.y = 0.004 - lClose * 0.017;
  face.leftLowerLid.position.y = -0.013 + s.lLowerRise * 0.013;

  face.rightShutter.visible = rClose > 0.06;
  face.rightShutter.scale.set(1.22, Math.max(0.02, rClose * 0.56), 0.42);
  face.rightShutter.position.y = 0.015 - rClose * 0.015;
  face.rightUpperLid.position.y = 0.004 - rClose * 0.017;
  face.rightLowerLid.position.y = -0.013 + s.rLowerRise * 0.013;

  face.leftBrow.position.y = 0.272 + s.lBrowY;
  face.leftBrow.rotation.z = s.lBrowRot;
  face.rightBrow.position.y = 0.272 + s.rBrowY;
  face.rightBrow.rotation.z = s.rBrowRot;

  face.mouthGroup.scale.set(s.mouthWidth, 1, 1);
  const openShift = Math.max(0, s.mouthOpen - 0.15);
  face.upperLip.position.y = 0.005 + openShift * 0.006;
  face.upperLip.scale.y = s.mouthSmile < -0.25 ? 0.34 : 0.24;
  face.upperLip.rotation.z = Math.PI * 0.16;

  face.lowerLip.position.y = s.mouthSmile < -0.25
    ? -0.009 - openShift * 0.014
    : -0.004 - openShift * 0.016;
  face.lowerLip.scale.y = s.mouthSmile < -0.25 ? 0.26 + openShift * 0.14 : 0.34 + openShift * 0.14;
  face.lowerLip.rotation.z = s.mouthSmile < -0.25 ? Math.PI * 0.14 : Math.PI * 1.14;

  face.teeth.visible = s.teethVis > 0.12 && s.mouthOpen > 0.14;
  face.teeth.scale.set(0.94, Math.max(0.28, s.teethVis * (0.48 + openShift * 0.32)), 0.62);
  face.teeth.position.y = 0.002 + openShift * 0.003;

  face.mouthCavity.visible = s.mouthOpen > 0.3;
  face.mouthCavity.scale.set(
    s.mouthSmile < -0.45 ? 0.86 : 1.04,
    Math.max(0.08, (s.mouthOpen - 0.22) * 0.72),
    0.45,
  );
  face.mouthCavity.position.y = -0.002 - openShift * 0.005;
}

export function animateChasingAuntieRig(
  rig: ChasingAuntieRig,
  time: number,
  runCycle: number,
  scolding: boolean,
  extra?: AuntieAnimInput,
) {
  const dodgeDir = extra?.dodgeDir ?? 0;
  const dodgeProgress = extra?.dodgeProgress ?? 0;
  const dodgeSettle = extra?.dodgeSettle ?? 0;
  const laneVelocity = extra?.laneVelocity ?? 0;
  const isJumping = extra?.isJumping ?? false;
  const isSliding = extra?.isSliding ?? false;
  const fastDropping = extra?.fastDropping ?? false;
  const landRecovery = extra?.landRecovery ?? 0;
  const isSurging = extra?.isSurging ?? false;
  const slideProgress = extra?.slideProgress ?? 0;
  const jumpElapsed = extra?.jumpElapsed ?? 0;
  const jumpAirDuration = Math.max(0.25, extra?.jumpAirDuration ?? 0.69);
  const vy = extra?.vy ?? 0;
  const mood: AuntieMood = scolding
    ? 'scold'
    : extra?.mood ?? (isSliding || fastDropping ? 'slide' : isJumping ? 'jump' : dodgeDir !== 0 ? 'dodge' : isSurging ? 'surge' : 'chase');

  rig.hips.position.set(0, 0.872, 0);
  rig.hips.rotation.set(0, 0, 0);
  rig.torso.rotation.set(0, 0, 0);
  rig.thorax.rotation.set(0, 0, 0);
  rig.head.rotation.set(0, 0, 0);
  rig.lowBunPivot.rotation.set(0, 0, 0);
  rig.kemisSkirtPivot.rotation.set(0, 0, 0);
  rig.kemisSkirtPivot.scale.set(1, 1, 1);
  rig.netelaBackPivot.rotation.set(0, 0, 0);
  rig.leftFrontPanelPivot.rotation.set(0, 0, 0);
  rig.rightFrontPanelPivot.rotation.set(0, 0, 0);
  rig.leftClavicle.position.y = 0.265;
  rig.rightClavicle.position.y = 0.265;
  rig.leftClavicle.rotation.set(0, 0, 0);
  rig.rightClavicle.rotation.set(0, 0, 0);
  rig.leftArm.rotation.set(0, 0, 0);
  rig.rightArm.rotation.set(0, 0, 0);
  rig.leftElbow.rotation.set(0, 0, 0);
  rig.rightElbow.rotation.set(0, 0, 0);
  rig.leftWrist.rotation.set(0, 0, 0);
  rig.rightWrist.rotation.set(0, 0, 0);
  rig.leftLeg.rotation.set(0, 0, 0);
  rig.rightLeg.rotation.set(0, 0, 0);
  rig.contactShadow.scale.setScalar(1);
  (rig.contactShadow.material as THREE.MeshBasicMaterial).opacity = 0.45;
  (rig.leftFootShadow.material as THREE.MeshBasicMaterial).opacity = 0.55;
  (rig.rightFootShadow.material as THREE.MeshBasicMaterial).opacity = 0.55;
  animateArticulatedHand(rig.leftHand, 0.5, 1);
  animateArticulatedHand(rig.rightHand, 1.05, 0.9);
  animateArticulatedLeg(rig.leftLegRig, -1, 0, 0.08, 0, 0, 0, 0, 0);
  animateArticulatedLeg(rig.rightLegRig, 1, 0, 0.08, 0, 0, 0, 0, 0);

  animateAuntieFace(rig, time, mood, scolding, dodgeDir);

  if (extra?.dragging) {
    // Auntie faces +Z (back toward the starting point), leans forward hauling the runner by their collar with her left hand!
    const dragActive = extra.dragActive ?? true;
    const dragCycle = extra.dragCycle ?? time * 7.2;
    const step = dragActive ? Math.sin(dragCycle) : 0;
    const stepOpp = -step;
    const bob = dragActive ? Math.abs(step) : 0;
    const breath = !dragActive ? Math.sin(time * 4.2) * 0.035 : 0;

    rig.root.rotation.y = 0; // Facing +Z back to start
    rig.hips.position.set(0, 0.72 + bob * 0.055 + breath * 0.3, 0);
    rig.hips.rotation.set(0, step * 0.14, step * 0.055);

    // Deep forward leaning pull so the clenched left fist sits low right on the runner's collar
    rig.torso.rotation.x = 0.46 + bob * 0.05 + breath;
    rig.thorax.rotation.y = -0.22 - step * 0.1;
    rig.head.rotation.x = -0.26 - breath * 0.6;
    rig.head.rotation.y = -0.14 + Math.sin(time * 2.4) * 0.24;

    // Left arm reaches straight down-back clutching the player's collar in a tight fist
    rig.leftClavicle.position.y = 0.245;
    rig.leftArm.rotation.set(0.46 + bob * 0.05, -0.12, -0.14);
    rig.leftElbow.rotation.set(-0.14, 0, 0);
    rig.leftWrist.rotation.set(-0.28, 0, 0);
    animateArticulatedHand(rig.leftHand, 1.38, 0.7);

    // Right arm waves the wooden ማማሰያ paddle scoldingly as she marches them back to start
    const wag = Math.sin(time * 9.5);
    rig.rightArm.rotation.set(-1.12 + wag * 0.28, 0, 0.3);
    rig.rightElbow.rotation.set(-0.55 - Math.max(0, wag) * 0.35, 0, 0);
    rig.rightWrist.rotation.set(0.12, 0, 0.08);
    animateArticulatedHand(rig.rightHand, 1.12, 0.85);

    // Heavy braced march stride while hauling weight behind her (or tired stance once back at start)
    if (dragActive) {
      animateArticulatedLeg(
        rig.leftLegRig,
        -1,
        -0.36 + step * 0.44,
        0.5 + Math.max(0, step) * 0.38,
        0.14,
        0,
        0.18,
        0,
        0,
      );
      animateArticulatedLeg(
        rig.rightLegRig,
        1,
        -0.36 + stepOpp * 0.44,
        0.5 + Math.max(0, stepOpp) * 0.38,
        0.14,
        0,
        0.18,
        0,
        0,
      );
    } else {
      animateArticulatedLeg(rig.leftLegRig, -1, -0.32, 0.56, 0.16, 0, 0.14, 0, 0);
      animateArticulatedLeg(rig.rightLegRig, 1, -0.24, 0.48, 0.14, 0, 0.14, 0, 0);
    }
    rig.kemisSkirtPivot.rotation.x = 0.2 + bob * 0.08;
    rig.netelaBackPivot.rotation.x = 0.32 + bob * 0.12;
    rig.leftFrontPanelPivot.rotation.x = 0.14 + bob * 0.08;
    rig.rightFrontPanelPivot.rotation.x = 0.14 + bob * 0.08;
    rig.lowBunPivot.rotation.x = -0.1 + bob * 0.1;
    updateFootShadowDisc(rig.leftFootShadow, rig.leftLegRig, -1, rig.hips.position.y, 0, -0.32, 0.52, 0.14);
    updateFootShadowDisc(rig.rightFootShadow, rig.rightLegRig, 1, rig.hips.position.y, 0, -0.32, 0.52, 0.14);
    return;
  }

  if (scolding) {
    // Up-close scolding & repeatedly whacking/hitting the fallen player with her ማማሰያ!
    rig.root.rotation.y = -0.72;
    const whackCycle = Math.sin(time * 13.5);
    const strikeDown = Math.max(0, whackCycle); // crisp downward thwack beat
    rig.hips.position.y = 0.855 + strikeDown * 0.03;
    rig.torso.rotation.x = 0.2 + strikeDown * 0.22;
    rig.thorax.rotation.y = -0.14 + strikeDown * 0.28;
    rig.head.rotation.x = -0.05;
    rig.head.rotation.y = Math.sin(time * 8.5) * 0.2;
    rig.leftArm.rotation.z = -0.58; // Left hand firmly on hip while scolding
    rig.leftArm.rotation.x = 0.12;
    rig.leftElbow.rotation.z = 0.72;
    animateArticulatedHand(rig.leftHand, 0.72, 0.9);
    // Right arm swings high then smacks the long ማማሰያ right down onto the fallen runner!
    rig.rightArm.rotation.x = -2.05 + strikeDown * 1.18;
    rig.rightArm.rotation.z = 0.22 - strikeDown * 0.15;
    rig.rightElbow.rotation.x = -0.45 - strikeDown * 0.55;
    animateArticulatedHand(rig.rightHand, 1.12, 0.85);
    animateArticulatedLeg(rig.leftLegRig, -1, -0.06, 0.14, -0.08, 0, 0.2, 0, 0);
    animateArticulatedLeg(rig.rightLegRig, 1, -0.08, 0.18, -0.1, 0, 0.25, 0, 0);
    updateFootShadowDisc(rig.leftFootShadow, rig.leftLegRig, -1, rig.hips.position.y, 0, -0.06, 0.14, -0.08);
    updateFootShadowDisc(rig.rightFootShadow, rig.rightLegRig, 1, rig.hips.position.y, 0, -0.08, 0.18, -0.1);
    return;
  }

  // All athletic chase states face -Z toward the runner
  rig.root.rotation.y = Math.PI;

  // Shared lateral dodge banking curve (15-24 deg roll + overshoot settle wobble)
  let bankAngle = 0;
  let bankStrength = 0;
  if (dodgeDir !== 0 && dodgeProgress > 0 && dodgeProgress < 1 && dodgeSettle <= 0) {
    bankStrength = Math.sin(Math.min(1, dodgeProgress) * Math.PI * 0.8);
    bankAngle = dodgeDir * 0.38 * bankStrength;
  } else if (dodgeDir !== 0 && dodgeSettle > 0) {
    bankAngle = -dodgeDir * 0.08 * Math.sin((1 - dodgeSettle) * Math.PI) * dodgeSettle;
    bankStrength = dodgeSettle * 0.25;
  } else if (Math.abs(laneVelocity) > 0.25) {
    bankAngle = THREE.MathUtils.clamp(laneVelocity * 0.025, -0.3, 0.3);
    bankStrength = Math.min(1, Math.abs(bankAngle) / 0.3);
  }

  // 1. Agile Low Slide (baseball-style duck keeping her Kemis tucked cleanly back!)
  if (isSliding || fastDropping) {
    const enter = fastDropping ? 1 : Math.min(1, slideProgress / 0.14);
    const exit = fastDropping ? 0 : Math.max(0, (slideProgress - 0.78) / 0.22);
    const sAmt = Math.sin(enter * Math.PI * 0.5) * (1 - exit * exit);

    rig.hips.position.set(0, THREE.MathUtils.lerp(0.84, 0.39, sAmt), -0.08 * sAmt);
    rig.hips.rotation.z = bankAngle * 0.5 + 0.14 * sAmt;
    rig.hips.rotation.y = -0.26 * sAmt;
    rig.torso.rotation.x = THREE.MathUtils.lerp(0.2, -0.44, sAmt); // lean back sleekly under arch
    rig.thorax.rotation.y = 0.22 * sAmt;
    rig.head.rotation.x = 0.42 * sAmt; // chin tucked, eyes locked straight ahead
    rig.head.rotation.y = -bankAngle * 0.3;

    // Lead leg extended forward low, trail leg bent neatly underneath
    animateArticulatedLeg(rig.rightLegRig, 1, -1.32 * sAmt, 0.28 * sAmt + 0.08, 0.24 * sAmt, -0.1, 0, 0, 0);
    animateArticulatedLeg(rig.leftLegRig, -1, -0.58 * sAmt, 1.48 * sAmt + 0.12, 0.22 * sAmt, 0, 0.1, 0, 0);

    // Tuck Kemis skirt BACK (+X swings -Y toward -Z!) so dress drapes tidily behind legs with zero underside flip
    rig.kemisSkirtPivot.rotation.x = 0.86 * sAmt;
    rig.kemisSkirtPivot.rotation.z = 0.1 * sAmt;
    rig.kemisSkirtPivot.scale.set(0.98, 1.0 - 0.32 * sAmt, 0.84);
    rig.netelaBackPivot.rotation.x = 0.72 * sAmt + Math.sin(time * 22) * 0.08;
    rig.leftFrontPanelPivot.rotation.x = 0.52 * sAmt;
    rig.rightFrontPanelPivot.rotation.x = 0.44 * sAmt;
    rig.lowBunPivot.rotation.x = 0.42 * sAmt;

    // Left hand braces/sweeps backward for low balance; right hand tucks ማማሰያ safe beside chest
    rig.leftArm.rotation.set(0.32 * sAmt, 0, -0.58 * sAmt);
    rig.leftElbow.rotation.x = -0.65 * sAmt;
    rig.rightArm.rotation.set(-0.95 * sAmt, 0, 0.44 * sAmt);
    rig.rightElbow.rotation.x = -1.35 * sAmt;
    rig.rightWrist.rotation.x = 0.35 * sAmt;
    animateArticulatedHand(rig.leftHand, 0.32, 1.1);
    animateArticulatedHand(rig.rightHand, 1.1, 0.85);

    rig.contactShadow.scale.set(1.38, 1.38, 1.38);
    (rig.contactShadow.material as THREE.MeshBasicMaterial).opacity = 0.5;
    (rig.leftFootShadow.material as THREE.MeshBasicMaterial).opacity = 0.25;
    (rig.rightFootShadow.material as THREE.MeshBasicMaterial).opacity = 0.25;
    return;
  }

  // 2. Heroic Athletic Jump (clearing market carts cleanly with Kemis flare)
  if (isJumping) {
    const airFrac = THREE.MathUtils.clamp(jumpElapsed / jumpAirDuration, 0, 1);
    const takeoffSnap = jumpElapsed < 0.045 ? Math.sin((jumpElapsed / 0.045) * Math.PI) : 0;
    const ascendBlend = THREE.MathUtils.clamp(vy / 11.8, 0, 1);
    const apexBlend = 1 - Math.min(1, Math.abs(vy) / 5.5);
    const descendBlend = THREE.MathUtils.clamp(-vy / 11.8, 0, 1);

    rig.hips.position.y = 0.88 - takeoffSnap * 0.14 + apexBlend * 0.08;
    rig.hips.rotation.z = bankAngle;
    rig.hips.rotation.y = 0.12 * (1 - apexBlend);
    rig.torso.rotation.x = 0.2 * ascendBlend + 0.06 * apexBlend + 0.14 * descendBlend;
    rig.thorax.rotation.y = -0.18 * ascendBlend;
    rig.head.rotation.x = -rig.torso.rotation.x * 0.78 - ascendBlend * 0.08;
    rig.head.rotation.z = -bankAngle * 0.65;

    // Asymmetric heroic mid-air stride: lead knee driven up high, trail leg swept back -> tuck at apex -> reach down to land
    const rHipX = -1.32 * ascendBlend - 0.92 * apexBlend - 0.42 * descendBlend;
    const rKneeX = 1.62 * ascendBlend + 1.52 * apexBlend + 0.34 * descendBlend;
    const lHipX = 0.45 * ascendBlend - 0.58 * apexBlend - 0.28 * descendBlend;
    const lKneeX = 0.46 * ascendBlend + 1.48 * apexBlend + 0.24 * descendBlend;
    animateArticulatedLeg(rig.rightLegRig, 1, rHipX, rKneeX, 0.22, -0.2, 0, 0, 0);
    animateArticulatedLeg(rig.leftLegRig, -1, lHipX, lKneeX, 0.35, -0.15, 0, 0, 0);

    // Left arm drives up-open, right arm lifts ማማሰያ high for dramatic mid-air balance!
    rig.leftArm.rotation.set(-1.35 * ascendBlend - 0.6 * descendBlend, 0, -0.45 - apexBlend * 0.25);
    rig.leftElbow.rotation.x = -1.25;
    rig.rightArm.rotation.set(-1.55 * ascendBlend - 0.95 * (1 - ascendBlend), 0, 0.42 + apexBlend * 0.18);
    rig.rightElbow.rotation.x = -0.78;
    rig.rightWrist.rotation.x = 0.15;
    animateArticulatedHand(rig.leftHand, 0.35, 1.15);
    animateArticulatedHand(rig.rightHand, 1.08, 0.85);

    // Flare Kemis skirt gently BACK (+X) & shorten slightly so leaping knees read cleanly
    rig.kemisSkirtPivot.rotation.x = 0.36 * ascendBlend + 0.18 * apexBlend - 0.06 * descendBlend;
    rig.kemisSkirtPivot.rotation.z = -bankAngle * 0.45;
    rig.kemisSkirtPivot.scale.set(1.04, 0.84 + 0.16 * descendBlend, 1.06);
    rig.netelaBackPivot.rotation.x = 0.55 + Math.sin(airFrac * Math.PI) * 0.35;
    rig.leftFrontPanelPivot.rotation.x = 0.42;
    rig.rightFrontPanelPivot.rotation.x = 0.34;
    rig.lowBunPivot.rotation.x = 0.38 - descendBlend * 0.45;

    // Shadow shrinks softly with height
    const shadowFade = Math.max(0.42, 1 - (1 - Math.abs(airFrac - 0.5) * 2) * 0.48);
    rig.contactShadow.scale.setScalar(shadowFade);
    (rig.contactShadow.material as THREE.MeshBasicMaterial).opacity = 0.42 * shadowFade;
    (rig.leftFootShadow.material as THREE.MeshBasicMaterial).opacity = 0.16;
    (rig.rightFootShadow.material as THREE.MeshBasicMaterial).opacity = 0.16;
    return;
  }

  // 3. Chasing Sprint / Surge + Lateral Dodge Banking + Landing Squash Recovery
  const u = ((runCycle / (Math.PI * 2)) % 1 + 1) % 1;
  const uOpp = (u + 0.5) % 1;
  const uLagThorax = (u - 0.045 + 1) % 1;
  const uLagFingers = (u - 0.04 + 1) % 1;
  const uOppLagFingers = (uOpp - 0.04 + 1) % 1;
  const uLagCloth = (u - 0.085 + 1) % 1;

  const landSquash = Math.sin(THREE.MathUtils.clamp(landRecovery, 0, 1) * Math.PI * 0.85);
  const pelvisY = sampleCyclicHermite(u, SPRINT_PELVIS_Y) - 0.055 - landSquash * 0.18;
  const pelvisYaw = sampleCyclicHermite(u, SPRINT_PELVIS_YAW);
  const thoraxCounterYaw = -sampleCyclicHermite(uLagThorax, SPRINT_PELVIS_YAW) * 2.0;

  rig.hips.position.y = pelvisY;
  rig.hips.rotation.y = pelvisYaw;
  rig.hips.rotation.z = bankAngle;
  rig.torso.rotation.x =
    (isSurging ? 0.3 : 0.22) + (pelvisY - 0.875) * 0.14 + landSquash * 0.24 + (extra?.lungeLean ?? 0);
  rig.thorax.rotation.y = thoraxCounterYaw;
  rig.thorax.rotation.z = -pelvisYaw * 0.16 + bankAngle * 0.22;

  // Horizon-locked head stabilization (counter-rolls against lane dodge bank so eyes stay forward!)
  const bounceOffset = pelvisY - 0.875;
  rig.head.rotation.x = -rig.torso.rotation.x * 0.86 - bounceOffset * 0.25;
  rig.head.rotation.y = -(pelvisYaw + thoraxCounterYaw) * 0.72 + bankAngle * 0.25;
  rig.head.rotation.z = -bankAngle * 0.72;

  // Articulated legs, calf musculature, & sandals with landing squash compensation
  const rawRightHipX = sampleCyclicHermite(u, SPRINT_HIP_X);
  const rightHipX = (rawRightHipX < 0 ? rawRightHipX * 0.56 : rawRightHipX * 0.8) - landSquash * 0.36;
  const rightKneeX = sampleCyclicHermite(u, SPRINT_KNEE_X) * 0.7 + landSquash * 0.65;
  const rightAnkleX = sampleCyclicHermite(u, SPRINT_ANKLE_X);
  const rightBallFlex = sampleCyclicHermite(u, SPRINT_FOREFOOT_FLEX);
  const rightSquash = Math.min(1, sampleCyclicHermite(u, SPRINT_MIDSOLE_SQUASH) + landSquash * 0.6);
  const rightStrapWhip = THREE.MathUtils.clamp((rightKneeX - 0.75) * 0.16 - rightSquash * 0.1, -0.12, 0.28);

  const rawLeftHipX = sampleCyclicHermite(uOpp, SPRINT_HIP_X);
  const leftHipX = (rawLeftHipX < 0 ? rawLeftHipX * 0.56 : rawLeftHipX * 0.8) - landSquash * 0.36;
  const leftKneeX = sampleCyclicHermite(uOpp, SPRINT_KNEE_X) * 0.7 + landSquash * 0.65;
  const leftAnkleX = sampleCyclicHermite(uOpp, SPRINT_ANKLE_X);
  const leftBallFlex = sampleCyclicHermite(uOpp, SPRINT_FOREFOOT_FLEX);
  const leftSquash = Math.min(1, sampleCyclicHermite(uOpp, SPRINT_MIDSOLE_SQUASH) + landSquash * 0.6);
  const leftStrapWhip = THREE.MathUtils.clamp((leftKneeX - 0.75) * 0.16 - leftSquash * 0.1, -0.12, 0.28);

  rig.leftLeg.rotation.z = -bankAngle * 0.32;
  rig.rightLeg.rotation.z = -bankAngle * 0.32;

  animateArticulatedLeg(
    rig.rightLegRig,
    1,
    rightHipX,
    rightKneeX,
    rightAnkleX,
    rightBallFlex,
    rightSquash,
    rightStrapWhip,
    0,
  );
  animateArticulatedLeg(
    rig.leftLegRig,
    -1,
    leftHipX,
    leftKneeX,
    leftAnkleX,
    leftBallFlex,
    leftSquash,
    leftStrapWhip,
    0,
  );
  updateFootShadowDisc(rig.rightFootShadow, rig.rightLegRig, 1, pelvisY, 0, rightHipX, rightKneeX, rightAnkleX);
  updateFootShadowDisc(rig.leftFootShadow, rig.leftLegRig, -1, pelvisY, 0, leftHipX, leftKneeX, leftAnkleX);

  // Left arm pumps contralateral + flares outward slightly during lateral dodge for counterbalance
  const leftArmX = sampleCyclicHermite(uOpp, SPRINT_ARM_X);
  const leftElbowX = sampleCyclicHermite(uOpp, SPRINT_ELBOW_X);
  const leftFront = Math.max(0, -leftArmX);
  const leftBack = Math.max(0, leftArmX);
  const leftFingerCurl = sampleCyclicHermite(uOppLagFingers, SPRINT_FINGER_CURL);
  const leftFlare = dodgeDir > 0 ? bankStrength * 0.42 : -bankStrength * 0.12;

  rig.leftClavicle.position.y = 0.265 + leftFront * 0.024;
  rig.leftClavicle.rotation.z = -leftFront * 0.07;
  rig.leftArm.rotation.x = leftArmX;
  rig.leftArm.rotation.y = leftFront * 0.24;
  rig.leftArm.rotation.z = -0.18 - leftBack * 0.26 - leftFlare;
  rig.leftElbow.rotation.x = leftElbowX;
  rig.leftWrist.rotation.z = -(0.09 + leftFront * 0.13);
  rig.leftWrist.rotation.x = 0.04 + leftFront * 0.08;
  animateArticulatedHand(rig.leftHand, leftFingerCurl, 1.0 - leftFront * 0.18);

  // Right arm brandishes & pumps the wooden ማማሰያ paddle (wilder & higher when surging + delayed wrist inertia!)
  const rightArmCycle = sampleCyclicHermite(u, SPRINT_ARM_X);
  const rightElbowX = sampleCyclicHermite(u, SPRINT_ELBOW_X);
  const rightFront = Math.max(0, -rightArmCycle);
  const rightFingerCurl = sampleCyclicHermite(uLagFingers, SPRINT_FINGER_CURL);
  const rightFlare = dodgeDir < 0 ? bankStrength * 0.36 : -bankStrength * 0.1;
  rig.rightClavicle.position.y = 0.265 + rightFront * 0.024;
  rig.rightClavicle.rotation.z = rightFront * 0.07;
  rig.rightArm.rotation.x = (isSurging ? -1.02 : -0.68) + rightArmCycle * (isSurging ? 0.44 : 0.36);
  rig.rightArm.rotation.z = 0.22 + rightFlare;
  rig.rightElbow.rotation.x = rightElbowX * (isSurging ? 0.56 : 0.72);
  rig.rightWrist.rotation.x =
    0.12 +
    Math.sin(time * (isSurging ? 18 : 12)) * (isSurging ? 0.2 : 0.1) +
    (extra?.mamaseyaPitchLag ?? 0);
  rig.rightWrist.rotation.z = 0.08 + (extra?.mamaseyaRollLag ?? 0);
  animateArticulatedHand(rig.rightHand, 1.02 + rightFingerCurl * 0.14, 0.85);

  // Snappy micro-delayed bounce & centrifugal dodge sway on Kemis skirt, Netela shawl drapes, and bun
  const clothBounce = sampleCyclicHermite(uLagCloth, SPRINT_PELVIS_Y) - 0.92;
  const clothLagX = extra?.clothLagX ?? 0;
  const clothLagZ = extra?.clothLagZ ?? 0;
  const maxKneeForward = Math.max(0, -rightHipX, -leftHipX);
  rig.kemisSkirtPivot.rotation.x = -0.04 - maxKneeForward * 0.14 + clothBounce * 0.22 - landSquash * 0.18 + clothLagX * 0.7;
  rig.kemisSkirtPivot.rotation.z = -bankAngle * 0.55 + clothLagZ * 0.65;
  rig.netelaBackPivot.rotation.x = (isSurging ? 0.34 : 0.2) + clothBounce * 1.15 + clothLagX;
  rig.netelaBackPivot.rotation.z = -bankAngle * 0.48 + clothLagZ;
  rig.leftFrontPanelPivot.rotation.x = 0.12 + clothBounce * 1.0 + leftArmX * 0.12 + clothLagX * 0.85;
  rig.rightFrontPanelPivot.rotation.x = 0.12 + clothBounce * 1.0 - rightFront * 0.12 + clothLagX * 0.85;
  rig.lowBunPivot.rotation.x = clothBounce * 1.25 + clothLagX * 0.9;
  rig.lowBunPivot.rotation.z = -bankAngle * 0.4 + clothLagZ * 0.7;
}

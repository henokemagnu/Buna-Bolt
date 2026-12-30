import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { WorldTextures } from './textures';

export const PLAYABLE_BOULEVARD_HALF_WIDTH = 4.4;
export const MEDIAN_OUTER_EDGE_X = 6.25;
export const OUTER_AVENUE_INNER_MIN_X = 6.42;
export const OUTER_AVENUE_OUTER_MAX_X = 10.82;

export type OuterSublaneId = 'left_fast' | 'left_shoulder' | 'right_fast' | 'right_shoulder';

export interface OuterSublaneSpec {
  id: OuterSublaneId;
  laneX: number;
  direction: 1 | -1; // +1 oncoming (+Z), -1 forward (-Z)
  isShoulder: boolean;
}

export const OUTER_TRAFFIC_SUBLANES: readonly OuterSublaneSpec[] = [
  { id: 'left_fast', laneX: -7.38, direction: 1, isShoulder: false },
  { id: 'left_shoulder', laneX: -9.68, direction: 1, isShoulder: true },
  { id: 'right_fast', laneX: 7.38, direction: -1, isShoulder: false },
  { id: 'right_shoulder', laneX: 9.68, direction: -1, isShoulder: true },
] as const;

export type AddisVehicleKind =
  | 'hiace_cobalt'
  | 'hiace_cream'
  | 'bus_sheger'
  | 'bus_anbessa'
  | 'bus_corridor'
  | 'lada_taxi'
  | 'classic_sedan'
  | 'vitz_hatch'
  | 'ride_green_yellow'
  | 'ride_white_yellow'
  | 'ev_crossover'
  | 'pickup_toyota'
  | 'isuzu_flatbed'
  | 'land_cruiser';

export interface AddisVehicleSpec {
  kind: AddisVehicleKind;
  width: number;
  length: number;
  height: number;
  wheelRadius: number;
  wheelWidth: number;
  frontAxleZ: number;
  rearAxleZ: number;
  trackHalfWidth: number;
  cruiseMin: number;
  cruiseMax: number;
  bobAmp: number;
  ledHeadlights: boolean;
}

export const ADDIS_VEHICLE_SPECS: Record<AddisVehicleKind, AddisVehicleSpec> = {
  hiace_cobalt: {
    kind: 'hiace_cobalt',
    width: 1.76,
    length: 4.46,
    height: 2.12,
    wheelRadius: 0.31,
    wheelWidth: 0.21,
    frontAxleZ: 1.44,
    rearAxleZ: -1.36,
    trackHalfWidth: 0.84,
    cruiseMin: 8.6,
    cruiseMax: 10.8,
    bobAmp: 0.015,
    ledHeadlights: false,
  },
  hiace_cream: {
    kind: 'hiace_cream',
    width: 1.76,
    length: 4.46,
    height: 2.12,
    wheelRadius: 0.31,
    wheelWidth: 0.21,
    frontAxleZ: 1.44,
    rearAxleZ: -1.36,
    trackHalfWidth: 0.84,
    cruiseMin: 8.4,
    cruiseMax: 10.6,
    bobAmp: 0.016,
    ledHeadlights: false,
  },
  bus_sheger: {
    kind: 'bus_sheger',
    width: 2.18,
    length: 8.0,
    height: 3.04,
    wheelRadius: 0.43,
    wheelWidth: 0.28,
    frontAxleZ: 2.52,
    rearAxleZ: -2.28,
    trackHalfWidth: 1.01,
    cruiseMin: 6.4,
    cruiseMax: 8.2,
    bobAmp: 0.013,
    ledHeadlights: false,
  },
  bus_anbessa: {
    kind: 'bus_anbessa',
    width: 2.18,
    length: 8.0,
    height: 3.04,
    wheelRadius: 0.43,
    wheelWidth: 0.28,
    frontAxleZ: 2.52,
    rearAxleZ: -2.28,
    trackHalfWidth: 1.01,
    cruiseMin: 6.2,
    cruiseMax: 8.0,
    bobAmp: 0.015,
    ledHeadlights: false,
  },
  bus_corridor: {
    kind: 'bus_corridor',
    width: 2.16,
    length: 7.75,
    height: 2.98,
    wheelRadius: 0.42,
    wheelWidth: 0.27,
    frontAxleZ: 2.45,
    rearAxleZ: -2.2,
    trackHalfWidth: 1.0,
    cruiseMin: 6.6,
    cruiseMax: 8.4,
    bobAmp: 0.013,
    ledHeadlights: false,
  },
  lada_taxi: {
    kind: 'lada_taxi',
    width: 1.68,
    length: 3.92,
    height: 1.54,
    wheelRadius: 0.27,
    wheelWidth: 0.18,
    frontAxleZ: 1.24,
    rearAxleZ: -1.16,
    trackHalfWidth: 0.8,
    cruiseMin: 9.8,
    cruiseMax: 12.2,
    bobAmp: 0.012,
    ledHeadlights: false,
  },
  classic_sedan: {
    kind: 'classic_sedan',
    width: 1.7,
    length: 4.02,
    height: 1.46,
    wheelRadius: 0.27,
    wheelWidth: 0.19,
    frontAxleZ: 1.28,
    rearAxleZ: -1.2,
    trackHalfWidth: 0.81,
    cruiseMin: 10.6,
    cruiseMax: 13.0,
    bobAmp: 0.01,
    ledHeadlights: false,
  },
  vitz_hatch: {
    kind: 'vitz_hatch',
    width: 1.7,
    length: 3.68,
    height: 1.5,
    wheelRadius: 0.27,
    wheelWidth: 0.19,
    frontAxleZ: 1.18,
    rearAxleZ: -1.14,
    trackHalfWidth: 0.81,
    cruiseMin: 12.0,
    cruiseMax: 14.5,
    bobAmp: 0.008,
    ledHeadlights: true,
  },
  ride_green_yellow: {
    kind: 'ride_green_yellow',
    width: 1.7,
    length: 3.84,
    height: 1.5,
    wheelRadius: 0.27,
    wheelWidth: 0.19,
    frontAxleZ: 1.22,
    rearAxleZ: -1.16,
    trackHalfWidth: 0.81,
    cruiseMin: 11.8,
    cruiseMax: 14.4,
    bobAmp: 0.009,
    ledHeadlights: true,
  },
  ride_white_yellow: {
    kind: 'ride_white_yellow',
    width: 1.7,
    length: 3.84,
    height: 1.5,
    wheelRadius: 0.27,
    wheelWidth: 0.19,
    frontAxleZ: 1.22,
    rearAxleZ: -1.16,
    trackHalfWidth: 0.81,
    cruiseMin: 11.6,
    cruiseMax: 14.2,
    bobAmp: 0.009,
    ledHeadlights: true,
  },
  ev_crossover: {
    kind: 'ev_crossover',
    width: 1.82,
    length: 4.14,
    height: 1.64,
    wheelRadius: 0.31,
    wheelWidth: 0.21,
    frontAxleZ: 1.32,
    rearAxleZ: -1.28,
    trackHalfWidth: 0.87,
    cruiseMin: 12.2,
    cruiseMax: 14.8,
    bobAmp: 0.006,
    ledHeadlights: true,
  },
  pickup_toyota: {
    kind: 'pickup_toyota',
    width: 1.84,
    length: 4.72,
    height: 1.76,
    wheelRadius: 0.34,
    wheelWidth: 0.23,
    frontAxleZ: 1.54,
    rearAxleZ: -1.46,
    trackHalfWidth: 0.88,
    cruiseMin: 9.6,
    cruiseMax: 12.4,
    bobAmp: 0.013,
    ledHeadlights: true,
  },
  isuzu_flatbed: {
    kind: 'isuzu_flatbed',
    width: 2.04,
    length: 5.58,
    height: 2.52,
    wheelRadius: 0.38,
    wheelWidth: 0.25,
    frontAxleZ: 1.88,
    rearAxleZ: -1.68,
    trackHalfWidth: 0.94,
    cruiseMin: 6.8,
    cruiseMax: 8.8,
    bobAmp: 0.017,
    ledHeadlights: false,
  },
  land_cruiser: {
    kind: 'land_cruiser',
    width: 1.86,
    length: 4.56,
    height: 1.88,
    wheelRadius: 0.36,
    wheelWidth: 0.24,
    frontAxleZ: 1.48,
    rearAxleZ: -1.42,
    trackHalfWidth: 0.89,
    cruiseMin: 11.4,
    cruiseMax: 13.8,
    bobAmp: 0.011,
    ledHeadlights: true,
  },
};

export interface TrafficSimVehicle {
  id: number;
  kind: AddisVehicleKind;
  sublane: OuterSublaneId;
  laneX: number;
  direction: 1 | -1;
  width: number;
  length: number;
  wheelRadius: number;
  cruiseSpeed: number;
  currentSpeed: number;
  z: number;
  initialZ: number;
  wheelAngle: number;
  bobPhase: number;
  bobAmp: number;
  bobY: number;
  pitchRad: number;
  braking: boolean;
  brakeAmount: number;
}

export interface FleetSlotDefinition {
  kind: AddisVehicleKind;
  sublane: OuterSublaneId;
  z: number;
  cruiseSpeed: number;
  variantSeed: number;
}

export const ADDIS_TRAFFIC_FLEET_PLAN: readonly FleetSlotDefinition[] = [
  // Left oncoming fast sub-lane (x = -7.38, dir = +1)
  { kind: 'vitz_hatch', sublane: 'left_fast', z: -24, cruiseSpeed: 13.6, variantSeed: 0 },
  { kind: 'ride_green_yellow', sublane: 'left_fast', z: -64, cruiseSpeed: 13.1, variantSeed: 1 },
  { kind: 'lada_taxi', sublane: 'left_fast', z: -104, cruiseSpeed: 11.2, variantSeed: 2 },
  { kind: 'land_cruiser', sublane: 'left_fast', z: -146, cruiseSpeed: 12.8, variantSeed: 0 },
  { kind: 'hiace_cobalt', sublane: 'left_fast', z: -188, cruiseSpeed: 10.6, variantSeed: 3 },

  // Left oncoming outer shoulder (x = -9.68, dir = +1)
  { kind: 'bus_sheger', sublane: 'left_shoulder', z: -18, cruiseSpeed: 7.4, variantSeed: 0 },
  { kind: 'hiace_cream', sublane: 'left_shoulder', z: -56, cruiseSpeed: 9.2, variantSeed: 1 },
  { kind: 'isuzu_flatbed', sublane: 'left_shoulder', z: -96, cruiseSpeed: 7.6, variantSeed: 2 },
  { kind: 'bus_anbessa', sublane: 'left_shoulder', z: -138, cruiseSpeed: 7.0, variantSeed: 1 },
  { kind: 'pickup_toyota', sublane: 'left_shoulder', z: -176, cruiseSpeed: 9.8, variantSeed: 0 },
  { kind: 'hiace_cobalt', sublane: 'left_shoulder', z: -212, cruiseSpeed: 8.9, variantSeed: 4 },

  // Right forward fast sub-lane (x = +7.38, dir = -1)
  { kind: 'ev_crossover', sublane: 'right_fast', z: -14, cruiseSpeed: 14.0, variantSeed: 0 },
  { kind: 'ride_white_yellow', sublane: 'right_fast', z: -54, cruiseSpeed: 13.2, variantSeed: 1 },
  { kind: 'classic_sedan', sublane: 'right_fast', z: -94, cruiseSpeed: 11.8, variantSeed: 2 },
  { kind: 'vitz_hatch', sublane: 'right_fast', z: -136, cruiseSpeed: 13.8, variantSeed: 3 },
  { kind: 'land_cruiser', sublane: 'right_fast', z: -178, cruiseSpeed: 12.6, variantSeed: 1 },

  // Right forward outer shoulder (x = +9.68, dir = -1)
  { kind: 'isuzu_flatbed', sublane: 'right_shoulder', z: -8, cruiseSpeed: 7.8, variantSeed: 0 },
  { kind: 'bus_anbessa', sublane: 'right_shoulder', z: -48, cruiseSpeed: 6.9, variantSeed: 2 },
  { kind: 'hiace_cobalt', sublane: 'right_shoulder', z: -88, cruiseSpeed: 9.4, variantSeed: 5 },
  { kind: 'pickup_toyota', sublane: 'right_shoulder', z: -126, cruiseSpeed: 10.2, variantSeed: 1 },
  { kind: 'bus_corridor', sublane: 'right_shoulder', z: -168, cruiseSpeed: 7.3, variantSeed: 0 },
  { kind: 'hiace_cream', sublane: 'right_shoulder', z: -206, cruiseSpeed: 9.1, variantSeed: 6 },
] as const;

export function createInitialTrafficSimVehicles(): TrafficSimVehicle[] {
  return ADDIS_TRAFFIC_FLEET_PLAN.map((slot, idx) => {
    const lane = OUTER_TRAFFIC_SUBLANES.find((s) => s.id === slot.sublane)!;
    const spec = ADDIS_VEHICLE_SPECS[slot.kind];
    return {
      id: idx,
      kind: slot.kind,
      sublane: slot.sublane,
      laneX: lane.laneX,
      direction: lane.direction,
      width: spec.width,
      length: spec.length,
      wheelRadius: spec.wheelRadius,
      cruiseSpeed: slot.cruiseSpeed,
      currentSpeed: slot.cruiseSpeed,
      z: slot.z,
      initialZ: slot.z,
      wheelAngle: (idx * 0.7) % (Math.PI * 2),
      bobPhase: idx * 1.37,
      bobAmp: spec.bobAmp,
      bobY: 0,
      pitchRad: 0,
      braking: false,
      brakeAmount: 0,
    };
  });
}

export function resetTrafficSimVehicles(vehicles: TrafficSimVehicle[]): void {
  for (let i = 0; i < vehicles.length; i++) {
    const v = vehicles[i];
    v.z = v.initialZ;
    v.currentSpeed = v.cruiseSpeed;
    v.braking = false;
    v.brakeAmount = 0;
    v.bobY = 0;
    v.pitchRad = 0;
  }
}

/**
 * Advances traffic physics with bunching/braking detection, velocity-locked wheel spin,
 * suspension seam heave, and seamless horizon-safe recycling.
 */
export function stepTrafficSimulation(
  vehicles: TrafficSimVehicle[],
  dt: number,
  playerWorldMove: number,
): void {
  const safeDt = Math.max(0, Math.min(0.05, Number.isFinite(dt) ? dt : 0));
  const safeMove = Number.isFinite(playerWorldMove) ? playerWorldMove : 0;

  // 1. Evaluate ahead gaps within each sub-lane for realistic Addis bunching & brake pulses
  for (let i = 0; i < vehicles.length; i++) {
    const v = vehicles[i];
    let minGap = Infinity;
    let aheadSpeed = v.cruiseSpeed;

    for (let j = 0; j < vehicles.length; j++) {
      if (i === j) continue;
      const other = vehicles[j];
      if (other.sublane !== v.sublane) continue;

      const deltaForward = (other.z - v.z) * v.direction;
      if (deltaForward > 0) {
        const bumperGap = deltaForward - (v.length * 0.5 + other.length * 0.5);
        if (bumperGap < minGap) {
          minGap = bumperGap;
          aheadSpeed = other.currentSpeed;
        }
      }
    }

    const desiredBuffer = 11.5;
    let targetSpeed = v.cruiseSpeed;
    let shouldBrake = false;
    if (minGap < desiredBuffer) {
      const slowRatio = Math.max(0.15, minGap / desiredBuffer);
      targetSpeed = Math.min(v.cruiseSpeed, aheadSpeed * (0.76 + 0.22 * slowRatio));
      shouldBrake = v.currentSpeed - targetSpeed > 0.45 || minGap < 7.2;
    }

    const accelRate = shouldBrake ? 5.2 : 2.6;
    v.currentSpeed += (targetSpeed - v.currentSpeed) * (1 - Math.exp(-accelRate * safeDt));
    v.braking = shouldBrake;
    const targetBrake = shouldBrake ? 1 : 0;
    v.brakeAmount += (targetBrake - v.brakeAmount) * (1 - Math.exp(-11.0 * safeDt));
  }

  // 2. Integrate positions, wheel rotation, suspension bob & seamless recycling
  for (let i = 0; i < vehicles.length; i++) {
    const v = vehicles[i];
    const netDelta = v.direction * v.currentSpeed * safeDt + safeMove;
    v.z += netDelta;

    if (v.z > 28 && netDelta >= 0) {
      let minZ = -195;
      for (let j = 0; j < vehicles.length; j++) {
        if (j === i || vehicles[j].sublane !== v.sublane) continue;
        const otherBackEdge = vehicles[j].z - vehicles[j].length * 0.5;
        if (otherBackEdge < minZ) minZ = otherBackEdge;
      }
      const gap = 22 + (v.id % 4) * 5.5 + v.length * 0.5;
      v.z = Math.min(-212, minZ - gap);
      v.currentSpeed = v.cruiseSpeed;
      v.braking = false;
      v.brakeAmount = 0;
    } else if (v.z < -232 && netDelta < 0) {
      let maxZ = 18;
      for (let j = 0; j < vehicles.length; j++) {
        if (j === i || vehicles[j].sublane !== v.sublane) continue;
        const otherFrontEdge = vehicles[j].z + vehicles[j].length * 0.5;
        if (otherFrontEdge > maxZ) maxZ = otherFrontEdge;
      }
      const gap = 22 + (v.id % 4) * 5.5 + v.length * 0.5;
      v.z = Math.max(24, maxZ + gap);
      v.currentSpeed = v.cruiseSpeed;
      v.braking = false;
      v.brakeAmount = 0;
    }

    // Wheel spin strictly locked to forward linear velocity (v.currentSpeed / wheelRadius)
    const wheelRadius = Math.max(0.18, v.wheelRadius);
    v.wheelAngle = (v.wheelAngle + (v.currentSpeed * safeDt) / wheelRadius) % (Math.PI * 2);

    // Subtle suspension seam bounce + forward brake pitch
    const seamWave = Math.sin(v.z * 0.28 + v.bobPhase);
    v.bobY = seamWave * v.bobAmp;
    v.pitchRad = Math.cos(v.z * 0.28 + v.bobPhase) * 0.0045 + v.brakeAmount * 0.018;
  }
}

export function checkOuterTrafficClearances(vehicles: readonly TrafficSimVehicle[]): {
  clear: boolean;
  issue: string | null;
} {
  for (let i = 0; i < vehicles.length; i++) {
    const v = vehicles[i];
    const absX = Math.abs(v.laneX);
    const innerEdge = absX - v.width * 0.5;
    const outerEdge = absX + v.width * 0.5;
    if (innerEdge < OUTER_AVENUE_INNER_MIN_X) {
      return {
        clear: false,
        issue: `${v.kind} (${v.sublane}) innerEdge=${innerEdge.toFixed(3)} < ${OUTER_AVENUE_INNER_MIN_X}`,
      };
    }
    if (outerEdge > OUTER_AVENUE_OUTER_MAX_X) {
      return {
        clear: false,
        issue: `${v.kind} (${v.sublane}) outerEdge=${outerEdge.toFixed(3)} > ${OUTER_AVENUE_OUTER_MAX_X}`,
      };
    }

    for (let j = i + 1; j < vehicles.length; j++) {
      const o = vehicles[j];
      const dx = Math.abs(v.laneX - o.laneX);
      const minXSep = (v.width + o.width) * 0.5;
      const dz = Math.abs(v.z - o.z);
      const minZSep = (v.length + o.length) * 0.5;
      if (dx < minXSep - 0.01 && dz < minZSep + 0.5) {
        return {
          clear: false,
          issue: `Vehicles ${v.id}(${v.kind}) and ${o.id}(${o.kind}) overlap: dx=${dx.toFixed(2)}, dz=${dz.toFixed(2)}`,
        };
      }
    }
  }
  return { clear: true, issue: null };
}

// ---------- Procedural Ethiopian Traffic Atlases ----------

interface TrafficAtlases {
  plateAtlasMap: THREE.CanvasTexture;
  decalAtlasMap: THREE.CanvasTexture;
  windshieldMap: THREE.CanvasTexture;
  curtainGlassMap: THREE.CanvasTexture;
  cargoMap: THREE.CanvasTexture;
}

function createTrafficAtlases(maxAnisotropy: number, textureScale: number): TrafficAtlases {
  const safeScale = Math.max(0.5, Math.min(1, Number.isFinite(textureScale) ? textureScale : 1));
  const makeCanvas = (w: number, h: number) => {
    const c = document.createElement('canvas');
    c.width = Math.max(64, Math.round(w * safeScale));
    c.height = Math.max(64, Math.round(h * safeScale));
    const ctx = c.getContext('2d')!;
    if (safeScale !== 1) ctx.scale(c.width / w, c.height / h);
    return { c, ctx };
  };
  const prepTex = (c: HTMLCanvasElement, isColor = true) => {
    const tex = new THREE.CanvasTexture(c);
    if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAnisotropy;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    return tex;
  };

  // 1. Ethiopian License Plate Atlas (512x256, 2 cols x 4 rows = 8 crisp rectangular plates)
  const { c: pCanvas, ctx: pCtx } = makeCanvas(512, 256);
  const plateEntries: Array<{ region: string; num: string; bandCol: string; textCol: string }> = [
    { region: 'AA', num: '2 • 48312', bandCol: '#1d4ed8', textCol: '#0f172a' },
    { region: 'AA', num: '3 • 71940', bandCol: '#b91c1c', textCol: '#0f172a' },
    { region: 'ET', num: '1 • 05218', bandCol: '#15803d', textCol: '#0f172a' },
    { region: 'AA', num: '3 • 88412', bandCol: '#1d4ed8', textCol: '#0f172a' },
    { region: 'AA', num: '2 • 23905', bandCol: '#1d4ed8', textCol: '#0f172a' },
    { region: 'OR', num: '3 • 61084', bandCol: '#b91c1c', textCol: '#0f172a' },
    { region: 'AA', num: '1 • 90437', bandCol: '#15803d', textCol: '#0f172a' },
    { region: 'AA', num: '2 • 51764', bandCol: '#1d4ed8', textCol: '#0f172a' },
  ];
  pCtx.fillStyle = '#e2e8f0';
  pCtx.fillRect(0, 0, 512, 256);
  for (let idx = 0; idx < plateEntries.length; idx++) {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const px = col * 256;
    const py = row * 64;
    const entry = plateEntries[idx];

    pCtx.fillStyle = '#f8fafc';
    pCtx.fillRect(px + 4, py + 4, 248, 56);
    pCtx.strokeStyle = '#334155';
    pCtx.lineWidth = 4;
    pCtx.strokeRect(px + 4, py + 4, 248, 56);

    // Regional blue/red/green left badge strip
    pCtx.fillStyle = entry.bandCol;
    pCtx.fillRect(px + 6, py + 6, 46, 52);
    pCtx.fillStyle = '#ffffff';
    pCtx.font = 'bold 20px sans-serif';
    pCtx.textAlign = 'center';
    pCtx.textBaseline = 'middle';
    pCtx.fillText(entry.region, px + 29, py + 32);

    // Crisp embossed plate number
    pCtx.fillStyle = entry.textCol;
    pCtx.font = 'bold 28px monospace';
    pCtx.fillText(entry.num, px + 150, py + 33);
  }
  const plateAtlasMap = prepTex(pCanvas, true);

  // 2. Ethiopian Street Decal Atlas (512x512, 8 vertical bands x 64px each)
  const { c: dCanvas, ctx: dCtx } = makeCanvas(512, 512);
  dCtx.fillStyle = '#f8fafc';
  dCtx.fillRect(0, 0, 512, 512);

  // Row 0 (y 0..64): Blue/white HiAce route strip with Amharic destinations
  dCtx.fillStyle = '#0c4a9e';
  dCtx.fillRect(0, 0, 512, 64);
  dCtx.fillStyle = '#f8fafc';
  dCtx.fillRect(0, 8, 512, 48);
  dCtx.fillStyle = '#0c4a9e';
  dCtx.fillRect(0, 12, 512, 4);
  dCtx.fillRect(0, 48, 512, 4);
  dCtx.fillStyle = '#dc2626';
  dCtx.fillRect(14, 18, 42, 28);
  dCtx.fillStyle = '#ffffff';
  dCtx.font = 'bold 18px sans-serif';
  dCtx.textAlign = 'center';
  dCtx.textBaseline = 'middle';
  dCtx.fillText('12', 35, 32);
  dCtx.fillStyle = '#0f172a';
  dCtx.font = 'bold 22px sans-serif';
  dCtx.fillText('ቦሌ  •  መስቀል አደባባይ  •  ፒያሳ', 284, 32);

  // Row 1 (y 64..128): Cream/white HiAce twin red + blue accent decal belt
  dCtx.fillStyle = '#f5f0e2';
  dCtx.fillRect(0, 64, 512, 64);
  dCtx.fillStyle = '#b91c1c';
  dCtx.fillRect(0, 74, 512, 12);
  dCtx.fillStyle = '#0284c7';
  dCtx.fillRect(0, 90, 512, 14);
  dCtx.fillStyle = '#1e293b';
  dCtx.font = 'bold 16px sans-serif';
  dCtx.fillText('መገናኛ  •  ቦሌ  •  አዲስ አበባ', 256, 114);

  // Row 2 (y 128..192): Sheger / Anbessa LED Destination Header Sign
  dCtx.fillStyle = '#090d14';
  dCtx.fillRect(0, 128, 512, 64);
  dCtx.strokeStyle = '#334155';
  dCtx.lineWidth = 4;
  dCtx.strokeRect(4, 132, 504, 56);
  dCtx.fillStyle = '#fbbf24';
  dCtx.font = 'bold 26px sans-serif';
  dCtx.fillText('BOLE  •  መገናኛ  •  MEGENAGNA', 256, 160);

  // Row 3 (y 192..256): Addis Ride / Feres green-yellow door stripe
  dCtx.fillStyle = '#15803d';
  dCtx.fillRect(0, 192, 512, 64);
  dCtx.fillStyle = '#facc15';
  dCtx.fillRect(0, 200, 512, 22);
  for (let cx = 0; cx < 512; cx += 32) {
    dCtx.fillStyle = (cx / 32) % 2 === 0 ? '#0f172a' : '#f8fafc';
    dCtx.fillRect(cx, 224, 16, 10);
    dCtx.fillStyle = (cx / 32) % 2 === 0 ? '#f8fafc' : '#0f172a';
    dCtx.fillRect(cx + 16, 224, 16, 10);
  }
  dCtx.fillStyle = '#0f172a';
  dCtx.font = 'bold 18px sans-serif';
  dCtx.fillText('ADDIS RIDE  •  7890', 256, 211);

  // Row 4 (y 256..320): Toyota tailgate lettering strip
  dCtx.fillStyle = '#1e293b';
  dCtx.fillRect(0, 256, 512, 64);
  dCtx.fillStyle = '#f8fafc';
  dCtx.font = '900 34px sans-serif';
  dCtx.fillText('T O Y O T A', 256, 289);

  // Row 5 (y 320..384): Faint dusty lower body rocker band
  const dustGrad = dCtx.createLinearGradient(0, 320, 0, 384);
  dustGrad.addColorStop(0, '#475569');
  dustGrad.addColorStop(0.65, '#6b6255');
  dustGrad.addColorStop(1, '#7c7060');
  dCtx.fillStyle = dustGrad;
  dCtx.fillRect(0, 320, 512, 64);
  for (let i = 0; i < 400; i++) {
    dCtx.fillStyle = i % 2 === 0 ? 'rgba(214, 198, 172, 0.16)' : 'rgba(28, 25, 23, 0.18)';
    dCtx.fillRect((i * 79) % 512, 320 + ((i * 29) % 64), 3, 2);
  }

  // Row 6-7 (y 384..512): Anbessa / Sheger transit bus two-tone stripe
  dCtx.fillStyle = '#f4e3ae';
  dCtx.fillRect(0, 384, 512, 128);
  dCtx.fillStyle = '#b91c1c';
  dCtx.fillRect(0, 422, 512, 32);
  dCtx.fillStyle = '#0369a1';
  dCtx.fillRect(0, 456, 512, 22);
  dCtx.fillStyle = '#f8fafc';
  dCtx.font = 'bold 20px sans-serif';
  dCtx.fillText('ANBESSA  •  አንበሳ', 256, 439);

  const decalAtlasMap = prepTex(dCanvas, true);

  // 3. Reflective Automotive Windshield Texture with Inspection Stickers
  const { c: wCanvas, ctx: wCtx } = makeCanvas(256, 128);
  const wGrad = wCtx.createLinearGradient(0, 0, 256, 128);
  wGrad.addColorStop(0, '#1e334a');
  wGrad.addColorStop(0.42, '#2d4b69');
  wGrad.addColorStop(1, '#111d2b');
  wCtx.fillStyle = wGrad;
  wCtx.fillRect(0, 0, 256, 128);
  // Diagonal glass reflection highlights
  wCtx.fillStyle = 'rgba(224, 242, 254, 0.22)';
  wCtx.beginPath();
  wCtx.moveTo(42, 0);
  wCtx.lineTo(86, 0);
  wCtx.lineTo(28, 128);
  wCtx.lineTo(-10, 128);
  wCtx.closePath();
  wCtx.fill();
  wCtx.fillStyle = 'rgba(224, 242, 254, 0.12)';
  wCtx.beginPath();
  wCtx.moveTo(100, 0);
  wCtx.lineTo(118, 0);
  wCtx.lineTo(60, 128);
  wCtx.lineTo(42, 128);
  wCtx.closePath();
  wCtx.fill();
  // Top-corner inspection & registration stickers
  wCtx.fillStyle = '#22c55e';
  wCtx.fillRect(16, 12, 16, 14);
  wCtx.fillStyle = '#eab308';
  wCtx.fillRect(222, 12, 18, 13);
  wCtx.strokeStyle = '#0f172a';
  wCtx.lineWidth = 6;
  wCtx.strokeRect(3, 3, 250, 122);
  const windshieldMap = prepTex(wCanvas, true);

  // 4. Tinted & Curtained Minibus Rear/Side Glass Texture
  const { c: cgCanvas, ctx: cgCtx } = makeCanvas(256, 128);
  cgCtx.fillStyle = '#13202e';
  cgCtx.fillRect(0, 0, 256, 128);
  // Subtle pleated interior curtains hanging along half the window
  for (let x = 8; x < 140; x += 12) {
    cgCtx.fillStyle = x % 24 === 8 ? '#6d4c41' : '#52382f';
    cgCtx.fillRect(x, 10, 10, 108);
  }
  // Reflection streak across glass
  cgCtx.fillStyle = 'rgba(186, 230, 253, 0.14)';
  cgCtx.beginPath();
  cgCtx.moveTo(148, 0);
  cgCtx.lineTo(188, 0);
  cgCtx.lineTo(132, 128);
  cgCtx.lineTo(94, 128);
  cgCtx.closePath();
  cgCtx.fill();
  cgCtx.strokeStyle = '#0f172a';
  cgCtx.lineWidth = 6;
  cgCtx.strokeRect(3, 3, 250, 122);
  const curtainGlassMap = prepTex(cgCanvas, true);

  // 5. Cargo Bed Sacks & Strapped Tarp Texture
  const { c: cCanvas, ctx: cCtx } = makeCanvas(256, 256);
  cCtx.fillStyle = '#9a7b56';
  cCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1800; i++) {
    cCtx.fillStyle = i % 2 === 0 ? 'rgba(60, 40, 20, 0.16)' : 'rgba(245, 224, 190, 0.12)';
    cCtx.fillRect((i * 53) % 256, (i * 89) % 256, 3, 2);
  }
  // Strapping bands across cargo
  cCtx.fillStyle = '#1e3a8a';
  cCtx.fillRect(0, 56, 256, 16);
  cCtx.fillRect(0, 178, 256, 16);
  cCtx.fillStyle = '#ea580c';
  cCtx.fillRect(58, 0, 12, 256);
  cCtx.fillRect(186, 0, 12, 256);
  const cargoMap = prepTex(cCanvas, true);

  return {
    plateAtlasMap,
    decalAtlasMap,
    windshieldMap,
    curtainGlassMap,
    cargoMap,
  };
}

// ---------- Geometry Helpers (Side-Profile Extrusion + UV Atlas Remap + Safe Merge) ----------

function prepForMerge(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const nonIndexed = geo.index ? geo.toNonIndexed() : geo;
  if (!nonIndexed.attributes.normal) nonIndexed.computeVertexNormals();
  if (!nonIndexed.attributes.uv) {
    const count = nonIndexed.attributes.position.count;
    nonIndexed.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  if (nonIndexed !== geo) geo.dispose();
  return nonIndexed;
}

function makeTransformedBox(
  sx: number,
  sy: number,
  sz: number,
  px: number,
  py: number,
  pz: number,
  rx = 0,
  ry = 0,
  rz = 0,
): THREE.BufferGeometry {
  const g = prepForMerge(new THREE.BoxGeometry(sx, sy, sz));
  if (rx !== 0) g.rotateX(rx);
  if (ry !== 0) g.rotateY(ry);
  if (rz !== 0) g.rotateZ(rz);
  g.translate(px, py, pz);
  return g;
}

function makeTransformedCylinder(
  rt: number,
  rb: number,
  h: number,
  seg: number,
  px: number,
  py: number,
  pz: number,
  rx = 0,
  ry = 0,
  rz = 0,
): THREE.BufferGeometry {
  const g = prepForMerge(new THREE.CylinderGeometry(rt, rb, h, seg));
  if (rx !== 0) g.rotateX(rx);
  if (ry !== 0) g.rotateY(ry);
  if (rz !== 0) g.rotateZ(rz);
  g.translate(px, py, pz);
  return g;
}

/**
 * Extrudes a 2D (z, y) side silhouette centered across X [-width/2, +width/2].
 * Forward is +Z, Up is +Y.
 */
function makeSideProfileBody(
  pointsZY: ReadonlyArray<[number, number]>,
  width: number,
  bevelSize = 0.035,
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(pointsZY[0][0], pointsZY[0][1]);
  for (let i = 1; i < pointsZY.length; i++) {
    shape.lineTo(pointsZY[i][0], pointsZY[i][1]);
  }
  shape.closePath();

  const innerSpan = Math.max(0.1, width - bevelSize * 2);
  const raw = new THREE.ExtrudeGeometry(shape, {
    depth: innerSpan,
    bevelEnabled: bevelSize > 0,
    bevelThickness: bevelSize,
    bevelSize,
    bevelSegments: 2,
    curveSegments: 8,
  });
  // ExtrudeGeometry builds shape in XY and extrudes along +Z.
  // rotateY(-PI/2) maps local +X (our Z profile coordinate) -> world +Z, and local +Z -> world -X (symmetric).
  raw.translate(0, 0, -innerSpan * 0.5);
  raw.rotateY(-Math.PI / 2);
  return prepForMerge(raw);
}

function makeAtlasStripPlane(
  w: number,
  h: number,
  u0: number,
  v0: number,
  u1: number,
  v1: number,
): THREE.BufferGeometry {
  const geo = prepForMerge(new THREE.PlaneGeometry(w, h));
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    const ou = uv.getX(i);
    const ov = uv.getY(i);
    uv.setXY(i, u0 + ou * (u1 - u0), v0 + ov * (v1 - v0));
  }
  uv.needsUpdate = true;
  return geo;
}

function mergeTracked(parts: THREE.BufferGeometry[], tracker: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  if (!merged) {
    const fallback = new THREE.BoxGeometry(0.1, 0.1, 0.1);
    tracker.push(fallback);
    return fallback;
  }
  tracker.push(merged);
  return merged;
}

// ---------- Multi-Part Addis Vehicle Archetype Pool ----------

interface ArchetypeVisualParts {
  group: THREE.Group;
  brakeMesh: THREE.Mesh;
}

export interface AddisTrafficQualitySettings {
  densityRatio: number;
  drawDistance: number;
  headlightPoolsEnabled: boolean;
  shadowOpacity?: number;
}

export interface AddisTrafficSystem {
  step: (dt: number, playerWorldMove: number) => void;
  reset: () => void;
  setNightStrength: (nightWeight: number) => void;
  setQualitySettings: (settings: AddisTrafficQualitySettings) => void;
  dispose: () => void;
  getVehicleCount: () => number;
  getVisibleVehicleCount: () => number;
  getDebugVehicles: () => readonly TrafficSimVehicle[];
}

const _mat4 = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _euler = new THREE.Euler();
const _color = new THREE.Color();

export function createAddisTrafficSystem(
  scene: THREE.Scene,
  textures: WorldTextures,
  maxAnisotropy = 4,
  textureScale = 1,
): AddisTrafficSystem {
  const trackedGeos: THREE.BufferGeometry[] = [];
  const trackedMats: THREE.Material[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    trackedGeos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    trackedMats.push(m);
    return m;
  };

  const atlases = createTrafficAtlases(maxAnisotropy, textureScale);

  // Shared PBR Materials Library (roughness differentiation >= 0.25 between paint, trim & tires)
  const trimBlackMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x171a1f, roughness: 0.82, metalness: 0.08 }),
  );
  const dustTrimMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x565047, roughness: 0.9, metalness: 0.04 }),
  );
  const chromeMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xdce3ec, roughness: 0.16, metalness: 0.9 }),
  );
  const rackSteelMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.34, metalness: 0.72 }),
  );
  const interiorDarkMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x0f141c, roughness: 0.9, metalness: 0.05 }),
  );
  const glassFrontMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: atlases.windshieldMap,
      roughness: 0.08,
      metalness: 0.78,
    }),
  );
  const glassCurtainMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: atlases.curtainGlassMap,
      roughness: 0.12,
      metalness: 0.68,
    }),
  );
  const glassSideMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x162638, roughness: 0.1, metalness: 0.82 }),
  );
  const plateMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: atlases.plateAtlasMap,
      roughness: 0.48,
      metalness: 0.12,
    }),
  );
  const decalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: atlases.decalAtlasMap,
      roughness: 0.42,
      metalness: 0.1,
    }),
  );
  const ledDestMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: atlases.decalAtlasMap,
      emissive: 0xf59e0b,
      emissiveMap: atlases.decalAtlasMap,
      emissiveIntensity: 0.95,
      roughness: 0.28,
    }),
  );
  const cargoWoodMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x8c6239, roughness: 0.86, metalness: 0.04 }),
  );
  const cargoSackMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: atlases.cargoMap,
      roughness: 0.9,
      metalness: 0.02,
    }),
  );
  const halogenHeadMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfff8dc,
      emissive: 0xfde047,
      emissiveIntensity: 1.45,
      roughness: 0.15,
    }),
  );
  const ledHeadMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      emissive: 0xe0f2fe,
      emissiveIntensity: 1.75,
      roughness: 0.1,
    }),
  );
  const tailDimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      emissive: 0xdc2626,
      emissiveIntensity: 1.1,
      roughness: 0.22,
    }),
  );
  const brakeGlowMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xff3b3b,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const taxiSignMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xfacc15,
      emissiveIntensity: 1.0,
      roughness: 0.3,
    }),
  );

  // Paint Material Library (Satin oxidized older paint vs clearcoat modern gloss)
  const makeSatinPaint = (hex: number) =>
    trackMat(new THREE.MeshStandardMaterial({ color: hex, roughness: 0.5, metalness: 0.22 }));
  const makeGlossClearcoat = (hex: number) =>
    trackMat(
      new THREE.MeshPhysicalMaterial({
        color: hex,
        roughness: 0.2,
        metalness: 0.42,
        clearcoat: 0.9,
        clearcoatRoughness: 0.14,
      }),
    );

  const cobaltWrapMat = makeSatinPaint(0x0c4a9e);
  const hiaceWhiteMat = makeSatinPaint(0xf3f5f8);
  const hiaceCreamMat = makeSatinPaint(0xf3ede0);
  const busShegerBlueMat = makeSatinPaint(0x0369a1);
  const busCreamMat = makeSatinPaint(0xf2dfaa);
  const busAnbessaRedMat = makeSatinPaint(0xb91c1c);
  const busTealMat = makeSatinPaint(0x0f766e);
  const ladaSkyBlueMat = makeSatinPaint(0x1d63c4);
  const rideYellowMat = makeGlossClearcoat(0xfacc15);
  const rideGreenMat = makeGlossClearcoat(0x15803d);

  const classicColors = [0x7f1d1d, 0x94a3b8, 0x475569, 0x1e3a5f];
  const classicMats = classicColors.map(makeSatinPaint);
  const vitzColors = [0xd8dee6, 0xf8fafc, 0x38bdf8, 0x334155];
  const vitzMats = vitzColors.map(makeGlossClearcoat);
  const pickupColors = [0xf4f5f7, 0xcbd5e1, 0x1e293b];
  const pickupMats = pickupColors.map(makeGlossClearcoat);
  const lcColors = [0xf8fafc, 0x374151];
  const lcMats = lcColors.map(makeGlossClearcoat);

  // Helper to stamp Ethiopian front & rear plates from atlas onto a mesh
  const makePlateMesh = (w: number, h: number, plateIdx: number, zFront: number, yFront: number, zRear: number, yRear: number) => {
    const col = plateIdx % 2;
    const row = Math.floor(plateIdx / 2) % 4;
    const u0 = col * 0.5 + 0.01;
    const u1 = col * 0.5 + 0.49;
    const v1 = 1 - row * 0.25 - 0.01;
    const v0 = 1 - (row + 1) * 0.25 + 0.01;

    const front = makeAtlasStripPlane(w, h, u0, v0, u1, v1);
    front.translate(0, yFront, zFront);
    const rear = makeAtlasStripPlane(w, h, u0, v0, u1, v1);
    rear.rotateY(Math.PI);
    rear.translate(0, yRear, zRear);
    return new THREE.Mesh(mergeTracked([front, rear], trackedGeos), plateMat);
  };

  // Atlas row UV helper (row 0 = top)
  const rowUV = (row: number): [number, number, number, number] => {
    const v1 = 1 - row / 8 - 0.004;
    const v0 = 1 - (row + 1) / 8 + 0.004;
    return [0.01, v0, 0.99, v1];
  };

  const addWheelWellArches = (
    parts: THREE.BufferGeometry[],
    trackX: number,
    frontZ: number,
    rearZ: number,
    wheelR: number,
    wheelW: number,
  ) => {
    for (const sx of [-1, 1]) {
      for (const wz of [frontZ, rearZ]) {
        parts.push(makeTransformedBox(wheelW + 0.09, wheelR * 1.15, wheelR * 2.15, sx * (trackX - 0.02), wheelR + 0.04, wz));
      }
    }
  };

  const addMirrors = (
    parts: THREE.BufferGeometry[],
    halfW: number,
    y: number,
    z: number,
    stalkLen = 0.14,
  ) => {
    for (const sx of [-1, 1]) {
      parts.push(makeTransformedBox(stalkLen, 0.035, 0.04, sx * (halfW + stalkLen * 0.45), y, z));
      parts.push(makeTransformedBox(0.06, 0.11, 0.13, sx * (halfW + stalkLen), y + 0.02, z - 0.02));
    }
  };

  const buildArchetypeGroup = (slot: FleetSlotDefinition, idx: number): ArchetypeVisualParts => {
    const group = new THREE.Group();
    const spec = ADDIS_VEHICLE_SPECS[slot.kind];
    const hw = spec.width * 0.5;
    const hl = spec.length * 0.5;
    const seed = slot.variantSeed + idx;

    const trimParts: THREE.BufferGeometry[] = [];
    const dustParts: THREE.BufferGeometry[] = [];
    const chromeParts: THREE.BufferGeometry[] = [];
    const glassParts: THREE.BufferGeometry[] = [];
    const headParts: THREE.BufferGeometry[] = [];
    const tailParts: THREE.BufferGeometry[] = [];
    const brakeParts: THREE.BufferGeometry[] = [];

    // Every vehicle gets recessed dark wheel wells
    addWheelWellArches(trimParts, spec.trackHalfWidth, spec.frontAxleZ, spec.rearAxleZ, spec.wheelRadius, spec.wheelWidth);

    // ----- 1. HIACE MINIBUS TAXIS ("Hiyes" / "Uyi") -----
    if (slot.kind === 'hiace_cobalt' || slot.kind === 'hiace_cream') {
      const isCobalt = slot.kind === 'hiace_cobalt';
      // Sculpted cab-over minibus silhouette with sloped front windshield & rear hatch angle
      const lowerGeo = makeSideProfileBody(
        [
          [-2.2, 0.3],
          [2.12, 0.3],
          [2.22, 0.56],
          [2.16, 1.06],
          [-2.22, 1.06],
        ],
        spec.width,
        0.04,
      );
      const upperGeo = makeSideProfileBody(
        [
          [-2.2, 1.06],
          [2.14, 1.06],
          [1.68, 1.84],
          [-2.08, 1.84],
        ],
        spec.width - 0.05,
        0.04,
      );
      const lowerMesh = new THREE.Mesh(trackGeo(lowerGeo), isCobalt ? cobaltWrapMat : hiaceCreamMat);
      lowerMesh.castShadow = true;
      group.add(lowerMesh);

      const upperMesh = new THREE.Mesh(trackGeo(upperGeo), isCobalt ? hiaceWhiteMat : hiaceCreamMat);
      upperMesh.castShadow = true;
      group.add(upperMesh);

      // Dark interior cabin core so glass reflects over believable depth
      const coreMesh = new THREE.Mesh(
        trackGeo(makeTransformedBox(spec.width - 0.24, 0.68, 3.65, 0, 1.42, -0.05)),
        interiorDarkMat,
      );
      group.add(coreMesh);

      // Sloped front windshield with stickers
      const fWin = makeAtlasStripPlane(spec.width - 0.2, 0.64, 0.02, 0.02, 0.98, 0.98);
      fWin.rotateX(-0.56);
      fWin.translate(0, 1.46, 1.91);
      group.add(new THREE.Mesh(trackGeo(fWin), glassFrontMat));

      // Tinted/curtained side & rear passenger glass
      const curtainParts: THREE.BufferGeometry[] = [];
      for (const sx of [-1, 1]) {
        const sidePane = makeAtlasStripPlane(2.75, 0.54, 0, 0, 1, 1);
        sidePane.rotateY(sx > 0 ? Math.PI / 2 : -Math.PI / 2);
        sidePane.translate(sx * (hw - 0.015), 1.48, -0.58);
        curtainParts.push(sidePane);
        // Front cab door window
        glassParts.push(makeTransformedBox(0.03, 0.5, 0.72, sx * (hw - 0.02), 1.48, 1.32));
      }
      const rearPane = makeAtlasStripPlane(spec.width - 0.3, 0.54, 0, 0, 1, 1);
      rearPane.rotateY(Math.PI);
      rearPane.translate(0, 1.48, -2.14);
      curtainParts.push(rearPane);
      group.add(new THREE.Mesh(mergeTracked(curtainParts, trackedGeos), glassCurtainMat));

      // Amharic / Route Decal Strips on side sliding door & rear hatch
      const [du0, dv0, du1, dv1] = rowUV(isCobalt ? 0 : 1);
      const decalParts: THREE.BufferGeometry[] = [];
      for (const sx of [-1, 1]) {
        const sDecal = makeAtlasStripPlane(2.4, 0.22, du0, dv0, du1, dv1);
        sDecal.rotateY(sx > 0 ? Math.PI / 2 : -Math.PI / 2);
        sDecal.translate(sx * (hw + 0.012), 1.0, -0.15);
        decalParts.push(sDecal);
      }
      const rDecal = makeAtlasStripPlane(1.22, 0.16, du0, dv0, du1, dv1);
      rDecal.rotateY(Math.PI);
      rDecal.translate(0, 1.16, -2.19);
      decalParts.push(rDecal);
      group.add(new THREE.Mesh(mergeTracked(decalParts, trackedGeos), decalMat));

      // Heavy tubular steel roof rack + crossbars + rear boarding ladder
      const rackParts: THREE.BufferGeometry[] = [];
      for (const sx of [-1, 1]) {
        rackParts.push(makeTransformedBox(0.05, 0.05, 3.05, sx * 0.68, 1.97, -0.35));
        rackParts.push(makeTransformedBox(0.05, 0.14, 0.05, sx * 0.68, 1.9, 1.05));
        rackParts.push(makeTransformedBox(0.05, 0.14, 0.05, sx * 0.68, 1.9, -1.75));
      }
      rackParts.push(makeTransformedBox(1.4, 0.05, 0.05, 0, 1.97, 1.15));
      rackParts.push(makeTransformedBox(1.4, 0.05, 0.05, 0, 1.97, -1.85));
      for (let cz = -1.65; cz <= 0.9; cz += 0.42) {
        rackParts.push(makeTransformedBox(1.36, 0.035, 0.04, 0, 1.91, cz));
      }
      // Rear boarding ladder on left side of tailgate
      for (const lx of [-0.52, -0.28]) {
        rackParts.push(makeTransformedBox(0.035, 1.32, 0.035, lx, 1.24, -2.23));
      }
      for (let ry = 0.72; ry <= 1.78; ry += 0.26) {
        rackParts.push(makeTransformedBox(0.26, 0.03, 0.035, -0.4, ry, -2.23));
      }
      group.add(new THREE.Mesh(mergeTracked(rackParts, trackedGeos), rackSteelMat));

      // Front/rear bumpers, sliding door track rail, mudflaps, faint lower dust, side mirrors
      trimParts.push(makeTransformedBox(spec.width + 0.04, 0.19, 0.16, 0, 0.36, 2.21));
      trimParts.push(makeTransformedBox(spec.width + 0.04, 0.19, 0.14, 0, 0.36, -2.22));
      trimParts.push(makeTransformedBox(0.04, 0.05, 2.2, hw + 0.01, 0.96, -0.35)); // sliding door groove
      for (const sx of [-1, 1]) {
        trimParts.push(makeTransformedBox(0.24, 0.22, 0.04, sx * spec.trackHalfWidth, 0.21, -1.78)); // mudflaps
        dustParts.push(makeTransformedBox(0.04, 0.16, 3.9, sx * (hw - 0.01), 0.34, -0.05)); // road dust skirt
      }
      addMirrors(trimParts, hw, 1.24, 1.88, 0.14);
      chromeParts.push(makeTransformedBox(1.06, 0.13, 0.05, 0, 0.78, 2.21)); // grille

      // Recessed headlamps & vertical rear taillights
      for (const sx of [-1, 1]) {
        headParts.push(makeTransformedBox(0.32, 0.17, 0.07, sx * 0.62, 0.72, 2.21));
        tailParts.push(makeTransformedBox(0.17, 0.42, 0.07, sx * 0.74, 0.76, -2.22));
        brakeParts.push(makeTransformedBox(0.22, 0.46, 0.06, sx * 0.74, 0.76, -2.25));
      }
      group.add(makePlateMesh(0.42, 0.11, seed, 2.295, 0.39, -2.295, 0.58));
    }

    // ----- 2. SHEGER / ANBESSA / CORRIDOR CITY BUSES -----
    else if (slot.kind === 'bus_sheger' || slot.kind === 'bus_anbessa' || slot.kind === 'bus_corridor') {
      const lowerMat =
        slot.kind === 'bus_sheger'
          ? busShegerBlueMat
          : slot.kind === 'bus_anbessa'
            ? busAnbessaRedMat
            : busTealMat;
      const upperMat = slot.kind === 'bus_sheger' ? hiaceWhiteMat : busCreamMat;

      const lowerGeo = makeSideProfileBody(
        [
          [-3.98, 0.42],
          [3.96, 0.42],
          [4.0, 1.48],
          [-3.98, 1.48],
        ],
        spec.width,
        0.04,
      );
      const upperGeo = makeSideProfileBody(
        [
          [-3.96, 1.48],
          [3.98, 1.48],
          [3.84, 2.86],
          [-3.94, 2.86],
        ],
        spec.width - 0.04,
        0.04,
      );
      const lMesh = new THREE.Mesh(trackGeo(lowerGeo), lowerMat);
      lMesh.castShadow = true;
      group.add(lMesh);
      const uMesh = new THREE.Mesh(trackGeo(upperGeo), upperMat);
      uMesh.castShadow = true;
      group.add(uMesh);

      // Dark passenger interior + panoramic windows with vertical mullions
      group.add(
        new THREE.Mesh(
          trackGeo(makeTransformedBox(spec.width - 0.24, 1.0, 7.4, 0, 2.08, 0)),
          interiorDarkMat,
        ),
      );
      // Panoramic front windshield
      const bWind = makeAtlasStripPlane(spec.width - 0.22, 1.05, 0.02, 0.02, 0.98, 0.98);
      bWind.rotateX(-0.12);
      bWind.translate(0, 2.08, 3.95);
      group.add(new THREE.Mesh(trackGeo(bWind), glassFrontMat));

      // Side panoramic glass + mullions + folding curb doors
      glassParts.push(makeTransformedBox(spec.width - 0.01, 0.92, 7.35, 0, 2.1, -0.08));
      for (let mz = -3.4; mz <= 3.3; mz += 1.1) {
        trimParts.push(makeTransformedBox(spec.width + 0.02, 0.95, 0.07, 0, 2.1, mz));
      }
      // Bi-fold front & rear passenger doors on right curb side (+X)
      for (const dz of [2.95, -0.45]) {
        trimParts.push(makeTransformedBox(0.05, 2.02, 0.92, hw - 0.01, 1.48, dz));
        glassParts.push(makeTransformedBox(0.06, 1.15, 0.72, hw, 1.88, dz));
      }

      // Glowing amber destination header box
      const [du0, dv0, du1, dv1] = rowUV(2);
      const destGeo = makeAtlasStripPlane(1.48, 0.24, du0, dv0, du1, dv1);
      destGeo.translate(0, 2.71, 3.92);
      group.add(new THREE.Mesh(trackGeo(destGeo), ledDestMat));

      // Side two-tone Anbessa/Sheger stripe decal
      const [su0, sv0, su1, sv1] = rowUV(6);
      const sParts: THREE.BufferGeometry[] = [];
      for (const sx of [-1, 1]) {
        const sp = makeAtlasStripPlane(7.2, 0.34, su0, sv0, su1, sv1);
        sp.rotateY(sx > 0 ? Math.PI / 2 : -Math.PI / 2);
        sp.translate(sx * (hw + 0.01), 1.38, 0);
        sParts.push(sp);
      }
      group.add(new THREE.Mesh(mergeTracked(sParts, trackedGeos), decalMat));

      // Roof AC pods, heavy steel bumpers, mudflaps, twin bus mirrors
      for (const rz of [1.4, -1.5]) {
        trimParts.push(makeTransformedBox(1.45, 0.16, 1.65, 0, 2.94, rz));
      }
      trimParts.push(makeTransformedBox(spec.width + 0.06, 0.28, 0.18, 0, 0.48, 3.98));
      trimParts.push(makeTransformedBox(spec.width + 0.06, 0.28, 0.18, 0, 0.48, -3.98));
      for (const sx of [-1, 1]) {
        trimParts.push(makeTransformedBox(0.32, 0.28, 0.05, sx * spec.trackHalfWidth, 0.24, -2.85));
        dustParts.push(makeTransformedBox(0.05, 0.24, 7.2, sx * (hw - 0.01), 0.46, 0));
      }
      addMirrors(trimParts, hw, 1.92, 3.88, 0.22);

      for (const sx of [-1, 1]) {
        headParts.push(makeTransformedBox(0.34, 0.18, 0.08, sx * 0.78, 0.76, 4.0));
        tailParts.push(makeTransformedBox(0.24, 0.4, 0.08, sx * 0.84, 0.92, -4.0));
        brakeParts.push(makeTransformedBox(0.3, 0.45, 0.06, sx * 0.84, 0.92, -4.04));
      }
      group.add(makePlateMesh(0.46, 0.12, seed, 4.08, 0.48, -4.08, 0.62));
    }

    // ----- 3. LADA TAXI & OLDER CLASSIC SEDANS -----
    else if (slot.kind === 'lada_taxi' || slot.kind === 'classic_sedan') {
      const isLada = slot.kind === 'lada_taxi';
      const bodyMat = isLada ? ladaSkyBlueMat : classicMats[seed % classicMats.length];
      const roofMat = isLada ? hiaceWhiteMat : bodyMat;

      const lowerGeo = makeSideProfileBody(
        [
          [-1.92, 0.28],
          [1.88, 0.28],
          [1.94, 0.56],
          [1.88, 0.84],
          [0.95, 0.88],
          [-1.1, 0.88],
          [-1.92, 0.84],
        ],
        spec.width,
        0.035,
      );
      const cabinGeo = makeSideProfileBody(
        [
          [-1.36, 0.86],
          [1.04, 0.86],
          [0.54, 1.38],
          [-0.9, 1.38],
        ],
        spec.width - 0.18,
        0.035,
      );
      const bMesh = new THREE.Mesh(trackGeo(lowerGeo), bodyMat);
      bMesh.castShadow = true;
      group.add(bMesh);
      const cMesh = new THREE.Mesh(trackGeo(cabinGeo), roofMat);
      cMesh.castShadow = true;
      group.add(cMesh);

      group.add(
        new THREE.Mesh(
          trackGeo(makeTransformedBox(spec.width - 0.3, 0.4, 1.55, 0, 1.12, -0.18)),
          interiorDarkMat,
        ),
      );

      // Sloped windshield + rear window + side window band
      const fWin = makeAtlasStripPlane(spec.width - 0.26, 0.52, 0.02, 0.02, 0.98, 0.98);
      fWin.rotateX(-0.78);
      fWin.translate(0, 1.14, 0.82);
      group.add(new THREE.Mesh(trackGeo(fWin), glassFrontMat));

      glassParts.push(makeTransformedBox(spec.width - 0.15, 0.38, 1.48, 0, 1.14, -0.18));
      addMirrors(trimParts, hw, 0.94, 0.68, 0.12);

      // Chrome/rubber bumpers & grille
      if (isLada) {
        chromeParts.push(makeTransformedBox(spec.width + 0.05, 0.12, 0.13, 0, 0.36, 1.96));
        chromeParts.push(makeTransformedBox(spec.width + 0.05, 0.12, 0.13, 0, 0.36, -1.96));
        chromeParts.push(makeTransformedBox(1.0, 0.14, 0.05, 0, 0.66, 1.92));

        // Signature Lada tubular roof luggage rack + small yellow TAXI roof topper
        const rackParts: THREE.BufferGeometry[] = [];
        for (const sx of [-1, 1]) {
          rackParts.push(makeTransformedBox(0.04, 0.04, 1.25, sx * 0.54, 1.48, -0.18));
        }
        for (let cz = -0.72; cz <= 0.36; cz += 0.36) {
          rackParts.push(makeTransformedBox(1.12, 0.03, 0.04, 0, 1.44, cz));
        }
        group.add(new THREE.Mesh(mergeTracked(rackParts, trackedGeos), rackSteelMat));
        const taxiTop = new THREE.Mesh(
          trackGeo(makeTransformedBox(0.36, 0.12, 0.16, 0, 1.56, 0.2)),
          taxiSignMat,
        );
        group.add(taxiTop);
      } else {
        trimParts.push(makeTransformedBox(spec.width + 0.04, 0.15, 0.13, 0, 0.36, 1.98));
        trimParts.push(makeTransformedBox(spec.width + 0.04, 0.15, 0.13, 0, 0.36, -1.98));
        trimParts.push(makeTransformedBox(0.95, 0.14, 0.05, 0, 0.65, 1.94));
      }

      for (const sx of [-1, 1]) {
        headParts.push(makeTransformedBox(0.24, 0.13, 0.06, sx * 0.56, 0.65, 1.94));
        tailParts.push(makeTransformedBox(0.28, 0.14, 0.06, sx * 0.56, 0.67, -1.94));
        brakeParts.push(makeTransformedBox(0.32, 0.18, 0.05, sx * 0.56, 0.67, -1.97));
      }
      group.add(makePlateMesh(0.4, 0.1, seed, 2.02, 0.38, -2.02, 0.48));
    }

    // ----- 4. MODERN HATCHBACKS (Vitz/Swift), RIDE-HAILING (Ride/Feres) & WHITE EV CROSSOVER -----
    else if (
      slot.kind === 'vitz_hatch' ||
      slot.kind === 'ride_green_yellow' ||
      slot.kind === 'ride_white_yellow' ||
      slot.kind === 'ev_crossover'
    ) {
      const isEv = slot.kind === 'ev_crossover';
      const isRideGreen = slot.kind === 'ride_green_yellow';
      const isRideWhite = slot.kind === 'ride_white_yellow';

      const mainMat = isEv
        ? vitzMats[1]
        : isRideGreen
          ? rideGreenMat
          : isRideWhite
            ? vitzMats[1]
            : vitzMats[seed % vitzMats.length];

      const noseZ = hl - 0.06;
      const tailZ = -hl + 0.06;
      const roofH = isEv ? 1.6 : 1.47;

      const lowerGeo = makeSideProfileBody(
        [
          [tailZ, 0.28],
          [noseZ - 0.04, 0.28],
          [noseZ + 0.04, 0.54],
          [noseZ - 0.08, 0.84],
          [noseZ - 0.68, 0.92],
          [tailZ + 0.12, 0.94],
        ],
        spec.width,
        0.045,
      );
      const upperGeo = makeSideProfileBody(
        [
          [tailZ + 0.14, 0.92],
          [noseZ - 0.68, 0.92],
          [noseZ - 1.18, roofH],
          [tailZ + 0.42, roofH],
        ],
        spec.width - 0.18,
        0.04,
      );

      const lowerMesh = new THREE.Mesh(trackGeo(lowerGeo), mainMat);
      lowerMesh.castShadow = true;
      group.add(lowerMesh);

      const upperMesh = new THREE.Mesh(
        trackGeo(upperGeo),
        isRideGreen || isRideWhite ? rideYellowMat : mainMat,
      );
      upperMesh.castShadow = true;
      group.add(upperMesh);

      group.add(
        new THREE.Mesh(
          trackGeo(makeTransformedBox(spec.width - 0.3, 0.42, spec.length * 0.52, 0, 1.16, -0.18)),
          interiorDarkMat,
        ),
      );

      const fWin = makeAtlasStripPlane(spec.width - 0.24, 0.56, 0.02, 0.02, 0.98, 0.98);
      fWin.rotateX(-0.76);
      fWin.translate(0, roofH - 0.24, noseZ - 0.9);
      group.add(new THREE.Mesh(trackGeo(fWin), glassFrontMat));

      glassParts.push(makeTransformedBox(spec.width - 0.15, 0.38, spec.length * 0.48, 0, roofH - 0.24, -0.18));
      addMirrors(trimParts, hw, 0.96, noseZ - 0.88, 0.12);

      // Rear hatch spoiler lip + sculpted bumpers
      trimParts.push(makeTransformedBox(spec.width - 0.26, 0.06, 0.16, 0, roofH - 0.01, tailZ + 0.36));
      trimParts.push(makeTransformedBox(spec.width + 0.03, 0.15, 0.12, 0, 0.35, noseZ + 0.03));
      trimParts.push(makeTransformedBox(spec.width + 0.03, 0.15, 0.12, 0, 0.35, tailZ - 0.03));

      if (isEv) {
        // Black EV lower sill cladding & sleek LED nose bar
        trimParts.push(makeTransformedBox(spec.width + 0.02, 0.14, spec.length - 0.4, 0, 0.34, 0));
        headParts.push(makeTransformedBox(1.26, 0.07, 0.05, 0, 0.78, noseZ + 0.03));
      }

      if (isRideGreen || isRideWhite) {
        const [ru0, rv0, ru1, rv1] = rowUV(3);
        const rParts: THREE.BufferGeometry[] = [];
        for (const sx of [-1, 1]) {
          const rs = makeAtlasStripPlane(1.85, 0.24, ru0, rv0, ru1, rv1);
          rs.rotateY(sx > 0 ? Math.PI / 2 : -Math.PI / 2);
          rs.translate(sx * (hw + 0.012), 0.72, -0.05);
          rParts.push(rs);
        }
        group.add(new THREE.Mesh(mergeTracked(rParts, trackedGeos), decalMat));
        group.add(
          new THREE.Mesh(
            trackGeo(makeTransformedBox(0.38, 0.12, 0.16, 0, roofH + 0.08, 0.12)),
            taxiSignMat,
          ),
        );
      }

      for (const sx of [-1, 1]) {
        headParts.push(makeTransformedBox(0.28, 0.12, 0.06, sx * 0.56, 0.68, noseZ + 0.02));
        tailParts.push(makeTransformedBox(0.3, 0.13, 0.06, sx * 0.58, 0.76, tailZ - 0.02));
        brakeParts.push(makeTransformedBox(0.34, 0.17, 0.05, sx * 0.58, 0.76, tailZ - 0.05));
      }
      group.add(makePlateMesh(0.4, 0.1, seed, noseZ + 0.1, 0.38, tailZ - 0.1, 0.52));
    }

    // ----- 5. TOYOTA CREW-CAB PICKUP TRUCK (with Chrome Grille, Tailgate & Cargo) -----
    else if (slot.kind === 'pickup_toyota') {
      const pMat = pickupMats[seed % pickupMats.length];
      // Sculpted hood + open rear bed sides
      const hullGeo = makeSideProfileBody(
        [
          [-2.32, 0.38],
          [2.26, 0.38],
          [2.32, 0.68],
          [2.26, 1.05],
          [1.22, 1.12],
          [-2.32, 1.12],
        ],
        spec.width,
        0.04,
      );
      const cabGeo = makeSideProfileBody(
        [
          [-0.28, 1.1],
          [1.14, 1.1],
          [0.74, 1.72],
          [-0.24, 1.72],
        ],
        spec.width - 0.12,
        0.04,
      );
      const hMesh = new THREE.Mesh(trackGeo(hullGeo), pMat);
      hMesh.castShadow = true;
      group.add(hMesh);
      const cMesh = new THREE.Mesh(trackGeo(cabGeo), pMat);
      cMesh.castShadow = true;
      group.add(cMesh);

      // Dark cargo bed interior & cab core
      group.add(
        new THREE.Mesh(
          trackGeo(makeTransformedBox(spec.width - 0.32, 0.48, 1.18, 0, 1.4, 0.38)),
          interiorDarkMat,
        ),
      );
      group.add(
        new THREE.Mesh(
          trackGeo(makeTransformedBox(spec.width - 0.24, 0.14, 1.85, 0, 1.08, -1.32)),
          trimBlackMat,
        ),
      );

      // Loaded coffee sacks / crates in pickup bed
      group.add(
        new THREE.Mesh(
          trackGeo(makeTransformedBox(spec.width - 0.36, 0.38, 1.56, 0, 1.24, -1.32)),
          cargoSackMat,
        ),
      );

      // TOYOTA tailgate decal strip
      const [tu0, tv0, tu1, tv1] = rowUV(4);
      const tg = makeAtlasStripPlane(1.18, 0.22, tu0, tv0, tu1, tv1);
      tg.rotateY(Math.PI);
      tg.translate(0, 0.92, -2.37);
      group.add(new THREE.Mesh(trackGeo(tg), decalMat));

      // Sloped windshield + side windows
      const fWin = makeAtlasStripPlane(spec.width - 0.22, 0.56, 0.02, 0.02, 0.98, 0.98);
      fWin.rotateX(-0.62);
      fWin.translate(0, 1.42, 0.96);
      group.add(new THREE.Mesh(trackGeo(fWin), glassFrontMat));
      glassParts.push(makeTransformedBox(spec.width - 0.08, 0.44, 0.94, 0, 1.42, 0.3));

      // Prominent chrome grille + front/rear bumpers + side mirrors
      chromeParts.push(makeTransformedBox(1.12, 0.26, 0.06, 0, 0.86, 2.32));
      chromeParts.push(makeTransformedBox(spec.width + 0.04, 0.18, 0.15, 0, 0.44, 2.34));
      chromeParts.push(makeTransformedBox(spec.width + 0.04, 0.16, 0.14, 0, 0.44, -2.35));
      addMirrors(trimParts, hw, 1.18, 0.88, 0.15);

      for (const sx of [-1, 1]) {
        headParts.push(makeTransformedBox(0.3, 0.18, 0.07, sx * 0.68, 0.86, 2.31));
        tailParts.push(makeTransformedBox(0.18, 0.34, 0.07, sx * 0.78, 0.88, -2.35));
        brakeParts.push(makeTransformedBox(0.24, 0.38, 0.06, sx * 0.78, 0.88, -2.38));
      }
      group.add(makePlateMesh(0.42, 0.11, seed, 2.42, 0.45, -2.43, 0.52));
    }

    // ----- 6. ISUZU CAB-OVER FLATBED CARGO TRUCK -----
    else if (slot.kind === 'isuzu_flatbed') {
      // Raked white cab-over Isuzu cab
      const cabGeo = makeSideProfileBody(
        [
          [0.92, 0.46],
          [2.68, 0.46],
          [2.76, 1.16],
          [2.44, 2.18],
          [0.92, 2.18],
        ],
        spec.width - 0.08,
        0.04,
      );
      const cabMesh = new THREE.Mesh(trackGeo(cabGeo), hiaceWhiteMat);
      cabMesh.castShadow = true;
      group.add(cabMesh);

      // Steel chassis rail + rear flatbed floor
      trimParts.push(makeTransformedBox(1.52, 0.24, 5.2, 0, 0.66, -0.15));
      trimParts.push(makeTransformedBox(spec.width, 0.14, 3.65, 0, 0.88, -0.96));

      // Slatted wooden/steel sideboards around cargo deck
      const boardParts: THREE.BufferGeometry[] = [];
      for (const sx of [-1, 1]) {
        for (const by of [1.14, 1.44, 1.74]) {
          boardParts.push(makeTransformedBox(0.06, 0.2, 3.62, sx * (hw - 0.03), by, -0.96));
        }
        for (const bz of [-2.7, -1.8, -0.9, 0.0, 0.82]) {
          boardParts.push(makeTransformedBox(0.08, 1.0, 0.08, sx * (hw - 0.03), 1.4, bz));
        }
      }
      // Tailboard
      for (const by of [1.14, 1.44, 1.74]) {
        boardParts.push(makeTransformedBox(spec.width - 0.06, 0.2, 0.06, 0, by, -2.76));
      }
      group.add(new THREE.Mesh(mergeTracked(boardParts, trackedGeos), cargoWoodMat));

      // Stacked cargo sacks & tarped load inside flatbed
      const cargoMesh = new THREE.Mesh(
        trackGeo(makeTransformedBox(spec.width - 0.24, 1.15, 3.38, 0, 1.54, -0.96)),
        cargoSackMat,
      );
      cargoMesh.castShadow = true;
      group.add(cargoMesh);

      // Raked Isuzu windshield + black front grille + mirrors
      group.add(
        new THREE.Mesh(
          trackGeo(makeTransformedBox(spec.width - 0.3, 0.62, 1.35, 0, 1.66, 1.75)),
          interiorDarkMat,
        ),
      );
      const fWin = makeAtlasStripPlane(spec.width - 0.24, 0.7, 0.02, 0.02, 0.98, 0.98);
      fWin.rotateX(-0.3);
      fWin.translate(0, 1.7, 2.61);
      group.add(new THREE.Mesh(trackGeo(fWin), glassFrontMat));
      glassParts.push(makeTransformedBox(spec.width - 0.04, 0.58, 0.95, 0, 1.68, 1.68));

      trimParts.push(makeTransformedBox(1.56, 0.24, 0.06, 0, 1.1, 2.75)); // black grille
      trimParts.push(makeTransformedBox(spec.width + 0.04, 0.22, 0.16, 0, 0.52, 2.78)); // bumper
      trimParts.push(makeTransformedBox(spec.width, 0.16, 0.14, 0, 0.5, -2.76)); // rear underrun bar
      addMirrors(trimParts, hw, 1.56, 2.52, 0.2);

      for (const sx of [-1, 1]) {
        headParts.push(makeTransformedBox(0.32, 0.18, 0.08, sx * 0.74, 0.78, 2.76));
        tailParts.push(makeTransformedBox(0.28, 0.16, 0.08, sx * 0.76, 0.68, -2.78));
        brakeParts.push(makeTransformedBox(0.34, 0.2, 0.06, sx * 0.76, 0.68, -2.82));
      }
      group.add(makePlateMesh(0.44, 0.12, seed, 2.865, 0.52, -2.85, 0.52));
    }

    // ----- 7. 4x4 LAND CRUISER / PRADO SUV (with Rear Spare Tire & Expedition Rack) -----
    else {
      const suvMat = lcMats[seed % lcMats.length];
      const lowerGeo = makeSideProfileBody(
        [
          [-2.14, 0.42],
          [2.16, 0.42],
          [2.24, 0.74],
          [2.16, 1.12],
          [1.08, 1.18],
          [-2.16, 1.16],
        ],
        spec.width,
        0.04,
      );
      const cabinGeo = makeSideProfileBody(
        [
          [-2.08, 1.15],
          [1.06, 1.15],
          [0.58, 1.8],
          [-1.96, 1.8],
        ],
        spec.width - 0.12,
        0.04,
      );
      const lMesh = new THREE.Mesh(trackGeo(lowerGeo), suvMat);
      lMesh.castShadow = true;
      group.add(lMesh);
      const cMesh = new THREE.Mesh(trackGeo(cabinGeo), suvMat);
      cMesh.castShadow = true;
      group.add(cMesh);

      group.add(
        new THREE.Mesh(
          trackGeo(makeTransformedBox(spec.width - 0.3, 0.5, 2.65, 0, 1.46, -0.5)),
          interiorDarkMat,
        ),
      );
      const fWin = makeAtlasStripPlane(spec.width - 0.22, 0.62, 0.02, 0.02, 0.98, 0.98);
      fWin.rotateX(-0.62);
      fWin.translate(0, 1.46, 0.86);
      group.add(new THREE.Mesh(trackGeo(fWin), glassFrontMat));
      glassParts.push(makeTransformedBox(spec.width - 0.09, 0.46, 2.5, 0, 1.48, -0.58));

      // Expedition roof rack, running boards, fender flares & chrome grille
      const rackParts: THREE.BufferGeometry[] = [];
      for (const sx of [-1, 1]) {
        rackParts.push(makeTransformedBox(0.05, 0.06, 2.25, sx * 0.68, 1.86, -0.68));
      }
      for (let cz = -1.65; cz <= 0.35; cz += 0.5) {
        rackParts.push(makeTransformedBox(1.36, 0.035, 0.05, 0, 1.84, cz));
      }
      group.add(new THREE.Mesh(mergeTracked(rackParts, trackedGeos), rackSteelMat));

      chromeParts.push(makeTransformedBox(1.14, 0.26, 0.06, 0, 0.9, 2.2));
      trimParts.push(makeTransformedBox(spec.width + 0.06, 0.19, 0.16, 0, 0.48, 2.22));
      trimParts.push(makeTransformedBox(spec.width + 0.06, 0.19, 0.16, 0, 0.48, -2.2));
      for (const sx of [-1, 1]) {
        trimParts.push(makeTransformedBox(0.14, 0.06, 1.95, sx * (hw + 0.03), 0.42, 0)); // side step boards
      }
      addMirrors(trimParts, hw, 1.24, 0.82, 0.15);

      // Iconic rear-mounted full-size spare tire on tailgate
      const spareTire = makeTransformedCylinder(0.34, 0.34, 0.22, 12, 0.14, 1.04, -2.26, Math.PI / 2, 0, 0);
      trimParts.push(spareTire);
      chromeParts.push(makeTransformedCylinder(0.19, 0.19, 0.24, 10, 0.14, 1.04, -2.26, Math.PI / 2, 0, 0));

      for (const sx of [-1, 1]) {
        headParts.push(makeTransformedBox(0.3, 0.17, 0.07, sx * 0.68, 0.9, 2.2));
        tailParts.push(makeTransformedBox(0.2, 0.34, 0.07, sx * 0.78, 0.95, -2.21));
        brakeParts.push(makeTransformedBox(0.24, 0.38, 0.06, sx * 0.78, 0.95, -2.24));
      }
      group.add(makePlateMesh(0.4, 0.11, seed, 2.305, 0.49, -2.29, 0.56));
    }

    // Merge shared sub-assemblies cleanly to minimize draw calls
    if (trimParts.length > 0) {
      group.add(new THREE.Mesh(mergeTracked(trimParts, trackedGeos), trimBlackMat));
    }
    if (dustParts.length > 0) {
      group.add(new THREE.Mesh(mergeTracked(dustParts, trackedGeos), dustTrimMat));
    }
    if (chromeParts.length > 0) {
      group.add(new THREE.Mesh(mergeTracked(chromeParts, trackedGeos), chromeMat));
    }
    if (glassParts.length > 0) {
      group.add(new THREE.Mesh(mergeTracked(glassParts, trackedGeos), glassSideMat));
    }
    if (headParts.length > 0) {
      group.add(
        new THREE.Mesh(
          mergeTracked(headParts, trackedGeos),
          spec.ledHeadlights ? ledHeadMat : halogenHeadMat,
        ),
      );
    }
    if (tailParts.length > 0) {
      group.add(new THREE.Mesh(mergeTracked(tailParts, trackedGeos), tailDimMat));
    }

    const brakeMesh = new THREE.Mesh(
      brakeParts.length > 0
        ? mergeTracked(brakeParts, trackedGeos)
        : trackGeo(new THREE.BoxGeometry(0.1, 0.1, 0.1)),
      brakeGlowMat,
    );
    brakeMesh.visible = false;
    group.add(brakeMesh);

    return { group, brakeMesh };
  };

  // ---------- Build Fleet & GPU InstancedMeshes (Wheels, Shadows, Headlight Road Pools) ----------
  const simVehicles = createInitialTrafficSimVehicles();
  const count = simVehicles.length;
  const visualFleet: ArchetypeVisualParts[] = [];
  const fleetContainer = new THREE.Group();
  fleetContainer.name = 'addis_outer_traffic';
  scene.add(fleetContainer);

  for (let i = 0; i < count; i++) {
    const slot = ADDIS_TRAFFIC_FLEET_PLAN[i];
    const built = buildArchetypeGroup(slot, i);
    built.group.position.set(simVehicles[i].laneX, 0.015, simVehicles[i].z);
    built.group.rotation.y = simVehicles[i].direction === 1 ? 0 : Math.PI;
    fleetContainer.add(built.group);
    visualFleet.push(built);
  }

  // 1. Instanced Rubber Tires (count * 4 instances in 1 draw call!)
  const tireGeo = trackGeo(new THREE.CylinderGeometry(1, 1, 1, 14));
  tireGeo.rotateZ(Math.PI / 2);
  const tireMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.bajajTireTreadMap,
      roughness: 0.9,
      metalness: 0.03,
    }),
  );
  const tireInstanced = new THREE.InstancedMesh(tireGeo, tireMat, count * 4);
  tireInstanced.frustumCulled = false;
  fleetContainer.add(tireInstanced);

  // 2. Instanced Metallic Steel Rims (count * 4 instances in 1 draw call!)
  const rimGeo = trackGeo(new THREE.CylinderGeometry(0.62, 0.62, 1.03, 12));
  rimGeo.rotateZ(Math.PI / 2);
  const rimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.bajajRimMap,
      roughness: 0.34,
      metalness: 0.65,
    }),
  );
  const rimInstanced = new THREE.InstancedMesh(rimGeo, rimMat, count * 4);
  rimInstanced.frustumCulled = false;
  fleetContainer.add(rimInstanced);

  // 3. Instanced Ground Contact Shadows (count instances in 1 draw call!)
  const shadowGeo = trackGeo(new THREE.PlaneGeometry(1, 1));
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: textures.contactShadowMap,
      transparent: true,
      depthWrite: false,
      opacity: 0.56,
    }),
  );
  const shadowInstanced = new THREE.InstancedMesh(shadowGeo, shadowMat, count);
  shadowInstanced.frustumCulled = false;
  fleetContainer.add(shadowInstanced);

  // 4. Instanced Forward Headlight Road Pools (count instances in 1 draw call!)
  const poolGeo = trackGeo(new THREE.PlaneGeometry(1, 1));
  poolGeo.rotateX(-Math.PI / 2);
  const poolMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: textures.lampGlowMap,
      transparent: true,
      opacity: 0.36,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );
  const poolInstanced = new THREE.InstancedMesh(poolGeo, poolMat, count);
  poolInstanced.frustumCulled = false;
  for (let i = 0; i < count; i++) {
    const spec = ADDIS_VEHICLE_SPECS[simVehicles[i].kind];
    _color.setHex(spec.ledHeadlights ? 0xdbeafe : 0xfef08a);
    poolInstanced.setColorAt(i, _color);
  }
  if (poolInstanced.instanceColor) poolInstanced.instanceColor.needsUpdate = true;
  fleetContainer.add(poolInstanced);

  // Precompute deterministic round-robin rank per sub-lane so reduced density keeps all 4 sub-lanes balanced.
  const vehiclePriorityRank = new Uint8Array(count);
  const sublaneCursors: Record<OuterSublaneId, number> = {
    left_fast: 0,
    left_shoulder: 0,
    right_fast: 0,
    right_shoulder: 0,
  };
  for (let i = 0; i < count; i++) {
    const laneId = simVehicles[i].sublane;
    vehiclePriorityRank[i] = sublaneCursors[laneId]++;
  }
  const activeMask = new Uint8Array(count);
  activeMask.fill(1);
  let drawDistanceLimit = 220;
  let headlightPoolsEnabled = true;
  let visibleVehicleCount = count;

  const rebuildDensityMask = (densityRatio: number) => {
    const clamped = Math.max(0.35, Math.min(1, Number.isFinite(densityRatio) ? densityRatio : 1));
    const maxPerSublane = clamped >= 0.99 ? 99 : clamped >= 0.7 ? 4 : 3;
    for (let i = 0; i < count; i++) {
      activeMask[i] = vehiclePriorityRank[i] < maxPerSublane ? 1 : 0;
    }
  };

  const syncVisualInstances = () => {
    let visibleNow = 0;
    for (let i = 0; i < count; i++) {
      const v = simVehicles[i];
      const spec = ADDIS_VEHICLE_SPECS[v.kind];
      const vis = visualFleet[i];
      const baseIdx = i * 4;
      const inRange = activeMask[i] === 1 && v.z >= -drawDistanceLimit && v.z <= 28;

      if (!inRange) {
        if (vis.group.visible) vis.group.visible = false;
        _scale.set(0, 0, 0);
        _pos.set(0, -100, 0);
        _quat.identity();
        _mat4.compose(_pos, _quat, _scale);
        shadowInstanced.setMatrixAt(i, _mat4);
        poolInstanced.setMatrixAt(i, _mat4);
        for (let w = 0; w < 4; w++) {
          tireInstanced.setMatrixAt(baseIdx + w, _mat4);
          rimInstanced.setMatrixAt(baseIdx + w, _mat4);
        }
        continue;
      }

      visibleNow += 1;
      if (!vis.group.visible) vis.group.visible = true;

      // Body chassis grounded on road (y = 0.015 + subtle suspension heave)
      vis.group.position.set(v.laneX, 0.015 + v.bobY, v.z);
      vis.group.rotation.x = v.pitchRad;
      vis.brakeMesh.visible = v.brakeAmount > 0.28;

      // Ground contact shadow pinned flush onto asphalt
      _pos.set(v.laneX, 0.017, v.z);
      _quat.identity();
      _scale.set(spec.width * 1.38, 1, spec.length * 1.18);
      _mat4.compose(_pos, _quat, _scale);
      shadowInstanced.setMatrixAt(i, _mat4);

      // Subtle forward headlight road pool on outer asphalt
      if (headlightPoolsEnabled) {
        _pos.set(v.laneX, 0.023, v.z + v.direction * (spec.length * 0.5 + 2.3));
        _scale.set(spec.width * 1.28, 1, 5.2);
      } else {
        _pos.set(0, -100, 0);
        _scale.set(0, 0, 0);
      }
      _mat4.compose(_pos, _quat, _scale);
      poolInstanced.setMatrixAt(i, _mat4);

      // 4 velocity-coupled spinning wheels grounded at y = 0.015 + wheelRadius
      const wScaleX = spec.wheelWidth;
      const wScaleR = spec.wheelRadius;
      const wheelRotX = v.direction * v.wheelAngle;
      _euler.set(wheelRotX, 0, 0);
      _quat.setFromEuler(_euler);
      _scale.set(wScaleX, wScaleR, wScaleR);

      const frontZ = v.z + v.direction * spec.frontAxleZ;
      const rearZ = v.z + v.direction * spec.rearAxleZ;
      const wy = 0.015 + wScaleR;

      const wheelCoords: [number, number][] = [
        [v.laneX - spec.trackHalfWidth, frontZ],
        [v.laneX + spec.trackHalfWidth, frontZ],
        [v.laneX - spec.trackHalfWidth, rearZ],
        [v.laneX + spec.trackHalfWidth, rearZ],
      ];
      for (let w = 0; w < 4; w++) {
        _pos.set(wheelCoords[w][0], wy, wheelCoords[w][1]);
        _mat4.compose(_pos, _quat, _scale);
        tireInstanced.setMatrixAt(baseIdx + w, _mat4);
        rimInstanced.setMatrixAt(baseIdx + w, _mat4);
      }
    }

    visibleVehicleCount = visibleNow;
    tireInstanced.instanceMatrix.needsUpdate = true;
    rimInstanced.instanceMatrix.needsUpdate = true;
    shadowInstanced.instanceMatrix.needsUpdate = true;
    poolInstanced.instanceMatrix.needsUpdate = true;
  };

  syncVisualInstances();
  tireInstanced.computeBoundingSphere();
  rimInstanced.computeBoundingSphere();
  shadowInstanced.computeBoundingSphere();
  poolInstanced.computeBoundingSphere();

  return {
    step: (dt: number, playerWorldMove: number) => {
      stepTrafficSimulation(simVehicles, dt, playerWorldMove);
      syncVisualInstances();
    },
    reset: () => {
      resetTrafficSimVehicles(simVehicles);
      syncVisualInstances();
    },
    setNightStrength: (nightWeight: number) => {
      const clamped = Math.max(0, Math.min(1, nightWeight));
      poolMat.opacity = 0.14 + 0.24 * clamped;
      halogenHeadMat.emissiveIntensity = 1.0 + 0.55 * clamped;
      ledHeadMat.emissiveIntensity = 1.15 + 0.65 * clamped;
      ledDestMat.emissiveIntensity = 0.7 + 0.35 * clamped;
    },
    setQualitySettings: (settings: AddisTrafficQualitySettings) => {
      rebuildDensityMask(settings.densityRatio);
      drawDistanceLimit = Math.max(90, Math.min(260, settings.drawDistance));
      headlightPoolsEnabled = settings.headlightPoolsEnabled;
      poolInstanced.visible = headlightPoolsEnabled;
      if (typeof settings.shadowOpacity === 'number') {
        shadowMat.opacity = Math.max(0.2, Math.min(0.8, settings.shadowOpacity));
      }
      syncVisualInstances();
    },
    dispose: () => {
      scene.remove(fleetContainer);
      tireInstanced.dispose();
      rimInstanced.dispose();
      shadowInstanced.dispose();
      poolInstanced.dispose();
      for (const g of trackedGeos) g.dispose();
      for (const m of trackedMats) m.dispose();
      atlases.plateAtlasMap.dispose();
      atlases.decalAtlasMap.dispose();
      atlases.windshieldMap.dispose();
      atlases.curtainGlassMap.dispose();
      atlases.cargoMap.dispose();
    },
    getVehicleCount: () => count,
    getVisibleVehicleCount: () => visibleVehicleCount,
    getDebugVehicles: () => simVehicles,
  };
}

import * as THREE from 'three';
import {
  KITCHEN_DOOR_CENTER_Z,
  KITCHEN_DOOR_HEIGHT,
  KITCHEN_DOOR_HINGE_Z,
  KITCHEN_DOOR_WALL_X,
  KITCHEN_DOOR_WIDTH,
} from './cutscene';

export interface KitchenStage {
  group: THREE.Group;
  setDoorAngle: (angleRad: number, openFactor: number) => void;
  setLightingFactor: (interiorWeight: number) => void;
  emitDoorBurst: () => void;
  update: (dt: number, time: number) => void;
  reset: () => void;
  dispose: () => void;
}

interface DustPuff {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  baseScale: number;
}

const FLOOR_Y = 0.03;
const ROOM_LEFT_X = KITCHEN_DOOR_WALL_X; // -1.75
const ROOM_RIGHT_X = 3.65;
const ROOM_BACK_Z = -2.2;
const ROOM_FRONT_Z = 9.0;
const ROOM_WIDTH = ROOM_RIGHT_X - ROOM_LEFT_X; // 5.4
const ROOM_DEPTH = ROOM_FRONT_Z - ROOM_BACK_Z; // 11.2
const ROOM_CENTER_X = (ROOM_LEFT_X + ROOM_RIGHT_X) / 2; // 0.95
const ROOM_CENTER_Z = (ROOM_BACK_Z + ROOM_FRONT_Z) / 2; // 3.4
const CEILING_Y = 3.65;

function makeCanvasTexture(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  anisotropy: number,
  isSrgb = true,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isSrgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.max(1, anisotropy);
  tex.needsUpdate = true;
  return tex;
}

function createKitchenTextures(anisotropy: number) {
  const textures: THREE.CanvasTexture[] = [];
  const register = (t: THREE.CanvasTexture) => {
    textures.push(t);
    return t;
  };

  // 1. Glossy warm-beige ceramic floor tile
  const tileMap = register(
    makeCanvasTexture(
      512,
      512,
      (ctx, w, h) => {
        ctx.fillStyle = '#d7c3a7';
        ctx.fillRect(0, 0, w, h);
        const cells = 4;
        const step = w / cells;
        for (let gy = 0; gy < cells; gy++) {
          for (let gx = 0; gx < cells; gx++) {
            const x = gx * step;
            const y = gy * step;
            const shade = ((gx * 7 + gy * 13) % 5) * 4 - 8;
            const g = ctx.createLinearGradient(x, y, x + step, y + step);
            g.addColorStop(0, `rgb(${224 + shade}, ${204 + shade}, ${176 + shade})`);
            g.addColorStop(0.55, `rgb(${214 + shade}, ${193 + shade}, ${164 + shade})`);
            g.addColorStop(1, `rgb(${205 + shade}, ${183 + shade}, ${152 + shade})`);
            ctx.fillStyle = g;
            ctx.fillRect(x + 3, y + 3, step - 6, step - 6);
            // Subtle warm marble veins
            ctx.strokeStyle = 'rgba(255, 246, 230, 0.22)';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(x + 14, y + step * (0.3 + ((gx + gy) % 3) * 0.2));
            ctx.bezierCurveTo(
              x + step * 0.4,
              y + step * 0.48,
              x + step * 0.65,
              y + step * 0.25,
              x + step - 12,
              y + step * 0.68,
            );
            ctx.stroke();
          }
        }
        // Grout lines
        ctx.strokeStyle = '#9a8266';
        ctx.lineWidth = 5;
        for (let i = 0; i <= cells; i++) {
          const p = i * step;
          ctx.beginPath();
          ctx.moveTo(p, 0);
          ctx.lineTo(p, h);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(0, p);
          ctx.lineTo(w, p);
          ctx.stroke();
        }
      },
      anisotropy,
      true,
      3.4,
      4.8,
    ),
  );

  // 2. Dark speckled mosaic tile backsplash
  const mosaicMap = register(
    makeCanvasTexture(
      256,
      256,
      (ctx, w, h) => {
        ctx.fillStyle = '#1f1b18';
        ctx.fillRect(0, 0, w, h);
        const palette = ['#2a2623', '#3b342d', '#4d4338', '#222830', '#5e4c3a', '#352f2a'];
        const cols = 16;
        const rows = 16;
        const cw = w / cols;
        const ch = h / rows;
        let seed = 91;
        const rand = () => {
          seed = (seed * 16807) % 2147483647;
          return (seed - 1) / 2147483646;
        };
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            ctx.fillStyle = palette[Math.floor(rand() * palette.length)];
            ctx.fillRect(c * cw + 1, r * ch + 1, cw - 2, ch - 2);
            if (rand() > 0.72) {
              ctx.fillStyle = 'rgba(245, 224, 185, 0.16)';
              ctx.fillRect(c * cw + 2, r * ch + 2, cw - 4, ch * 0.36);
            }
          }
        }
      },
      anisotropy,
      true,
      3.2,
      0.85,
    ),
  );

  // 3. Terracotta / ochre traditional plaster wall
  const terracottaMap = register(
    makeCanvasTexture(
      256,
      256,
      (ctx, w, h) => {
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, '#c06d43');
        g.addColorStop(0.5, '#b46238');
        g.addColorStop(1, '#9d512d');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
        let seed = 313;
        const rand = () => {
          seed = (seed * 16807) % 2147483647;
          return (seed - 1) / 2147483646;
        };
        for (let i = 0; i < 420; i++) {
          const x = rand() * w;
          const y = rand() * h;
          const rx = 10 + rand() * 34;
          const ry = 6 + rand() * 16;
          ctx.fillStyle =
            rand() > 0.5 ? 'rgba(235, 173, 120, 0.08)' : 'rgba(84, 34, 16, 0.09)';
          ctx.beginPath();
          ctx.ellipse(x, y, rx, ry, (rand() - 0.5) * 0.6, 0, Math.PI * 2);
          ctx.fill();
        }
      },
      anisotropy,
      true,
      2.2,
      1.6,
    ),
  );

  // 4. Warm cream plaster (upper walls & left wall)
  const creamPlasterMap = register(
    makeCanvasTexture(
      256,
      256,
      (ctx, w, h) => {
        ctx.fillStyle = '#e7dac3';
        ctx.fillRect(0, 0, w, h);
        let seed = 107;
        const rand = () => {
          seed = (seed * 16807) % 2147483647;
          return (seed - 1) / 2147483646;
        };
        for (let i = 0; i < 240; i++) {
          ctx.fillStyle =
            rand() > 0.5 ? 'rgba(255,250,240,0.08)' : 'rgba(155,126,92,0.07)';
          ctx.fillRect(rand() * w, rand() * h, 18 + rand() * 28, 10 + rand() * 18);
        }
      },
      anisotropy,
      true,
      2.0,
      1.4,
    ),
  );

  // 5. Brushed stainless steel
  const steelMap = register(
    makeCanvasTexture(
      256,
      256,
      (ctx, w, h) => {
        const g = ctx.createLinearGradient(0, 0, w, 0);
        g.addColorStop(0, '#a8b0b8');
        g.addColorStop(0.35, '#cfd6dd');
        g.addColorStop(0.65, '#9ea7b0');
        g.addColorStop(1, '#c3cbd3');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
        for (let y = 0; y < h; y += 2) {
          ctx.fillStyle =
            y % 4 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(40,50,60,0.06)';
          ctx.fillRect(0, y, w, 1);
        }
      },
      anisotropy,
      true,
      1,
      1,
    ),
  );

  // 6. Warm dark wood grain (door, trim, hanging rail)
  const woodMap = register(
    makeCanvasTexture(
      256,
      256,
      (ctx, w, h) => {
        ctx.fillStyle = '#5c361d';
        ctx.fillRect(0, 0, w, h);
        for (let x = 0; x < w; x += 3) {
          const v = Math.sin(x * 0.14) * 14 + Math.cos(x * 0.05) * 9;
          ctx.fillStyle = `rgb(${94 + v}, ${54 + v * 0.65}, ${29 + v * 0.4})`;
          ctx.fillRect(x, 0, 3, h);
        }
      },
      anisotropy,
      true,
      1,
      1,
    ),
  );

  // 7. Mesob woven basket pattern
  const mesobMap = register(
    makeCanvasTexture(
      256,
      256,
      (ctx, w, h) => {
        ctx.fillStyle = '#d9b574';
        ctx.fillRect(0, 0, w, h);
        const stripes: [number, number, string][] = [
          [0.08, 0.11, '#b91c1c'],
          [0.22, 0.08, '#15803d'],
          [0.36, 0.1, '#eab308'],
          [0.52, 0.12, '#991b1b'],
          [0.7, 0.08, '#15803d'],
          [0.83, 0.1, '#eab308'],
        ];
        for (const [start, height, color] of stripes) {
          ctx.fillStyle = color;
          ctx.fillRect(0, h * start, w, h * height);
          // Geometric diamond ticks
          ctx.fillStyle = '#fef3c7';
          for (let x = 8; x < w; x += 24) {
            ctx.beginPath();
            ctx.moveTo(x, h * (start + height * 0.5));
            ctx.lineTo(x + 6, h * (start + height * 0.2));
            ctx.lineTo(x + 12, h * (start + height * 0.5));
            ctx.lineTo(x + 6, h * (start + height * 0.8));
            ctx.closePath();
            ctx.fill();
          }
        }
      },
      anisotropy,
      true,
      1,
      1,
    ),
  );

  return {
    tileMap,
    mosaicMap,
    terracottaMap,
    creamPlasterMap,
    steelMap,
    woodMap,
    mesobMap,
    all: textures,
  };
}

export function createAddisKitchenStage(anisotropy: number): KitchenStage {
  const group = new THREE.Group();
  group.name = 'addis_kitchen_stage';
  const kTex = createKitchenTextures(anisotropy);
  const ownedGeos: THREE.BufferGeometry[] = [];
  const ownedMats: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    ownedGeos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    ownedMats.push(m);
    return m;
  };

  // --- Shared Materials ---
  const floorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: kTex.tileMap,
      roughness: 0.19,
      metalness: 0.08,
    }),
  );
  const creamWallMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf6eedf,
      map: kTex.creamPlasterMap,
      roughness: 0.82,
    }),
  );
  const terracottaWallMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: kTex.terracottaMap,
      roughness: 0.86,
    }),
  );
  const moldingMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf3ead7,
      roughness: 0.62,
    }),
  );
  const ceilingMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xefe3cb,
      roughness: 0.85,
    }),
  );
  const cabinetMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf4ecda,
      roughness: 0.42,
    }),
  );
  const cabinetInteriorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x9c7b56,
      emissive: 0x452811,
      emissiveIntensity: 0.32,
      roughness: 0.8,
    }),
  );
  const glassMullionMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfff5e0,
      transparent: true,
      opacity: 0.32,
      roughness: 0.08,
      metalness: 0.15,
    }),
  );
  const counterMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b352f,
      roughness: 0.28,
      metalness: 0.12,
    }),
  );
  const mosaicMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: kTex.mosaicMap,
      roughness: 0.36,
      metalness: 0.18,
    }),
  );
  const steelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: kTex.steelMap,
      roughness: 0.26,
      metalness: 0.84,
    }),
  );
  const darkIronMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x221f1c,
      roughness: 0.46,
      metalness: 0.65,
    }),
  );
  const woodMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: kTex.woodMap,
      roughness: 0.52,
    }),
  );
  const brassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd9a441,
      roughness: 0.28,
      metalness: 0.86,
    }),
  );
  const clayMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2b201b,
      roughness: 0.72,
      metalness: 0.08,
    }),
  );
  const siniMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfaf7f0,
      roughness: 0.22,
      metalness: 0.06,
    }),
  );
  const mesobMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: kTex.mesobMap,
      roughness: 0.78,
    }),
  );
  const emberMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xff6b22,
      emissive: 0xff4500,
      emissiveIntensity: 1.85,
      roughness: 0.9,
    }),
  );
  const bulbMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfff7dc,
      emissive: 0xffc668,
      emissiveIntensity: 1.55,
      roughness: 0.15,
    }),
  );

  // --- 1. Glossy Warm-Beige Tiled Floor ---
  const floor = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(ROOM_WIDTH, ROOM_DEPTH)), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(ROOM_CENTER_X, FLOOR_Y, ROOM_CENTER_Z);
  floor.receiveShadow = true;
  group.add(floor);

  // Baseboard trim along back & right walls
  const backBaseboard = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(ROOM_WIDTH, 0.12, 0.06)),
    woodMat,
  );
  backBaseboard.position.set(ROOM_CENTER_X, FLOOR_Y + 0.06, ROOM_BACK_Z + 0.03);
  group.add(backBaseboard);

  const rightBaseboard = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.06, 0.12, ROOM_DEPTH)),
    woodMat,
  );
  rightBaseboard.position.set(ROOM_RIGHT_X - 0.03, FLOOR_Y + 0.06, ROOM_CENTER_Z);
  group.add(rightBaseboard);

  // --- 2. Recessed Tray Ceiling + Stepped Crown Molding + Central Warm Hanging Bulb ---
  const ceilingSlab = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(ROOM_WIDTH + 0.3, ROOM_DEPTH + 0.3)),
    ceilingMat,
  );
  ceilingSlab.rotation.x = Math.PI / 2;
  ceilingSlab.position.set(ROOM_CENTER_X, CEILING_Y + 0.34, ROOM_CENTER_Z);
  group.add(ceilingSlab);

  const trayDepth = 0.72;
  const addTrayBand = (w: number, d: number, x: number, z: number, y: number, h: number) => {
    const band = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)), moldingMat);
    band.position.set(x, y, z);
    group.add(band);
  };
  // Outer soffit frame
  addTrayBand(ROOM_WIDTH + 0.2, trayDepth, ROOM_CENTER_X, ROOM_BACK_Z + trayDepth / 2, CEILING_Y, 0.34);
  addTrayBand(ROOM_WIDTH + 0.2, trayDepth, ROOM_CENTER_X, ROOM_FRONT_Z - trayDepth / 2, CEILING_Y, 0.34);
  addTrayBand(trayDepth, ROOM_DEPTH, ROOM_LEFT_X + trayDepth / 2, ROOM_CENTER_Z, CEILING_Y, 0.34);
  addTrayBand(trayDepth, ROOM_DEPTH, ROOM_RIGHT_X - trayDepth / 2, ROOM_CENTER_Z, CEILING_Y, 0.34);
  // Inner stepped crown lip
  addTrayBand(ROOM_WIDTH - trayDepth * 1.6, 0.14, ROOM_CENTER_X, ROOM_BACK_Z + trayDepth + 0.05, CEILING_Y + 0.14, 0.14);
  addTrayBand(ROOM_WIDTH - trayDepth * 1.6, 0.14, ROOM_CENTER_X, ROOM_FRONT_Z - trayDepth - 0.05, CEILING_Y + 0.14, 0.14);
  addTrayBand(0.14, ROOM_DEPTH - trayDepth * 1.6, ROOM_LEFT_X + trayDepth + 0.05, ROOM_CENTER_Z, CEILING_Y + 0.14, 0.14);
  addTrayBand(0.14, ROOM_DEPTH - trayDepth * 1.6, ROOM_RIGHT_X - trayDepth - 0.05, ROOM_CENTER_Z, CEILING_Y + 0.14, 0.14);

  // Hanging brass cord + warm filament bulb
  const bulbX = 0.85;
  const bulbZ = 0.65;
  const cord = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.014, 0.014, 0.92, 8)),
    darkIronMat,
  );
  cord.position.set(bulbX, CEILING_Y - 0.12, bulbZ);
  group.add(cord);

  const canopy = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.12, 0.06, 0.08, 12)),
    brassMat,
  );
  canopy.position.set(bulbX, CEILING_Y + 0.31, bulbZ);
  group.add(canopy);

  const shade = new THREE.Mesh(
    trackGeo(new THREE.ConeGeometry(0.24, 0.16, 16, 1, true)),
    brassMat,
  );
  shade.position.set(bulbX, CEILING_Y - 0.56, bulbZ);
  group.add(shade);

  const bulbMesh = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.085, 14, 14)),
    bulbMat,
  );
  bulbMesh.position.set(bulbX, CEILING_Y - 0.62, bulbZ);
  group.add(bulbMesh);

  // --- 3. Back Wall (Left Terracotta Calm Panel + Right Modern Kitchen Run) ---
  const backWallLeft = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.95, CEILING_Y + 0.4, 0.14)),
    terracottaWallMat,
  );
  backWallLeft.position.set(ROOM_LEFT_X + 0.975, (CEILING_Y + 0.4) / 2, ROOM_BACK_Z - 0.07);
  backWallLeft.receiveShadow = true;
  group.add(backWallLeft);

  const backWallRight = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(3.45, CEILING_Y + 0.4, 0.14)),
    creamWallMat,
  );
  backWallRight.position.set(ROOM_LEFT_X + 1.95 + 1.725, (CEILING_Y + 0.4) / 2, ROOM_BACK_Z - 0.07);
  backWallRight.receiveShadow = true;
  group.add(backWallRight);

  // Subtle decorative Ethiopia-inspired woven wall plate high on back-left terracotta panel
  const wallPlate = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.32, 0.3, 0.04, 20)),
    mesobMat,
  );
  wallPlate.rotation.x = Math.PI / 2;
  wallPlate.position.set(-0.78, 2.25, ROOM_BACK_Z + 0.03);
  group.add(wallPlate);

  // Dark speckled mosaic tile backsplash behind stove & microwave
  const backsplash = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(2.35, 0.92)),
    mosaicMat,
  );
  backsplash.position.set(1.42, FLOOR_Y + 1.38, ROOM_BACK_Z + 0.012);
  group.add(backsplash);

  // Modern Counter Run (lower cabinets + countertop)
  const lowerCab = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.08, 0.88, 0.64)),
    cabinetMat,
  );
  lowerCab.position.set(2.04, FLOOR_Y + 0.44, ROOM_BACK_Z + 0.34);
  group.add(lowerCab);

  const counterTop = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.14, 0.06, 0.7)),
    counterMat,
  );
  counterTop.position.set(2.04, FLOOR_Y + 0.91, ROOM_BACK_Z + 0.36);
  group.add(counterTop);

  // Cabinet door trims & brass knobs
  for (let i = 0; i < 2; i++) {
    const cx = 1.78 + i * 0.52;
    const panel = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.46, 0.68, 0.03)), moldingMat);
    panel.position.set(cx, FLOOR_Y + 0.46, ROOM_BACK_Z + 0.675);
    group.add(panel);
    const knob = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.02, 8, 8)), brassMat);
    knob.position.set(cx + (i === 0 ? 0.16 : -0.16), FLOOR_Y + 0.66, ROOM_BACK_Z + 0.705);
    group.add(knob);
  }

  // Freestanding Gas Stove / Oven (x = 0.98)
  const stoveBody = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.84, 0.89, 0.68)),
    steelMat,
  );
  stoveBody.position.set(0.98, FLOOR_Y + 0.445, ROOM_BACK_Z + 0.36);
  group.add(stoveBody);

  const stoveTop = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.86, 0.05, 0.7)),
    darkIronMat,
  );
  stoveTop.position.set(0.98, FLOOR_Y + 0.91, ROOM_BACK_Z + 0.36);
  group.add(stoveTop);

  // 4 Gas burners
  const burnerOffsets: [number, number][] = [
    [-0.22, -0.14],
    [0.22, -0.14],
    [-0.22, 0.14],
    [0.22, 0.14],
  ];
  for (const [bx, bz] of burnerOffsets) {
    const grate = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.095, 0.014, 6, 12)),
      darkIronMat,
    );
    grate.rotation.x = Math.PI / 2;
    grate.position.set(0.98 + bx, FLOOR_Y + 0.945, ROOM_BACK_Z + 0.36 + bz);
    group.add(grate);
  }
  // Oven glass window + bar handle + knobs
  const ovenGlass = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.62, 0.42, 0.03)),
    darkIronMat,
  );
  ovenGlass.position.set(0.98, FLOOR_Y + 0.4, ROOM_BACK_Z + 0.705);
  group.add(ovenGlass);
  const ovenHandle = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.58, 0.03, 0.05)),
    steelMat,
  );
  ovenHandle.position.set(0.98, FLOOR_Y + 0.65, ROOM_BACK_Z + 0.735);
  group.add(ovenHandle);
  for (let k = 0; k < 5; k++) {
    const knob = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.02, 0.02, 0.03, 8)), darkIronMat);
    knob.rotation.x = Math.PI / 2;
    knob.position.set(0.74 + k * 0.12, FLOOR_Y + 0.81, ROOM_BACK_Z + 0.715);
    group.add(knob);
  }

  // Range hood above stove
  const hoodBase = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.86, 0.16, 0.5)), steelMat);
  hoodBase.position.set(0.98, FLOOR_Y + 1.88, ROOM_BACK_Z + 0.27);
  group.add(hoodBase);
  const hoodFlue = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.32, 1.32, 0.26)), steelMat);
  hoodFlue.position.set(0.98, FLOOR_Y + 2.6, ROOM_BACK_Z + 0.15);
  group.add(hoodFlue);

  // Countertop Microwave (on countertop next to stove, x = 2.02)
  const mwBody = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.56, 0.34, 0.38)),
    steelMat,
  );
  mwBody.position.set(2.02, FLOOR_Y + 1.11, ROOM_BACK_Z + 0.32);
  group.add(mwBody);
  const mwDoor = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.38, 0.24, 0.02)),
    darkIronMat,
  );
  mwDoor.position.set(1.94, FLOOR_Y + 1.11, ROOM_BACK_Z + 0.515);
  group.add(mwDoor);
  const mwHandle = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.024, 0.18, 0.03)),
    brassMat,
  );
  mwHandle.position.set(2.11, FLOOR_Y + 1.11, ROOM_BACK_Z + 0.53);
  group.add(mwHandle);

  // Cream Shaker Upper Cabinets with Glass-Front Mullions
  const addUpperGlassCabinet = (cx: number, width: number) => {
    const cabDepth = 0.38;
    const cabHeight = 0.92;
    const cabY = FLOOR_Y + 2.38;
    const backing = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(width - 0.06, cabHeight - 0.06, cabDepth - 0.04)),
      cabinetInteriorMat,
    );
    backing.position.set(cx, cabY, ROOM_BACK_Z + cabDepth / 2);
    group.add(backing);

    // Top/bottom/side frame rails
    const tRail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(width, 0.09, cabDepth)), cabinetMat);
    tRail.position.set(cx, cabY + cabHeight / 2 - 0.045, ROOM_BACK_Z + cabDepth / 2);
    group.add(tRail);
    const bRail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(width, 0.09, cabDepth)), cabinetMat);
    bRail.position.set(cx, cabY - cabHeight / 2 + 0.045, ROOM_BACK_Z + cabDepth / 2);
    group.add(bRail);
    const lRail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.08, cabHeight, cabDepth)), cabinetMat);
    lRail.position.set(cx - width / 2 + 0.04, cabY, ROOM_BACK_Z + cabDepth / 2);
    group.add(lRail);
    const rRail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.08, cabHeight, cabDepth)), cabinetMat);
    rRail.position.set(cx + width / 2 - 0.04, cabY, ROOM_BACK_Z + cabDepth / 2);
    group.add(rRail);

    // Glass pane + delicate wooden mullions
    const glass = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(width - 0.14, cabHeight - 0.16)),
      glassMullionMat,
    );
    glass.position.set(cx, cabY, ROOM_BACK_Z + cabDepth + 0.005);
    group.add(glass);

    const vMullion = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.025, cabHeight - 0.16, 0.025)), cabinetMat);
    vMullion.position.set(cx, cabY, ROOM_BACK_Z + cabDepth + 0.01);
    group.add(vMullion);
    const hMullion = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(width - 0.14, 0.025, 0.025)), cabinetMat);
    hMullion.position.set(cx, cabY + 0.04, ROOM_BACK_Z + cabDepth + 0.01);
    group.add(hMullion);

    // Stacked white sini cups visible warmly inside the glass cabinet
    for (let s = -1; s <= 1; s++) {
      const cup = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.06, 0.045, 0.08, 10)), siniMat);
      cup.position.set(cx + s * 0.2, cabY - 0.25, ROOM_BACK_Z + 0.2);
      group.add(cup);
    }
  };
  addUpperGlassCabinet(2.04, 1.06);
  addUpperGlassCabinet(3.04, 0.92);

  // Brushed Stainless-Steel Refrigerator (far back-right, x = 3.08)
  const fridgeBody = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.92, 2.02, 0.8)),
    steelMat,
  );
  fridgeBody.position.set(3.08, FLOOR_Y + 1.01, ROOM_BACK_Z + 0.42);
  fridgeBody.castShadow = true;
  group.add(fridgeBody);

  const fridgeSplit = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.93, 0.025, 0.03)),
    darkIronMat,
  );
  fridgeSplit.position.set(3.08, FLOOR_Y + 1.36, ROOM_BACK_Z + 0.825);
  group.add(fridgeSplit);

  const topHandle = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.035, 0.34, 0.055)), brassMat);
  topHandle.position.set(2.74, FLOOR_Y + 1.56, ROOM_BACK_Z + 0.855);
  group.add(topHandle);
  const botHandle = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.035, 0.42, 0.055)), brassMat);
  botHandle.position.set(2.74, FLOOR_Y + 1.04, ROOM_BACK_Z + 0.855);
  group.add(botHandle);

  // --- 4. Right Traditional Terracotta Accent Wall + Skillet Rail + Coffee-Ceremony Corner ---
  const rightWall = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.14, CEILING_Y + 0.4, ROOM_DEPTH)),
    terracottaWallMat,
  );
  rightWall.position.set(ROOM_RIGHT_X + 0.07, (CEILING_Y + 0.4) / 2, ROOM_CENTER_Z);
  rightWall.receiveShadow = true;
  group.add(rightWall);

  // Rustic wooden hanging rail + seasoned metal skillets & ladles
  const railZ = 0.25;
  const rail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.08, 0.09, 2.2)), woodMat);
  rail.position.set(ROOM_RIGHT_X - 0.06, 2.02, railZ);
  group.add(rail);

  const skilletOffsets = [-0.72, -0.18, 0.36];
  skilletOffsets.forEach((dz, i) => {
    const skGroup = new THREE.Group();
    skGroup.position.set(ROOM_RIGHT_X - 0.1, 1.98, railZ + dz);
    const radius = i === 1 ? 0.21 : 0.16;
    const pan = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(radius, radius * 0.88, 0.05, 16)), darkIronMat);
    pan.rotation.z = Math.PI / 2;
    pan.position.y = -0.34 - i * 0.03;
    skGroup.add(pan);
    const handle = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.03, 0.28, 0.04)), darkIronMat);
    handle.position.y = -0.13;
    skGroup.add(handle);
    group.add(skGroup);
  });
  // Ladle
  const ladleHandle = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.012, 0.012, 0.42, 6)), steelMat);
  ladleHandle.position.set(ROOM_RIGHT_X - 0.1, 1.77, railZ + 0.82);
  group.add(ladleHandle);
  const ladleBowl = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.065, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55)), steelMat);
  ladleBowl.rotation.x = Math.PI;
  ladleBowl.position.set(ROOM_RIGHT_X - 0.1, 1.56, railZ + 0.82);
  group.add(ladleBowl);

  // Coffee-Ceremony Corner (tucked against right terracotta wall, completely clear of door lane!)
  const coffeeX = ROOM_RIGHT_X - 0.62;
  const coffeeZ = 0.92;
  const lowTable = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.84, 0.44, 1.45)), woodMat);
  lowTable.position.set(coffeeX, FLOOR_Y + 0.22, coffeeZ);
  group.add(lowTable);

  // Glowing charcoal brazier (midija) + clay jebena
  const addBrazierJebena = (bx: number, bz: number, scale: number) => {
    const brazier = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.16 * scale, 0.13 * scale, 0.18 * scale, 10)),
      clayMat,
    );
    brazier.position.set(bx, FLOOR_Y + 0.44 + 0.09 * scale, bz);
    group.add(brazier);

    const embers = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.12 * scale, 0.12 * scale, 0.04 * scale, 10)),
      emberMat,
    );
    embers.position.set(bx, FLOOR_Y + 0.44 + 0.18 * scale, bz);
    group.add(embers);

    // Classic Ethiopian clay Jebena (round belly + tall neck + flared lip + spout)
    const belly = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.13 * scale, 14, 12)), clayMat);
    belly.position.set(bx, FLOOR_Y + 0.44 + 0.3 * scale, bz);
    group.add(belly);

    const neck = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.032 * scale, 0.055 * scale, 0.22 * scale, 10)),
      clayMat,
    );
    neck.position.set(bx, FLOOR_Y + 0.44 + 0.46 * scale, bz);
    group.add(neck);

    const lip = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.052 * scale, 0.034 * scale, 0.05 * scale, 10)),
      clayMat,
    );
    lip.position.set(bx, FLOOR_Y + 0.44 + 0.57 * scale, bz);
    group.add(lip);

    const spout = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.015 * scale, 0.024 * scale, 0.16 * scale, 8)),
      clayMat,
    );
    spout.rotation.z = 0.65;
    spout.position.set(bx - 0.1 * scale, FLOOR_Y + 0.44 + 0.39 * scale, bz);
    group.add(spout);
  };
  addBrazierJebena(coffeeX - 0.04, coffeeZ - 0.32, 1.0);
  addBrazierJebena(coffeeX + 0.14, coffeeZ + 0.44, 0.72);

  // Stacked white sini cups on wooden rekebot tray
  const rekebot = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.38, 0.05, 0.48)), woodMat);
  rekebot.position.set(coffeeX - 0.08, FLOOR_Y + 0.465, coffeeZ + 0.08);
  group.add(rekebot);
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 3; c++) {
      const cup = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.045, 0.034, 0.065, 10)), siniMat);
      cup.position.set(
        coffeeX - 0.16 + r * 0.13,
        FLOOR_Y + 0.525,
        coffeeZ - 0.06 + c * 0.12,
      );
      group.add(cup);
    }
  }

  // Woven Mesob baskets beside the coffee corner
  const mesob1 = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.34, 0.24, 0.46, 16)),
    mesobMat,
  );
  mesob1.position.set(ROOM_RIGHT_X - 0.52, FLOOR_Y + 0.23, 2.08);
  group.add(mesob1);
  const mesob1Lid = new THREE.Mesh(
    trackGeo(new THREE.ConeGeometry(0.35, 0.28, 16)),
    mesobMat,
  );
  mesob1Lid.position.set(ROOM_RIGHT_X - 0.52, FLOOR_Y + 0.6, 2.08);
  group.add(mesob1Lid);

  const mesob2 = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.24, 0.18, 0.34, 14)),
    mesobMat,
  );
  mesob2.position.set(ROOM_RIGHT_X - 0.98, FLOOR_Y + 0.17, 2.38);
  group.add(mesob2);
  const mesob2Lid = new THREE.Mesh(
    trackGeo(new THREE.ConeGeometry(0.25, 0.2, 14)),
    mesobMat,
  );
  mesob2Lid.position.set(ROOM_RIGHT_X - 0.98, FLOOR_Y + 0.44, 2.38);
  group.add(mesob2Lid);

  // --- 5. Left Wall With Prominent Hinged Exterior Door + Warm Street Light Leaks ---
  const doorFarEdge = KITCHEN_DOOR_HINGE_Z; // -1.26
  const doorNearEdge = KITCHEN_DOOR_CENTER_Z + KITCHEN_DOOR_WIDTH / 2; // +0.46
  const leftBackLen = doorFarEdge - ROOM_BACK_Z; // 0.94
  const leftFrontLen = ROOM_FRONT_Z - doorNearEdge; // 5.14
  const wallThick = 0.18;

  // Section behind door (closer to back wall)
  const leftWallBack = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(wallThick, CEILING_Y + 0.4, leftBackLen)),
    creamWallMat,
  );
  leftWallBack.position.set(ROOM_LEFT_X - wallThick / 2, (CEILING_Y + 0.4) / 2, ROOM_BACK_Z + leftBackLen / 2);
  leftWallBack.receiveShadow = true;
  group.add(leftWallBack);

  // Section in front of door (closer to camera)
  const leftWallFront = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(wallThick, CEILING_Y + 0.4, leftFrontLen)),
    creamWallMat,
  );
  leftWallFront.position.set(ROOM_LEFT_X - wallThick / 2, (CEILING_Y + 0.4) / 2, doorNearEdge + leftFrontLen / 2);
  leftWallFront.receiveShadow = true;
  group.add(leftWallFront);

  // Header lintel above doorway
  const headerH = CEILING_Y + 0.4 - KITCHEN_DOOR_HEIGHT;
  const leftWallHeader = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(wallThick, headerH, KITCHEN_DOOR_WIDTH)),
    creamWallMat,
  );
  leftWallHeader.position.set(
    ROOM_LEFT_X - wallThick / 2,
    KITCHEN_DOOR_HEIGHT + headerH / 2,
    KITCHEN_DOOR_CENTER_Z,
  );
  group.add(leftWallHeader);

  // Thick wooden doorway casing & threshold plate
  const frameFar = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(wallThick + 0.08, KITCHEN_DOOR_HEIGHT + 0.1, 0.11)),
    woodMat,
  );
  frameFar.position.set(ROOM_LEFT_X - wallThick / 2, KITCHEN_DOOR_HEIGHT / 2 + 0.05, doorFarEdge - 0.04);
  group.add(frameFar);
  const frameNear = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(wallThick + 0.08, KITCHEN_DOOR_HEIGHT + 0.1, 0.11)),
    woodMat,
  );
  frameNear.position.set(ROOM_LEFT_X - wallThick / 2, KITCHEN_DOOR_HEIGHT / 2 + 0.05, doorNearEdge + 0.04);
  group.add(frameNear);
  const frameTop = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(wallThick + 0.08, 0.11, KITCHEN_DOOR_WIDTH + 0.18)),
    woodMat,
  );
  frameTop.position.set(ROOM_LEFT_X - wallThick / 2, KITCHEN_DOOR_HEIGHT + 0.05, KITCHEN_DOOR_CENTER_Z);
  group.add(frameTop);

  const threshold = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(wallThick + 0.16, 0.04, KITCHEN_DOOR_WIDTH + 0.06)),
    darkIronMat,
  );
  threshold.position.set(ROOM_LEFT_X - wallThick / 2, FLOOR_Y, KITCHEN_DOOR_CENTER_Z);
  group.add(threshold);

  // Hinged exterior door pivot at far-left doorway edge (swings swiftly outward to -X)
  const doorPivot = new THREE.Group();
  doorPivot.name = 'kitchen_door_pivot';
  doorPivot.position.set(ROOM_LEFT_X - wallThick * 0.45, FLOOR_Y + 0.02, doorFarEdge);
  group.add(doorPivot);

  const leafMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: kTex.woodMap,
      roughness: 0.44,
    }),
  );
  const doorLeaf = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.085, KITCHEN_DOOR_HEIGHT - 0.07, KITCHEN_DOOR_WIDTH - 0.04)),
    leafMat,
  );
  doorLeaf.position.set(0, (KITCHEN_DOOR_HEIGHT - 0.07) / 2, KITCHEN_DOOR_WIDTH / 2 - 0.01);
  doorPivot.add(doorLeaf);

  // Recessed raised molding panels on interior face of the door
  const panelHeights: [number, number][] = [
    [0.62, 0.88],
    [1.76, 1.04],
  ];
  for (const [py, ph] of panelHeights) {
    const pMesh = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.02, ph, KITCHEN_DOOR_WIDTH - 0.42)),
      trackMat(new THREE.MeshStandardMaterial({ color: 0x452614, roughness: 0.56 })),
    );
    pMesh.position.set(0.048, py, KITCHEN_DOOR_WIDTH / 2 - 0.01);
    doorPivot.add(pMesh);
  }

  // Brass lever handle & deadbolt on the near (latch) side
  const handlePlate = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.03, 0.24, 0.07)), brassMat);
  handlePlate.position.set(0.055, 1.06, KITCHEN_DOOR_WIDTH - 0.2);
  doorPivot.add(handlePlate);
  const lever = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.07, 0.032, 0.14)), brassMat);
  lever.position.set(0.09, 1.04, KITCHEN_DOOR_WIDTH - 0.24);
  doorPivot.add(lever);

  // Warm exterior street light leak seams (visible while closed, fade gracefully as door swings open)
  const leakMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffd08a,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const vertLeak = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.055, KITCHEN_DOOR_HEIGHT - 0.04)),
    leakMat,
  );
  vertLeak.rotation.y = Math.PI / 2;
  vertLeak.position.set(ROOM_LEFT_X + 0.008, FLOOR_Y + KITCHEN_DOOR_HEIGHT / 2, doorNearEdge - 0.02);
  group.add(vertLeak);

  const bottomLeak = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(KITCHEN_DOOR_WIDTH - 0.02, 0.065)),
    leakMat,
  );
  bottomLeak.rotation.y = Math.PI / 2;
  bottomLeak.position.set(ROOM_LEFT_X + 0.008, FLOOR_Y + 0.034, KITCHEN_DOOR_CENTER_Z);
  group.add(bottomLeak);

  // Warm light spill cast softly onto the glossy tile right inside the door seam
  const spillCanvas = document.createElement('canvas');
  spillCanvas.width = 128;
  spillCanvas.height = 128;
  const spCtx = spillCanvas.getContext('2d')!;
  const spGrad = spCtx.createLinearGradient(0, 64, 128, 64);
  spGrad.addColorStop(0, 'rgba(255, 206, 125, 0.65)');
  spGrad.addColorStop(0.45, 'rgba(255, 190, 100, 0.22)');
  spGrad.addColorStop(1, 'rgba(255, 180, 90, 0.0)');
  spCtx.fillStyle = spGrad;
  spCtx.fillRect(0, 0, 128, 128);
  const spillTex = new THREE.CanvasTexture(spillCanvas);
  spillTex.colorSpace = THREE.SRGBColorSpace;
  kTex.all.push(spillTex);

  const floorSpillMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: spillTex,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const floorSpill = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(1.45, KITCHEN_DOOR_WIDTH + 0.25)),
    floorSpillMat,
  );
  floorSpill.rotation.x = -Math.PI / 2;
  floorSpill.position.set(ROOM_LEFT_X + 0.72, FLOOR_Y + 0.006, KITCHEN_DOOR_CENTER_Z);
  group.add(floorSpill);

  // --- 6. Warm Interior Tungsten Lights (dim, cozy lobby mood; zero shadows for rock-solid FPS) ---
  const bulbLight = new THREE.PointLight(0xffbe6b, 5.2, 13, 1.55);
  bulbLight.position.set(bulbX, CEILING_Y - 0.75, bulbZ);
  group.add(bulbLight);

  const bounceLight = new THREE.PointLight(0xffa755, 2.4, 12, 1.6);
  bounceLight.position.set(1.4, 1.85, 2.55);
  group.add(bounceLight);

  const brazierGlow = new THREE.PointLight(0xff7728, 1.1, 4.5, 1.8);
  brazierGlow.position.set(coffeeX - 0.1, FLOOR_Y + 0.85, coffeeZ - 0.1);
  group.add(brazierGlow);

  // Soft warm dust/steam puff pool around doorway threshold
  const puffGeo = trackGeo(new THREE.SphereGeometry(0.18, 7, 6));
  const dustPuffs: DustPuff[] = [];
  for (let i = 0; i < 20; i++) {
    const mat = trackMat(
      new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0xf7e1bc : 0xe4c79c,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      }),
    );
    const mesh = new THREE.Mesh(puffGeo, mat);
    mesh.visible = false;
    group.add(mesh);
    dustPuffs.push({ mesh, mat, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 0.55, baseScale: 1 });
  }

  let currentOpenFactor = 0;

  function setDoorAngle(angleRad: number, openFactor: number) {
    doorPivot.rotation.y = angleRad;
    currentOpenFactor = Math.max(0, Math.min(1, openFactor));
    const leakFade = Math.max(0, 1 - currentOpenFactor * 2.4);
    leakMat.opacity = 0.92 * leakFade;
    vertLeak.visible = leakFade > 0.01;
    bottomLeak.visible = leakFade > 0.01;
    floorSpillMat.opacity = 0.72 * Math.max(0, 1 - currentOpenFactor * 1.4);
  }

  function setLightingFactor(interiorWeight: number) {
    const w = Math.max(0, Math.min(1, interiorWeight));
    bulbLight.intensity = 5.2 * w;
    bounceLight.intensity = 2.4 * w;
    brazierGlow.intensity = 1.1 * w;
  }

  function emitDoorBurst() {
    for (let i = 0; i < dustPuffs.length; i++) {
      const p = dustPuffs[i];
      const alongZ = KITCHEN_DOOR_CENTER_Z + (Math.random() - 0.5) * (KITCHEN_DOOR_WIDTH * 0.92);
      const height = i < 12 ? FLOOR_Y + 0.08 + Math.random() * 0.35 : FLOOR_Y + 0.35 + Math.random() * 1.9;
      p.mesh.position.set(ROOM_LEFT_X - 0.1 + (Math.random() - 0.5) * 0.25, height, alongZ);
      p.vx = -0.8 - Math.random() * 2.4;
      p.vy = 0.25 + Math.random() * 0.9;
      p.vz = (Math.random() - 0.5) * 1.4;
      p.maxLife = 0.42 + Math.random() * 0.36;
      p.life = p.maxLife;
      p.baseScale = 0.65 + Math.random() * 1.05;
      p.mesh.scale.setScalar(p.baseScale * 0.45);
      p.mat.opacity = 0.48;
      p.mesh.visible = true;
    }
  }

  function update(dt: number, time: number) {
    // Subtle alive warm flicker on the hanging bulb & charcoal brazier embers
    const emberFlicker = 0.88 + Math.sin(time * 9.5) * 0.08 + Math.sin(time * 16.3) * 0.04;
    emberMat.emissiveIntensity = 1.2 * emberFlicker;

    for (const p of dustPuffs) {
      if (!p.mesh.visible) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.mesh.visible = false;
        continue;
      }
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.vx *= Math.exp(-2.8 * dt);
      p.vz *= Math.exp(-2.8 * dt);
      const t = 1 - p.life / p.maxLife;
      const scale = p.baseScale * (0.45 + t * 1.45);
      p.mesh.scale.set(scale, scale * 0.72, scale);
      p.mat.opacity = 0.44 * (1 - t) * (1 - t);
    }
  }

  function reset() {
    group.position.set(0, 0, 0);
    group.visible = true;
    setDoorAngle(0, 0);
    setLightingFactor(1);
    for (const p of dustPuffs) {
      p.life = 0;
      p.mesh.visible = false;
      p.mat.opacity = 0;
    }
  }

  function dispose() {
    for (const g of ownedGeos) g.dispose();
    for (const m of ownedMats) m.dispose();
    for (const t of kTex.all) t.dispose();
  }

  reset();

  return {
    group,
    setDoorAngle,
    setLightingFactor,
    emitDoorBurst,
    update,
    reset,
    dispose,
  };
}

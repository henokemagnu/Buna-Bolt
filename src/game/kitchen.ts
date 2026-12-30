import * as THREE from 'three';
import {
  createDoorPhysicsState,
  createScalarSpring,
  impulseDoorPhysics,
  KITCHEN_ARCHWAY_CENTER_Z,
  KITCHEN_ARCHWAY_HEIGHT,
  KITCHEN_ARCHWAY_WIDTH,
  KITCHEN_DOOR_CENTER_Z,
  KITCHEN_DOOR_HEIGHT,
  KITCHEN_DOOR_HINGE_Z,
  KITCHEN_DOOR_OPEN_ANGLE_RAD,
  KITCHEN_DOOR_WALL_X,
  KITCHEN_DOOR_WIDTH,
  KITCHEN_HERO_JONYA_POS,
  KITCHEN_RUNNER_START_X,
  KITCHEN_RUNNER_START_Z,
  resetDoorPhysicsState,
  resetScalarSpring,
  setDoorCloseTarget,
  stepDoorPhysics,
  stepScalarSpring,
  type DoorPhysicsState,
} from './cutscene';
import type { WorldTextures } from './textures';

export interface KitchenStage {
  group: THREE.Group;
  doorPhysics: DoorPhysicsState;
  setDoorAngle: (angleRad: number, openFactor: number) => void;
  impulseDoorOpen: (angularImpulse?: number) => void;
  startDoorClose: (initialPush?: number) => void;
  setLightingFactor: (interiorWeight: number) => void;
  setGardenLightFactor: (gardenWeight: number) => void;
  setJonyaTearProgress: (progress: number) => void;
  setTearFlapOpen: (open: number) => void;
  getTearAnchorWorldPos: (out: THREE.Vector3) => THREE.Vector3;
  tugHeroJonya: (impulse?: number) => void;
  setMotionSheen: (x: number, z: number, speed: number) => void;
  emitDoorBurst: () => void;
  emitGardenFootDust: (x: number, z: number) => void;
  emitBeanSpill: (originX?: number, originY?: number, originZ?: number) => void;
  emitHeistScoopBean: (destX: number, destY: number, destZ: number) => void;
  clearLobbyBeans: () => void;
  resetHeistProps: () => void;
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

interface BeanParticle {
  mesh: THREE.Mesh;
  mode: 'none' | 'pour' | 'spill';
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  life: number;
  maxLife: number;
  startX: number;
  startY: number;
  startZ: number;
  destX: number;
  destY: number;
  destZ: number;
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

  // 4. Warm cream plaster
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

  // 6. Warm dark wood grain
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

  // 8. Moonlit garden moss/grass ground texture
  const grassMap = register(
    makeCanvasTexture(
      256,
      256,
      (ctx, w, h) => {
        ctx.fillStyle = '#182b1e';
        ctx.fillRect(0, 0, w, h);
        let seed = 521;
        const rand = () => {
          seed = (seed * 16807) % 2147483647;
          return (seed - 1) / 2147483646;
        };
        for (let i = 0; i < 650; i++) {
          const x = rand() * w;
          const y = rand() * h;
          const r = 4 + rand() * 14;
          ctx.fillStyle =
            i % 3 === 0
              ? 'rgba(38, 72, 46, 0.34)'
              : i % 3 === 1
                ? 'rgba(18, 34, 24, 0.38)'
                : 'rgba(56, 94, 58, 0.2)';
          ctx.beginPath();
          ctx.ellipse(x, y, r, r * 0.65, rand() * Math.PI, 0, Math.PI * 2);
          ctx.fill();
        }
      },
      anisotropy,
      true,
      4.0,
      4.0,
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
    grassMap,
    all: textures,
  };
}

/**
 * Generates an organic bulging burlap jonya sack geometry (bottom-center pivot for grounded placement).
 */
function buildJonyaGeometry(
  length: number,
  height: number,
  width: number,
  seed: number,
  cinchU: number | null,
  upright = false,
): THREE.BufferGeometry {
  const uSteps = 22;
  const vSteps = 18;
  const cols = uSteps + 1;
  const rows = vSteps + 1;
  const positions = new Float32Array(cols * rows * 3);
  const uvs = new Float32Array(cols * rows * 2);

  for (let i = 0; i <= uSteps; i++) {
    const u = i / uSteps;
    const s = Math.sin(Math.PI * u);
    const endDist = Math.abs(2 * u - 1);
    const earMask = Math.pow(Math.max(0, (endDist - 0.52) / 0.48), 1.5);
    const cinchScale =
      cinchU !== null ? 1 - 0.16 * Math.exp(-Math.pow((u - cinchU) / 0.055, 2)) : 1.0;

    for (let j = 0; j <= vSteps; j++) {
      const v = j / vSteps;
      const theta = v * Math.PI * 2;
      const rawY = -Math.cos(theta);
      const rawZ = Math.sin(theta);

      const bulge = Math.pow(Math.max(0, s), 0.52);
      const wrinkle =
        (Math.sin(u * 13 + seed) * Math.cos(theta * 3 + seed * 0.7) * 0.014 +
          Math.sin(u * 23 - theta * 2 + seed) * 0.008) *
        s;

      const idx = i * rows + j;
      if (upright) {
        // Upright stuffed coffee sack resting heavy on bottom (u=0 flat floor base, u=1 gathered cinched neck)
        const y = u * height;
        const baseSquash = 1 + 0.16 * Math.exp(-Math.pow(u / 0.22, 2));
        const rx = (rawY * length * 0.5 * bulge * baseSquash + wrinkle) * cinchScale;
        const rz = (rawZ * width * 0.5 * bulge * baseSquash + wrinkle) * cinchScale;
        positions[idx * 3] = rx;
        positions[idx * 3 + 1] = y;
        positions[idx * 3 + 2] = rz;
      } else {
        // Horizontal pillow-style resting jonya sack
        const x = (u - 0.5) * length;
        const compY = rawY < 0 ? -Math.pow(Math.abs(rawY), 0.7) * 0.78 : Math.pow(rawY, 0.88) * 1.05;
        const y = (compY * height * 0.5 * bulge + height * 0.36 + wrinkle) * cinchScale;
        const z = (rawZ * width * 0.5 * (0.82 + 0.18 * bulge) * (1 + 0.12 * earMask) + wrinkle) * cinchScale;
        positions[idx * 3] = x;
        positions[idx * 3 + 1] = Math.max(0, y);
        positions[idx * 3 + 2] = z;
      }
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
      if (upright) {
        indices.push(a, d, b);
        indices.push(a, c, d);
      } else {
        indices.push(a, b, d);
        indices.push(a, d, c);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute('uv2', new THREE.BufferAttribute(new Float32Array(uvs), 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function createAddisKitchenStage(
  anisotropy: number,
  worldTextures: WorldTextures,
): KitchenStage {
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
      roughness: 0.18,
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
      metalness: 0.14,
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
      emissiveIntensity: 1.2,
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
  const contactShadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: worldTextures.contactShadowMap,
      transparent: true,
      depthWrite: false,
      opacity: 0.52,
    }),
  );

  // Reuse organic woven burlap PBR textures from street obstacle library
  const bpbr = worldTextures.burlap;
  const jonyaMats = [0, 1, 2].map((i) =>
    trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        map: bpbr.albedoVariants[i],
        normalMap: bpbr.normalMap,
        normalScale: new THREE.Vector2(1.15, 1.15),
        roughnessMap: bpbr.roughnessMap,
        roughness: 1.0,
        metalness: 0.0,
        aoMap: bpbr.aoMap,
        aoMapIntensity: 0.85,
        sheen: 0.4,
        sheenRoughness: 0.86,
        sheenColor: new THREE.Color(0xf6e2b8),
      }),
    ),
  );
  const twineMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: bpbr.twineMap,
      normalMap: bpbr.twineNormalMap,
      roughnessMap: bpbr.twineRoughnessMap,
      roughness: 1.0,
      metalness: 0.0,
    }),
  );
  const beanMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b2214,
      roughness: 0.36,
      metalness: 0.08,
    }),
  );
  const tearCavityMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1b0f08,
      roughness: 0.96,
    }),
  );

  // --- 1. Glossy Warm-Beige Tiled Floor + Rapid-Motion Specular Sheen ---
  const floor = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(ROOM_WIDTH, ROOM_DEPTH)), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(ROOM_CENTER_X, FLOOR_Y, ROOM_CENTER_Z);
  floor.receiveShadow = true;
  group.add(floor);

  const sheenCanvas = document.createElement('canvas');
  sheenCanvas.width = 128;
  sheenCanvas.height = 128;
  const shCtx = sheenCanvas.getContext('2d')!;
  const shGrad = shCtx.createRadialGradient(64, 64, 4, 64, 64, 64);
  shGrad.addColorStop(0.0, 'rgba(255, 232, 185, 0.55)');
  shGrad.addColorStop(0.45, 'rgba(255, 214, 152, 0.22)');
  shGrad.addColorStop(1.0, 'rgba(255, 200, 130, 0.0)');
  shCtx.fillStyle = shGrad;
  shCtx.fillRect(0, 0, 128, 128);
  const sheenTex = new THREE.CanvasTexture(sheenCanvas);
  sheenTex.colorSpace = THREE.SRGBColorSpace;
  kTex.all.push(sheenTex);

  const tileSheenMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: sheenTex,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const tileSheenMesh = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.75, 1.35)), tileSheenMat);
  tileSheenMesh.rotation.x = -Math.PI / 2;
  tileSheenMesh.position.set(KITCHEN_RUNNER_START_X, FLOOR_Y + 0.002, KITCHEN_RUNNER_START_Z);
  tileSheenMesh.visible = false;
  group.add(tileSheenMesh);

  const backBaseboard = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(ROOM_WIDTH, 0.12, 0.06)),
    woodMat,
  );
  backBaseboard.position.set(ROOM_CENTER_X, FLOOR_Y + 0.06, ROOM_BACK_Z + 0.03);
  group.add(backBaseboard);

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
  addTrayBand(ROOM_WIDTH + 0.2, trayDepth, ROOM_CENTER_X, ROOM_BACK_Z + trayDepth / 2, CEILING_Y, 0.34);
  addTrayBand(ROOM_WIDTH + 0.2, trayDepth, ROOM_CENTER_X, ROOM_FRONT_Z - trayDepth / 2, CEILING_Y, 0.34);
  addTrayBand(trayDepth, ROOM_DEPTH, ROOM_LEFT_X + trayDepth / 2, ROOM_CENTER_Z, CEILING_Y, 0.34);
  addTrayBand(trayDepth, ROOM_DEPTH, ROOM_RIGHT_X - trayDepth / 2, ROOM_CENTER_Z, CEILING_Y, 0.34);
  addTrayBand(ROOM_WIDTH - trayDepth * 1.6, 0.14, ROOM_CENTER_X, ROOM_BACK_Z + trayDepth + 0.05, CEILING_Y + 0.14, 0.14);
  addTrayBand(ROOM_WIDTH - trayDepth * 1.6, 0.14, ROOM_CENTER_X, ROOM_FRONT_Z - trayDepth - 0.05, CEILING_Y + 0.14, 0.14);
  addTrayBand(0.14, ROOM_DEPTH - trayDepth * 1.6, ROOM_LEFT_X + trayDepth + 0.05, ROOM_CENTER_Z, CEILING_Y + 0.14, 0.14);
  addTrayBand(0.14, ROOM_DEPTH - trayDepth * 1.6, ROOM_RIGHT_X - trayDepth - 0.05, ROOM_CENTER_Z, CEILING_Y + 0.14, 0.14);

  const bulbX = 0.85;
  const bulbZ = 0.65;
  const cord = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.014, 0.014, 0.92, 8)), darkIronMat);
  cord.position.set(bulbX, CEILING_Y - 0.12, bulbZ);
  group.add(cord);

  const canopy = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.12, 0.06, 0.08, 12)), brassMat);
  canopy.position.set(bulbX, CEILING_Y + 0.31, bulbZ);
  group.add(canopy);

  const shade = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.24, 0.16, 16, 1, true)), brassMat);
  shade.position.set(bulbX, CEILING_Y - 0.56, bulbZ);
  group.add(shade);

  const bulbMesh = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.085, 14, 14)), bulbMat);
  bulbMesh.position.set(bulbX, CEILING_Y - 0.62, bulbZ);
  group.add(bulbMesh);

  // --- 3. Back Wall (Terracotta Accent Panel + Modern Kitchen Run) ---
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

  // Woven decorative wall plate on back-left terracotta panel
  const wallPlate = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.32, 0.3, 0.04, 20)),
    mesobMat,
  );
  wallPlate.rotation.x = Math.PI / 2;
  wallPlate.position.set(-0.78, 2.25, ROOM_BACK_Z + 0.03);
  group.add(wallPlate);

  // Dark speckled mosaic tile backsplash behind stove & microwave
  const backsplash = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(2.35, 0.92)), mosaicMat);
  backsplash.position.set(1.42, FLOOR_Y + 1.38, ROOM_BACK_Z + 0.015);
  group.add(backsplash);

  // Modern Counter Run (lower cabinets + stone countertop)
  const lowerCab = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.08, 0.88, 0.64)), cabinetMat);
  lowerCab.position.set(2.04, FLOOR_Y + 0.44, ROOM_BACK_Z + 0.34);
  group.add(lowerCab);

  const counterTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.14, 0.06, 0.68)), counterMat);
  counterTop.position.set(2.04, FLOOR_Y + 0.91, ROOM_BACK_Z + 0.36);
  group.add(counterTop);

  for (let i = 0; i < 2; i++) {
    const cx = 1.78 + i * 0.52;
    const panel = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.46, 0.68, 0.03)), moldingMat);
    panel.position.set(cx, FLOOR_Y + 0.46, ROOM_BACK_Z + 0.675);
    group.add(panel);
    const knob = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.02, 8, 8)), brassMat);
    knob.position.set(cx + (i === 0 ? 0.16 : -0.16), FLOOR_Y + 0.66, ROOM_BACK_Z + 0.705);
    group.add(knob);
  }

  // Freestanding Gas Stove / Oven WITH open glass lid
  const stoveBody = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.84, 0.89, 0.68)), steelMat);
  stoveBody.position.set(0.98, FLOOR_Y + 0.445, ROOM_BACK_Z + 0.36);
  group.add(stoveBody);

  const stoveTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.86, 0.05, 0.68)), darkIronMat);
  stoveTop.position.set(0.98, FLOOR_Y + 0.91, ROOM_BACK_Z + 0.36);
  group.add(stoveTop);

  // Raised tempered-glass stove lid mounted upright at rear edge (clears backsplash cleanly)
  const stoveLid = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.84, 0.58, 0.025)),
    glassMullionMat,
  );
  stoveLid.position.set(0.98, FLOOR_Y + 1.22, ROOM_BACK_Z + 0.06);
  stoveLid.rotation.x = -0.08;
  group.add(stoveLid);
  const stoveLidFrame = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.86, 0.03, 0.035)),
    darkIronMat,
  );
  stoveLidFrame.position.set(0.98, FLOOR_Y + 1.508, ROOM_BACK_Z + 0.037);
  group.add(stoveLidFrame);

  for (const [bx, bz] of [
    [-0.22, -0.14],
    [0.22, -0.14],
    [-0.22, 0.14],
    [0.22, 0.14],
  ] as [number, number][]) {
    const grate = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.095, 0.014, 6, 12)),
      darkIronMat,
    );
    grate.rotation.x = Math.PI / 2;
    grate.position.set(0.98 + bx, FLOOR_Y + 0.945, ROOM_BACK_Z + 0.36 + bz);
    group.add(grate);
  }
  const ovenGlass = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.62, 0.42, 0.03)), darkIronMat);
  ovenGlass.position.set(0.98, FLOOR_Y + 0.4, ROOM_BACK_Z + 0.705);
  group.add(ovenGlass);
  const ovenHandle = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.58, 0.03, 0.05)), steelMat);
  ovenHandle.position.set(0.98, FLOOR_Y + 0.65, ROOM_BACK_Z + 0.735);
  group.add(ovenHandle);
  for (let k = 0; k < 5; k++) {
    const knob = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.02, 0.02, 0.03, 8)), darkIronMat);
    knob.rotation.x = Math.PI / 2;
    knob.position.set(0.74 + k * 0.12, FLOOR_Y + 0.81, ROOM_BACK_Z + 0.715);
    group.add(knob);
  }

  // Range hood
  const hoodBase = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.86, 0.16, 0.5)), steelMat);
  hoodBase.position.set(0.98, FLOOR_Y + 1.88, ROOM_BACK_Z + 0.27);
  group.add(hoodBase);
  const hoodFlue = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.32, 1.32, 0.26)), steelMat);
  hoodFlue.position.set(0.98, FLOOR_Y + 2.6, ROOM_BACK_Z + 0.15);
  group.add(hoodFlue);

  // Countertop Microwave
  const mwBody = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.56, 0.34, 0.38)), steelMat);
  mwBody.position.set(2.02, FLOOR_Y + 1.11, ROOM_BACK_Z + 0.32);
  group.add(mwBody);
  const mwDoor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.38, 0.24, 0.02)), darkIronMat);
  mwDoor.position.set(1.94, FLOOR_Y + 1.11, ROOM_BACK_Z + 0.515);
  group.add(mwDoor);
  const mwHandle = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.024, 0.18, 0.03)), brassMat);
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

    for (let s = -1; s <= 1; s++) {
      const cup = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.06, 0.045, 0.08, 10)), siniMat);
      cup.position.set(cx + s * 0.2, cabY - 0.25, ROOM_BACK_Z + 0.2);
      group.add(cup);
    }
  };
  addUpperGlassCabinet(2.04, 1.06);
  addUpperGlassCabinet(3.04, 0.92);

  // Brushed Stainless-Steel Refrigerator
  const fridgeBody = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.92, 2.02, 0.8)), steelMat);
  fridgeBody.position.set(3.08, FLOOR_Y + 1.01, ROOM_BACK_Z + 0.42);
  fridgeBody.castShadow = true;
  group.add(fridgeBody);
  const fridgeSplit = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.93, 0.025, 0.03)), darkIronMat);
  fridgeSplit.position.set(3.08, FLOOR_Y + 1.36, ROOM_BACK_Z + 0.825);
  group.add(fridgeSplit);
  const topHandle = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.035, 0.34, 0.055)), brassMat);
  topHandle.position.set(2.74, FLOOR_Y + 1.56, ROOM_BACK_Z + 0.855);
  group.add(topHandle);
  const botHandle = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.035, 0.42, 0.055)), brassMat);
  botHandle.position.set(2.74, FLOOR_Y + 1.04, ROOM_BACK_Z + 0.855);
  group.add(botHandle);

  // --- 4. Right Terracotta Wall + NEW BACK-RIGHT ARCHWAY (Auntie's Entrance!) + Coffee Corner ---
  const archBackEdge = KITCHEN_ARCHWAY_CENTER_Z - KITCHEN_ARCHWAY_WIDTH / 2; // -1.26
  const archFrontEdge = KITCHEN_ARCHWAY_CENTER_Z + KITCHEN_ARCHWAY_WIDTH / 2; // +0.06
  const rightWallThick = 0.16;
  const rBackLen = archBackEdge - ROOM_BACK_Z; // 0.94
  const rFrontLen = ROOM_FRONT_Z - archFrontEdge; // 8.94

  const rightWallBack = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(rightWallThick, CEILING_Y + 0.4, rBackLen)),
    terracottaWallMat,
  );
  rightWallBack.position.set(ROOM_RIGHT_X + rightWallThick / 2, (CEILING_Y + 0.4) / 2, ROOM_BACK_Z + rBackLen / 2);
  rightWallBack.receiveShadow = true;
  group.add(rightWallBack);

  const rightWallFront = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(rightWallThick, CEILING_Y + 0.4, rFrontLen)),
    terracottaWallMat,
  );
  rightWallFront.position.set(ROOM_RIGHT_X + rightWallThick / 2, (CEILING_Y + 0.4) / 2, archFrontEdge + rFrontLen / 2);
  rightWallFront.receiveShadow = true;
  group.add(rightWallFront);

  const archHeaderH = CEILING_Y + 0.4 - KITCHEN_ARCHWAY_HEIGHT;
  const rightWallHeader = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(rightWallThick, archHeaderH, KITCHEN_ARCHWAY_WIDTH)),
    terracottaWallMat,
  );
  rightWallHeader.position.set(
    ROOM_RIGHT_X + rightWallThick / 2,
    KITCHEN_ARCHWAY_HEIGHT + archHeaderH / 2,
    KITCHEN_ARCHWAY_CENTER_Z,
  );
  group.add(rightWallHeader);

  // Warm wooden archway jambs & curved header trim (non-coplanar depths eliminate Z-fighting)
  const archJambH = KITCHEN_ARCHWAY_HEIGHT - 0.03 - FLOOR_Y;
  const archJambBack = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(rightWallThick + 0.08, archJambH, 0.09)),
    woodMat,
  );
  archJambBack.name = 'arch_jamb_back';
  archJambBack.position.set(ROOM_RIGHT_X + rightWallThick / 2, FLOOR_Y + archJambH / 2, archBackEdge - 0.035);
  group.add(archJambBack);
  const archJambFront = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(rightWallThick + 0.08, archJambH, 0.09)),
    woodMat,
  );
  archJambFront.name = 'arch_jamb_front';
  archJambFront.position.set(ROOM_RIGHT_X + rightWallThick / 2, FLOOR_Y + archJambH / 2, archFrontEdge + 0.035);
  group.add(archJambFront);
  const archTopTrim = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(rightWallThick + 0.096, 0.1, KITCHEN_ARCHWAY_WIDTH + 0.18)),
    woodMat,
  );
  archTopTrim.name = 'arch_top_trim';
  archTopTrim.position.set(ROOM_RIGHT_X + rightWallThick / 2, KITCHEN_ARCHWAY_HEIGHT + 0.02, KITCHEN_ARCHWAY_CENTER_Z);
  group.add(archTopTrim);

  // Subtle decorative curved inner arch spandrel
  const archCurve = new THREE.Mesh(
    trackGeo(
      new THREE.TorusGeometry(
        KITCHEN_ARCHWAY_WIDTH * 0.5 - 0.02,
        0.045,
        8,
        20,
        Math.PI,
      ),
    ),
    woodMat,
  );
  archCurve.rotation.y = Math.PI / 2;
  archCurve.position.set(ROOM_RIGHT_X + 0.02, KITCHEN_ARCHWAY_HEIGHT - KITCHEN_ARCHWAY_WIDTH * 0.45, KITCHEN_ARCHWAY_CENTER_Z);
  group.add(archCurve);

  // Warm adjacent dining/roasting alcove room behind the back-right archway (never a black void!)
  const alcoveDepth = 1.9;
  const alcoveFloor = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(alcoveDepth, KITCHEN_ARCHWAY_WIDTH + 0.8)),
    floorMat,
  );
  alcoveFloor.rotation.x = -Math.PI / 2;
  alcoveFloor.position.set(ROOM_RIGHT_X + alcoveDepth / 2, FLOOR_Y, KITCHEN_ARCHWAY_CENTER_Z);
  group.add(alcoveFloor);
  const alcoveBackWall = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.12, CEILING_Y, KITCHEN_ARCHWAY_WIDTH + 1.2)),
    creamWallMat,
  );
  alcoveBackWall.position.set(ROOM_RIGHT_X + alcoveDepth, CEILING_Y / 2, KITCHEN_ARCHWAY_CENTER_Z);
  group.add(alcoveBackWall);
  const alcoveSideBack = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(alcoveDepth, CEILING_Y, 0.12)),
    terracottaWallMat,
  );
  alcoveSideBack.position.set(ROOM_RIGHT_X + alcoveDepth / 2, CEILING_Y / 2, archBackEdge - 0.42);
  group.add(alcoveSideBack);
  const alcoveSideFront = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(alcoveDepth, CEILING_Y, 0.12)),
    terracottaWallMat,
  );
  alcoveSideFront.position.set(ROOM_RIGHT_X + alcoveDepth / 2, CEILING_Y / 2, archFrontEdge + 0.42);
  group.add(alcoveSideFront);
  const alcoveLight = new THREE.PointLight(0xffb562, 3.2, 5.2, 1.6);
  alcoveLight.position.set(ROOM_RIGHT_X + 0.95, 2.05, KITCHEN_ARCHWAY_CENTER_Z);
  group.add(alcoveLight);

  // Wooden baseboard along front segment of right wall
  const rightBaseboard = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.06, 0.12, rFrontLen)),
    woodMat,
  );
  rightBaseboard.position.set(ROOM_RIGHT_X - 0.03, FLOOR_Y + 0.06, archFrontEdge + rFrontLen / 2);
  group.add(rightBaseboard);

  // Rustic wooden hanging rail + skillets, ladle & metal colander (shifted neatly beside archway)
  const railZ = 1.28;
  const rail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.08, 0.09, 2.15)), woodMat);
  rail.position.set(ROOM_RIGHT_X - 0.06, 2.04, railZ);
  group.add(rail);

  [-0.7, -0.18, 0.34].forEach((dz, i) => {
    const skGroup = new THREE.Group();
    skGroup.position.set(ROOM_RIGHT_X - 0.1, 2.0, railZ + dz);
    const radius = i === 1 ? 0.2 : 0.15;
    const pan = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(radius, radius * 0.88, 0.05, 16)),
      darkIronMat,
    );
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
  ladleHandle.position.set(ROOM_RIGHT_X - 0.1, 1.79, railZ + 0.68);
  group.add(ladleHandle);
  const ladleBowl = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.065, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55)),
    steelMat,
  );
  ladleBowl.rotation.x = Math.PI;
  ladleBowl.position.set(ROOM_RIGHT_X - 0.1, 1.58, railZ + 0.68);
  group.add(ladleBowl);

  // Metal colander hanging on far-right hook
  const colanderBowl = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.125, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58)),
    steelMat,
  );
  colanderBowl.rotation.z = Math.PI * 0.5;
  colanderBowl.position.set(ROOM_RIGHT_X - 0.12, 1.74, railZ + 0.94);
  group.add(colanderBowl);

  // Coffee-Ceremony Corner beside the back-right archway (clear of Auntie's entrance path!)
  const coffeeX = ROOM_RIGHT_X - 0.58;
  const coffeeZ = 1.24;
  const lowTableShadow = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.92, 1.56)),
    contactShadowMat,
  );
  lowTableShadow.rotation.x = -Math.PI / 2;
  lowTableShadow.position.set(coffeeX, FLOOR_Y + 0.0025, coffeeZ);
  group.add(lowTableShadow);
  const lowTable = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.8, 0.44, 1.42)), woodMat);
  lowTable.name = 'coffee_low_table';
  lowTable.position.set(coffeeX, FLOOR_Y + 0.22, coffeeZ);
  lowTable.castShadow = true;
  lowTable.receiveShadow = true;
  group.add(lowTable);

  // High-Detail Traditional Ethiopian Coffee Ceremony & Culinary Setup
  const addBrazierJebena = (name: string, bx: number, bz: number, scale: number) => {
    const jebenaGroup = new THREE.Group();
    jebenaGroup.name = name;
    jebenaGroup.position.set(bx, FLOOR_Y + 0.44, bz);

    // 1. Traditional Clay Charcoal Stove (Midija / ማንጃ / ምድጃ)
    const brazierBody = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.18 * scale, 0.14 * scale, 0.22 * scale, 14)),
      clayMat,
    );
    brazierBody.position.y = 0.11 * scale;
    brazierBody.castShadow = true;
    jebenaGroup.add(brazierBody);

    // Metal hoop collar around brazier rim
    const rimWire = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.182 * scale, 0.012 * scale, 6, 18)),
      darkIronMat,
    );
    rimWire.rotation.x = Math.PI / 2;
    rimWire.position.y = 0.218 * scale;
    jebenaGroup.add(rimWire);

    // 3 Clay pot support horns protruding upward around the rim to seat the round pot
    for (let h = 0; h < 3; h++) {
      const ang = (h / 3) * Math.PI * 2;
      const horn = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.032 * scale, 0.045 * scale, 0.048 * scale)),
        clayMat,
      );
      horn.position.set(Math.cos(ang) * 0.165 * scale, 0.235 * scale, Math.sin(ang) * 0.165 * scale);
      horn.rotation.y = -ang;
      jebenaGroup.add(horn);
    }

    // Glowing charcoal ember bed with pulsing emissive heat
    const embers = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.14 * scale, 0.13 * scale, 0.05 * scale, 12)),
      emberMat,
    );
    embers.position.y = 0.19 * scale;
    jebenaGroup.add(embers);

    // 2. Hand-Molded Earthenware Jebena (ጀበና)
    // Woven straw ring stand (Chibchib / Matat) supporting the spherical base
    const strawRing = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.095 * scale, 0.022 * scale, 8, 20)),
      twineMat,
    );
    strawRing.rotation.x = Math.PI / 2;
    strawRing.position.y = 0.23 * scale;
    jebenaGroup.add(strawRing);

    // Spherical belly with subtle pear taper
    const belly = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.138 * scale, 16, 14)),
      clayMat,
    );
    belly.scale.set(1.02, 1.08, 1.02);
    belly.position.y = 0.35 * scale;
    belly.castShadow = true;
    jebenaGroup.add(belly);

    // Slender flared neck
    const neck = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.036 * scale, 0.062 * scale, 0.24 * scale, 14)),
      clayMat,
    );
    neck.position.y = 0.52 * scale;
    jebenaGroup.add(neck);

    // Flared pouring mouth / cup lip
    const lip = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.056 * scale, 0.036 * scale, 0.055 * scale, 14)),
      clayMat,
    );
    lip.position.y = 0.65 * scale;
    jebenaGroup.add(lip);

    // Straw stopper plug (Kidan) with top loop handle
    const stopper = new THREE.Mesh(
      trackGeo(new THREE.ConeGeometry(0.034 * scale, 0.06 * scale, 8)),
      twineMat,
    );
    stopper.position.y = 0.69 * scale;
    jebenaGroup.add(stopper);

    // Elegant tapered pouring spout rising at ~42 degrees
    const spout = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.016 * scale, 0.026 * scale, 0.18 * scale, 8)),
      clayMat,
    );
    spout.rotation.z = 0.72;
    spout.position.set(-0.115 * scale, 0.435 * scale, 0);
    jebenaGroup.add(spout);

    // Graceful looped curved clay handle connecting neck to rear belly
    const handle = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.088 * scale, 0.015 * scale, 7, 14, Math.PI * 0.95)),
      clayMat,
    );
    handle.rotation.z = -Math.PI * 0.48;
    handle.position.set(0.11 * scale, 0.44 * scale, 0);
    jebenaGroup.add(handle);

    group.add(jebenaGroup);
  };
  addBrazierJebena('coffee_brazier_1', coffeeX - 0.1, coffeeZ - 0.45, 0.96);
  addBrazierJebena('coffee_brazier_2', coffeeX + 0.04, coffeeZ + 0.49, 0.74);

  // Traditional Rekebot (wooden coffee service tray — cleanly spaced from braziers & sini rack)
  const rekebot = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.34, 0.05, 0.4)), woodMat);
  rekebot.name = 'coffee_rekebot_tray';
  rekebot.position.set(coffeeX - 0.16, FLOOR_Y + 0.465, coffeeZ + 0.03);
  rekebot.castShadow = true;
  group.add(rekebot);

  // Tiered Wooden Sini Display Rack (የሲኒ መደርደሪያ) beside Rekebot
  const siniRackGroup = new THREE.Group();
  siniRackGroup.name = 'coffee_sini_rack';
  siniRackGroup.position.set(coffeeX + 0.21, FLOOR_Y + 0.44, coffeeZ - 0.04);

  // Stepped dark wood frame
  const lowerStep = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.18, 0.04, 0.4)), woodMat);
  lowerStep.position.y = 0.02;
  siniRackGroup.add(lowerStep);

  const upperStep = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, 0.09, 0.4)), woodMat);
  upperStep.position.set(0.08, 0.065, 0);
  siniRackGroup.add(upperStep);

  // Wooden back slats & side brackets
  const backBoard = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.024, 0.22, 0.42)), woodMat);
  backBoard.position.set(0.16, 0.11, 0);
  siniRackGroup.add(backBoard);

  // 6 Pristine Ethiopian Ceramic Sini Cups (with gold rim line & floral crests)
  for (let c = 0; c < 3; c++) {
    // Lower tier cups
    const cupLow = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.042, 0.03, 0.062, 10)), siniMat);
    cupLow.position.set(-0.02, 0.071, -0.13 + c * 0.13);
    siniRackGroup.add(cupLow);

    // Upper tier cups
    const cupHigh = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.042, 0.03, 0.062, 10)), siniMat);
    cupHigh.position.set(0.08, 0.141, -0.13 + c * 0.13);
    siniRackGroup.add(cupHigh);
  }
  group.add(siniRackGroup);

  // Authentic Carved Wooden Mukecha & Zenezena (ሙከቻ እና ዘነዘና - Mortar & Pestle)
  const mukechaGroup = new THREE.Group();
  mukechaGroup.name = 'kitchen_mukecha_mortar';
  const mukechaX = 0.05;
  const mukechaZ = -1.72;
  mukechaGroup.position.set(mukechaX, FLOOR_Y, mukechaZ);

  // Soft contact ground shadow under mortar
  const mukechaShadow = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(0.24, 16)), contactShadowMat);
  mukechaShadow.rotation.x = -Math.PI / 2;
  mukechaShadow.position.y = 0.003;
  mukechaGroup.add(mukechaShadow);

  // Hourglass pedestal mortar with carved lip & deep cavity
  const mukechaProfile: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.15, 0.0),
    new THREE.Vector2(0.165, 0.025),
    new THREE.Vector2(0.135, 0.08),
    new THREE.Vector2(0.105, 0.16),
    new THREE.Vector2(0.105, 0.22),
    new THREE.Vector2(0.135, 0.32),
    new THREE.Vector2(0.175, 0.40),
    new THREE.Vector2(0.18, 0.42),
    new THREE.Vector2(0.16, 0.42),
    new THREE.Vector2(0.13, 0.38),
    new THREE.Vector2(0.09, 0.26),
    new THREE.Vector2(0.06, 0.16),
    new THREE.Vector2(0.0, 0.14),
  ];
  const mukechaGeo = trackGeo(new THREE.LatheGeometry(mukechaProfile, 20));
  mukechaGeo.computeVertexNormals();
  const mukechaMesh = new THREE.Mesh(mukechaGeo, woodMat);
  mukechaMesh.castShadow = true;
  mukechaGroup.add(mukechaMesh);

  // Crushed roasted coffee bean deposit inside the mortar cavity
  const crushedBeans = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.085, 0.06, 0.02, 10)),
    beanMat,
  );
  crushedBeans.position.y = 0.18;
  mukechaGroup.add(crushedBeans);

  // Heavy wooden pestle (Zenezena) resting angled inside the mortar lip
  const pestle = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.028, 0.038, 0.52, 12)),
    woodMat,
  );
  pestle.position.set(0.045, 0.34, 0.02);
  pestle.rotation.set(0.12, 0, 0.36);
  pestle.castShadow = true;
  mukechaGroup.add(pestle);

  group.add(mukechaGroup);

  // Large Traditional Woven Mesob (መሶብ - Ethiopian Dining Basket with Peaked Kubet Lid)
  const mesobGroup = new THREE.Group();
  mesobGroup.name = 'kitchen_mesob_1';
  const mesobX = ROOM_RIGHT_X - 0.56;
  const mesobZ = 2.38;
  mesobGroup.position.set(mesobX, FLOOR_Y, mesobZ);

  const mesobShadow = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(0.44, 18)), contactShadowMat);
  mesobShadow.rotation.x = -Math.PI / 2;
  mesobShadow.position.y = 0.003;
  mesobGroup.add(mesobShadow);

  // Pedestal base with woven diamond patterns
  const mesobBase = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.38, 0.28, 0.44, 20)),
    mesobMat,
  );
  mesobBase.position.y = 0.22;
  mesobBase.castShadow = true;
  mesobGroup.add(mesobBase);

  // Flared table tray collar
  const mesobCollar = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.385, 0.028, 8, 24)),
    twineMat,
  );
  mesobCollar.rotation.x = Math.PI / 2;
  mesobCollar.position.y = 0.44;
  mesobGroup.add(mesobCollar);

  // Tall conical peaked lid (Kubet / ቁበት)
  const mesobLid = new THREE.Mesh(
    trackGeo(new THREE.ConeGeometry(0.395, 0.48, 20)),
    mesobMat,
  );
  mesobLid.position.y = 0.68;
  mesobLid.castShadow = true;
  mesobGroup.add(mesobLid);

  // Top finial knob / handle
  const mesobKnob = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.048, 10, 8)),
    twineMat,
  );
  mesobKnob.position.y = 0.94;
  mesobGroup.add(mesobKnob);

  group.add(mesobGroup);

  // Secondary smaller sweet-bread Mesob beside the main table with grounded contact shadow
  const mesob2Group = new THREE.Group();
  mesob2Group.name = 'kitchen_mesob_2';
  mesob2Group.position.set(ROOM_RIGHT_X - 1.08, FLOOR_Y, 2.86);
  const mesob2Shadow = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(0.26, 16)), contactShadowMat);
  mesob2Shadow.rotation.x = -Math.PI / 2;
  mesob2Shadow.position.y = 0.003;
  mesob2Group.add(mesob2Shadow);
  const mesob2 = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.24, 0.18, 0.34, 16)), mesobMat);
  mesob2.position.y = 0.17;
  mesob2.castShadow = true;
  mesob2Group.add(mesob2);
  const mesob2Lid = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.25, 0.24, 16)), mesobMat);
  mesob2Lid.position.y = 0.46;
  mesob2Lid.castShadow = true;
  mesob2Group.add(mesob2Lid);
  group.add(mesob2Group);

  // --- 5. Three Distinct Jonya (Burlap Coffee Sacks) Near the Runner ---
  const jonyaGroup = new THREE.Group();
  jonyaGroup.name = 'kitchen_jonya_sacks';
  group.add(jonyaGroup);

  const addGroundShadow = (x: number, z: number, radius: number) => {
    const sh = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(radius, 18)), contactShadowMat);
    sh.rotation.x = -Math.PI / 2;
    sh.position.set(x, FLOOR_Y + 0.004, z);
    jonyaGroup.add(sh);
  };

  // Hero Jonya #1: Upright stuffed red/blue Ethiopian Arabica export sack right next to runner!
  const heroJonya = new THREE.Group();
  heroJonya.name = 'jonya_sack_1_hero';
  heroJonya.position.set(KITCHEN_HERO_JONYA_POS.x, KITCHEN_HERO_JONYA_POS.y, KITCHEN_HERO_JONYA_POS.z);
  heroJonya.rotation.y = -0.35;
  jonyaGroup.add(heroJonya);
  addGroundShadow(KITCHEN_HERO_JONYA_POS.x, KITCHEN_HERO_JONYA_POS.z, 0.56);

  const heroGeo = trackGeo(buildJonyaGeometry(0.68, 0.92, 0.64, 17, 0.84, true));
  const heroMesh = new THREE.Mesh(heroGeo, jonyaMats[1]);
  heroMesh.castShadow = true;
  heroMesh.receiveShadow = true;
  heroJonya.add(heroMesh);

  // Braided twine cinch collar tying the top of the hero sack
  const heroTwine = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.18, 0.018, 7, 18)), twineMat);
  heroTwine.rotation.x = Math.PI / 2;
  heroTwine.position.y = 0.77;
  heroJonya.add(heroTwine);

  // Visible torn rip / dark cavity & peeking roasted beans on the runner-facing upper shoulder
  const tearGroup = new THREE.Group();
  tearGroup.name = 'jonya_tear_group';
  tearGroup.position.set(-0.23, 0.68, 0.125);
  tearGroup.rotation.set(0.1, -1.08, 0.06);
  heroJonya.add(tearGroup);

  // Exact IK target anchor slightly inside the dark cavity so the hand plunges cleanly inside
  const tearAnchor = new THREE.Object3D();
  tearAnchor.name = 'jonya_tear_anchor';
  tearAnchor.position.set(0, 0, -0.025);
  tearGroup.add(tearAnchor);

  const tearHole = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(0.112, 12)), tearCavityMat);
  tearHole.scale.set(1.26, 0.86, 1);
  tearGroup.add(tearHole);

  // Peeking roasted bean cluster inside the tear cavity (zero floor spillage)
  const peekBeanGeo = trackGeo(new THREE.SphereGeometry(0.022, 6, 5));
  for (let b = 0; b < 9; b++) {
    const bm = new THREE.Mesh(peekBeanGeo, beanMat);
    bm.scale.set(1.25, 0.75, 0.88);
    const ang = (b / 9) * Math.PI * 2;
    bm.position.set(Math.cos(ang) * 0.048, Math.sin(ang) * 0.032 - 0.008, 0.006);
    bm.rotation.set(b * 0.5, b * 0.9, 0.3);
    tearGroup.add(bm);
  }
  // Frayed burlap tear flaps that part open when tugged by the hand
  const flapGeo = trackGeo(new THREE.BoxGeometry(0.095, 0.05, 0.012));
  const topFlap = new THREE.Mesh(flapGeo, jonyaMats[1]);
  topFlap.name = 'jonya_tear_top_flap';
  topFlap.position.set(0, 0.088, 0.018);
  topFlap.rotation.x = -0.62;
  tearGroup.add(topFlap);
  const botFlap = new THREE.Mesh(flapGeo, jonyaMats[1]);
  botFlap.name = 'jonya_tear_bot_flap';
  botFlap.position.set(0, -0.078, 0.022);
  botFlap.rotation.x = 0.72;
  tearGroup.add(botFlap);

  // Jonya #2: Green-banded "WASHED BUNA" horizontal pillow sack resting flush on floor
  const sack2Geo = trackGeo(buildJonyaGeometry(0.96, 0.42, 0.58, 31, 0.34, false));
  const sack2 = new THREE.Mesh(sack2Geo, jonyaMats[2]);
  sack2.name = 'jonya_sack_2_mid';
  sack2.position.set(1.98, FLOOR_Y, 1.16);
  sack2.rotation.set(0, 0.42, 0);
  sack2.castShadow = true;
  sack2.receiveShadow = true;
  jonyaGroup.add(sack2);
  addGroundShadow(1.98, 1.16, 0.62);

  // Jonya #3: Natural golden-tan "ADDIS · LOT 04" sack grounded directly on the kitchen floor cluster
  const sack3Geo = trackGeo(buildJonyaGeometry(0.84, 0.38, 0.52, 53, 0.62, false));
  const sack3 = new THREE.Mesh(sack3Geo, jonyaMats[0]);
  sack3.name = 'jonya_sack_3_ground';
  sack3.position.set(1.88, FLOOR_Y, 1.86);
  sack3.rotation.set(0, -0.22, 0);
  sack3.castShadow = true;
  sack3.receiveShadow = true;
  jonyaGroup.add(sack3);
  addGroundShadow(1.88, 1.86, 0.56);

  // --- 6. Left Wall + Physics-Driven Hinged Exterior Door + Light Leaks ---
  const doorFarEdge = KITCHEN_DOOR_HINGE_Z; // -1.26
  const doorNearEdge = KITCHEN_DOOR_CENTER_Z + KITCHEN_DOOR_WIDTH / 2; // +0.46
  const leftBackLen = doorFarEdge - ROOM_BACK_Z; // 0.94
  const leftFrontLen = ROOM_FRONT_Z - doorNearEdge; // 8.54
  const wallThick = 0.18;

  const leftWallBack = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(wallThick, CEILING_Y + 0.4, leftBackLen)),
    creamWallMat,
  );
  leftWallBack.position.set(ROOM_LEFT_X - wallThick / 2, (CEILING_Y + 0.4) / 2, ROOM_BACK_Z + leftBackLen / 2);
  leftWallBack.receiveShadow = true;
  group.add(leftWallBack);

  const leftWallFront = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(wallThick, CEILING_Y + 0.4, leftFrontLen)),
    creamWallMat,
  );
  leftWallFront.position.set(ROOM_LEFT_X - wallThick / 2, (CEILING_Y + 0.4) / 2, doorNearEdge + leftFrontLen / 2);
  leftWallFront.receiveShadow = true;
  group.add(leftWallFront);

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

  // Non-coplanar wooden door casing jambs butt cleanly beneath proud frameTop header
  const doorFrameJambH = KITCHEN_DOOR_HEIGHT - 0.005 - FLOOR_Y;
  const frameFar = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(wallThick + 0.08, doorFrameJambH, 0.11)),
    woodMat,
  );
  frameFar.name = 'door_frame_far';
  frameFar.position.set(ROOM_LEFT_X - wallThick / 2, FLOOR_Y + doorFrameJambH / 2, doorFarEdge - 0.045);
  group.add(frameFar);
  const frameNear = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(wallThick + 0.08, doorFrameJambH, 0.11)),
    woodMat,
  );
  frameNear.name = 'door_frame_near';
  frameNear.position.set(ROOM_LEFT_X - wallThick / 2, FLOOR_Y + doorFrameJambH / 2, doorNearEdge + 0.045);
  group.add(frameNear);
  const frameTop = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(wallThick + 0.096, 0.11, KITCHEN_DOOR_WIDTH + 0.2)),
    woodMat,
  );
  frameTop.name = 'door_frame_top';
  frameTop.position.set(ROOM_LEFT_X - wallThick / 2, KITCHEN_DOOR_HEIGHT + 0.05, KITCHEN_DOOR_CENTER_Z);
  group.add(frameTop);

  const threshold = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(wallThick + 0.16, 0.04, KITCHEN_DOOR_WIDTH)),
    darkIronMat,
  );
  threshold.position.set(ROOM_LEFT_X - wallThick / 2, FLOOR_Y, KITCHEN_DOOR_CENTER_Z);
  group.add(threshold);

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
  // Symmetric reveal clearance (~10mm from both far hinge jamb and near latch jamb at rest)
  const doorLeaf = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.085, KITCHEN_DOOR_HEIGHT - 0.075, KITCHEN_DOOR_WIDTH - 0.05)),
    leafMat,
  );
  doorLeaf.name = 'kitchen_door_leaf';
  doorLeaf.position.set(0, (KITCHEN_DOOR_HEIGHT - 0.075) / 2, KITCHEN_DOOR_WIDTH / 2);
  doorPivot.add(doorLeaf);

  const panelMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x452614, roughness: 0.56 }));
  for (const [py, ph] of [
    [0.62, 0.88],
    [1.76, 1.04],
  ] as [number, number][]) {
    const pMesh = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.02, ph, KITCHEN_DOOR_WIDTH - 0.42)),
      panelMat,
    );
    pMesh.position.set(0.048, py, KITCHEN_DOOR_WIDTH / 2);
    doorPivot.add(pMesh);
  }

  const handlePlate = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.03, 0.24, 0.07)), brassMat);
  handlePlate.position.set(0.055, 1.06, KITCHEN_DOOR_WIDTH - 0.2);
  doorPivot.add(handlePlate);
  const lever = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.07, 0.032, 0.14)), brassMat);
  lever.position.set(0.09, 1.04, KITCHEN_DOOR_WIDTH - 0.24);
  doorPivot.add(lever);

  // Subtle moonlight/lantern leak seams along closed left door
  const leakMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xb8d4ff,
      transparent: true,
      opacity: 0.72,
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

  const spillCanvas = document.createElement('canvas');
  spillCanvas.width = 128;
  spillCanvas.height = 128;
  const spCtx = spillCanvas.getContext('2d')!;
  const spGrad = spCtx.createLinearGradient(0, 64, 128, 64);
  spGrad.addColorStop(0, 'rgba(176, 208, 255, 0.42)');
  spGrad.addColorStop(0.35, 'rgba(255, 198, 122, 0.24)');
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
      opacity: 0.65,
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

  // --- 7. Lush Moonlit Night Garden Outside Left Door (warm lantern + cool moonlight) ---
  const gardenGroup = new THREE.Group();
  gardenGroup.name = 'moonlit_garden_exterior';
  group.add(gardenGroup);

  const lawnMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: kTex.grassMap,
      roughness: 0.94,
    }),
  );
  const lawn = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(9.6, 12.6)), lawnMat);
  lawn.rotation.x = -Math.PI / 2;
  lawn.position.set(-6.65, 0.008, -1.35);
  lawn.receiveShadow = true;
  gardenGroup.add(lawn);

  // Curved stone stepping path (~2.2m out from doorway, turning crisply right toward -Z road)
  const stoneMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x827b71, roughness: 0.88 }));
  const pathSteps: [number, number, number, number][] = [
    [-2.28, -0.4, 0.72, 0.92],
    [-3.0, -0.48, 0.76, 0.86],
    [-3.68, -0.7, 0.78, 0.84],
    [-3.98, -1.28, 0.86, 0.74],
    [-3.76, -1.96, 0.84, 0.74],
    [-3.05, -2.44, 0.84, 0.74],
    [-2.15, -2.55, 0.9, 0.76],
  ];
  const stepGeo = trackGeo(new THREE.CylinderGeometry(0.42, 0.46, 0.04, 9));
  for (const [sx, sz, scx, scz] of pathSteps) {
    const stone = new THREE.Mesh(stepGeo, stoneMat);
    stone.position.set(sx, 0.022, sz);
    stone.scale.set(scx, 1, scz);
    stone.rotation.y = (sx + sz) * 0.6;
    gardenGroup.add(stone);
  }

  // Layered tropical shrubs & foliage clusters framing the garden path cleanly
  const foliageMats = [
    trackMat(new THREE.MeshStandardMaterial({ color: 0x1e4d2b, roughness: 0.82 })),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x2b6636, roughness: 0.78 })),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x163920, roughness: 0.86 })),
  ];
  const shrubGeo = trackGeo(new THREE.DodecahedronGeometry(0.42, 1));
  const shrubSpots: [number, number, number, number][] = [
    [-2.65, 0.34, 0.92, 1.0],
    [-3.28, 0.4, 1.15, 1.15],
    [-4.65, 0.46, 0.55, 1.24],
    [-4.95, 0.52, -0.35, 1.38],
    [-4.98, 0.44, -1.48, 1.28],
    [-4.68, 0.38, -2.35, 1.14],
    [-2.5, 0.32, -1.7, 0.8],
    [-3.65, 0.55, -3.2, 1.28],
    [-5.55, 0.72, 0.85, 1.65],
    [-5.65, 0.68, -2.25, 1.55],
  ];
  shrubSpots.forEach(([x, y, z, s], i) => {
    const m = new THREE.Mesh(shrubGeo, foliageMats[i % foliageMats.length]);
    m.position.set(x, y, z);
    m.scale.set(s * 1.15, s * 0.82, s * 1.05);
    m.rotation.set(i * 0.4, i * 1.1, 0);
    gardenGroup.add(m);
  });

  // Broad Ethiopian enset/banana-style curved leaves near garden wall
  const leafGeo = trackGeo(new THREE.PlaneGeometry(0.48, 1.65, 2, 4));
  const lPos = leafGeo.attributes.position;
  for (let i = 0; i < lPos.count; i++) {
    const py = lPos.getY(i);
    const curve = -Math.pow(py + 0.8, 2) * 0.14;
    lPos.setZ(i, curve);
  }
  leafGeo.computeVertexNormals();
  const ensetMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2f7438,
      roughness: 0.7,
      side: THREE.DoubleSide,
    }),
  );
  const ensetCenters: [number, number][] = [
    [-5.35, 1.1],
    [-5.25, -1.6],
  ];
  for (const [ex, ez] of ensetCenters) {
    for (let k = 0; k < 5; k++) {
      const leaf = new THREE.Mesh(leafGeo, ensetMat);
      leaf.position.set(ex, 1.35, ez);
      leaf.rotation.order = 'YXZ';
      leaf.rotation.y = (k / 5) * Math.PI * 2 + ex;
      leaf.rotation.x = 0.58 + (k % 2) * 0.22;
      gardenGroup.add(leaf);
    }
  }

  // Soft bougainvillea blossoms accenting one garden bush
  const blossomMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xc0266d, roughness: 0.72 }));
  const blossomGeo = trackGeo(new THREE.SphereGeometry(0.085, 6, 5));
  [
    [-3.15, 0.72, 1.02],
    [-3.38, 0.62, 0.94],
    [-3.05, 0.6, 1.18],
    [-4.82, 0.82, -1.35],
    [-4.65, 0.74, -1.55],
  ].forEach(([bx, by, bz]) => {
    const fl = new THREE.Mesh(blossomGeo, blossomMat);
    fl.position.set(bx, by, bz);
    gardenGroup.add(fl);
  });

  // Low residential compound stucco wall edge along far left perimeter
  const gardenWall = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.24, 1.18, 9.6)),
    creamWallMat,
  );
  gardenWall.position.set(-6.25, 0.59, -0.7);
  gardenGroup.add(gardenWall);

  // Warm brass garden lantern post beside the path curve
  const lanternX = -2.36;
  const lanternZ = 0.68;
  const post = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.04, 0.055, 1.72, 8)), darkIronMat);
  post.position.set(lanternX, 0.86, lanternZ);
  gardenGroup.add(post);
  const lanternCap = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.18, 0.14, 6)), darkIronMat);
  lanternCap.position.set(lanternX, 1.84, lanternZ);
  gardenGroup.add(lanternCap);
  const lanternGlass = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.1, 0.085, 0.22, 6)),
    trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffefc9,
        emissive: 0xffb347,
        emissiveIntensity: 2.0,
        roughness: 0.2,
      }),
    ),
  );
  lanternGlass.position.set(lanternX, 1.7, lanternZ);
  gardenGroup.add(lanternGlass);

  // Warm lantern glow + cool moonlight rim over the garden path
  const gardenLanternLight = new THREE.PointLight(0xffb45c, 4.6, 8.5, 1.5);
  gardenLanternLight.position.set(lanternX, 1.75, lanternZ);
  gardenGroup.add(gardenLanternLight);

  const gardenMoonLight = new THREE.PointLight(0x7ca6ff, 3.4, 11, 1.35);
  gardenMoonLight.position.set(-4.2, 4.2, -1.6);
  gardenGroup.add(gardenMoonLight);

  // --- 8. Warm Dim Interior Tungsten Lights ---
  const bulbLight = new THREE.PointLight(0xffbe6b, 5.2, 13, 1.55);
  bulbLight.position.set(bulbX, CEILING_Y - 0.75, bulbZ);
  group.add(bulbLight);

  const bounceLight = new THREE.PointLight(0xffa755, 2.4, 12, 1.6);
  bounceLight.position.set(1.4, 1.85, 2.55);
  group.add(bounceLight);

  const brazierGlow = new THREE.PointLight(0xff7728, 1.1, 4.5, 1.8);
  brazierGlow.position.set(coffeeX - 0.1, FLOOR_Y + 0.85, coffeeZ - 0.1);
  group.add(brazierGlow);

  // --- 9. Dust/Steam Puff Pool & Roasted Coffee Bean Particle Pool ---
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

  const beanGeo = trackGeo(new THREE.SphereGeometry(0.024, 6, 5));
  const beans: BeanParticle[] = [];
  for (let i = 0; i < 36; i++) {
    const mesh = new THREE.Mesh(beanGeo, beanMat);
    mesh.scale.set(1.25, 0.72, 0.88);
    mesh.visible = false;
    group.add(mesh);
    beans.push({
      mesh,
      mode: 'none',
      vx: 0,
      vy: 0,
      vz: 0,
      rx: 0,
      ry: 0,
      life: 0,
      maxLife: 0.6,
      startX: 0,
      startY: 0,
      startZ: 0,
      destX: 0,
      destY: 0,
      destZ: 0,
    });
  }

  const doorPhysics = createDoorPhysicsState();
  const jonyaSpring = createScalarSpring(0);
  let currentOpenFactor = 0;

  function setDoorAngle(angleRad: number, openFactor: number) {
    doorPivot.rotation.y = angleRad;
    doorPhysics.angleRad = Math.max(0, -angleRad);
    currentOpenFactor = Math.max(0, Math.min(1, openFactor));
    const leakFade = Math.max(0, 1 - currentOpenFactor * 2.4);
    leakMat.opacity = 0.72 * leakFade;
    vertLeak.visible = leakFade > 0.01;
    bottomLeak.visible = leakFade > 0.01;
    floorSpillMat.opacity = 0.65 * Math.max(0, 1 - currentOpenFactor * 1.4);
  }

  function impulseDoorOpen(angularImpulse = 13.8) {
    impulseDoorPhysics(doorPhysics, angularImpulse, KITCHEN_DOOR_OPEN_ANGLE_RAD, 58, 6.2, 0.025);
  }

  function startDoorClose(initialPush = -1.8) {
    setDoorCloseTarget(doorPhysics, initialPush);
  }

  function setLightingFactor(interiorWeight: number) {
    const w = Math.max(0, Math.min(1, interiorWeight));
    bulbLight.intensity = 5.2 * w;
    bounceLight.intensity = 2.4 * w;
    brazierGlow.intensity = 1.1 * w;
    alcoveLight.intensity = 3.2 * w;
  }

  function setGardenLightFactor(gardenWeight: number) {
    const w = Math.max(0, Math.min(1.5, gardenWeight));
    gardenLanternLight.intensity = 4.6 * w;
    gardenMoonLight.intensity = 3.4 * w;
  }

  let tearFlapTarget = 0;
  const tearFlapSpring = createScalarSpring(0);

  function setJonyaTearProgress(progress: number) {
    const p = Math.max(0, Math.min(1, progress));
    const s = 0.72 + p * 0.36;
    tearGroup.scale.set(s, s, 1);
  }

  function setTearFlapOpen(open: number) {
    tearFlapTarget = Math.max(0, Math.min(1, Number.isFinite(open) ? open : 0));
  }

  function getTearAnchorWorldPos(out: THREE.Vector3): THREE.Vector3 {
    heroJonya.updateWorldMatrix(true, true);
    return tearAnchor.getWorldPosition(out);
  }

  function tugHeroJonya(impulse = 3.2) {
    jonyaSpring.velocity += impulse;
    tearFlapSpring.velocity += Math.max(0, impulse) * 0.85;
  }

  function setMotionSheen(x: number, z: number, speed: number) {
    const insideKitchen = x >= ROOM_LEFT_X - 0.15 && x <= ROOM_RIGHT_X && speed > 0.45;
    if (!insideKitchen) {
      tileSheenMesh.visible = false;
      tileSheenMat.opacity = 0;
      return;
    }
    tileSheenMesh.visible = true;
    tileSheenMesh.position.set(x * 0.6 + 0.35, FLOOR_Y + 0.003, z * 0.75);
    tileSheenMat.opacity = Math.min(0.42, (speed / 12) * 0.38);
  }

  function emitDoorBurst() {
    for (let i = 0; i < dustPuffs.length; i++) {
      const p = dustPuffs[i];
      const alongZ = KITCHEN_DOOR_CENTER_Z + (Math.random() - 0.5) * (KITCHEN_DOOR_WIDTH * 0.92);
      const height = i < 12 ? FLOOR_Y + 0.08 + Math.random() * 0.35 : FLOOR_Y + 0.35 + Math.random() * 1.9;
      p.mesh.position.set(ROOM_LEFT_X - 0.1 + (Math.random() - 0.5) * 0.25, height, alongZ);
      p.vx = -1.1 - Math.random() * 2.8;
      p.vy = 0.25 + Math.random() * 0.95;
      p.vz = (Math.random() - 0.5) * 1.4;
      p.maxLife = 0.42 + Math.random() * 0.36;
      p.life = p.maxLife;
      p.baseScale = 0.65 + Math.random() * 1.05;
      p.mesh.scale.setScalar(p.baseScale * 0.45);
      p.mat.opacity = 0.48;
      p.mesh.visible = true;
    }
  }

  let gardenDustCursor = 0;
  function emitGardenFootDust(x: number, z: number) {
    for (let k = 0; k < 2; k++) {
      const p = dustPuffs[gardenDustCursor % dustPuffs.length];
      gardenDustCursor = (gardenDustCursor + 1) % dustPuffs.length;
      p.mesh.position.set(x + (Math.random() - 0.5) * 0.18, 0.055, z + (Math.random() - 0.5) * 0.18);
      p.vx = (Math.random() - 0.5) * 0.9 + 0.45;
      p.vy = 0.45 + Math.random() * 0.55;
      p.vz = 0.35 + Math.random() * 0.5;
      p.maxLife = 0.28 + Math.random() * 0.14;
      p.life = p.maxLife;
      p.baseScale = 0.42 + Math.random() * 0.25;
      p.mesh.scale.setScalar(p.baseScale * 0.4);
      p.mat.opacity = 0.38;
      p.mesh.visible = true;
    }
  }

  function emitBeanSpill(
    originX = KITCHEN_HERO_JONYA_POS.x - 0.25,
    originY = 0.68,
    originZ = KITCHEN_HERO_JONYA_POS.z + 0.05,
  ) {
    let spawned = 0;
    for (const b of beans) {
      if (b.mode !== 'none') continue;
      b.mode = 'spill';
      b.mesh.position.set(originX, originY, originZ);
      b.vx = -1.6 - Math.random() * 2.6;
      b.vy = 1.4 + Math.random() * 2.2;
      b.vz = (Math.random() - 0.5) * 2.1;
      b.rx = (Math.random() - 0.5) * 14;
      b.ry = (Math.random() - 0.5) * 14;
      b.maxLife = 1.15 + Math.random() * 0.55;
      b.life = b.maxLife;
      b.mesh.visible = true;
      spawned += 1;
      if (spawned >= 20) break;
    }
  }

  function emitHeistScoopBean(destX: number, destY: number, destZ: number) {
    for (const b of beans) {
      if (b.mode !== 'none') continue;
      b.mode = 'pour';
      b.startX = KITCHEN_HERO_JONYA_POS.x - 0.2;
      b.startY = 0.64;
      b.startZ = KITCHEN_HERO_JONYA_POS.z + 0.1;
      b.destX = destX;
      b.destY = destY;
      b.destZ = destZ;
      b.maxLife = 0.42;
      b.life = b.maxLife;
      b.rx = (Math.random() - 0.5) * 10;
      b.ry = (Math.random() - 0.5) * 10;
      b.mesh.position.set(b.startX, b.startY, b.startZ);
      b.mesh.visible = true;
      break;
    }
  }

  function clearLobbyBeans() {
    for (const b of beans) {
      b.mode = 'none';
      b.life = 0;
      b.vx = 0;
      b.vy = 0;
      b.vz = 0;
      b.mesh.visible = false;
    }
    tearFlapTarget = 0;
    resetScalarSpring(tearFlapSpring, 0);
    topFlap.position.y = 0.088;
    topFlap.rotation.x = -0.62;
    botFlap.position.y = -0.078;
    botFlap.rotation.x = 0.72;
  }

  function resetHeistProps() {
    setJonyaTearProgress(0.35);
    resetScalarSpring(jonyaSpring, 0);
    heroJonya.rotation.set(0, -0.35, 0);
    heroJonya.scale.set(1, 1, 1);
    clearLobbyBeans();
  }

  function update(dt: number, time: number) {
    const clampedDt = Math.max(0, Math.min(0.05, Number.isFinite(dt) ? dt : 0));
    const emberFlicker = 0.88 + Math.sin(time * 9.5) * 0.08 + Math.sin(time * 16.3) * 0.04;
    emberMat.emissiveIntensity = 1.2 * emberFlicker;

    // Elastic burlap fabric recoil on hero jonya when tugged/scooped
    const jRecoil = stepScalarSpring(jonyaSpring, 0, 15.5, 0.56, clampedDt);
    heroJonya.rotation.x = -jRecoil * 0.085;
    heroJonya.rotation.z = jRecoil * 0.075;
    const jSq = Math.max(-0.08, Math.min(0.08, jRecoil * 0.028));
    heroJonya.scale.set(1 + jSq, 1 - jSq * 0.85, 1 + jSq);

    // Burlap tear flaps part smoothly with spring recoil when the hand tugs the rim
    const flapOpen = Math.max(-0.15, Math.min(1.35, stepScalarSpring(tearFlapSpring, tearFlapTarget, 22.0, 0.58, clampedDt)));
    topFlap.position.y = 0.088 + flapOpen * 0.036;
    topFlap.rotation.x = -0.62 - flapOpen * 0.58;
    botFlap.position.y = -0.078 - flapOpen * 0.03;
    botFlap.rotation.x = 0.72 + flapOpen * 0.54;

    // Advance real angular spring/hinge physics when unlatched
    if (!doorPhysics.latched) {
      const stepped = stepDoorPhysics(doorPhysics, clampedDt);
      doorPivot.rotation.y = stepped.angleRad;
      currentOpenFactor = stepped.openFactor;
      const leakFade = Math.max(0, 1 - currentOpenFactor * 2.4);
      leakMat.opacity = 0.72 * leakFade;
      vertLeak.visible = leakFade > 0.01;
      bottomLeak.visible = leakFade > 0.01;
      floorSpillMat.opacity = 0.65 * Math.max(0, 1 - currentOpenFactor * 1.4);
    }

    for (const p of dustPuffs) {
      if (!p.mesh.visible) continue;
      p.life -= clampedDt;
      if (p.life <= 0) {
        p.mesh.visible = false;
        continue;
      }
      p.mesh.position.x += p.vx * clampedDt;
      p.mesh.position.y += p.vy * clampedDt;
      p.mesh.position.z += p.vz * clampedDt;
      p.vx *= Math.exp(-2.8 * clampedDt);
      p.vz *= Math.exp(-2.8 * clampedDt);
      const t = 1 - p.life / p.maxLife;
      const scale = p.baseScale * (0.45 + t * 1.45);
      p.mesh.scale.set(scale, scale * 0.72, scale);
      p.mat.opacity = 0.44 * (1 - t) * (1 - t);
    }

    for (const b of beans) {
      if (b.mode === 'none') continue;
      b.life -= clampedDt;
      if (b.life <= 0) {
        b.mode = 'none';
        b.mesh.visible = false;
        continue;
      }
      b.mesh.rotation.x += b.rx * clampedDt;
      b.mesh.rotation.y += b.ry * clampedDt;
      if (b.mode === 'pour') {
        const t = 1 - b.life / b.maxLife;
        const x = b.startX + (b.destX - b.startX) * t;
        const z = b.startZ + (b.destZ - b.startZ) * t;
        const arc = Math.sin(t * Math.PI) * 0.16;
        const y = b.startY + (b.destY - b.startY) * t + arc;
        b.mesh.position.set(x, y, z);
      } else {
        b.vy -= 9.8 * clampedDt;
        b.mesh.position.x += b.vx * clampedDt;
        b.mesh.position.y += b.vy * clampedDt;
        b.mesh.position.z += b.vz * clampedDt;
        if (b.mesh.position.y < FLOOR_Y + 0.018) {
          b.mesh.position.y = FLOOR_Y + 0.018;
          b.vy = -b.vy * 0.38;
          b.vx *= 0.68;
          b.vz *= 0.68;
        }
      }
    }
  }

  function reset() {
    group.position.set(0, 0, 0);
    group.visible = true;
    resetDoorPhysicsState(doorPhysics);
    doorPivot.rotation.set(0, 0, 0);
    currentOpenFactor = 0;
    leakMat.opacity = 0.72;
    vertLeak.visible = true;
    bottomLeak.visible = true;
    floorSpillMat.opacity = 0.65;
    tileSheenMesh.visible = false;
    tileSheenMat.opacity = 0;
    setLightingFactor(1);
    setGardenLightFactor(1);
    resetHeistProps();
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
    doorPhysics,
    setDoorAngle,
    impulseDoorOpen,
    startDoorClose,
    setLightingFactor,
    setGardenLightFactor,
    setJonyaTearProgress,
    setTearFlapOpen,
    getTearAnchorWorldPos,
    tugHeroJonya,
    setMotionSheen,
    emitDoorBurst,
    emitGardenFootDust,
    emitBeanSpill,
    emitHeistScoopBean,
    clearLobbyBeans,
    resetHeistProps,
    update,
    reset,
    dispose,
  };
}

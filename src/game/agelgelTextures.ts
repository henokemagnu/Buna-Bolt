import * as THREE from 'three';
import type { MakeCanvasFn, TuneTextureFn } from './burlapTextures';

export interface AgelgelPbrTextures {
  leatherMap: THREE.CanvasTexture;
  leatherNormalMap: THREE.CanvasTexture;
  leatherRoughnessMap: THREE.CanvasTexture;
  leatherAoMap: THREE.CanvasTexture;
  wovenRimMap: THREE.CanvasTexture;
  wovenRimNormalMap: THREE.CanvasTexture;
  wovenRimRoughnessMap: THREE.CanvasTexture;
  rawhideMap: THREE.CanvasTexture;
  rawhideNormalMap: THREE.CanvasTexture;
  rawhideRoughnessMap: THREE.CanvasTexture;
}

function hash2d(x: number, y: number, seed = 29): number {
  const s = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return s - Math.floor(s);
}

function smoothValueNoise(nx: number, ny: number, freq: number, seed: number): number {
  const x = nx * freq;
  const y = ny * freq;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);

  const n00 = hash2d(((ix % freq) + freq) % freq, ((iy % freq) + freq) % freq, seed);
  const n10 = hash2d((((ix + 1) % freq) + freq) % freq, ((iy % freq) + freq) % freq, seed);
  const n01 = hash2d(((ix % freq) + freq) % freq, (((iy + 1) % freq) + freq) % freq, seed);
  const n11 = hash2d((((ix + 1) % freq) + freq) % freq, (((iy + 1) % freq) + freq) % freq, seed);

  const nx0 = n00 + (n10 - n00) * ux;
  const nx1 = n01 + (n11 - n01) * ux;
  return nx0 + (nx1 - nx0) * uy;
}

function fbmTileable(nx: number, ny: number, seed: number): number {
  return (
    smoothValueNoise(nx, ny, 6, seed) * 0.5 +
    smoothValueNoise(nx, ny, 14, seed + 11) * 0.28 +
    smoothValueNoise(nx, ny, 28, seed + 23) * 0.14 +
    smoothValueNoise(nx, ny, 56, seed + 37) * 0.08
  );
}

function buildNormalFromHeight(
  makeCanvas: MakeCanvasFn,
  tuneTex: TuneTextureFn,
  logicalW: number,
  logicalH: number,
  strength: number,
  wrapS: THREE.Wrapping,
  wrapT: THREE.Wrapping,
  heightFn: (nx: number, ny: number) => number,
): THREE.CanvasTexture {
  const { canvas, ctx } = makeCanvas(logicalW, logicalH);
  const w = canvas.width;
  const h = canvas.height;
  const img = ctx.createImageData(w, h);
  const data = img.data;

  const heights = new Float32Array(w * h);
  for (let py = 0; py < h; py++) {
    const ny = py / h;
    for (let px = 0; px < w; px++) {
      const nx = px / w;
      heights[py * w + px] = heightFn(nx, ny);
    }
  }

  for (let py = 0; py < h; py++) {
    const pyUp = (py - 1 + h) % h;
    const pyDn = (py + 1) % h;
    for (let px = 0; px < w; px++) {
      const pxL = (px - 1 + w) % w;
      const pxR = (px + 1) % w;

      const hL = heights[py * w + pxL];
      const hR = heights[py * w + pxR];
      const hU = heights[pyUp * w + px];
      const hD = heights[pyDn * w + px];

      const dx = (hL - hR) * strength;
      const dy = (hU - hD) * strength;
      const dz = 1.0;
      const invLen = 1 / Math.hypot(dx, dy, dz);

      const idx = (py * w + px) * 4;
      data[idx] = Math.max(0, Math.min(255, Math.round((dx * invLen * 0.5 + 0.5) * 255)));
      data[idx + 1] = Math.max(0, Math.min(255, Math.round((dy * invLen * 0.5 + 0.5) * 255)));
      data[idx + 2] = Math.max(0, Math.min(255, Math.round((dz * invLen * 0.5 + 0.5) * 255)));
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  const tex = tuneTex(new THREE.CanvasTexture(canvas), false);
  tex.wrapS = wrapS;
  tex.wrapT = wrapT;
  return tex;
}

export function createAgelgelPbrTextures(
  makeCanvas: MakeCanvasFn,
  tuneTex: TuneTextureFn,
): AgelgelPbrTextures {
  // 1. Aged Cognac/Saddle Leather (Albedo, Normal, Roughness, AO)
  const leatherSize = 512;
  const { canvas: leatherColCanvas, ctx: lctx } = makeCanvas(leatherSize, leatherSize);
  const { canvas: leatherRoughCanvas, ctx: lrctx } = makeCanvas(leatherSize, leatherSize);
  const { canvas: leatherAoCanvas, ctx: lactx } = makeCanvas(leatherSize, leatherSize);

  const lW = leatherColCanvas.width;
  const lH = leatherColCanvas.height;
  const colImg = lctx.createImageData(lW, lH);
  const roughImg = lrctx.createImageData(lW, lH);
  const aoImg = lactx.createImageData(lW, lH);

  // Precompute deterministic scuff/wear marks for realistic aged leather character
  const scuffs: Array<{ x0: number; y0: number; dx: number; dy: number; w: number; pale: boolean }> = [];
  for (let i = 0; i < 48; i++) {
    const x0 = hash2d(i, 1, 71);
    const y0 = 0.08 + hash2d(i, 2, 71) * 0.84;
    const ang = (hash2d(i, 3, 71) - 0.5) * 1.8;
    const len = 0.02 + hash2d(i, 4, 71) * 0.065;
    scuffs.push({
      x0,
      y0,
      dx: Math.cos(ang) * len,
      dy: Math.sin(ang) * len,
      w: 0.002 + hash2d(i, 5, 71) * 0.0035,
      pale: i % 3 !== 0,
    });
  }

  for (let py = 0; py < lH; py++) {
    const ny = py / lH;
    const v = 1 - ny; // v=0 bottom, v=1 top in Three.js CanvasTexture
    for (let px = 0; px < lW; px++) {
      const nx = px / lW;
      const mottle = fbmTileable(nx, ny, 19);
      const fineGrain = smoothValueNoise(nx, ny, 72, 43);
      const microPore = smoothValueNoise(nx, ny, 140, 89);

      // Subtle warm cognac palette (#7f3818 dark -> #ba6132 warm amber highlight)
      let r = 148 + (mottle - 0.5) * 58 + (fineGrain - 0.5) * 18;
      let g = 72 + (mottle - 0.5) * 34 + (fineGrain - 0.5) * 12;
      let b = 34 + (mottle - 0.5) * 18 + (fineGrain - 0.5) * 8;

      // Subtle radial fold & tanned edge darkening near bottom & rim seams
      const seamBand = Math.exp(-Math.pow((v - 0.48) / 0.07, 2));
      const baseFootShade = Math.exp(-Math.pow(v / 0.14, 2));
      const crownLift = Math.exp(-Math.pow((v - 0.88) / 0.16, 2));

      r = r * (1 - seamBand * 0.18 - baseFootShade * 0.16) + crownLift * 14;
      g = g * (1 - seamBand * 0.2 - baseFootShade * 0.17) + crownLift * 10;
      b = b * (1 - seamBand * 0.22 - baseFootShade * 0.16) + crownLift * 7;

      // Faint pale dry wear patches near upper lid crown (matching reference photo)
      const wearPatch = fbmTileable(nx * 1.4 + 0.17, ny * 1.4 + 0.31, 97);
      const paleWear = Math.max(0, (wearPatch - 0.61) * 2.4) * Math.max(0, Math.min(1, (v - 0.58) * 3.1));
      r += paleWear * 54;
      g += paleWear * 46;
      b += paleWear * 36;

      // Subtle scuff scratches
      let scuffAmt = 0;
      for (let s = 0; s < scuffs.length; s++) {
        const sc = scuffs[s];
        const rx = ((nx - sc.x0 + 1.5) % 1) - 0.5;
        const ry = ny - sc.y0;
        const segLenSq = sc.dx * sc.dx + sc.dy * sc.dy + 1e-6;
        const t = Math.max(0, Math.min(1, (rx * sc.dx + ry * sc.dy) / segLenSq));
        const dist = Math.hypot(rx - sc.dx * t, ry - sc.dy * t);
        if (dist < sc.w) {
          const k = (1 - dist / sc.w) * 0.48;
          scuffAmt = Math.max(scuffAmt, k);
          if (sc.pale) {
            r += k * 40;
            g += k * 32;
            b += k * 24;
          } else {
            r -= k * 26;
            g -= k * 18;
            b -= k * 12;
          }
        }
      }

      // Recessed dark pore flecks
      if (microPore < 0.22) {
        const poreDark = (0.22 - microPore) * 1.3;
        r -= poreDark * 28;
        g -= poreDark * 18;
        b -= poreDark * 12;
      }

      // Roughness: semi-matte leather (0.48-0.78), smoother on crown, rougher on wear/scuffs
      let rough = 0.56 + (1 - mottle) * 0.16 + (fineGrain - 0.5) * 0.1 - crownLift * 0.09 + paleWear * 0.2 + scuffAmt * 0.18;
      rough = Math.max(0.36, Math.min(0.92, rough));

      // Ambient occlusion: darken seam folds and bottom foot
      let ao = 1.0 - seamBand * 0.22 - baseFootShade * 0.14 - (1 - microPore) * 0.08;
      ao = Math.max(0.55, Math.min(1, ao));

      const idx = (py * lW + px) * 4;
      colImg.data[idx] = Math.max(0, Math.min(255, Math.round(r)));
      colImg.data[idx + 1] = Math.max(0, Math.min(255, Math.round(g)));
      colImg.data[idx + 2] = Math.max(0, Math.min(255, Math.round(b)));
      colImg.data[idx + 3] = 255;

      const rByte = Math.round(rough * 255);
      roughImg.data[idx] = rByte;
      roughImg.data[idx + 1] = rByte;
      roughImg.data[idx + 2] = rByte;
      roughImg.data[idx + 3] = 255;

      const aoByte = Math.round(ao * 255);
      aoImg.data[idx] = aoByte;
      aoImg.data[idx + 1] = aoByte;
      aoImg.data[idx + 2] = aoByte;
      aoImg.data[idx + 3] = 255;
    }
  }

  lctx.putImageData(colImg, 0, 0);
  lrctx.putImageData(roughImg, 0, 0);
  lactx.putImageData(aoImg, 0, 0);

  const leatherMap = tuneTex(new THREE.CanvasTexture(leatherColCanvas), true);
  leatherMap.wrapS = THREE.RepeatWrapping;
  leatherMap.wrapT = THREE.ClampToEdgeWrapping;

  const leatherRoughnessMap = tuneTex(new THREE.CanvasTexture(leatherRoughCanvas), false);
  leatherRoughnessMap.wrapS = THREE.RepeatWrapping;
  leatherRoughnessMap.wrapT = THREE.ClampToEdgeWrapping;

  const leatherAoMap = tuneTex(new THREE.CanvasTexture(leatherAoCanvas), false);
  leatherAoMap.wrapS = THREE.RepeatWrapping;
  leatherAoMap.wrapT = THREE.ClampToEdgeWrapping;

  const leatherNormalMap = buildNormalFromHeight(
    makeCanvas,
    tuneTex,
    512,
    512,
    2.6,
    THREE.RepeatWrapping,
    THREE.ClampToEdgeWrapping,
    (nx, ny) => {
      const mottle = fbmTileable(nx, ny, 19);
      const grain = smoothValueNoise(nx, ny, 72, 43);
      const pore = smoothValueNoise(nx, ny, 140, 89);
      const radialFold = Math.sin(nx * Math.PI * 16 + mottle * 2.2) * 0.14;
      const poreDip = pore < 0.24 ? -(0.24 - pore) * 1.4 : 0;
      return mottle * 0.45 + grain * 0.35 + radialFold + poreDip;
    },
  );

  // 2. Woven Coiled Straw/Grass Collar Rim (peeking between bowl & lid)
  const { canvas: wovenColCanvas, ctx: wctx } = makeCanvas(256, 128);
  const { canvas: wovenRoughCanvas, ctx: wrctx } = makeCanvas(256, 128);
  const wW = wovenColCanvas.width;
  const wH = wovenColCanvas.height;
  const wColImg = wctx.createImageData(wW, wH);
  const wRoughImg = wrctx.createImageData(wW, wH);

  for (let py = 0; py < wH; py++) {
    const ny = py / wH;
    for (let px = 0; px < wW; px++) {
      const nx = px / wW;
      // Tightly coiled grass bundles wrapped diagonally around torus minor circumference
      const wrapRidge = Math.sin((nx * 44 + ny * 3) * Math.PI * 2);
      const bundleRow = Math.sin(ny * 6 * Math.PI * 2);
      const fiberNoise = smoothValueNoise(nx, ny, 48, 121);
      const heightVal = 0.5 + wrapRidge * 0.32 + bundleRow * 0.12 + (fiberNoise - 0.5) * 0.16;

      // Pale dry straw (#d8c798) in ridges -> dark earthy reed crevice (#594624) in troughs
      const shade = Math.max(0, Math.min(1, heightVal));
      const r = 92 + shade * 126 + (fiberNoise - 0.5) * 16;
      const g = 74 + shade * 116 + (fiberNoise - 0.5) * 14;
      const b = 40 + shade * 82 + (fiberNoise - 0.5) * 10;
      const rough = 0.88 - shade * 0.12 + (fiberNoise - 0.5) * 0.06;

      const idx = (py * wW + px) * 4;
      wColImg.data[idx] = Math.max(0, Math.min(255, Math.round(r)));
      wColImg.data[idx + 1] = Math.max(0, Math.min(255, Math.round(g)));
      wColImg.data[idx + 2] = Math.max(0, Math.min(255, Math.round(b)));
      wColImg.data[idx + 3] = 255;

      const rByte = Math.max(150, Math.min(250, Math.round(rough * 255)));
      wRoughImg.data[idx] = rByte;
      wRoughImg.data[idx + 1] = rByte;
      wRoughImg.data[idx + 2] = rByte;
      wRoughImg.data[idx + 3] = 255;
    }
  }
  wctx.putImageData(wColImg, 0, 0);
  wrctx.putImageData(wRoughImg, 0, 0);

  const wovenRimMap = tuneTex(new THREE.CanvasTexture(wovenColCanvas), true);
  wovenRimMap.wrapS = THREE.RepeatWrapping;
  wovenRimMap.wrapT = THREE.RepeatWrapping;
  wovenRimMap.repeat.set(3, 1);

  const wovenRimRoughnessMap = tuneTex(new THREE.CanvasTexture(wovenRoughCanvas), false);
  wovenRimRoughnessMap.wrapS = THREE.RepeatWrapping;
  wovenRimRoughnessMap.wrapT = THREE.RepeatWrapping;
  wovenRimRoughnessMap.repeat.set(3, 1);

  const wovenRimNormalMap = buildNormalFromHeight(
    makeCanvas,
    tuneTex,
    256,
    128,
    4.2,
    THREE.RepeatWrapping,
    THREE.RepeatWrapping,
    (nx, ny) => {
      const wrapRidge = Math.sin((nx * 44 + ny * 3) * Math.PI * 2);
      const bundleRow = Math.sin(ny * 6 * Math.PI * 2);
      const fiber = smoothValueNoise(nx, ny, 48, 121);
      return 0.5 + wrapRidge * 0.35 + bundleRow * 0.14 + (fiber - 0.5) * 0.15;
    },
  );
  wovenRimNormalMap.repeat.set(3, 1);

  // 3. Raw-Hide Straps & Asymmetric Carrying Loop (pale cream/tan fibrous hide)
  const { canvas: rawColCanvas, ctx: rctx } = makeCanvas(256, 256);
  const { canvas: rawRoughCanvas, ctx: rrctx } = makeCanvas(256, 256);
  const rW = rawColCanvas.width;
  const rH = rawColCanvas.height;
  const rColImg = rctx.createImageData(rW, rH);
  const rRoughImg = rrctx.createImageData(rW, rH);

  for (let py = 0; py < rH; py++) {
    const ny = py / rH;
    // Slight darker tanned edge along strap borders (ny near 0 or 1)
    const edgeDist = Math.min(ny, 1 - ny);
    const edgeDark = edgeDist < 0.14 ? (0.14 - edgeDist) / 0.14 : 0;
    for (let px = 0; px < rW; px++) {
      const nx = px / rW;
      const mottle = fbmTileable(nx, ny, 157);
      const fibers = smoothValueNoise(nx * 0.35, ny * 2.4, 32, 203);

      let r = 228 + (mottle - 0.5) * 26 + (fibers - 0.5) * 18 - edgeDark * 34;
      let g = 211 + (mottle - 0.5) * 26 + (fibers - 0.5) * 18 - edgeDark * 36;
      let b = 166 + (mottle - 0.5) * 28 + (fibers - 0.5) * 16 - edgeDark * 36;

      const rough = Math.max(0.62, Math.min(0.92, 0.78 - (mottle - 0.5) * 0.12 + edgeDark * 0.08));
      const idx = (py * rW + px) * 4;
      rColImg.data[idx] = Math.max(0, Math.min(255, Math.round(r)));
      rColImg.data[idx + 1] = Math.max(0, Math.min(255, Math.round(g)));
      rColImg.data[idx + 2] = Math.max(0, Math.min(255, Math.round(b)));
      rColImg.data[idx + 3] = 255;

      const rByte = Math.round(rough * 255);
      rRoughImg.data[idx] = rByte;
      rRoughImg.data[idx + 1] = rByte;
      rRoughImg.data[idx + 2] = rByte;
      rRoughImg.data[idx + 3] = 255;
    }
  }
  rctx.putImageData(rColImg, 0, 0);
  rrctx.putImageData(rRoughImg, 0, 0);

  const rawhideMap = tuneTex(new THREE.CanvasTexture(rawColCanvas), true);
  rawhideMap.wrapS = THREE.RepeatWrapping;
  rawhideMap.wrapT = THREE.ClampToEdgeWrapping;

  const rawhideRoughnessMap = tuneTex(new THREE.CanvasTexture(rawRoughCanvas), false);
  rawhideRoughnessMap.wrapS = THREE.RepeatWrapping;
  rawhideRoughnessMap.wrapT = THREE.ClampToEdgeWrapping;

  const rawhideNormalMap = buildNormalFromHeight(
    makeCanvas,
    tuneTex,
    256,
    256,
    2.4,
    THREE.RepeatWrapping,
    THREE.ClampToEdgeWrapping,
    (nx, ny) => {
      const mottle = fbmTileable(nx, ny, 157);
      const fibers = smoothValueNoise(nx * 0.35, ny * 2.4, 32, 203);
      const crease = Math.sin(nx * Math.PI * 10 + mottle * 3.0) * 0.12;
      return mottle * 0.4 + fibers * 0.48 + crease;
    },
  );

  return {
    leatherMap,
    leatherNormalMap,
    leatherRoughnessMap,
    leatherAoMap,
    wovenRimMap,
    wovenRimNormalMap,
    wovenRimRoughnessMap,
    rawhideMap,
    rawhideNormalMap,
    rawhideRoughnessMap,
  };
}

export function disposeAgelgelPbrTextures(agelgel: AgelgelPbrTextures): void {
  agelgel.leatherMap.dispose();
  agelgel.leatherNormalMap.dispose();
  agelgel.leatherRoughnessMap.dispose();
  agelgel.leatherAoMap.dispose();
  agelgel.wovenRimMap.dispose();
  agelgel.wovenRimNormalMap.dispose();
  agelgel.wovenRimRoughnessMap.dispose();
  agelgel.rawhideMap.dispose();
  agelgel.rawhideNormalMap.dispose();
  agelgel.rawhideRoughnessMap.dispose();
}

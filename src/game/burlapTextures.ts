import * as THREE from 'three';

export type MakeCanvasFn = (
  logicalWidth: number,
  logicalHeight: number,
) => { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D };

export type TuneTextureFn = (
  tex: THREE.CanvasTexture,
  isColor?: boolean,
) => THREE.CanvasTexture;

export interface BurlapPbrTextures {
  albedoVariants: [THREE.CanvasTexture, THREE.CanvasTexture, THREE.CanvasTexture];
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  aoMap: THREE.CanvasTexture;
  twineMap: THREE.CanvasTexture;
  twineNormalMap: THREE.CanvasTexture;
  twineRoughnessMap: THREE.CanvasTexture;
  palletMap: THREE.CanvasTexture;
  palletNormalMap: THREE.CanvasTexture;
  palletRoughnessMap: THREE.CanvasTexture;
  palletAoMap: THREE.CanvasTexture;
}

function hash2d(x: number, y: number, seed = 13): number {
  const s = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return s - Math.floor(s);
}

function buildNormalTextureFromHeight(
  makeCanvas: MakeCanvasFn,
  tuneTex: TuneTextureFn,
  logicalSize: number,
  strength: number,
  heightFn: (nx: number, ny: number) => number,
): THREE.CanvasTexture {
  const { canvas, ctx } = makeCanvas(logicalSize, logicalSize);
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
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function drawWovenBurlapBase(
  ctx: CanvasRenderingContext2D,
  size: number,
  seed: number,
): void {
  // Base warm golden-tan to earth-brown jute backdrop
  const bg = ctx.createLinearGradient(0, 0, size, 0);
  bg.addColorStop(0.0, '#9c784a');
  bg.addColorStop(0.08, '#c29f6c');
  bg.addColorStop(0.5, '#cfb07e');
  bg.addColorStop(0.92, '#be9b68');
  bg.addColorStop(1.0, '#987347');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  // Subtle vertical underside & seam shading around circumference (v near 0 or 1 is sack bottom)
  const vShade = ctx.createLinearGradient(0, 0, 0, size);
  vShade.addColorStop(0.0, 'rgba(38, 24, 12, 0.34)');
  vShade.addColorStop(0.14, 'rgba(60, 40, 20, 0.08)');
  vShade.addColorStop(0.5, 'rgba(255, 242, 214, 0.08)');
  vShade.addColorStop(0.86, 'rgba(60, 40, 20, 0.08)');
  vShade.addColorStop(1.0, 'rgba(38, 24, 12, 0.34)');
  ctx.fillStyle = vShade;
  ctx.fillRect(0, 0, size, size);

  // Crisp cross-hatch warp & weft woven jute threads
  const step = 6;
  const cols = Math.floor(size / step);
  for (let row = 0; row < cols; row++) {
    const y = row * step;
    const weftShift = (hash2d(row, seed, 3) - 0.5) * 14;
    const weftLum = Math.round(188 + weftShift);
    ctx.fillStyle = `rgba(${weftLum}, ${Math.round(weftLum * 0.81)}, ${Math.round(weftLum * 0.54)}, 0.42)`;
    ctx.fillRect(0, y + 1, size, step - 2.2);

    // Dark trough shadow between weft picks
    ctx.fillStyle = 'rgba(48, 31, 14, 0.24)';
    ctx.fillRect(0, y + step - 1.4, size, 1.4);
  }

  for (let col = 0; col < cols; col++) {
    const x = col * step;
    const warpShift = (hash2d(col, seed, 9) - 0.5) * 18;
    const r = Math.round(206 + warpShift);
    const g = Math.round(170 + warpShift * 0.85);
    const b = Math.round(116 + warpShift * 0.65);

    for (let row = 0; row < cols; row++) {
      const y = row * step;
      const isOver = (row + col) % 2 === 0;
      if (isOver) {
        ctx.fillStyle = `rgba(${r}, ${g}, ${b}, 0.62)`;
        ctx.fillRect(x + 1, y + 0.5, step - 2.1, step - 1.2);
      } else {
        ctx.fillStyle = 'rgba(66, 44, 22, 0.22)';
        ctx.fillRect(x + 0.6, y + 0.6, step - 1.4, step - 1.4);
      }
    }
  }

  // Natural coarse jute slub fibers & golden-brown variegation
  for (let i = 0; i < 620; i++) {
    const fx = hash2d(i, 1, seed) * size;
    const fy = hash2d(i, 2, seed) * size;
    const len = 5 + hash2d(i, 3, seed) * 14;
    const horizontal = i % 2 === 0;
    ctx.fillStyle =
      i % 3 === 0
        ? 'rgba(242, 220, 178, 0.24)'
        : i % 3 === 1
          ? 'rgba(92, 62, 28, 0.22)'
          : 'rgba(155, 118, 68, 0.2)';
    if (horizontal) {
      ctx.fillRect(fx, fy, len, 1.3);
    } else {
      ctx.fillRect(fx, fy, 1.3, len);
    }
  }

  // Pinched left/right stitched end hems + coffee chaff / dust speckles near seams
  const hemW = size * 0.068;
  ctx.fillStyle = 'rgba(62, 42, 21, 0.28)';
  ctx.fillRect(0, 0, hemW, size);
  ctx.fillRect(size - hemW, 0, hemW, size);

  // Overlock cotton seam stitching along ends
  ctx.strokeStyle = 'rgba(235, 214, 178, 0.72)';
  ctx.lineWidth = 2.0;
  for (const hx of [hemW * 0.65, size - hemW * 0.65]) {
    ctx.beginPath();
    for (let y = 0; y <= size; y += 10) {
      const xOff = (y / 10) % 2 === 0 ? -4 : 4;
      if (y === 0) ctx.moveTo(hx + xOff, y);
      else ctx.lineTo(hx + xOff, y);
    }
    ctx.stroke();
  }

  // Coffee chaff & fine dust speckles along seams
  for (let i = 0; i < 240; i++) {
    const nearLeft = i % 2 === 0;
    const cx = nearLeft
      ? hash2d(i, 7, seed) * size * 0.16
      : size - hash2d(i, 8, seed) * size * 0.16;
    const cy = hash2d(i, 9, seed) * size;
    const rad = 0.8 + hash2d(i, 10, seed) * 1.9;
    ctx.fillStyle =
      i % 4 === 0 ? 'rgba(68, 42, 20, 0.28)' : 'rgba(138, 96, 52, 0.22)';
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawWovenStripeBand(
  ctx: CanvasRenderingContext2D,
  x: number,
  width: number,
  size: number,
  color: string,
  alpha = 0.74,
): void {
  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.fillRect(x, 0, width, size);
  ctx.restore();

  // Re-assert faint thread cross-hatch glint through dyed fibers so stripe never looks painted-on flat
  ctx.save();
  ctx.fillStyle = 'rgba(255, 244, 224, 0.12)';
  for (let y = 2; y < size; y += 6) {
    ctx.fillRect(x, y, width, 1.4);
  }
  ctx.restore();
}

function drawWarehouseStencilStamp(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  lines: readonly string[],
  color: string,
  withEmblem = false,
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-0.025);
  ctx.globalAlpha = 0.62;
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (withEmblem) {
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, -26, 17, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -26, 12, 0, Math.PI * 2);
    ctx.stroke();
    // Stylized coffee bean split inside circular stamp
    ctx.beginPath();
    ctx.ellipse(0, -26, 5, 8, 0.35, 0, Math.PI * 2);
    ctx.fill();
  }

  lines.forEach((line, idx) => {
    const y = (withEmblem ? 4 : -8) + idx * 18;
    ctx.font =
      idx === 0
        ? '700 13px "Arial Narrow", "Impact", sans-serif'
        : '700 11px monospace';
    ctx.fillText(line, 0, y);
  });

  // Distressed ink wear breaks matching burlap fibers
  ctx.globalCompositeOperation = 'destination-over';
  ctx.restore();

  ctx.save();
  ctx.fillStyle = 'rgba(210, 178, 128, 0.16)';
  for (let y = cy - 42; y < cy + 36; y += 5) {
    ctx.fillRect(cx - 72, y, 144, 1.3);
  }
  ctx.restore();
}

export function createBurlapPbrTextures(
  makeCanvas: MakeCanvasFn,
  tuneTex: TuneTextureFn,
): BurlapPbrTextures {
  // 1a. Burlap Variant 0: Natural Golden-Tan Twine-Bound Jute (vertical 5-sack style)
  const { canvas: cPlain, ctx: ctxPlain } = makeCanvas(512, 512);
  drawWovenBurlapBase(ctxPlain, 512, 11);
  // Subtle single faded lot stencil on front & top faces
  drawWarehouseStencilStamp(ctxPlain, 256, 132, ['ADDIS · LOT 04', '2026'], 'rgba(56, 38, 22, 0.42)', false);
  drawWarehouseStencilStamp(ctxPlain, 256, 260, ['ADDIS · LOT 04', '2026'], 'rgba(56, 38, 22, 0.42)', false);
  drawWarehouseStencilStamp(ctxPlain, 256, 388, ['ADDIS · LOT 04', '2026'], 'rgba(56, 38, 22, 0.42)', false);
  const plainMap = tuneTex(new THREE.CanvasTexture(cPlain), true);
  plainMap.wrapS = THREE.ClampToEdgeWrapping;
  plainMap.wrapT = THREE.RepeatWrapping;

  // 1b. Burlap Variant 1: Red & Blue Striped Export Sack ("ETHIOPIAN ARABICA")
  const { canvas: cRedBlue, ctx: ctxRB } = makeCanvas(512, 512);
  drawWovenBurlapBase(ctxRB, 512, 29);
  drawWovenStripeBand(ctxRB, 124, 24, 512, '#a31c24', 0.8);
  drawWovenStripeBand(ctxRB, 154, 10, 512, '#1d4ed8', 0.72);
  drawWovenStripeBand(ctxRB, 348, 10, 512, '#1d4ed8', 0.72);
  drawWovenStripeBand(ctxRB, 364, 24, 512, '#a31c24', 0.8);
  drawWarehouseStencilStamp(ctxRB, 256, 132, ['ETHIOPIAN ARABICA', 'GRADE 1 · 2026'], '#2a1c14', true);
  drawWarehouseStencilStamp(ctxRB, 256, 260, ['ETHIOPIAN ARABICA', 'GRADE 1 · 2026'], '#2a1c14', true);
  drawWarehouseStencilStamp(ctxRB, 256, 388, ['ETHIOPIAN ARABICA', 'GRADE 1 · 2026'], '#2a1c14', true);
  const redBlueMap = tuneTex(new THREE.CanvasTexture(cRedBlue), true);
  redBlueMap.wrapS = THREE.ClampToEdgeWrapping;
  redBlueMap.wrapT = THREE.RepeatWrapping;

  // 1c. Burlap Variant 2: Green-Banded Warehouse Sack ("WASHED BUNA")
  const { canvas: cGreen, ctx: ctxGr } = makeCanvas(512, 512);
  drawWovenBurlapBase(ctxGr, 512, 47);
  drawWovenStripeBand(ctxGr, 114, 28, 512, '#146b38', 0.82);
  drawWovenStripeBand(ctxGr, 148, 8, 512, '#146b38', 0.68);
  drawWovenStripeBand(ctxGr, 356, 8, 512, '#146b38', 0.68);
  drawWovenStripeBand(ctxGr, 370, 28, 512, '#146b38', 0.82);
  drawWarehouseStencilStamp(ctxGr, 256, 132, ['WASHED BUNA', 'YIRGACHEFFE · 2026'], '#134e2c', true);
  drawWarehouseStencilStamp(ctxGr, 256, 260, ['WASHED BUNA', 'YIRGACHEFFE · 2026'], '#134e2c', true);
  drawWarehouseStencilStamp(ctxGr, 256, 388, ['WASHED BUNA', 'YIRGACHEFFE · 2026'], '#134e2c', true);
  const greenMap = tuneTex(new THREE.CanvasTexture(cGreen), true);
  greenMap.wrapS = THREE.ClampToEdgeWrapping;
  greenMap.wrapT = THREE.RepeatWrapping;

  // 2. Shared Burlap Tangent-Space Normal Map
  const normalMap = buildNormalTextureFromHeight(
    makeCanvas,
    tuneTex,
    256,
    2.8,
    (nx, ny) => {
      const freq = 42 * Math.PI * 2;
      const warp = Math.sin(nx * freq);
      const weft = Math.sin(ny * freq);
      const weave = 0.55 * warp * weft + 0.25 * Math.cos(nx * freq * 0.5) + 0.2 * Math.cos(ny * freq * 0.5);
      // Stitched end seam cord ridges
      const leftSeam = Math.exp(-Math.pow((nx - 0.05) / 0.015, 2)) * 0.7;
      const rightSeam = Math.exp(-Math.pow((nx - 0.95) / 0.015, 2)) * 0.7;
      // Micro fiber grit
      const grit = (hash2d(Math.floor(nx * 256), Math.floor(ny * 256), 5) - 0.5) * 0.35;
      return weave + leftSeam + rightSeam + grit;
    },
  );

  // 3. Shared Burlap Roughness Map (0.83 - 0.96 linear matte fiber response)
  const { canvas: cRough, ctx: ctxRough } = makeCanvas(256, 256);
  ctxRough.fillStyle = 'rgb(226, 226, 226)'; // ~0.886 base matte jute
  ctxRough.fillRect(0, 0, 256, 256);
  for (let py = 0; py < 256; py += 3) {
    for (let px = 0; px < 256; px += 3) {
      const over = ((px + py) / 3) % 2 === 0;
      const v = over
        ? 214 + Math.floor(hash2d(px, py, 2) * 14) // ~0.84 - 0.89 on crown threads
        : 234 + Math.floor(hash2d(px, py, 4) * 12); // ~0.92 - 0.96 in weave crevices
      ctxRough.fillStyle = `rgb(${v},${v},${v})`;
      ctxRough.fillRect(px, py, 3, 3);
    }
  }
  // Dustier seams at ends (~0.95)
  ctxRough.fillStyle = 'rgba(244, 244, 244, 0.75)';
  ctxRough.fillRect(0, 0, 18, 256);
  ctxRough.fillRect(238, 0, 18, 256);
  const roughnessMap = tuneTex(new THREE.CanvasTexture(cRough), false);
  roughnessMap.wrapS = THREE.ClampToEdgeWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;

  // 4. Shared Burlap Crevice Ambient Occlusion Map (uv2 contact shading)
  const { canvas: cAo, ctx: ctxAo } = makeCanvas(256, 256);
  ctxAo.fillStyle = '#f5f5f5';
  ctxAo.fillRect(0, 0, 256, 256);
  // Darken bottom contact underside (v near 0 or 1) and pinched left/right ends
  const aoVert = ctxAo.createLinearGradient(0, 0, 0, 256);
  aoVert.addColorStop(0.0, 'rgba(65, 65, 65, 0.85)');
  aoVert.addColorStop(0.14, 'rgba(180, 180, 180, 0.35)');
  aoVert.addColorStop(0.5, 'rgba(255, 255, 255, 0.0)');
  aoVert.addColorStop(0.86, 'rgba(180, 180, 180, 0.35)');
  aoVert.addColorStop(1.0, 'rgba(65, 65, 65, 0.85)');
  ctxAo.fillStyle = aoVert;
  ctxAo.fillRect(0, 0, 256, 256);

  const aoEnds = ctxAo.createLinearGradient(0, 0, 256, 0);
  aoEnds.addColorStop(0.0, 'rgba(85, 85, 85, 0.8)');
  aoEnds.addColorStop(0.09, 'rgba(255, 255, 255, 0.0)');
  aoEnds.addColorStop(0.91, 'rgba(255, 255, 255, 0.0)');
  aoEnds.addColorStop(1.0, 'rgba(85, 85, 85, 0.8)');
  ctxAo.fillStyle = aoEnds;
  ctxAo.fillRect(0, 0, 256, 256);

  // Subtle waist twine cinch occlusion band around u = 0.36
  const cinchGrad = ctxAo.createLinearGradient(76, 0, 108, 0);
  cinchGrad.addColorStop(0.0, 'rgba(255, 255, 255, 0.0)');
  cinchGrad.addColorStop(0.5, 'rgba(92, 92, 92, 0.58)');
  cinchGrad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  ctxAo.fillStyle = cinchGrad;
  ctxAo.fillRect(76, 0, 32, 256);

  const aoMap = tuneTex(new THREE.CanvasTexture(cAo), false);
  aoMap.wrapS = THREE.ClampToEdgeWrapping;
  aoMap.wrapT = THREE.RepeatWrapping;

  // 5. Braided Sisal / Hemp Twine PBR Maps (albedo, normal, matte roughness)
  const { canvas: cTwine, ctx: ctxTw } = makeCanvas(256, 256);
  ctxTw.fillStyle = '#b48f56';
  ctxTw.fillRect(0, 0, 256, 256);
  for (let i = -256; i < 512; i += 14) {
    ctxTw.strokeStyle = i % 28 === 0 ? 'rgba(235, 210, 162, 0.55)' : 'rgba(92, 62, 28, 0.58)';
    ctxTw.lineWidth = 6;
    ctxTw.beginPath();
    ctxTw.moveTo(i, 0);
    ctxTw.lineTo(i + 256, 256);
    ctxTw.stroke();
  }
  for (let i = 0; i < 360; i++) {
    ctxTw.fillStyle = i % 2 === 0 ? 'rgba(246, 229, 190, 0.25)' : 'rgba(72, 48, 22, 0.22)';
    ctxTw.fillRect(hash2d(i, 1, 77) * 256, hash2d(i, 2, 77) * 256, 10, 1.4);
  }
  const twineMap = tuneTex(new THREE.CanvasTexture(cTwine), true);
  twineMap.wrapS = THREE.RepeatWrapping;
  twineMap.wrapT = THREE.RepeatWrapping;
  twineMap.repeat.set(6, 1);

  const twineNormalMap = buildNormalTextureFromHeight(
    makeCanvas,
    tuneTex,
    128,
    3.2,
    (nx, ny) => {
      const twist = Math.sin((nx * 6 + ny * 3) * Math.PI * 2);
      const fiber = Math.sin((nx * 18 - ny * 9) * Math.PI * 2) * 0.25;
      return twist + fiber;
    },
  );
  twineNormalMap.wrapS = THREE.RepeatWrapping;
  twineNormalMap.wrapT = THREE.RepeatWrapping;
  twineNormalMap.repeat.set(6, 1);

  const { canvas: cTwRough, ctx: ctxTwR } = makeCanvas(128, 128);
  ctxTwR.fillStyle = 'rgb(236, 236, 236)'; // ~0.925 fibrous matte hemp
  ctxTwR.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 420; i++) {
    const v = 220 + Math.floor(hash2d(i, 3, 61) * 26); // 0.86 - 0.96
    ctxTwR.fillStyle = `rgb(${v},${v},${v})`;
    ctxTwR.fillRect((i * 19) % 128, (i * 37) % 128, 6, 2);
  }
  const twineRoughnessMap = tuneTex(new THREE.CanvasTexture(cTwRough), false);
  twineRoughnessMap.wrapS = THREE.RepeatWrapping;
  twineRoughnessMap.wrapT = THREE.RepeatWrapping;
  twineRoughnessMap.repeat.set(6, 1);

  // 6. Weathered Slatted Wooden Pallet PBR Maps (albedo, normal, roughness, AO)
  const { canvas: cPal, ctx: ctxPal } = makeCanvas(512, 512);
  ctxPal.fillStyle = '#7e603f';
  ctxPal.fillRect(0, 0, 512, 512);

  // Sun-faded wood grain streaks & moisture discoloration
  for (let row = 0; row < 256; row++) {
    const y = row * 2;
    const tone = (hash2d(row, 4, 88) - 0.5) * 26;
    const r = Math.round(126 + tone);
    const g = Math.round(97 + tone * 0.8);
    const b = Math.round(64 + tone * 0.55);
    ctxPal.fillStyle = `rgba(${r},${g},${b},0.62)`;
    ctxPal.fillRect(0, y, 512, 2);
  }
  // Moisture staining along plank edges & weathered knots
  const edgeStainL = ctxPal.createLinearGradient(0, 0, 96, 0);
  edgeStainL.addColorStop(0, 'rgba(42, 28, 16, 0.52)');
  edgeStainL.addColorStop(1, 'rgba(42, 28, 16, 0)');
  ctxPal.fillStyle = edgeStainL;
  ctxPal.fillRect(0, 0, 96, 512);
  const edgeStainR = ctxPal.createLinearGradient(416, 0, 512, 0);
  edgeStainR.addColorStop(0, 'rgba(42, 28, 16, 0)');
  edgeStainR.addColorStop(1, 'rgba(42, 28, 16, 0.52)');
  ctxPal.fillStyle = edgeStainR;
  ctxPal.fillRect(416, 0, 96, 512);

  // Recessed iron nail heads with subtle dark rust/tannin stain halos at stringer intersections
  const nailXs = [44, 256, 468];
  const nailYs = [42, 128, 214, 298, 384, 470];
  for (const nx of nailXs) {
    for (const ny of nailYs) {
      for (const offset of [-10, 10]) {
        const rg = ctxPal.createRadialGradient(nx, ny + offset, 1, nx, ny + offset, 9);
        rg.addColorStop(0, '#30241c');
        rg.addColorStop(0.35, 'rgba(54, 34, 20, 0.72)');
        rg.addColorStop(1, 'rgba(54, 34, 20, 0)');
        ctxPal.fillStyle = rg;
        ctxPal.beginPath();
        ctxPal.arc(nx, ny + offset, 9, 0, Math.PI * 2);
        ctxPal.fill();

        ctxPal.fillStyle = '#474340';
        ctxPal.beginPath();
        ctxPal.arc(nx, ny + offset, 2.8, 0, Math.PI * 2);
        ctxPal.fill();
      }
    }
  }
  const palletMap = tuneTex(new THREE.CanvasTexture(cPal), true);
  palletMap.wrapS = THREE.RepeatWrapping;
  palletMap.wrapT = THREE.RepeatWrapping;

  const palletNormalMap = buildNormalTextureFromHeight(
    makeCanvas,
    tuneTex,
    256,
    2.4,
    (nx, ny) => {
      const grain =
        Math.sin(ny * 84 * Math.PI) * 0.35 +
        Math.sin((ny * 26 + nx * 1.4) * Math.PI * 2) * 0.25;
      const noise = (hash2d(Math.floor(nx * 256), Math.floor(ny * 256), 17) - 0.5) * 0.3;
      // Nail dimples at matching normalized coords
      let nail = 0;
      for (const nux of [44 / 512, 256 / 512, 468 / 512]) {
        for (const nuy of [42 / 512, 128 / 512, 214 / 512, 298 / 512, 384 / 512, 470 / 512]) {
          const d = Math.hypot(nx - nux, ny - nuy);
          if (d < 0.022) nail -= (1 - d / 0.022) * 0.85;
        }
      }
      return grain + noise + nail;
    },
  );
  palletNormalMap.wrapS = THREE.RepeatWrapping;
  palletNormalMap.wrapT = THREE.RepeatWrapping;

  const { canvas: cPalRough, ctx: ctxPR } = makeCanvas(256, 256);
  ctxPR.fillStyle = 'rgb(220, 220, 220)'; // ~0.86 weathered matte timber
  ctxPR.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 2) {
    const v = 205 + Math.floor(hash2d(y, 1, 91) * 34); // 0.80 - 0.94
    ctxPR.fillStyle = `rgb(${v},${v},${v})`;
    ctxPR.fillRect(0, y, 256, 2);
  }
  const palletRoughnessMap = tuneTex(new THREE.CanvasTexture(cPalRough), false);
  palletRoughnessMap.wrapS = THREE.RepeatWrapping;
  palletRoughnessMap.wrapT = THREE.RepeatWrapping;

  // Pallet contact AO: darkens where bottom burlap sacks press onto top slats
  const { canvas: cPalAo, ctx: ctxPA } = makeCanvas(256, 256);
  ctxPA.fillStyle = '#e4e4e4';
  ctxPA.fillRect(0, 0, 256, 256);
  const aoContact = ctxPA.createRadialGradient(128, 128, 22, 128, 128, 118);
  aoContact.addColorStop(0, 'rgba(68, 68, 68, 0.78)');
  aoContact.addColorStop(0.7, 'rgba(110, 110, 110, 0.45)');
  aoContact.addColorStop(1, 'rgba(220, 220, 220, 0.0)');
  ctxPA.fillStyle = aoContact;
  ctxPA.fillRect(0, 0, 256, 256);
  const palletAoMap = tuneTex(new THREE.CanvasTexture(cPalAo), false);
  palletAoMap.wrapS = THREE.ClampToEdgeWrapping;
  palletAoMap.wrapT = THREE.ClampToEdgeWrapping;

  return {
    albedoVariants: [plainMap, redBlueMap, greenMap],
    normalMap,
    roughnessMap,
    aoMap,
    twineMap,
    twineNormalMap,
    twineRoughnessMap,
    palletMap,
    palletNormalMap,
    palletRoughnessMap,
    palletAoMap,
  };
}

export function disposeBurlapPbrTextures(bundle: BurlapPbrTextures): void {
  bundle.albedoVariants.forEach((t) => t.dispose());
  bundle.normalMap.dispose();
  bundle.roughnessMap.dispose();
  bundle.aoMap.dispose();
  bundle.twineMap.dispose();
  bundle.twineNormalMap.dispose();
  bundle.twineRoughnessMap.dispose();
  bundle.palletMap.dispose();
  bundle.palletNormalMap.dispose();
  bundle.palletRoughnessMap.dispose();
  bundle.palletAoMap.dispose();
}

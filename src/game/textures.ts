import * as THREE from 'three';
import {
  createBurlapPbrTextures,
  disposeBurlapPbrTextures,
  type BurlapPbrTextures,
} from './burlapTextures';
import {
  createAgelgelPbrTextures,
  disposeAgelgelPbrTextures,
  type AgelgelPbrTextures,
} from './agelgelTextures';

export interface WorldTextures {
  roadMap: THREE.CanvasTexture;
  roadBump: THREE.CanvasTexture;
  outerRoadMap: THREE.CanvasTexture;
  crosswalkMap: THREE.CanvasTexture;
  corridorWalkMap: THREE.CanvasTexture;
  grassMap: THREE.CanvasTexture;
  modernGlassMap: THREE.CanvasTexture;
  modernGlassEmissiveMap: THREE.CanvasTexture;
  modernBalconyMap: THREE.CanvasTexture;
  modernBalconyEmissiveMap: THREE.CanvasTexture;
  lampGlowMap: THREE.CanvasTexture;
  moonGlowMap: THREE.CanvasTexture;
  tibebMap: THREE.CanvasTexture;
  royalTibebMap: THREE.CanvasTexture;
  kemisTibebMap: THREE.CanvasTexture;
  shemmaMap: THREE.CanvasTexture;
  abebeLinenMap: THREE.CanvasTexture;
  abebeChestBibMap: THREE.CanvasTexture;
  abebeChestBibBump: THREE.CanvasTexture;
  abebeChestBibMetal: THREE.CanvasTexture;
  abebeCuffMap: THREE.CanvasTexture;
  abebeCuffBump: THREE.CanvasTexture;
  abebeCuffMetal: THREE.CanvasTexture;
  abebeWatchDialMap: THREE.CanvasTexture;
  plasterMap: THREE.CanvasTexture;
  siniCupMap: THREE.CanvasTexture;
  siniCupBump: THREE.CanvasTexture;
  rekebotHoneyWoodMap: THREE.CanvasTexture;
  rekebotMahoganyWoodMap: THREE.CanvasTexture;
  rekebotGlowMap: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  bajajBodyMap: THREE.CanvasTexture;
  bajajMaskMap: THREE.CanvasTexture;
  bajajCanvasMap: THREE.CanvasTexture;
  bajajCanvasBump: THREE.CanvasTexture;
  bajajHeadlightMap: THREE.CanvasTexture;
  bajajBlinkerMap: THREE.CanvasTexture;
  bajajWindshieldMap: THREE.CanvasTexture;
  bajajTireTreadMap: THREE.CanvasTexture;
  bajajRimMap: THREE.CanvasTexture;
  shoeTreadMap: THREE.CanvasTexture;
  shoeTreadBump: THREE.CanvasTexture;
  abebeShoeLeatherMap: THREE.CanvasTexture;
  abebeShoeLeatherBump: THREE.CanvasTexture;
  abebeShoeSuedeMap: THREE.CanvasTexture;
  abebeShoeTibebMap: THREE.CanvasTexture;
  abebeShoeEyestayMap: THREE.CanvasTexture;
  abebeShoeToePerfMap: THREE.CanvasTexture;
  abebeShoeTongueMap: THREE.CanvasTexture;
  abebeShoeFlagTabMap: THREE.CanvasTexture;
  abebeShoeSoleMap: THREE.CanvasTexture;
  abebeShoeSoleBump: THREE.CanvasTexture;
  abebeStreetFleeceMap: THREE.CanvasTexture;
  abebeStreetFleeceBump: THREE.CanvasTexture;
  abebeStreetTibebMap: THREE.CanvasTexture;
  abebeStreetTibebBump: THREE.CanvasTexture;
  abebeStreetShoeLeatherMap: THREE.CanvasTexture;
  abebeStreetShoeTongueMap: THREE.CanvasTexture;
  abebeStreetShoeSoleMap: THREE.CanvasTexture;
  abebePlumLinenMap: THREE.CanvasTexture;
  abebePlumLinenBump: THREE.CanvasTexture;
  abebePlumTibebMap: THREE.CanvasTexture;
  abebePlumTibebBump: THREE.CanvasTexture;
  abebePlumStoleMap: THREE.CanvasTexture;
  abebePlumShoeLeatherMap: THREE.CanvasTexture;
  abebePlumShoeSuedeMap: THREE.CanvasTexture;
  abebePlumShoeTongueMap: THREE.CanvasTexture;
  abebePlumShoeSoleMap: THREE.CanvasTexture;
  wovenArchMaps: [
    THREE.CanvasTexture,
    THREE.CanvasTexture,
    THREE.CanvasTexture,
    THREE.CanvasTexture,
  ];
  wovenArchMedallionMaps: [
    THREE.CanvasTexture,
    THREE.CanvasTexture,
    THREE.CanvasTexture,
    THREE.CanvasTexture,
  ];
  wovenArchCoilBump: THREE.CanvasTexture;
  sefedPowerUpMap: THREE.CanvasTexture;
  sefedPowerUpBump: THREE.CanvasTexture;
  burlap: BurlapPbrTextures;
  agelgel: AgelgelPbrTextures;
}

export function createWorldTextures(maxAnisotropy: number, textureScale = 1): WorldTextures {
  const safeTexScale = Math.max(0.5, Math.min(1, Number.isFinite(textureScale) ? textureScale : 1));
  const makeCanvas = (
    logicalWidth: number,
    logicalHeight: number,
  ): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } => {
    const scale = logicalWidth >= 256 || logicalHeight >= 256 ? safeTexScale : 1;
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(64, Math.round(logicalWidth * scale));
    canvas.height = Math.max(64, Math.round(logicalHeight * scale));
    const ctx = canvas.getContext('2d')!;
    if (scale !== 1) {
      ctx.scale(canvas.width / logicalWidth, canvas.height / logicalHeight);
    }
    return { canvas, ctx };
  };

  // 1. Addis Ababa Corridor 3-lane asphalt with black-and-white painted curbs & crisp white lane markings
  const { canvas: roadCanvas, ctx: rctx } = makeCanvas(512, 512);

  rctx.fillStyle = '#2b2f36';
  rctx.fillRect(0, 0, 512, 512);

  // Subtle asphalt aggregate micro-texture
  for (let i = 0; i < 2200; i++) {
    const x = (i * 73) % 512;
    const y = (i * 139) % 512;
    rctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.045)' : 'rgba(10,12,16,0.16)';
    rctx.fillRect(x, y, 2, 2);
  }

  // Signature Addis black-and-white striped curbs along both edges (like Bole / Meskel Ave)
  for (let y = 0; y < 512; y += 64) {
    rctx.fillStyle = '#f1f5f9';
    rctx.fillRect(0, y, 24, 32);
    rctx.fillRect(488, y, 24, 32);
    rctx.fillStyle = '#1e242b';
    rctx.fillRect(0, y + 32, 24, 32);
    rctx.fillRect(488, y + 32, 24, 32);
  }

  // Crisp yellow-gold edge line next to curb (from photos 1 & 5)
  rctx.fillStyle = '#eab308';
  rctx.fillRect(28, 0, 5, 512);
  rctx.fillRect(479, 0, 5, 512);

  // Crisp white dashed lane dividers separating 3 running lanes
  rctx.fillStyle = '#f8fafc';
  const laneLine1 = Math.floor(512 * 0.34);
  const laneLine2 = Math.floor(512 * 0.66);
  for (let y = 14; y < 512; y += 64) {
    rctx.fillRect(laneLine1 - 4, y, 8, 34);
    rctx.fillRect(laneLine2 - 4, y, 8, 34);
  }

  // Faint forward directional lane arrows like real Bole boulevard
  rctx.fillStyle = 'rgba(248, 250, 252, 0.42)';
  [92, 256, 420].forEach((cx) => {
    rctx.fillRect(cx - 4, 210, 8, 42);
    rctx.beginPath();
    rctx.moveTo(cx, 186);
    rctx.lineTo(cx - 14, 214);
    rctx.lineTo(cx + 14, 214);
    rctx.closePath();
    rctx.fill();
  });

  const roadMap = new THREE.CanvasTexture(roadCanvas);
  roadMap.colorSpace = THREE.SRGBColorSpace;
  roadMap.wrapS = THREE.RepeatWrapping;
  roadMap.wrapT = THREE.RepeatWrapping;
  roadMap.repeat.set(1, 2.2);
  roadMap.anisotropy = maxAnisotropy;

  // Road bump map
  const { canvas: bumpCanvas, ctx: bctx } = makeCanvas(256, 256);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1200; i++) {
    const v = 105 + ((i * 37) % 50);
    bctx.fillStyle = `rgb(${v},${v},${v})`;
    bctx.fillRect((i * 53) % 256, (i * 97) % 256, 2, 2);
  }
  const roadBump = new THREE.CanvasTexture(bumpCanvas);
  roadBump.wrapS = THREE.RepeatWrapping;
  roadBump.wrapT = THREE.RepeatWrapping;
  roadBump.repeat.set(1, 2.2);

  // 1b. Outer Parallel Avenue Lane asphalt (for background moving vehicles)
  const { canvas: outerCanvas, ctx: octx } = makeCanvas(256, 256);
  octx.fillStyle = '#363a41';
  octx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 700; i++) {
    octx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(10,12,16,0.14)';
    octx.fillRect((i * 43) % 256, (i * 71) % 256, 2, 2);
  }
  // Black-and-white inner median curb + white dashed lane divider
  for (let y = 0; y < 256; y += 32) {
    octx.fillStyle = y % 64 === 0 ? '#f1f5f9' : '#1e242b';
    octx.fillRect(0, y, 14, 32);
    octx.fillRect(242, y, 14, 32);
  }
  octx.fillStyle = '#eab308';
  octx.fillRect(16, 0, 4, 256);
  octx.fillRect(236, 0, 4, 256);
  octx.fillStyle = '#f8fafc';
  for (let y = 12; y < 256; y += 48) {
    octx.fillRect(126, y, 4, 24);
  }
  const outerRoadMap = new THREE.CanvasTexture(outerCanvas);
  outerRoadMap.colorSpace = THREE.SRGBColorSpace;
  outerRoadMap.wrapS = THREE.RepeatWrapping;
  outerRoadMap.wrapT = THREE.RepeatWrapping;
  outerRoadMap.repeat.set(1, 3);
  outerRoadMap.anisotropy = maxAnisotropy;

  // 1c. Periodic White Zebra Crosswalk strip texture
  const { canvas: cwCanvas, ctx: cw } = makeCanvas(512, 128);
  cw.clearRect(0, 0, 512, 128);
  cw.fillStyle = 'rgba(248, 250, 252, 0.9)';
  for (let x = 28; x < 484; x += 46) {
    cw.fillRect(x, 12, 26, 104);
  }
  const crosswalkMap = new THREE.CanvasTexture(cwCanvas);
  crosswalkMap.colorSpace = THREE.SRGBColorSpace;
  crosswalkMap.anisotropy = maxAnisotropy;

  // 1d. Addis Corridor Terracotta Bike Lane + Patterned Stone Promenade Sidewalk
  const { canvas: walkCanvas, ctx: wctx } = makeCanvas(512, 512);
  // Left third (0..176): Painted terracotta/burgundy bike path (photos 1, 3, 4, 5)
  wctx.fillStyle = '#8b4442';
  wctx.fillRect(0, 0, 176, 512);
  wctx.fillStyle = '#f8fafc';
  wctx.fillRect(8, 0, 6, 512);
  wctx.fillRect(166, 0, 6, 512);
  // Subtle bike path arrow + circle markings
  wctx.fillStyle = 'rgba(248, 250, 252, 0.72)';
  wctx.fillRect(85, 190, 6, 36);
  wctx.beginPath();
  wctx.moveTo(88, 168);
  wctx.lineTo(74, 192);
  wctx.lineTo(102, 192);
  wctx.closePath();
  wctx.fill();
  wctx.strokeStyle = 'rgba(248, 250, 252, 0.72)';
  wctx.lineWidth = 4;
  wctx.beginPath();
  wctx.arc(70, 320, 12, 0, Math.PI * 2);
  wctx.arc(106, 320, 12, 0, Math.PI * 2);
  wctx.stroke();

  // Right two-thirds (176..512): Patterned stone tiles + yellow tactile strip (photo 4)
  wctx.fillStyle = '#cfc7ba';
  wctx.fillRect(176, 0, 336, 512);
  for (let y = 0; y < 512; y += 32) {
    for (let x = 176; x < 512; x += 32) {
      const shade = ((x + y) / 32) % 3 === 0 ? '#dbd4c8' : ((x + y) / 32) % 3 === 1 ? '#c3baa9' : '#cfc7ba';
      wctx.fillStyle = shade;
      wctx.fillRect(x + 1, y + 1, 30, 30);
    }
  }
  // Tactile yellow pedestrian strip
  wctx.fillStyle = '#d9b54a';
  wctx.fillRect(232, 0, 22, 512);

  const corridorWalkMap = new THREE.CanvasTexture(walkCanvas);
  corridorWalkMap.colorSpace = THREE.SRGBColorSpace;
  corridorWalkMap.wrapS = THREE.RepeatWrapping;
  corridorWalkMap.wrapT = THREE.RepeatWrapping;
  corridorWalkMap.repeat.set(1, 3.5);
  corridorWalkMap.anisotropy = maxAnisotropy;

  // 1e. Manicured Corridor Grass Verge texture
  const { canvas: grassCanvas, ctx: gctx } = makeCanvas(256, 256);
  gctx.fillStyle = '#437c34';
  gctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1400; i++) {
    gctx.fillStyle = i % 3 === 0 ? 'rgba(134,239,172,0.12)' : 'rgba(20,56,16,0.18)';
    gctx.fillRect((i * 31) % 256, (i * 67) % 256, 3, 5);
  }
  const grassMap = new THREE.CanvasTexture(grassCanvas);
  grassMap.colorSpace = THREE.SRGBColorSpace;
  grassMap.wrapS = THREE.RepeatWrapping;
  grassMap.wrapT = THREE.RepeatWrapping;
  grassMap.repeat.set(1, 4);
  grassMap.anisotropy = maxAnisotropy;

  // 1f. Modern Addis Glass Curtain Wall texture (CBE Tower / Bole / Kazanchis office high-rises)
  const { canvas: glassCanvas, ctx: glctx } = makeCanvas(256, 512);
  const glGrad = glctx.createLinearGradient(0, 0, 0, 512);
  glGrad.addColorStop(0, '#366996');
  glGrad.addColorStop(0.5, '#4b86b4');
  glGrad.addColorStop(1, '#264666');
  glctx.fillStyle = glGrad;
  glctx.fillRect(0, 0, 256, 512);

  // Subtle floor mullions + sky reflection bands
  for (let y = 0; y < 512; y += 32) {
    glctx.fillStyle = '#1e354d';
    glctx.fillRect(0, y, 256, 4);
    glctx.fillStyle = 'rgba(224, 242, 254, 0.18)';
    glctx.fillRect(0, y + 6, 256, 8);
  }
  for (let x = 0; x < 256; x += 32) {
    glctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
    glctx.fillRect(x, 0, 3, 512);
  }
  const modernGlassMap = new THREE.CanvasTexture(glassCanvas);
  modernGlassMap.colorSpace = THREE.SRGBColorSpace;
  modernGlassMap.wrapS = THREE.RepeatWrapping;
  modernGlassMap.wrapT = THREE.RepeatWrapping;
  modernGlassMap.anisotropy = maxAnisotropy;

  // 1f-night. Matching emissive window grid for lit Addis office glass high-rises
  const { canvas: glassEmCanvas, ctx: gectx } = makeCanvas(256, 512);
  gectx.fillStyle = '#000000';
  gectx.fillRect(0, 0, 256, 512);
  let winSeed = 1337;
  const nextRand = () => {
    winSeed = (winSeed * 16807) % 2147483647;
    return (winSeed - 1) / 2147483646;
  };
  for (let y = 0; y < 512; y += 32) {
    for (let x = 0; x < 256; x += 32) {
      const litRoll = nextRand();
      if (litRoll > 0.34) {
        const tintRoll = nextRand();
        gectx.fillStyle =
          tintRoll > 0.62 ? '#fde68a' : tintRoll > 0.25 ? '#fbbf24' : '#bfdbfe';
        gectx.fillRect(x + 4, y + 7, 24, 18);
        // Subtle brighter interior core
        gectx.fillStyle = tintRoll > 0.25 ? 'rgba(255,251,235,0.45)' : 'rgba(240,249,255,0.42)';
        gectx.fillRect(x + 8, y + 9, 16, 10);
      }
    }
  }
  const modernGlassEmissiveMap = new THREE.CanvasTexture(glassEmCanvas);
  modernGlassEmissiveMap.colorSpace = THREE.SRGBColorSpace;
  modernGlassEmissiveMap.wrapS = THREE.RepeatWrapping;
  modernGlassEmissiveMap.wrapT = THREE.RepeatWrapping;
  modernGlassEmissiveMap.anisotropy = maxAnisotropy;

  // 1g. Addis Multi-Story Concrete & Recessed Balcony Facade texture (matching photos 1 & 2)
  const { canvas: balcCanvas, ctx: blctx } = makeCanvas(256, 512);
  blctx.fillStyle = '#d4d1c9';
  blctx.fillRect(0, 0, 256, 512);
  for (let floor = 0; floor < 8; floor++) {
    const fy = floor * 64;
    // Floor slab band
    blctx.fillStyle = '#bdb8ae';
    blctx.fillRect(0, fy, 256, 12);
    // Window / recessed balcony bays
    for (let bay = 0; bay < 4; bay++) {
      const bx = 12 + bay * 62;
      blctx.fillStyle = '#1b2838';
      blctx.fillRect(bx, fy + 18, 44, 34);
      // Subtle night sheen in glass
      blctx.fillStyle = 'rgba(148, 197, 253, 0.16)';
      blctx.fillRect(bx + 4, fy + 21, 16, 26);
      // Balcony rail accent
      blctx.fillStyle = '#475569';
      blctx.fillRect(bx - 2, fy + 44, 48, 5);
    }
  }
  const modernBalconyMap = new THREE.CanvasTexture(balcCanvas);
  modernBalconyMap.colorSpace = THREE.SRGBColorSpace;
  modernBalconyMap.wrapS = THREE.RepeatWrapping;
  modernBalconyMap.wrapT = THREE.RepeatWrapping;
  modernBalconyMap.anisotropy = maxAnisotropy;

  // 1g-night. Matching emissive apartment balcony windows
  const { canvas: balcEmCanvas, ctx: bectx } = makeCanvas(256, 512);
  bectx.fillStyle = '#000000';
  bectx.fillRect(0, 0, 256, 512);
  for (let floor = 0; floor < 8; floor++) {
    const fy = floor * 64;
    for (let bay = 0; bay < 4; bay++) {
      const bx = 12 + bay * 62;
      if (nextRand() > 0.3) {
        const warm = nextRand() > 0.22;
        bectx.fillStyle = warm ? (nextRand() > 0.5 ? '#fde047' : '#f59e0b') : '#bae6fd';
        bectx.fillRect(bx + 2, fy + 20, 40, 24);
        bectx.fillStyle = warm ? 'rgba(255,251,235,0.45)' : 'rgba(240,249,255,0.35)';
        bectx.fillRect(bx + 8, fy + 23, 28, 12);
      }
    }
  }
  const modernBalconyEmissiveMap = new THREE.CanvasTexture(balcEmCanvas);
  modernBalconyEmissiveMap.colorSpace = THREE.SRGBColorSpace;
  modernBalconyEmissiveMap.wrapS = THREE.RepeatWrapping;
  modernBalconyEmissiveMap.wrapT = THREE.RepeatWrapping;
  modernBalconyEmissiveMap.anisotropy = maxAnisotropy;

  // 2. Authentic Ethiopian Tibeb geometric diamond border
  const { canvas: tibebCanvas, ctx: tctx } = makeCanvas(256, 128);
  tctx.fillStyle = '#f8f2e4';
  tctx.fillRect(0, 0, 256, 128);

  // Top & bottom tri-color woven stripes
  tctx.fillStyle = '#15803d';
  tctx.fillRect(0, 8, 256, 12);
  tctx.fillStyle = '#eab308';
  tctx.fillRect(0, 22, 256, 10);
  tctx.fillStyle = '#b91c1c';
  tctx.fillRect(0, 34, 256, 10);

  tctx.fillStyle = '#b91c1c';
  tctx.fillRect(0, 84, 256, 10);
  tctx.fillStyle = '#eab308';
  tctx.fillRect(0, 96, 256, 10);
  tctx.fillStyle = '#15803d';
  tctx.fillRect(0, 108, 256, 12);

  // Central diamond motif
  for (let x = 16; x < 256; x += 32) {
    tctx.fillStyle = '#1e293b';
    tctx.beginPath();
    tctx.moveTo(x, 48);
    tctx.lineTo(x + 14, 64);
    tctx.lineTo(x, 80);
    tctx.lineTo(x - 14, 64);
    tctx.closePath();
    tctx.fill();

    tctx.fillStyle = '#f59e0b';
    tctx.beginPath();
    tctx.moveTo(x, 54);
    tctx.lineTo(x + 7, 64);
    tctx.lineTo(x, 74);
    tctx.lineTo(x - 7, 64);
    tctx.closePath();
    tctx.fill();
  }

  const tibebMap = new THREE.CanvasTexture(tibebCanvas);
  tibebMap.colorSpace = THREE.SRGBColorSpace;
  tibebMap.wrapS = THREE.RepeatWrapping;
  tibebMap.wrapT = THREE.RepeatWrapping;
  tibebMap.anisotropy = maxAnisotropy;

  // 2b. Royal Habesha Men's Embroidery (gold, emerald, crimson Meskel lattice)
  const { canvas: royalCanvas, ctx: rt } = makeCanvas(256, 256);
  rt.fillStyle = '#14532d';
  rt.fillRect(0, 0, 256, 256);

  rt.fillStyle = '#f59e0b';
  rt.fillRect(0, 0, 24, 256);
  rt.fillRect(232, 0, 24, 256);
  rt.fillStyle = '#b91c1c';
  rt.fillRect(24, 0, 14, 256);
  rt.fillRect(218, 0, 14, 256);
  rt.fillStyle = '#fde047';
  rt.fillRect(38, 0, 8, 256);
  rt.fillRect(210, 0, 8, 256);

  for (let y = 24; y < 256; y += 44) {
    rt.fillStyle = '#faf5e8';
    rt.beginPath();
    rt.moveTo(128, y - 16);
    rt.lineTo(176, y);
    rt.lineTo(128, y + 16);
    rt.lineTo(80, y);
    rt.closePath();
    rt.fill();

    rt.fillStyle = '#eab308';
    rt.beginPath();
    rt.moveTo(128, y - 10);
    rt.lineTo(160, y);
    rt.lineTo(128, y + 10);
    rt.lineTo(96, y);
    rt.closePath();
    rt.fill();

    rt.fillStyle = '#991b1b';
    rt.fillRect(124, y - 7, 8, 14);
    rt.fillRect(117, y - 3, 22, 6);
  }

  const royalTibebMap = new THREE.CanvasTexture(royalCanvas);
  royalTibebMap.colorSpace = THREE.SRGBColorSpace;
  royalTibebMap.wrapS = THREE.RepeatWrapping;
  royalTibebMap.wrapT = THREE.RepeatWrapping;
  royalTibebMap.anisotropy = maxAnisotropy;

  // 2b-ii. Vibrant multi-color Kemis & Netela Tibeb embroidery
  const { canvas: kemisCanvas, ctx: kc } = makeCanvas(256, 256);
  kc.fillStyle = '#181412';
  kc.fillRect(0, 0, 256, 256);

  kc.fillStyle = '#d97706';
  kc.fillRect(10, 0, 236, 256);
  kc.fillStyle = '#b91c1c';
  kc.fillRect(22, 0, 212, 256);
  kc.fillStyle = '#0f766e';
  kc.fillRect(38, 0, 180, 256);

  for (let y = 16; y < 256; y += 32) {
    kc.fillStyle = '#facc15';
    kc.beginPath();
    kc.moveTo(128, y - 14);
    kc.lineTo(196, y);
    kc.lineTo(128, y + 14);
    kc.lineTo(60, y);
    kc.closePath();
    kc.fill();

    kc.fillStyle = '#b91c1c';
    kc.beginPath();
    kc.moveTo(128, y - 9);
    kc.lineTo(170, y);
    kc.lineTo(128, y + 9);
    kc.lineTo(86, y);
    kc.closePath();
    kc.fill();

    kc.fillStyle = '#15803d';
    kc.fillRect(122, y - 6, 12, 12);
    kc.fillStyle = '#0d9488';
    kc.fillRect(46, y - 5, 14, 10);
    kc.fillRect(196, y - 5, 14, 10);
    kc.fillStyle = '#fef3c7';
    kc.fillRect(126, y - 3, 4, 6);
  }

  const kemisTibebMap = new THREE.CanvasTexture(kemisCanvas);
  kemisTibebMap.colorSpace = THREE.SRGBColorSpace;
  kemisTibebMap.wrapS = THREE.RepeatWrapping;
  kemisTibebMap.wrapT = THREE.RepeatWrapping;
  kemisTibebMap.anisotropy = maxAnisotropy;

  // 2c. Handwoven ivory Shemma cotton texture
  const { canvas: shemmaCanvas, ctx: sc } = makeCanvas(256, 256);
  sc.fillStyle = '#faf6ec';
  sc.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 256; i += 4) {
    sc.fillStyle = i % 8 === 0 ? 'rgba(180,155,110,0.09)' : 'rgba(255,255,255,0.22)';
    sc.fillRect(i, 0, 2, 256);
    sc.fillRect(0, i, 256, 2);
  }
  const shemmaMap = new THREE.CanvasTexture(shemmaCanvas);
  shemmaMap.colorSpace = THREE.SRGBColorSpace;
  shemmaMap.wrapS = THREE.RepeatWrapping;
  shemmaMap.wrapT = THREE.RepeatWrapping;
  shemmaMap.repeat.set(2, 2);
  shemmaMap.anisotropy = maxAnisotropy;

  // 2d. Crisp bright white cotton-linen texture for Abebe's contemporary Habesha tunic & trousers
  const { canvas: abebeLinenCanvas, ctx: al } = makeCanvas(512, 512);
  al.fillStyle = '#f4f4f1';
  al.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 512; i += 3) {
    al.fillStyle = i % 6 === 0 ? 'rgba(205,200,190,0.11)' : 'rgba(255,255,255,0.34)';
    al.fillRect(i, 0, 1.5, 512);
    al.fillRect(0, i, 512, 1.5);
  }
  // Subtle organic slub fibers
  for (let s = 0; s < 420; s++) {
    const sx = (s * 97) % 512;
    const sy = (s * 173) % 512;
    const len = 8 + (s % 18);
    al.fillStyle = s % 2 === 0 ? 'rgba(195,190,180,0.09)' : 'rgba(255,255,255,0.22)';
    if (s % 3 === 0) al.fillRect(sx, sy, 1, len);
    else al.fillRect(sx, sy, len, 1);
  }
  const abebeLinenMap = new THREE.CanvasTexture(abebeLinenCanvas);
  abebeLinenMap.colorSpace = THREE.SRGBColorSpace;
  abebeLinenMap.wrapS = THREE.RepeatWrapping;
  abebeLinenMap.wrapT = THREE.RepeatWrapping;
  abebeLinenMap.repeat.set(2, 2);
  abebeLinenMap.anisotropy = maxAnisotropy;

  // Deterministic pseudo-random helper for dense ornate embroidery beads & rosettes
  const embRand = (seed: number) => {
    const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
    return x - Math.floor(x);
  };

  // Shared helper to stamp a layered gold/bronze/silver-beaded floral rosette across albedo + bump + metal maps
  const drawRosette = (
    cCol: CanvasRenderingContext2D,
    cBmp: CanvasRenderingContext2D,
    cMet: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    radius: number,
    style: 'gold' | 'bronze' | 'silver' | 'mixed',
    seed: number,
  ) => {
    const petals = 6 + (Math.floor(embRand(seed) * 3) % 3);
    const rot = embRand(seed + 1) * Math.PI * 2;
    const shadowCol = '#6e4a12';
    const outerCol =
      style === 'bronze'
        ? '#9d6a1d'
        : style === 'silver'
          ? '#d8d2c6'
          : style === 'mixed'
            ? '#c9932c'
            : '#d9a73c';
    const innerCol =
      style === 'bronze'
        ? '#d49d35'
        : style === 'silver'
          ? '#f8f6f0'
          : '#f2d37c';
    const metOuter = style === 'silver' ? '#a8a8a8' : '#d6d6d6';

    // Deep embroidered base halo
    cCol.fillStyle = shadowCol;
    cCol.beginPath();
    cCol.arc(cx, cy, radius * 1.04, 0, Math.PI * 2);
    cCol.fill();

    cBmp.fillStyle = '#808080';
    cBmp.beginPath();
    cBmp.arc(cx, cy, radius * 0.98, 0, Math.PI * 2);
    cBmp.fill();

    cMet.fillStyle = '#909090';
    cMet.beginPath();
    cMet.arc(cx, cy, radius * 0.95, 0, Math.PI * 2);
    cMet.fill();

    for (let p = 0; p < petals; p++) {
      const a = rot + (p / petals) * Math.PI * 2;
      const px = cx + Math.cos(a) * radius * 0.56;
      const py = cy + Math.sin(a) * radius * 0.56;
      const pr = radius * 0.38;

      cCol.fillStyle = p % 2 === 0 && style === 'mixed' ? '#f2ede2' : outerCol;
      cCol.beginPath();
      cCol.arc(px, py, pr, 0, Math.PI * 2);
      cCol.fill();

      cCol.fillStyle = innerCol;
      cCol.beginPath();
      cCol.arc(px - pr * 0.16, py - pr * 0.16, pr * 0.48, 0, Math.PI * 2);
      cCol.fill();

      cBmp.fillStyle = '#e0e0e0';
      cBmp.beginPath();
      cBmp.arc(px, py, pr * 0.9, 0, Math.PI * 2);
      cBmp.fill();

      cMet.fillStyle = p % 2 === 0 && style === 'mixed' ? '#8c8c8c' : metOuter;
      cMet.beginPath();
      cMet.arc(px, py, pr * 0.85, 0, Math.PI * 2);
      cMet.fill();
    }

    // Center raised pearl/gold bead
    cCol.fillStyle = style === 'bronze' ? '#f5d98a' : '#855814';
    cCol.beginPath();
    cCol.arc(cx, cy, radius * 0.28, 0, Math.PI * 2);
    cCol.fill();
    cCol.fillStyle = style === 'silver' ? '#d4a33b' : '#fff8e2';
    cCol.beginPath();
    cCol.arc(cx - radius * 0.06, cy - radius * 0.06, radius * 0.14, 0, Math.PI * 2);
    cCol.fill();

    cBmp.fillStyle = '#ffffff';
    cBmp.beginPath();
    cBmp.arc(cx, cy, radius * 0.26, 0, Math.PI * 2);
    cBmp.fill();

    cMet.fillStyle = '#f2f2f2';
    cMet.beginPath();
    cMet.arc(cx, cy, radius * 0.25, 0, Math.PI * 2);
    cMet.fill();
  };

  const drawBead = (
    cCol: CanvasRenderingContext2D,
    cBmp: CanvasRenderingContext2D,
    cMet: CanvasRenderingContext2D,
    bx: number,
    by: number,
    br: number,
    pearl: boolean,
  ) => {
    cCol.fillStyle = pearl ? '#ede8dc' : '#7b5212';
    cCol.beginPath();
    cCol.arc(bx, by, br * 1.15, 0, Math.PI * 2);
    cCol.fill();
    cCol.fillStyle = pearl ? '#ffffff' : '#f1d074';
    cCol.beginPath();
    cCol.arc(bx - br * 0.18, by - br * 0.18, br * 0.72, 0, Math.PI * 2);
    cCol.fill();

    cBmp.fillStyle = '#f8f8f8';
    cBmp.beginPath();
    cBmp.arc(bx, by, br, 0, Math.PI * 2);
    cBmp.fill();

    cMet.fillStyle = pearl ? '#9a9a9a' : '#f0f0f0';
    cMet.beginPath();
    cMet.arc(bx, by, br, 0, Math.PI * 2);
    cMet.fill();
  };

  // 2e. Ornate Ethiopian Habesha U-Bib & V-Pointed Chest Embroidery (Albedo + Bump + Metalness)
  const { canvas: bibColCanvas, ctx: bc } = makeCanvas(512, 512);
  const { canvas: bibBmpCanvas, ctx: bb } = makeCanvas(512, 512);
  const { canvas: bibMetCanvas, ctx: bm } = makeCanvas(512, 512);

  bc.clearRect(0, 0, 512, 512);
  bb.fillStyle = '#000000';
  bb.fillRect(0, 0, 512, 512);
  bm.fillStyle = '#000000';
  bm.fillRect(0, 0, 512, 512);

  // Outer scalloped embroidery silhouette matching the wide U-collar + deep V-medallion tip
  const traceBibOuter = (ctx: CanvasRenderingContext2D) => {
    ctx.beginPath();
    ctx.moveTo(118, 0);
    ctx.quadraticCurveTo(108, 70, 122, 134);
    ctx.quadraticCurveTo(138, 198, 174, 218);
    ctx.quadraticCurveTo(188, 226, 186, 260);
    ctx.quadraticCurveTo(184, 342, 200, 398);
    ctx.quadraticCurveTo(222, 456, 256, 502);
    ctx.quadraticCurveTo(290, 456, 312, 398);
    ctx.quadraticCurveTo(328, 342, 326, 260);
    ctx.quadraticCurveTo(324, 226, 338, 218);
    ctx.quadraticCurveTo(374, 198, 390, 134);
    ctx.quadraticCurveTo(404, 70, 394, 0);
    // Inner collar scoop returning to shoulder
    ctx.lineTo(318, 0);
    ctx.quadraticCurveTo(302, 72, 274, 108);
    ctx.lineTo(274, 286);
    ctx.quadraticCurveTo(270, 304, 256, 310);
    ctx.quadraticCurveTo(242, 304, 238, 286);
    ctx.lineTo(238, 108);
    ctx.quadraticCurveTo(210, 72, 194, 0);
    ctx.closePath();
  };

  // Fill subtle warm antique-gold thread underlay so zero gaps show between rosettes
  traceBibOuter(bc);
  bc.fillStyle = '#9c6c1b';
  bc.fill();
  bc.lineWidth = 5;
  bc.strokeStyle = '#5c3b0a';
  bc.stroke();

  traceBibOuter(bb);
  bb.fillStyle = '#686868';
  bb.fill();

  traceBibOuter(bm);
  bm.fillStyle = '#808080';
  bm.fill();

  // Rich golden-bronze gradient body wash inside the embroidery field (matches photo depth)
  bc.save();
  traceBibOuter(bc);
  bc.clip();
  const bibGrad = bc.createLinearGradient(0, 0, 0, 500);
  bibGrad.addColorStop(0, '#9f6e1c');
  bibGrad.addColorStop(0.45, '#be8b2a');
  bibGrad.addColorStop(0.75, '#966114');
  bibGrad.addColorStop(1, '#75480c');
  bc.fillStyle = bibGrad;
  bc.fillRect(0, 0, 512, 512);

  // Scalloped filigree rings & warm ochre scrollwork across the bib field
  for (let i = 0; i < 65; i++) {
    const sx = 124 + embRand(i * 3.1) * 264;
    const sy = 10 + embRand(i * 7.3) * 455;
    const sr = 6 + embRand(i * 2.7) * 11;
    bc.strokeStyle = i % 3 === 0 ? '#573608' : '#e0b248';
    bc.lineWidth = 2.4;
    bc.beginPath();
    bc.arc(sx, sy, sr, 0, Math.PI * 1.45);
    bc.stroke();
  }
  bc.restore();

  // Twin sweeping U-neck braided gold cord bands framing the crisp central placket
  const drawBibCordArc = (side: -1 | 1, offset: number, width: number, col: string) => {
    bc.strokeStyle = col;
    bc.lineWidth = width;
    bc.lineCap = 'round';
    bc.beginPath();
    bc.moveTo(256 + side * (72 + offset), 0);
    bc.quadraticCurveTo(256 + side * (76 + offset), 96, 256 + side * (22 + offset * 0.42), 148 + offset * 0.3);
    bc.lineTo(256 + side * (22 + offset * 0.42), 292 + offset * 0.25);
    bc.quadraticCurveTo(256 + side * (16 + offset * 0.35), 322 + offset * 0.35, 256, 332 + offset * 0.42);
    bc.stroke();

    bb.strokeStyle = '#d8d8d8';
    bb.lineWidth = width * 0.9;
    bb.lineCap = 'round';
    bb.beginPath();
    bb.moveTo(256 + side * (72 + offset), 0);
    bb.quadraticCurveTo(256 + side * (76 + offset), 96, 256 + side * (22 + offset * 0.42), 148 + offset * 0.3);
    bb.lineTo(256 + side * (22 + offset * 0.42), 292 + offset * 0.25);
    bb.quadraticCurveTo(256 + side * (16 + offset * 0.35), 322 + offset * 0.35, 256, 332 + offset * 0.42);
    bb.stroke();

    bm.strokeStyle = '#e5e5e5';
    bm.lineWidth = width * 0.9;
    bm.lineCap = 'round';
    bm.beginPath();
    bm.moveTo(256 + side * (72 + offset), 0);
    bm.quadraticCurveTo(256 + side * (76 + offset), 96, 256 + side * (22 + offset * 0.42), 148 + offset * 0.3);
    bm.lineTo(256 + side * (22 + offset * 0.42), 292 + offset * 0.25);
    bm.quadraticCurveTo(256 + side * (16 + offset * 0.35), 322 + offset * 0.35, 256, 332 + offset * 0.42);
    bm.stroke();
  };

  for (const s of [-1, 1] as const) {
    drawBibCordArc(s, 0, 11.5, '#593809');
    drawBibCordArc(s, 0, 6.5, '#d9a436');
    drawBibCordArc(s, 18, 12.5, '#6a410b');
    drawBibCordArc(s, 18, 7.5, '#c48d24');
    drawBibCordArc(s, 36, 9.5, '#583709');
    drawBibCordArc(s, 36, 5, '#e8c15d');
  }

  // Dense symmetrical floral rosettes lining the outer U-shoulder wing & deep V-panel
  const bibRosetteCoords: [number, number, number, 'gold' | 'bronze' | 'silver' | 'mixed'][] = [
    // Symmetrical shoulder wings (x offset mirrored around 256)
    [146, 26, 17, 'gold'],
    [152, 68, 19, 'mixed'],
    [158, 116, 20, 'bronze'],
    [172, 160, 18, 'silver'],
    [194, 198, 17, 'gold'],
    [128, 148, 14, 'silver'],
    [140, 192, 15, 'bronze'],
    // Mid vertical chest flanks beside placket
    [206, 240, 17, 'bronze'],
    [204, 286, 18, 'mixed'],
    [208, 336, 19, 'gold'],
    [214, 384, 18, 'silver'],
    [228, 428, 17, 'bronze'],
    // Inner flank filler medallions
    [186, 264, 12, 'silver'],
    [188, 314, 12, 'gold'],
    [194, 362, 12, 'silver'],
  ];
  bibRosetteCoords.forEach(([lx, ly, lr, style], idx) => {
    drawRosette(bc, bb, bm, lx, ly, lr, style, 100 + idx * 17);
    drawRosette(bc, bb, bm, 512 - lx, ly, lr, style, 100 + idx * 17 + 5);
  });

  // Central lower V-point medallion stack
  drawRosette(bc, bb, bm, 256, 360, 18, 'silver', 401);
  drawRosette(bc, bb, bm, 256, 408, 21, 'bronze', 407);
  drawRosette(bc, bb, bm, 256, 452, 17, 'gold', 413);
  drawRosette(bc, bb, bm, 256, 486, 11, 'bronze', 419);

  // Fine gold & pearl bead edging accents along the V-bib
  for (let i = 0; i < 120; i++) {
    const t = i / 119;
    const side = i % 2 === 0 ? -1 : 1;
    const py = 12 + t * 476;
    const spread =
      py < 185
        ? 112 - (py / 185) * 16 + Math.sin(t * 28) * 6
        : Math.max(0, (1 - (py - 185) / 305) * 68) + Math.cos(t * 22) * 5;
    drawBead(bc, bb, bm, 256 + side * spread, py, 2.4 + (i % 3) * 0.7, i % 4 === 0);
  }

  // Crisp bright white concealed center placket strip with delicate gold side piping
  bc.fillStyle = '#f6f6f2';
  bc.fillRect(241, 0, 30, 294);
  bc.fillStyle = '#d4a33a';
  bc.fillRect(240, 0, 3, 295);
  bc.fillRect(269, 0, 3, 295);
  bc.fillStyle = 'rgba(120,105,82,0.22)';
  bc.fillRect(255, 0, 1.5, 292);
  bb.fillStyle = '#404040';
  bb.fillRect(241, 0, 30, 294);
  bm.fillStyle = '#080808';
  bm.fillRect(241, 0, 30, 294);

  const abebeChestBibMap = new THREE.CanvasTexture(bibColCanvas);
  abebeChestBibMap.colorSpace = THREE.SRGBColorSpace;
  abebeChestBibMap.anisotropy = maxAnisotropy;

  const abebeChestBibBump = new THREE.CanvasTexture(bibBmpCanvas);
  abebeChestBibBump.anisotropy = maxAnisotropy;

  const abebeChestBibMetal = new THREE.CanvasTexture(bibMetCanvas);
  abebeChestBibMetal.anisotropy = maxAnisotropy;

  // 2f. Matching Short-Sleeve Embroidered Cuff Band (Albedo + Bump + Metalness)
  const { canvas: cuffColCanvas, ctx: cc } = makeCanvas(512, 256);
  const { canvas: cuffBmpCanvas, ctx: cb } = makeCanvas(512, 256);
  const { canvas: cuffMetCanvas, ctx: cm } = makeCanvas(512, 256);

  // White cotton margin along top edge, rich gold/bronze band across lower 82%
  cc.fillStyle = '#f4f4f1';
  cc.fillRect(0, 0, 512, 256);
  cb.fillStyle = '#202020';
  cb.fillRect(0, 0, 512, 256);
  cm.fillStyle = '#050505';
  cm.fillRect(0, 0, 512, 256);

  // Scalloped rich antique-gold & bronze base behind floral rosettes
  cc.fillStyle = '#855612';
  cc.fillRect(0, 36, 512, 220);
  const cuffGrad = cc.createLinearGradient(0, 36, 0, 256);
  cuffGrad.addColorStop(0, '#a3711b');
  cuffGrad.addColorStop(0.55, '#c4932e');
  cuffGrad.addColorStop(0.72, '#8e5a10');
  cuffGrad.addColorStop(0.85, '#c98e27');
  cuffGrad.addColorStop(1, '#7a4b0b');
  cc.fillStyle = cuffGrad;
  cc.fillRect(0, 36, 512, 220);

  cb.fillStyle = '#686868';
  cb.fillRect(0, 36, 512, 220);
  cm.fillStyle = '#9a9a9a';
  cm.fillRect(0, 36, 512, 220);

  // Upper scalloped row of floral medallions & silver-white pearl clusters
  const cuffStyles: ('gold' | 'bronze' | 'silver' | 'mixed')[] = ['gold', 'mixed', 'bronze', 'silver'];
  for (let i = 0; i < 8; i++) {
    const cx = 32 + i * 64;
    drawRosette(cc, cb, cm, cx, 78, 22, cuffStyles[i % 4], 700 + i * 19);
    drawRosette(cc, cb, cm, (cx + 32) % 512, 134, 24, cuffStyles[(i + 2) % 4], 800 + i * 23);
    drawBead(cc, cb, cm, cx, 36, 4.5, i % 2 === 0);
    drawBead(cc, cb, cm, (cx + 32) % 512, 42, 3.6, i % 2 === 1);
  }

  // Twin golden-ochre braided horizontal satin stripes along the bottom hem of the sleeve cuff
  const cuffStripes: [number, number, string, string][] = [
    [174, 14, '#7c5012', '#d2d2d2'],
    [178, 6, '#f4d67c', '#ffffff'],
    [192, 24, '#c78c28', '#e0e0e0'],
    [220, 14, '#e9c35f', '#f4f4f4'],
    [238, 18, '#9e6817', '#c8c8c8'],
  ];
  for (const [sy, sh, col, met] of cuffStripes) {
    cc.fillStyle = col;
    cc.fillRect(0, sy, 512, sh);
    cb.fillStyle = sh > 10 ? '#c8c8c8' : '#f5f5f5';
    cb.fillRect(0, sy, 512, sh);
    cm.fillStyle = met;
    cm.fillRect(0, sy, 512, sh);
  }
  // Fine diagonal weave notch lines on the golden satin edge
  cc.fillStyle = 'rgba(110,70,12,0.28)';
  for (let x = 0; x < 512; x += 6) {
    cc.fillRect(x, 192, 2, 24);
    cc.fillRect(x + 3, 238, 2, 18);
  }

  const abebeCuffMap = new THREE.CanvasTexture(cuffColCanvas);
  abebeCuffMap.colorSpace = THREE.SRGBColorSpace;
  abebeCuffMap.wrapS = THREE.RepeatWrapping;
  abebeCuffMap.anisotropy = maxAnisotropy;

  const abebeCuffBump = new THREE.CanvasTexture(cuffBmpCanvas);
  abebeCuffBump.wrapS = THREE.RepeatWrapping;
  abebeCuffBump.anisotropy = maxAnisotropy;

  const abebeCuffMetal = new THREE.CanvasTexture(cuffMetCanvas);
  abebeCuffMetal.wrapS = THREE.RepeatWrapping;
  abebeCuffMetal.anisotropy = maxAnisotropy;

  // 2g. Gold Wristwatch White Dial Texture
  const { canvas: watchCanvas, ctx: wc } = makeCanvas(256, 256);
  wc.fillStyle = '#faf8f2';
  wc.fillRect(0, 0, 256, 256);
  wc.strokeStyle = '#c89b32';
  wc.lineWidth = 6;
  wc.beginPath();
  wc.arc(128, 128, 110, 0, Math.PI * 2);
  wc.stroke();
  for (let h = 0; h < 12; h++) {
    const a = (h / 12) * Math.PI * 2 - Math.PI / 2;
    const isMajor = h % 3 === 0;
    wc.strokeStyle = isMajor ? '#9c7116' : '#c79f3e';
    wc.lineWidth = isMajor ? 5 : 3;
    wc.beginPath();
    wc.moveTo(128 + Math.cos(a) * (isMajor ? 82 : 90), 128 + Math.sin(a) * (isMajor ? 82 : 90));
    wc.lineTo(128 + Math.cos(a) * 102, 128 + Math.sin(a) * 102);
    wc.stroke();
  }
  // Classic 10:10 watch hands
  wc.strokeStyle = '#7c5812';
  wc.lineCap = 'round';
  wc.lineWidth = 7;
  wc.beginPath();
  wc.moveTo(128, 128);
  wc.lineTo(84, 96);
  wc.stroke();
  wc.lineWidth = 5;
  wc.beginPath();
  wc.moveTo(128, 128);
  wc.lineTo(182, 92);
  wc.stroke();
  wc.fillStyle = '#b98924';
  wc.beginPath();
  wc.arc(128, 128, 7, 0, Math.PI * 2);
  wc.fill();
  const abebeWatchDialMap = new THREE.CanvasTexture(watchCanvas);
  abebeWatchDialMap.colorSpace = THREE.SRGBColorSpace;
  abebeWatchDialMap.anisotropy = maxAnisotropy;

  // 3. Sun-baked plaster wall map
  const { canvas: plasterCanvas, ctx: pctx } = makeCanvas(256, 256);
  pctx.fillStyle = '#f1dec4';
  pctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) {
    pctx.fillStyle = i % 2 === 0 ? 'rgba(180,115,65,0.08)' : 'rgba(255,250,240,0.09)';
    pctx.fillRect((i * 41) % 256, (i * 83) % 256, 6, 4);
  }
  const plasterMap = new THREE.CanvasTexture(plasterCanvas);
  plasterMap.colorSpace = THREE.SRGBColorSpace;
  plasterMap.wrapS = THREE.RepeatWrapping;
  plasterMap.wrapT = THREE.RepeatWrapping;

  // 3b. Traditional Ethiopian Sini porcelain glaze + embossed green lotus & terracotta frond motif
  const { canvas: siniColorCanvas, ctx: scc } = makeCanvas(1024, 256);

  const { canvas: siniBumpCanvas, ctx: sbc } = makeCanvas(1024, 256);

  // Warm cream porcelain glaze base with gentle upper/lower kiln shading
  const porcelainGrad = scc.createLinearGradient(0, 0, 0, 256);
  porcelainGrad.addColorStop(0, '#ebe5d7');
  porcelainGrad.addColorStop(0.14, '#f4f0e6');
  porcelainGrad.addColorStop(0.75, '#f2ede1');
  porcelainGrad.addColorStop(1, '#e4ddce');
  scc.fillStyle = porcelainGrad;
  scc.fillRect(0, 0, 1024, 256);

  // Neutral flat bump background
  sbc.fillStyle = '#808080';
  sbc.fillRect(0, 0, 1024, 256);

  const drawSiniMotifs = (ctx: CanvasRenderingContext2D, isBump: boolean) => {
    const green = isBump ? '#e2e2e2' : '#176b3a';
    const red = isBump ? '#dadada' : '#8a2f20';
    const creamFill = isBump ? '#848484' : '#f4f0e5';
    const motifCount = 5;
    const step = 1024 / motifCount;

    for (let i = 0; i < motifCount; i++) {
      const cx = (i + 0.5) * step;
      const leafX = i * step;

      // 1. Bold brick-red vertical almond / coffee-leaf motif between stems (wraps cleanly at seam)
      for (const lx of i === 0 ? [0, 1024] : [leafX]) {
        ctx.fillStyle = red;
        ctx.beginPath();
        ctx.moveTo(lx, 32);
        ctx.bezierCurveTo(lx + 21, 92, lx + 21, 174, lx, 232);
        ctx.bezierCurveTo(lx - 21, 174, lx - 21, 92, lx, 32);
        ctx.closePath();
        ctx.fill();
      }

      // 2. Emerald-green 3-petal lotus/tulip blossom crown at top of stem
      ctx.strokeStyle = green;
      ctx.fillStyle = creamFill;
      ctx.lineWidth = 10.5;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';

      // Left outer petal loop
      ctx.beginPath();
      ctx.moveTo(cx - 10, 92);
      ctx.bezierCurveTo(cx - 42, 86, cx - 47, 40, cx - 30, 24);
      ctx.bezierCurveTo(cx - 15, 34, cx - 10, 62, cx - 7, 92);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Right outer petal loop
      ctx.beginPath();
      ctx.moveTo(cx + 10, 92);
      ctx.bezierCurveTo(cx + 42, 86, cx + 47, 40, cx + 30, 24);
      ctx.bezierCurveTo(cx + 15, 34, cx + 10, 62, cx + 7, 92);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Center upright petal loop
      ctx.beginPath();
      ctx.moveTo(cx, 16);
      ctx.bezierCurveTo(cx + 19, 34, cx + 18, 74, cx, 92);
      ctx.bezierCurveTo(cx - 18, 74, cx - 19, 34, cx, 16);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Horizontal green calyx bar beneath the 3 petals
      ctx.fillStyle = green;
      ctx.beginPath();
      ctx.roundRect(cx - 21, 94, 42, 10, 5);
      ctx.fill();

      // 3. Brick-red central stem & 6 pairs of bold feathered frond droplets below calyx
      ctx.strokeStyle = red;
      ctx.lineWidth = 8.5;
      ctx.beginPath();
      ctx.moveTo(cx, 110);
      ctx.lineTo(cx, 234);
      ctx.stroke();

      ctx.fillStyle = red;
      const rows = 6;
      for (let r = 0; r < rows; r++) {
        const t = r / (rows - 1);
        const ry = 118 + r * 19.5;
        const spread = 30 - t * 7;
        const dropLen = 19 - t * 4;

        for (const dir of [-1, 1] as const) {
          ctx.beginPath();
          ctx.moveTo(cx + dir * 4, ry - 3);
          ctx.quadraticCurveTo(cx + dir * (spread * 0.72), ry - 6.5, cx + dir * (4 + dropLen), ry + 3);
          ctx.quadraticCurveTo(cx + dir * (spread * 0.62), ry + 9.5, cx + dir * 4, ry + 4.5);
          ctx.closePath();
          ctx.fill();
        }
      }
    }
  };

  drawSiniMotifs(scc, false);
  drawSiniMotifs(sbc, true);

  const siniCupMap = new THREE.CanvasTexture(siniColorCanvas);
  siniCupMap.colorSpace = THREE.SRGBColorSpace;
  siniCupMap.wrapS = THREE.RepeatWrapping;
  siniCupMap.wrapT = THREE.ClampToEdgeWrapping;
  siniCupMap.anisotropy = maxAnisotropy;

  const siniCupBump = new THREE.CanvasTexture(siniBumpCanvas);
  siniCupBump.wrapS = THREE.RepeatWrapping;
  siniCupBump.wrapT = THREE.ClampToEdgeWrapping;
  siniCupBump.anisotropy = maxAnisotropy;

  // 3c. Natural two-tone Rekebot timber textures (pale honey tray/posts + glossy reddish mahogany carvings)
  const { canvas: honeyCanvas, ctx: hctx } = makeCanvas(256, 256);
  hctx.fillStyle = '#d8bc82';
  hctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 3) {
    const wave = Math.sin(y * 0.14) * 8;
    hctx.fillStyle = y % 6 === 0 ? 'rgba(154, 112, 54, 0.16)' : 'rgba(248, 232, 192, 0.18)';
    hctx.fillRect(0, y + (wave % 2), 256, 2);
  }
  // Subtle natural wood knot in the tray floor
  hctx.fillStyle = 'rgba(110, 68, 28, 0.35)';
  hctx.beginPath();
  hctx.ellipse(116, 128, 12, 6, 0.1, 0, Math.PI * 2);
  hctx.fill();
  const rekebotHoneyWoodMap = new THREE.CanvasTexture(honeyCanvas);
  rekebotHoneyWoodMap.colorSpace = THREE.SRGBColorSpace;
  rekebotHoneyWoodMap.wrapS = THREE.RepeatWrapping;
  rekebotHoneyWoodMap.wrapT = THREE.RepeatWrapping;
  rekebotHoneyWoodMap.anisotropy = maxAnisotropy;

  const { canvas: mahogCanvas, ctx: mctx } = makeCanvas(256, 256);
  const mGrad = mctx.createLinearGradient(0, 0, 0, 256);
  mGrad.addColorStop(0, '#964523');
  mGrad.addColorStop(0.72, '#7d3417');
  mGrad.addColorStop(0.84, '#b87b4b');
  mGrad.addColorStop(1, '#d2b278');
  mctx.fillStyle = mGrad;
  mctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 3) {
    mctx.fillStyle = y % 9 === 0 ? 'rgba(62, 22, 8, 0.22)' : 'rgba(218, 134, 82, 0.12)';
    mctx.fillRect(0, y, 256, 1.5);
  }
  const rekebotMahoganyWoodMap = new THREE.CanvasTexture(mahogCanvas);
  rekebotMahoganyWoodMap.colorSpace = THREE.SRGBColorSpace;
  rekebotMahoganyWoodMap.wrapS = THREE.RepeatWrapping;
  rekebotMahoganyWoodMap.wrapT = THREE.ClampToEdgeWrapping;
  rekebotMahoganyWoodMap.anisotropy = maxAnisotropy;

  // 3d. Warm golden radial aura texture for glowing Rekebot
  const glowCanvas = document.createElement('canvas');
  glowCanvas.width = 128;
  glowCanvas.height = 128;
  const glowCtx = glowCanvas.getContext('2d')!;
  const glowGrad = glowCtx.createRadialGradient(64, 64, 4, 64, 64, 62);
  glowGrad.addColorStop(0, 'rgba(255, 251, 235, 0.95)');
  glowGrad.addColorStop(0.28, 'rgba(253, 224, 71, 0.72)');
  glowGrad.addColorStop(0.6, 'rgba(245, 158, 11, 0.32)');
  glowGrad.addColorStop(1, 'rgba(245, 158, 11, 0)');
  glowCtx.fillStyle = glowGrad;
  glowCtx.fillRect(0, 0, 128, 128);
  const rekebotGlowMap = new THREE.CanvasTexture(glowCanvas);
  rekebotGlowMap.colorSpace = THREE.SRGBColorSpace;

  // 3e. Soft warm golden radial halo for streetlamps & ground light pools
  const lampCanvas = document.createElement('canvas');
  lampCanvas.width = 128;
  lampCanvas.height = 128;
  const lampCtx = lampCanvas.getContext('2d')!;
  const lampGrad = lampCtx.createRadialGradient(64, 64, 4, 64, 64, 62);
  lampGrad.addColorStop(0, 'rgba(255, 248, 200, 0.92)');
  lampGrad.addColorStop(0.24, 'rgba(253, 224, 71, 0.56)');
  lampGrad.addColorStop(0.55, 'rgba(245, 158, 11, 0.22)');
  lampGrad.addColorStop(1, 'rgba(245, 158, 11, 0)');
  lampCtx.fillStyle = lampGrad;
  lampCtx.fillRect(0, 0, 128, 128);
  const lampGlowMap = new THREE.CanvasTexture(lampCanvas);
  lampGlowMap.colorSpace = THREE.SRGBColorSpace;

  // 3f. Cool silver-blue radial lunar halo for the midnight moon
  const moonCanvas = document.createElement('canvas');
  moonCanvas.width = 128;
  moonCanvas.height = 128;
  const moonCtx = moonCanvas.getContext('2d')!;
  const moonGrad = moonCtx.createRadialGradient(64, 64, 8, 64, 64, 62);
  moonGrad.addColorStop(0, 'rgba(248, 250, 255, 0.95)');
  moonGrad.addColorStop(0.28, 'rgba(219, 234, 254, 0.52)');
  moonGrad.addColorStop(0.6, 'rgba(147, 197, 253, 0.16)');
  moonGrad.addColorStop(1, 'rgba(96, 165, 250, 0)');
  moonCtx.fillStyle = moonGrad;
  moonCtx.fillRect(0, 0, 128, 128);
  const moonGlowMap = new THREE.CanvasTexture(moonCanvas);
  moonGlowMap.colorSpace = THREE.SRGBColorSpace;

  // 4. Soft radial contact shadow disc
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 128;
  shadowCanvas.height = 128;
  const sctx = shadowCanvas.getContext('2d')!;
  const grad = sctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0, 'rgba(20, 14, 10, 0.55)');
  grad.addColorStop(0.55, 'rgba(20, 14, 10, 0.25)');
  grad.addColorStop(1, 'rgba(20, 14, 10, 0.0)');
  sctx.fillStyle = grad;
  sctx.fillRect(0, 0, 128, 128);
  const contactShadowMap = new THREE.CanvasTexture(shadowCanvas);

  // 5. Detailed Bajaj RE procedural textures (exact sky-blue & matte-black reference finish)
  const tuneTex = (tex: THREE.CanvasTexture, isColor = true) => {
    if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAnisotropy;
    return tex;
  };

  // 5a. Rich glossy Bajaj sky-blue painted body panels with clean horizontal crease ribs (no boxy grid!)
  const { canvas: bBodyCanvas, ctx: bbCtx } = makeCanvas(512, 512);
  const bbGrad = bbCtx.createLinearGradient(0, 0, 0, 512);
  bbGrad.addColorStop(0, '#0b8ce0');
  bbGrad.addColorStop(0.32, '#007ad0');
  bbGrad.addColorStop(0.76, '#0068b5');
  bbGrad.addColorStop(1, '#004f8c');
  bbCtx.fillStyle = bbGrad;
  bbCtx.fillRect(0, 0, 512, 512);
  // Very subtle automotive metallic enamel micro-grain
  for (let i = 0; i < 1400; i++) {
    const x = (i * 73) % 512;
    const y = (i * 197) % 512;
    bbCtx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.025)' : 'rgba(0,28,60,0.035)';
    bbCtx.fillRect(x, y, 2, 2);
  }
  // Clean pressed horizontal rear-panel ribs matching the Bajaj RE photo
  for (const ry of [140, 260, 380]) {
    bbCtx.fillStyle = 'rgba(180,235,255,0.22)';
    bbCtx.fillRect(0, ry - 3, 512, 3);
    bbCtx.fillStyle = 'rgba(0,32,64,0.30)';
    bbCtx.fillRect(0, ry, 512, 4);
  }
  // Single clean subtle body seam edge near panel borders
  bbCtx.fillStyle = 'rgba(0,28,58,0.25)';
  bbCtx.fillRect(0, 0, 3, 512);
  bbCtx.fillRect(509, 0, 3, 512);
  const bajajBodyMap = tuneTex(new THREE.CanvasTexture(bBodyCanvas), true);
  bajajBodyMap.wrapS = THREE.ClampToEdgeWrapping;
  bajajBodyMap.wrapT = THREE.ClampToEdgeWrapping;

  // 5b. Sculpted matte-black front nose fascia with RE emblem & horizontal cooling vents
  const { canvas: bMaskCanvas, ctx: bmCtx } = makeCanvas(512, 384);
  const bmGrad = bmCtx.createLinearGradient(0, 0, 0, 384);
  bmGrad.addColorStop(0, '#2a2f36');
  bmGrad.addColorStop(0.5, '#1d2127');
  bmGrad.addColorStop(1, '#121519');
  bmCtx.fillStyle = bmGrad;
  bmCtx.fillRect(0, 0, 512, 384);
  // Fine pebbled molded-plastic texture
  for (let i = 0; i < 4200; i++) {
    const x = (i * 131 + 17) % 512;
    const y = (i * 97 + 29) % 384;
    bmCtx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.09)';
    bmCtx.fillRect(x, y, 2, 2);
  }
  // Recessed center badge shield bevel
  const drawRoundRect = (
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
  ) => {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  };
  bmCtx.fillStyle = '#0f1216';
  drawRoundRect(bmCtx, 166, 62, 180, 150, 22);
  bmCtx.fill();
  bmCtx.strokeStyle = '#3f4650';
  bmCtx.lineWidth = 4;
  bmCtx.stroke();
  // Chrome outer RE emblem bracket (matching reference photo!)
  const chromeGrad = bmCtx.createLinearGradient(182, 78, 330, 196);
  chromeGrad.addColorStop(0, '#f1f5f9');
  chromeGrad.addColorStop(0.5, '#94a3b8');
  chromeGrad.addColorStop(1, '#e2e8f0');
  bmCtx.fillStyle = chromeGrad;
  drawRoundRect(bmCtx, 190, 84, 132, 106, 18);
  bmCtx.fill();
  // Dark interior plaque behind RE text
  bmCtx.fillStyle = '#181c22';
  drawRoundRect(bmCtx, 200, 94, 112, 86, 12);
  bmCtx.fill();
  // Subtle "BAJAJ" header bar line
  bmCtx.fillStyle = '#cbd5e1';
  bmCtx.font = 'bold 14px sans-serif';
  bmCtx.textAlign = 'center';
  bmCtx.textBaseline = 'middle';
  bmCtx.fillText('BAJAJ', 256, 112);
  // Crisp white/silver "RE" badge letters
  bmCtx.fillStyle = '#f8fafc';
  bmCtx.font = '900 54px sans-serif';
  bmCtx.fillText('RE', 256, 151);
  // Lower horizontal cooling louver slots (4 rows, split center)
  for (let row = 0; row < 4; row++) {
    const sy = 250 + row * 22;
    const sw = 186 - row * 22;
    const sx = (512 - sw) / 2;
    bmCtx.fillStyle = '#07080a';
    drawRoundRect(bmCtx, sx, sy, sw, 10, 4);
    bmCtx.fill();
    bmCtx.fillStyle = 'rgba(255,255,255,0.12)';
    bmCtx.fillRect(sx + 6, sy + 10, sw - 12, 2);
  }
  const bajajMaskMap = tuneTex(new THREE.CanvasTexture(bMaskCanvas), true);

  // 5c. Black soft-top canvas fabric (fine organic matte weave + soft draped pleat folds)
  const { canvas: bCanvasTex, ctx: bcCtx } = makeCanvas(512, 512);
  const bcBase = bcCtx.createLinearGradient(0, 0, 0, 512);
  bcBase.addColorStop(0, '#141715');
  bcBase.addColorStop(0.5, '#1d211d');
  bcBase.addColorStop(1, '#121513');
  bcCtx.fillStyle = bcBase;
  bcCtx.fillRect(0, 0, 512, 512);
  // Subtle organic woven canvas stipple (no harsh grid!)
  for (let i = 0; i < 6500; i++) {
    const x = (i * 173 + 11) % 512;
    const y = (i * 251 + 37) % 512;
    bcCtx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.022)' : 'rgba(0,0,0,0.08)';
    bcCtx.fillRect(x, y, 2, 2);
  }
  // Soft olive-black draped fabric pleat highlights matching reference photo
  for (const fx of [82, 206, 338, 448]) {
    const foldGrad = bcCtx.createLinearGradient(fx - 46, 0, fx + 46, 0);
    foldGrad.addColorStop(0, 'rgba(0,0,0,0)');
    foldGrad.addColorStop(0.45, 'rgba(72,78,64,0.18)');
    foldGrad.addColorStop(0.65, 'rgba(0,0,0,0.22)');
    foldGrad.addColorStop(1, 'rgba(0,0,0,0)');
    bcCtx.fillStyle = foldGrad;
    bcCtx.fillRect(fx - 46, 0, 92, 512);
  }
  const bajajCanvasMap = tuneTex(new THREE.CanvasTexture(bCanvasTex), true);
  bajajCanvasMap.wrapS = THREE.RepeatWrapping;
  bajajCanvasMap.wrapT = THREE.RepeatWrapping;

  const { canvas: bCanvasBump, ctx: bcbCtx } = makeCanvas(256, 256);
  bcbCtx.fillStyle = '#808080';
  bcbCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 256; i += 2) {
    bcbCtx.fillStyle = i % 4 === 0 ? '#939393' : '#6d6d6d';
    bcbCtx.fillRect(i, 0, 1, 256);
    bcbCtx.fillStyle = i % 4 === 0 ? 'rgba(150,150,150,0.45)' : 'rgba(105,105,105,0.45)';
    bcbCtx.fillRect(0, i, 256, 1);
  }
  const bajajCanvasBump = tuneTex(new THREE.CanvasTexture(bCanvasBump), false);
  bajajCanvasBump.wrapS = THREE.RepeatWrapping;
  bajajCanvasBump.wrapT = THREE.RepeatWrapping;
  bajajCanvasBump.repeat.set(4, 4);

  // 5d. Fluted parabolic round headlight reflector lens
  const { canvas: bHeadCanvas, ctx: bhCtx } = makeCanvas(256, 256);
  const bhGrad = bhCtx.createRadialGradient(128, 128, 12, 128, 128, 122);
  bhGrad.addColorStop(0, '#ffffff');
  bhGrad.addColorStop(0.24, '#fef9c3');
  bhGrad.addColorStop(0.55, '#e2e8f0');
  bhGrad.addColorStop(0.84, '#94a3b8');
  bhGrad.addColorStop(1, '#334155');
  bhCtx.fillStyle = bhGrad;
  bhCtx.beginPath();
  bhCtx.arc(128, 128, 124, 0, Math.PI * 2);
  bhCtx.fill();
  // Vertical fluted lens refraction bars
  for (let x = 28; x <= 228; x += 14) {
    bhCtx.fillStyle = 'rgba(255,255,255,0.22)';
    bhCtx.fillRect(x, 20, 4, 216);
    bhCtx.fillStyle = 'rgba(100,116,139,0.16)';
    bhCtx.fillRect(x + 4, 20, 2, 216);
  }
  // Concentric reflector rings & center bulb cap
  for (const rad of [46, 76, 102, 118]) {
    bhCtx.strokeStyle = rad === 118 ? '#cbd5e1' : 'rgba(255,255,255,0.38)';
    bhCtx.lineWidth = rad === 118 ? 6 : 2;
    bhCtx.beginPath();
    bhCtx.arc(128, 128, rad, 0, Math.PI * 2);
    bhCtx.stroke();
  }
  bhCtx.fillStyle = '#fffef0';
  bhCtx.beginPath();
  bhCtx.arc(128, 128, 22, 0, Math.PI * 2);
  bhCtx.fill();
  const bajajHeadlightMap = tuneTex(new THREE.CanvasTexture(bHeadCanvas), true);

  // 5e. Amber rectangular turn-signal blinker lens
  const bBlinkCanvas = document.createElement('canvas');
  bBlinkCanvas.width = 128;
  bBlinkCanvas.height = 64;
  const blCtx = bBlinkCanvas.getContext('2d')!;
  const blGrad = blCtx.createLinearGradient(0, 0, 128, 0);
  blGrad.addColorStop(0, '#ea580c');
  blGrad.addColorStop(0.55, '#f59e0b');
  blGrad.addColorStop(0.84, '#fbbf24');
  blGrad.addColorStop(1, '#fef3c7');
  blCtx.fillStyle = blGrad;
  blCtx.fillRect(0, 0, 128, 64);
  for (let y = 8; y < 64; y += 8) {
    blCtx.fillStyle = 'rgba(255,255,255,0.22)';
    blCtx.fillRect(0, y, 128, 2);
    blCtx.fillStyle = 'rgba(124,45,18,0.22)';
    blCtx.fillRect(0, y + 3, 128, 2);
  }
  blCtx.strokeStyle = '#1f2937';
  blCtx.lineWidth = 6;
  blCtx.strokeRect(3, 3, 122, 58);
  const bajajBlinkerMap = tuneTex(new THREE.CanvasTexture(bBlinkCanvas), true);

  // 5f. Clear tinted windshield with black rubber gasket border & corner green sticker
  const { canvas: bGlassCanvas, ctx: bgCtx } = makeCanvas(512, 256);
  bgCtx.clearRect(0, 0, 512, 256);
  // Soft lightly-tinted glass fill
  const glassGrad = bgCtx.createLinearGradient(0, 0, 512, 256);
  glassGrad.addColorStop(0, 'rgba(186, 224, 240, 0.34)');
  glassGrad.addColorStop(0.42, 'rgba(220, 240, 248, 0.14)');
  glassGrad.addColorStop(0.65, 'rgba(186, 224, 240, 0.28)');
  glassGrad.addColorStop(1, 'rgba(148, 194, 214, 0.20)');
  bgCtx.fillStyle = glassGrad;
  drawRoundRect(bgCtx, 10, 10, 492, 236, 26);
  bgCtx.fill();
  // Diagonal glass reflection highlight band
  bgCtx.save();
  drawRoundRect(bgCtx, 10, 10, 492, 236, 26);
  bgCtx.clip();
  bgCtx.fillStyle = 'rgba(255,255,255,0.16)';
  bgCtx.beginPath();
  bgCtx.moveTo(85, 0);
  bgCtx.lineTo(155, 0);
  bgCtx.lineTo(45, 256);
  bgCtx.lineTo(-15, 256);
  bgCtx.closePath();
  bgCtx.fill();
  bgCtx.fillStyle = 'rgba(255,255,255,0.09)';
  bgCtx.beginPath();
  bgCtx.moveTo(175, 0);
  bgCtx.lineTo(208, 0);
  bgCtx.lineTo(98, 256);
  bgCtx.lineTo(65, 256);
  bgCtx.closePath();
  bgCtx.fill();
  // Small green inspection sticker in bottom-right corner (as seen from front!)
  bgCtx.fillStyle = 'rgba(34, 197, 94, 0.72)';
  bgCtx.beginPath();
  bgCtx.ellipse(452, 206, 17, 13, 0, 0, Math.PI * 2);
  bgCtx.fill();
  bgCtx.strokeStyle = 'rgba(220, 252, 231, 0.85)';
  bgCtx.lineWidth = 2;
  bgCtx.stroke();
  bgCtx.restore();
  // Black rubber perimeter gasket
  bgCtx.strokeStyle = '#111418';
  bgCtx.lineWidth = 14;
  drawRoundRect(bgCtx, 10, 10, 492, 236, 26);
  bgCtx.stroke();
  const bajajWindshieldMap = tuneTex(new THREE.CanvasTexture(bGlassCanvas), true);

  // 5g. Ribbed rubber tire tread map
  const { canvas: bTireCanvas, ctx: btCtx } = makeCanvas(256, 256);
  btCtx.fillStyle = '#1a1c1e';
  btCtx.fillRect(0, 0, 256, 256);
  // Longitudinal center & shoulder ribs
  for (const rx of [42, 92, 128, 164, 214]) {
    btCtx.fillStyle = '#090a0c';
    btCtx.fillRect(rx - 4, 0, 8, 256);
    btCtx.fillStyle = '#2d3136';
    btCtx.fillRect(rx + 4, 0, 3, 256);
  }
  // Angled cross-tread lug sipes
  btCtx.strokeStyle = '#090a0c';
  btCtx.lineWidth = 5;
  for (let y = -16; y < 280; y += 24) {
    btCtx.beginPath();
    btCtx.moveTo(0, y);
    btCtx.lineTo(118, y + 14);
    btCtx.stroke();
    btCtx.beginPath();
    btCtx.moveTo(256, y);
    btCtx.lineTo(138, y + 14);
    btCtx.stroke();
  }
  const bajajTireTreadMap = tuneTex(new THREE.CanvasTexture(bTireCanvas), true);
  bajajTireTreadMap.wrapS = THREE.RepeatWrapping;
  bajajTireTreadMap.wrapT = THREE.RepeatWrapping;
  bajajTireTreadMap.repeat.set(1, 5);

  // 5h. Pressed silver-grey steel rim & lug-bolt hubcap face
  const { canvas: bRimCanvas, ctx: brCtx } = makeCanvas(256, 256);
  brCtx.fillStyle = '#17191c';
  brCtx.fillRect(0, 0, 256, 256);
  // Tire sidewall ring + slight tread shoulder ticks
  const swGrad = brCtx.createRadialGradient(128, 128, 66, 128, 128, 126);
  swGrad.addColorStop(0, '#101214');
  swGrad.addColorStop(0.55, '#25292e');
  swGrad.addColorStop(1, '#121417');
  brCtx.fillStyle = swGrad;
  brCtx.beginPath();
  brCtx.arc(128, 128, 126, 0, Math.PI * 2);
  brCtx.fill();
  // Brushed silver-grey steel wheel rim dish
  const rimGrad = brCtx.createRadialGradient(118, 118, 12, 128, 128, 72);
  rimGrad.addColorStop(0, '#e5e7eb');
  rimGrad.addColorStop(0.55, '#c4cbd2');
  rimGrad.addColorStop(0.84, '#9ca3af');
  rimGrad.addColorStop(1, '#6b7280');
  brCtx.fillStyle = rimGrad;
  brCtx.beginPath();
  brCtx.arc(128, 128, 70, 0, Math.PI * 2);
  brCtx.fill();
  // Outer rim bead ring
  brCtx.strokeStyle = '#f3f4f6';
  brCtx.lineWidth = 5;
  brCtx.beginPath();
  brCtx.arc(128, 128, 65, 0, Math.PI * 2);
  brCtx.stroke();
  // 4 recessed bolt pockets + silver lug nuts
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    const bx = 128 + Math.cos(a) * 32;
    const by = 128 + Math.sin(a) * 32;
    brCtx.fillStyle = '#4b5563';
    brCtx.beginPath();
    brCtx.arc(bx, by, 8.5, 0, Math.PI * 2);
    brCtx.fill();
    brCtx.fillStyle = '#e5e7eb';
    brCtx.beginPath();
    brCtx.arc(bx, by, 4.2, 0, Math.PI * 2);
    brCtx.fill();
  }
  // Center bearing hub nut cap
  brCtx.fillStyle = '#9ca3af';
  brCtx.beginPath();
  brCtx.arc(128, 128, 15, 0, Math.PI * 2);
  brCtx.fill();
  brCtx.strokeStyle = '#4b5563';
  brCtx.lineWidth = 2.5;
  brCtx.stroke();
  const bajajRimMap = tuneTex(new THREE.CanvasTexture(bRimCanvas), true);

  // 6. Textured footwear outsole tread & edge wear/scuff maps
  const { canvas: treadCanvas, ctx: stCtx } = makeCanvas(256, 256);
  stCtx.fillStyle = '#262322';
  stCtx.fillRect(0, 0, 256, 256);
  // Subtle Addis street-dust wear across outer edge & forefoot high-friction lugs
  for (let y = 8; y < 248; y += 20) {
    stCtx.fillStyle = '#383432';
    stCtx.fillRect(18, y, 220, 10);
    stCtx.fillStyle = '#141211';
    stCtx.beginPath();
    stCtx.moveTo(22, y + 10);
    stCtx.lineTo(128, y + 18);
    stCtx.lineTo(234, y + 10);
    stCtx.lineTo(234, y + 15);
    stCtx.lineTo(128, y + 23);
    stCtx.lineTo(22, y + 15);
    stCtx.closePath();
    stCtx.fill();
  }
  for (let i = 0; i < 650; i++) {
    const sx = (i * 83) % 256;
    const sy = (i * 151) % 256;
    const edgeWear = sx < 44 || sx > 212 || sy > 155 ? 0.12 : 0.04;
    stCtx.fillStyle = i % 3 === 0 ? `rgba(196, 168, 134, ${edgeWear})` : 'rgba(15, 13, 12, 0.25)';
    stCtx.fillRect(sx, sy, 3, 2);
  }
  const shoeTreadMap = tuneTex(new THREE.CanvasTexture(treadCanvas), true);
  shoeTreadMap.wrapS = THREE.RepeatWrapping;
  shoeTreadMap.wrapT = THREE.RepeatWrapping;

  const { canvas: treadBumpCanvas, ctx: tbctx } = makeCanvas(256, 256);
  tbctx.fillStyle = '#404040';
  tbctx.fillRect(0, 0, 256, 256);
  tbctx.fillStyle = '#d8d8d8';
  for (let y = 8; y < 248; y += 20) {
    tbctx.beginPath();
    tbctx.moveTo(22, y);
    tbctx.lineTo(128, y + 8);
    tbctx.lineTo(234, y);
    tbctx.lineTo(234, y + 9);
    tbctx.lineTo(128, y + 17);
    tbctx.lineTo(22, y + 9);
    tbctx.closePath();
    tbctx.fill();
  }
  const shoeTreadBump = tuneTex(new THREE.CanvasTexture(treadBumpCanvas), false);
  shoeTreadBump.wrapS = THREE.RepeatWrapping;
  shoeTreadBump.wrapT = THREE.RepeatWrapping;

  // 6b. Abebe Signature Ethiopian Court Sneaker Textures (leather, suede, toe perforations, woven tibeb, tongue badge, tricolor tab, speckled cupsole)
  const shoeRand = (seed: number) => {
    const x = Math.sin(seed * 91.7 + 193.3) * 43758.5453;
    return x - Math.floor(x);
  };

  // Smooth warm-white tumbled leather (color + micro-grain bump)
  const { canvas: abLeatherCanvas, ctx: alCtx } = makeCanvas(256, 256);
  const { canvas: abLeatherBmpCanvas, ctx: albCtx } = makeCanvas(256, 256);
  alCtx.fillStyle = '#f5f2eb';
  alCtx.fillRect(0, 0, 256, 256);
  albCtx.fillStyle = '#808080';
  albCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2400; i++) {
    const lx = shoeRand(i * 1.3) * 256;
    const ly = shoeRand(i * 2.9 + 7) * 256;
    const lr = 1.1 + shoeRand(i * 4.1) * 1.8;
    const isLight = i % 2 === 0;
    alCtx.fillStyle = isLight ? 'rgba(255, 253, 249, 0.28)' : 'rgba(216, 209, 196, 0.16)';
    alCtx.beginPath();
    alCtx.arc(lx, ly, lr, 0, Math.PI * 2);
    alCtx.fill();
    albCtx.fillStyle = isLight ? 'rgba(165, 165, 165, 0.32)' : 'rgba(98, 98, 98, 0.28)';
    albCtx.beginPath();
    albCtx.arc(lx, ly, lr, 0, Math.PI * 2);
    albCtx.fill();
  }
  const abebeShoeLeatherMap = tuneTex(new THREE.CanvasTexture(abLeatherCanvas), true);
  abebeShoeLeatherMap.wrapS = THREE.RepeatWrapping;
  abebeShoeLeatherMap.wrapT = THREE.RepeatWrapping;
  const abebeShoeLeatherBump = tuneTex(new THREE.CanvasTexture(abLeatherBmpCanvas), false);
  abebeShoeLeatherBump.wrapS = THREE.RepeatWrapping;
  abebeShoeLeatherBump.wrapT = THREE.RepeatWrapping;

  // Velvety matte cream-grey suede overlay texture
  const { canvas: abSuedeCanvas, ctx: asCtx } = makeCanvas(256, 256);
  asCtx.fillStyle = '#dcd7cd';
  asCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3200; i++) {
    const sx = shoeRand(i * 3.7 + 11) * 256;
    const sy = shoeRand(i * 5.3 + 23) * 256;
    const ang = shoeRand(i * 7.1) * Math.PI * 2;
    const len = 2.5 + shoeRand(i * 2.3) * 3.5;
    asCtx.strokeStyle =
      i % 3 === 0 ? 'rgba(248, 245, 239, 0.24)' : 'rgba(154, 146, 134, 0.19)';
    asCtx.lineWidth = 1.1;
    asCtx.beginPath();
    asCtx.moveTo(sx, sy);
    asCtx.lineTo(sx + Math.cos(ang) * len, sy + Math.sin(ang) * len);
    asCtx.stroke();
  }
  const abebeShoeSuedeMap = tuneTex(new THREE.CanvasTexture(abSuedeCanvas), true);
  abebeShoeSuedeMap.wrapS = THREE.RepeatWrapping;
  abebeShoeSuedeMap.wrapT = THREE.RepeatWrapping;

  // Woven Ethiopian tibeb quarter & heel-patch ribbon (indigo, crimson, emerald, gold diamond weave)
  const { canvas: abTibebCanvas, ctx: atCtx } = makeCanvas(256, 128);
  atCtx.fillStyle = '#1b3568';
  atCtx.fillRect(0, 0, 256, 128);
  // Subtle indigo loom warp/weft texture
  for (let y = 0; y < 128; y += 4) {
    atCtx.fillStyle = y % 8 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(8,14,30,0.18)';
    atCtx.fillRect(0, y, 256, 2);
  }
  for (let x = 0; x < 256; x += 4) {
    atCtx.fillStyle = x % 8 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(8,14,30,0.12)';
    atCtx.fillRect(x, 0, 2, 128);
  }
  // Outer gold + red/green woven edge piping along top & bottom edges of ribbon
  for (const edgeY of [4, 118]) {
    atCtx.fillStyle = '#d9a438';
    atCtx.fillRect(0, edgeY, 256, 5);
  }
  for (const trackY of [16, 102]) {
    atCtx.fillStyle = '#11244a';
    atCtx.fillRect(0, trackY - 4, 256, 18);
    for (let x = 0; x < 256; x += 16) {
      atCtx.fillStyle = x % 32 === 0 ? '#15803d' : '#b91c1c';
      atCtx.beginPath();
      atCtx.moveTo(x + 8, trackY - 2);
      atCtx.lineTo(x + 14, trackY + 5);
      atCtx.lineTo(x + 8, trackY + 12);
      atCtx.lineTo(x + 2, trackY + 5);
      atCtx.closePath();
      atCtx.fill();
      atCtx.fillStyle = '#eab308';
      atCtx.fillRect(x + 6, trackY + 3, 4, 4);
    }
  }
  // Central nested diamond medallions (4 repeats along U)
  for (let i = 0; i < 4; i++) {
    const cx = 32 + i * 64;
    const cy = 64;
    const innerColor = i % 2 === 0 ? '#b91c1c' : '#15803d';
    const flankColor = i % 2 === 0 ? '#15803d' : '#b91c1c';

    // Outer cream/gold diamond frame
    atCtx.fillStyle = '#e5ab32';
    atCtx.beginPath();
    atCtx.moveTo(cx, cy - 31);
    atCtx.lineTo(cx + 28, cy);
    atCtx.lineTo(cx, cy + 31);
    atCtx.lineTo(cx - 28, cy);
    atCtx.closePath();
    atCtx.fill();

    // Indigo stepped inner recess
    atCtx.fillStyle = '#1b3568';
    atCtx.beginPath();
    atCtx.moveTo(cx, cy - 23);
    atCtx.lineTo(cx + 21, cy);
    atCtx.lineTo(cx, cy + 23);
    atCtx.lineTo(cx - 21, cy);
    atCtx.closePath();
    atCtx.fill();

    // Crimson / emerald core diamond
    atCtx.fillStyle = innerColor;
    atCtx.beginPath();
    atCtx.moveTo(cx, cy - 16);
    atCtx.lineTo(cx + 15, cy);
    atCtx.lineTo(cx, cy + 16);
    atCtx.lineTo(cx - 15, cy);
    atCtx.closePath();
    atCtx.fill();

    // Cream & gold centerpiece cross dot
    atCtx.fillStyle = '#f5edd6';
    atCtx.beginPath();
    atCtx.moveTo(cx, cy - 6);
    atCtx.lineTo(cx + 6, cy);
    atCtx.lineTo(cx, cy + 6);
    atCtx.lineTo(cx - 6, cy);
    atCtx.closePath();
    atCtx.fill();

    // Flanking edge triangle accents between medallions
    atCtx.fillStyle = flankColor;
    atCtx.beginPath();
    atCtx.moveTo(cx - 32, cy - 14);
    atCtx.lineTo(cx - 20, cy);
    atCtx.lineTo(cx - 32, cy + 14);
    atCtx.closePath();
    atCtx.fill();
    atCtx.beginPath();
    atCtx.moveTo(cx + 32, cy - 14);
    atCtx.lineTo(cx + 20, cy);
    atCtx.lineTo(cx + 32, cy + 14);
    atCtx.closePath();
    atCtx.fill();
  }
  // Fine thread hatch across the whole woven ribbon
  atCtx.strokeStyle = 'rgba(255, 248, 224, 0.14)';
  atCtx.lineWidth = 1;
  for (let x = 2; x < 256; x += 6) {
    atCtx.beginPath();
    atCtx.moveTo(x, 0);
    atCtx.lineTo(x, 128);
    atCtx.stroke();
  }
  const abebeShoeTibebMap = tuneTex(new THREE.CanvasTexture(abTibebCanvas), true);
  abebeShoeTibebMap.wrapS = THREE.RepeatWrapping;
  abebeShoeTibebMap.wrapT = THREE.ClampToEdgeWrapping;

  // Gold & tricolor embroidered eyestay border strip
  const { canvas: abEyestayCanvas, ctx: aeCtx } = makeCanvas(256, 64);
  aeCtx.fillStyle = '#f5f2eb';
  aeCtx.fillRect(0, 0, 256, 64);
  // Subtle leather grain
  for (let i = 0; i < 350; i++) {
    aeCtx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.22)' : 'rgba(210,202,188,0.16)';
    aeCtx.fillRect(shoeRand(i * 3.1) * 256, shoeRand(i * 7.7) * 64, 2, 2);
  }
  // Braided metallic gold chain border along lower edge
  aeCtx.fillStyle = '#8b6318';
  aeCtx.fillRect(0, 52, 256, 8);
  aeCtx.fillStyle = '#dfb24a';
  aeCtx.fillRect(0, 53, 256, 5);
  // Alternating gold, emerald, and crimson diamond embroidery stitches
  for (let x = 8; x < 256; x += 16) {
    const stitchCol = (x / 16) % 3 === 0 ? '#15803d' : (x / 16) % 3 === 1 ? '#b91c1c' : '#d8a638';
    aeCtx.fillStyle = stitchCol;
    aeCtx.beginPath();
    aeCtx.moveTo(x, 26);
    aeCtx.lineTo(x + 6, 36);
    aeCtx.lineTo(x, 46);
    aeCtx.lineTo(x - 6, 36);
    aeCtx.closePath();
    aeCtx.fill();
    aeCtx.fillStyle = '#f7e49e';
    aeCtx.fillRect(x - 1.5, 34.5, 3, 3);
  }
  const abebeShoeEyestayMap = tuneTex(new THREE.CanvasTexture(abEyestayCanvas), true);
  abebeShoeEyestayMap.wrapS = THREE.RepeatWrapping;
  abebeShoeEyestayMap.wrapT = THREE.ClampToEdgeWrapping;

  // Toe-box smooth leather with Ethiopian cross/diamond perforation hole cluster
  const { canvas: abToeCanvas, ctx: atpCtx } = makeCanvas(256, 256);
  atpCtx.drawImage(abLeatherCanvas, 0, 0);
  // Double-row cream topstitching near outer curve
  atpCtx.strokeStyle = 'rgba(182, 168, 144, 0.55)';
  atpCtx.lineWidth = 2;
  atpCtx.setLineDash([5, 4]);
  atpCtx.beginPath();
  atpCtx.arc(128, 148, 108, Math.PI * 1.08, Math.PI * 1.92);
  atpCtx.stroke();
  atpCtx.setLineDash([]);

  // Punched cross-cluster of 4 mini-diamonds (matching photo toe box)
  const punchHole = (hx: number, hy: number, r: number) => {
    atpCtx.fillStyle = 'rgba(255, 252, 246, 0.8)';
    atpCtx.beginPath();
    atpCtx.arc(hx, hy + 1.2, r + 0.8, 0, Math.PI * 2);
    atpCtx.fill();
    atpCtx.fillStyle = '#332d26';
    atpCtx.beginPath();
    atpCtx.arc(hx, hy, r, 0, Math.PI * 2);
    atpCtx.fill();
  };
  const arms: [number, number][] = [
    [128, 86],
    [128, 162],
    [88, 124],
    [168, 124],
  ];
  for (const [ax, ay] of arms) {
    punchHole(ax, ay - 9, 3.2);
    punchHole(ax, ay + 9, 3.2);
    punchHole(ax - 9, ay, 3.2);
    punchHole(ax + 9, ay, 3.2);
  }
  punchHole(128, 124, 3.6);
  const abebeShoeToePerfMap = tuneTex(new THREE.CanvasTexture(abToeCanvas), true);

  // Padded white leather tongue with gold-embossed Ethiopian Meskel Cross & "ETHIOPIA" text
  const { canvas: abTongueCanvas, ctx: atgCtx } = makeCanvas(256, 256);
  atgCtx.drawImage(abLeatherCanvas, 0, 0);
  // Subtle rounded stitch border along top & sides
  atgCtx.strokeStyle = 'rgba(186, 174, 152, 0.65)';
  atgCtx.lineWidth = 2.4;
  atgCtx.beginPath();
  atgCtx.roundRect(14, 14, 228, 232, 28);
  atgCtx.stroke();

  // Gold-embossed Ethiopian Meskel Cross (centered upper half)
  const cxCross = 128;
  const cyCross = 80;
  const drawCross = (dx: number, dy: number, fill: string, stroke: string) => {
    atgCtx.save();
    atgCtx.translate(cxCross + dx, cyCross + dy);
    atgCtx.fillStyle = fill;
    atgCtx.strokeStyle = stroke;
    atgCtx.lineWidth = 2.2;
    // Four symmetrical flared lattice arms
    for (let k = 0; k < 4; k++) {
      atgCtx.save();
      atgCtx.rotate((k * Math.PI) / 2);
      atgCtx.beginPath();
      atgCtx.moveTo(-6, -8);
      atgCtx.lineTo(-14, -28);
      atgCtx.lineTo(-22, -28);
      atgCtx.lineTo(0, -44);
      atgCtx.lineTo(22, -28);
      atgCtx.lineTo(14, -28);
      atgCtx.lineTo(6, -8);
      atgCtx.closePath();
      atgCtx.fill();
      atgCtx.stroke();
      // Small trefoil tip bead
      atgCtx.beginPath();
      atgCtx.arc(0, -46, 3.6, 0, Math.PI * 2);
      atgCtx.fill();
      atgCtx.restore();
    }
    // Diagonal filigree loop bars
    atgCtx.beginPath();
    atgCtx.arc(0, 0, 14, 0, Math.PI * 2);
    atgCtx.stroke();
    atgCtx.beginPath();
    atgCtx.arc(0, 0, 6, 0, Math.PI * 2);
    atgCtx.fill();
    atgCtx.restore();
  };
  drawCross(0, 1.8, 'rgba(120, 86, 26, 0.45)', 'rgba(120, 86, 26, 0.45)');
  drawCross(0, 0, '#d8aa42', '#9c721d');

  // Crisp gold "ETHIOPIA" embossed lettering below cross
  atgCtx.font = '700 28px "Inter", "Segoe UI", system-ui, sans-serif';
  atgCtx.textAlign = 'center';
  atgCtx.textBaseline = 'middle';
  atgCtx.fillStyle = 'rgba(120, 86, 26, 0.42)';
  atgCtx.fillText('ETHIOPIA', 128, 151.5);
  atgCtx.fillStyle = '#c4932e';
  atgCtx.fillText('ETHIOPIA', 128, 150);
  const abebeShoeTongueMap = tuneTex(new THREE.CanvasTexture(abTongueCanvas), true);

  // Ethiopian tricolor woven heel pull-tab ribbon (green / yellow / red with ribbed weave)
  const { canvas: abTabCanvas, ctx: aftCtx } = makeCanvas(128, 128);
  aftCtx.fillStyle = '#15803d';
  aftCtx.fillRect(0, 0, 43, 128);
  aftCtx.fillStyle = '#eab308';
  aftCtx.fillRect(43, 0, 42, 128);
  aftCtx.fillStyle = '#b91c1c';
  aftCtx.fillRect(85, 0, 43, 128);
  for (let y = 0; y < 128; y += 5) {
    aftCtx.fillStyle = y % 10 === 0 ? 'rgba(255,255,255,0.16)' : 'rgba(0,0,0,0.22)';
    aftCtx.fillRect(0, y, 128, 2.2);
  }
  const abebeShoeFlagTabMap = tuneTex(new THREE.CanvasTexture(abTabCanvas), true);
  abebeShoeFlagTabMap.wrapS = THREE.ClampToEdgeWrapping;
  abebeShoeFlagTabMap.wrapT = THREE.RepeatWrapping;

  // Speckled cream-white cupsole sidewall + embossed Ethiopian geometric fret band (color + bump)
  const { canvas: abSoleCanvas, ctx: aslCtx } = makeCanvas(512, 128);
  const { canvas: abSoleBmpCanvas, ctx: asbCtx } = makeCanvas(512, 128);
  aslCtx.fillStyle = '#ede9df';
  aslCtx.fillRect(0, 0, 512, 128);
  asbCtx.fillStyle = '#909090';
  asbCtx.fillRect(0, 0, 512, 128);

  // Upper cupsole stitch groove
  aslCtx.fillStyle = '#cbc3b2';
  aslCtx.fillRect(0, 14, 512, 3);
  asbCtx.fillStyle = '#484848';
  asbCtx.fillRect(0, 14, 512, 4);

  // Subtle geometric fret motif along middle band (matches debossed cupsole heel pattern)
  aslCtx.strokeStyle = 'rgba(164, 152, 132, 0.44)';
  aslCtx.lineWidth = 3;
  asbCtx.strokeStyle = '#3c3c3c';
  asbCtx.lineWidth = 3.5;
  for (let x = 0; x < 512; x += 44) {
    const drawFret = (ctx: CanvasRenderingContext2D) => {
      ctx.beginPath();
      ctx.moveTo(x + 4, 92);
      ctx.lineTo(x + 4, 42);
      ctx.lineTo(x + 36, 42);
      ctx.lineTo(x + 36, 82);
      ctx.lineTo(x + 16, 82);
      ctx.lineTo(x + 16, 58);
      ctx.lineTo(x + 26, 58);
      ctx.stroke();
    };
    drawFret(aslCtx);
    drawFret(asbCtx);
  }

  // Recycled-speckle flecks across the cream cupsole
  const speckColors = ['#7c6e58', '#52493d', '#a8997e', '#697254', '#b6a88c'];
  for (let i = 0; i < 480; i++) {
    const sx = shoeRand(i * 4.7 + 19) * 512;
    const sy = 10 + shoeRand(i * 6.1 + 31) * 114;
    const sr = 1 + shoeRand(i * 8.3) * 1.9;
    aslCtx.fillStyle = speckColors[i % speckColors.length];
    aslCtx.globalAlpha = 0.55;
    aslCtx.beginPath();
    aslCtx.arc(sx, sy, sr, 0, Math.PI * 2);
    aslCtx.fill();
  }
  aslCtx.globalAlpha = 1;
  const abebeShoeSoleMap = tuneTex(new THREE.CanvasTexture(abSoleCanvas), true);
  abebeShoeSoleMap.wrapS = THREE.RepeatWrapping;
  abebeShoeSoleMap.wrapT = THREE.ClampToEdgeWrapping;
  const abebeShoeSoleBump = tuneTex(new THREE.CanvasTexture(abSoleBmpCanvas), false);
  abebeShoeSoleBump.wrapS = THREE.RepeatWrapping;
  abebeShoeSoleBump.wrapT = THREE.ClampToEdgeWrapping;

  // 13b. Abebe Streetwear (Outfit 2) Reference-Matched Fleece, Woven Tibeb & Matte Black High-Tops
  const { canvas: stFleeceCanvas, ctx: stfCtx } = makeCanvas(256, 256);
  const { canvas: stFleeceBmpCanvas, ctx: stfbCtx } = makeCanvas(256, 256);
  stfCtx.fillStyle = '#1b1a1f';
  stfCtx.fillRect(0, 0, 256, 256);
  stfbCtx.fillStyle = '#808080';
  stfbCtx.fillRect(0, 0, 256, 256);
  // Fine brushed cotton-fleece & diagonal cargo twill weave grain
  for (let y = 0; y < 256; y += 2) {
    stfCtx.fillStyle = y % 4 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(6,6,8,0.18)';
    stfCtx.fillRect(0, y, 256, 1);
    stfbCtx.fillStyle = y % 4 === 0 ? 'rgba(155,155,155,0.22)' : 'rgba(105,105,105,0.22)';
    stfbCtx.fillRect(0, y, 256, 1);
  }
  for (let x = 0; x < 256; x += 3) {
    stfCtx.fillStyle = x % 6 === 0 ? 'rgba(255,255,255,0.022)' : 'rgba(8,8,10,0.14)';
    stfCtx.fillRect(x, 0, 1, 256);
  }
  for (let i = 0; i < 2400; i++) {
    const fx = shoeRand(i * 2.1 + 5) * 256;
    const fy = shoeRand(i * 3.9 + 13) * 256;
    const light = i % 2 === 0;
    stfCtx.fillStyle = light ? 'rgba(210, 205, 198, 0.035)' : 'rgba(5, 5, 7, 0.14)';
    stfCtx.fillRect(fx, fy, 1.5, 1.5);
    stfbCtx.fillStyle = light ? 'rgba(152, 152, 152, 0.2)' : 'rgba(108, 108, 108, 0.2)';
    stfbCtx.fillRect(fx, fy, 1.5, 1.5);
  }
  const abebeStreetFleeceMap = tuneTex(new THREE.CanvasTexture(stFleeceCanvas), true);
  abebeStreetFleeceMap.wrapS = THREE.RepeatWrapping;
  abebeStreetFleeceMap.wrapT = THREE.RepeatWrapping;
  const abebeStreetFleeceBump = tuneTex(new THREE.CanvasTexture(stFleeceBmpCanvas), false);
  abebeStreetFleeceBump.wrapS = THREE.RepeatWrapping;
  abebeStreetFleeceBump.wrapT = THREE.RepeatWrapping;

  // Reference-matched Gold / Crimson / Olive / Cream geometric diamond tibeb woven trim on charcoal ground
  const { canvas: stTibebCanvas, ctx: sttCtx } = makeCanvas(256, 128);
  const { canvas: stTibebBmpCanvas, ctx: sttbCtx } = makeCanvas(256, 128);
  sttCtx.fillStyle = '#171516';
  sttCtx.fillRect(0, 0, 256, 128);
  sttbCtx.fillStyle = '#5e5e5e';
  sttbCtx.fillRect(0, 0, 256, 128);

  // Subtle woven charcoal base hatch
  for (let y = 0; y < 128; y += 3) {
    sttCtx.fillStyle = y % 6 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.2)';
    sttCtx.fillRect(0, y, 256, 1.5);
  }

  // Top & bottom warm antique gold outer border lines + zig-zag sawtooth teeth
  for (const [lineY, toothTipY, baseY] of [
    [5, 22, 10],
    [119, 106, 118],
  ] as const) {
    sttCtx.fillStyle = '#d4ad54';
    sttCtx.fillRect(0, lineY, 256, 4);
    sttbCtx.fillStyle = '#bcbcbc';
    sttbCtx.fillRect(0, lineY, 256, 4);

    for (let x = 0; x < 256; x += 16) {
      sttCtx.fillStyle = '#e7cf8e';
      sttCtx.beginPath();
      sttCtx.moveTo(x, baseY);
      sttCtx.lineTo(x + 8, toothTipY);
      sttCtx.lineTo(x + 16, baseY);
      sttCtx.closePath();
      sttCtx.fill();

      sttCtx.fillStyle = '#8b1e24';
      sttCtx.fillRect(x + 6.5, (baseY + toothTipY) * 0.5 - 1.5, 3, 3);

      sttbCtx.fillStyle = '#c8c8c8';
      sttbCtx.beginPath();
      sttbCtx.moveTo(x, baseY);
      sttbCtx.lineTo(x + 8, toothTipY);
      sttbCtx.lineTo(x + 16, baseY);
      sttbCtx.closePath();
      sttbCtx.fill();
    }
  }

  // Inner thin framing gold + olive piping rails
  sttCtx.fillStyle = '#c6993d';
  sttCtx.fillRect(0, 25, 256, 3);
  sttCtx.fillRect(0, 100, 256, 3);
  sttbCtx.fillStyle = '#b4b4b4';
  sttbCtx.fillRect(0, 25, 256, 3);
  sttbCtx.fillRect(0, 100, 256, 3);

  // Repeating stepped Ethiopian diamond medallions (alternating crimson & dark-olive cores with cream/gold borders)
  for (let i = 0; i < 4; i++) {
    const cx = 32 + i * 64;
    const cy = 64;
    const outerFill = i % 2 === 0 ? '#8c1d23' : '#3d4d2a';
    const innerFill = i % 2 === 0 ? '#3d4d2a' : '#8c1d23';

    const fillDiamond = (
      ctx: CanvasRenderingContext2D,
      rx: number,
      ry: number,
      color: string,
    ) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(cx, cy - ry);
      ctx.lineTo(cx + rx, cy);
      ctx.lineTo(cx, cy + ry);
      ctx.lineTo(cx - rx, cy);
      ctx.closePath();
      ctx.fill();
    };

    fillDiamond(sttCtx, 29, 32, '#d8b25c');
    fillDiamond(sttCtx, 24, 26, '#181516');
    fillDiamond(sttCtx, 20, 22, outerFill);
    fillDiamond(sttCtx, 13, 14, '#ecdab0');
    fillDiamond(sttCtx, 9, 10, innerFill);
    fillDiamond(sttCtx, 4, 4.5, '#f2e4bd');

    fillDiamond(sttbCtx, 29, 32, '#d8d8d8');
    fillDiamond(sttbCtx, 24, 26, '#646464');
    fillDiamond(sttbCtx, 20, 22, '#cfcfcf');
    fillDiamond(sttbCtx, 9, 10, '#ededed');

    // Lattice chevron connectors between adjacent diamond medallions
    for (const sx of [-32, 32] as const) {
      sttCtx.fillStyle = sx < 0 ? '#c99f44' : '#7b2429';
      sttCtx.beginPath();
      sttCtx.moveTo(cx + sx, cy - 18);
      sttCtx.lineTo(cx + sx * 0.56, cy);
      sttCtx.lineTo(cx + sx, cy + 18);
      sttCtx.closePath();
      sttCtx.fill();

      sttCtx.fillStyle = '#e8d49c';
      sttCtx.fillRect(cx + sx * 0.72 - 1.5, cy - 1.5, 3, 3);
    }
  }
  // Fine embroidery cross-thread shimmer across entire ribbon
  sttCtx.strokeStyle = 'rgba(255, 244, 212, 0.14)';
  sttCtx.lineWidth = 1;
  for (let x = 2; x < 256; x += 4) {
    sttCtx.beginPath();
    sttCtx.moveTo(x, 4);
    sttCtx.lineTo(x, 124);
    sttCtx.stroke();
  }
  const abebeStreetTibebMap = tuneTex(new THREE.CanvasTexture(stTibebCanvas), true);
  abebeStreetTibebMap.wrapS = THREE.RepeatWrapping;
  abebeStreetTibebMap.wrapT = THREE.ClampToEdgeWrapping;
  const abebeStreetTibebBump = tuneTex(new THREE.CanvasTexture(stTibebBmpCanvas), false);
  abebeStreetTibebBump.wrapS = THREE.RepeatWrapping;
  abebeStreetTibebBump.wrapT = THREE.ClampToEdgeWrapping;

  // Matte black tumbled sneaker leather for Streetwear High-Tops
  const { canvas: stShoeCanvas, ctx: stsCtx } = makeCanvas(256, 256);
  stsCtx.fillStyle = '#1c1b20';
  stsCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2200; i++) {
    const lx = shoeRand(i * 1.7 + 3) * 256;
    const ly = shoeRand(i * 3.1 + 9) * 256;
    const lr = 1.0 + shoeRand(i * 4.3) * 1.6;
    stsCtx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.045)' : 'rgba(6,6,8,0.2)';
    stsCtx.beginPath();
    stsCtx.arc(lx, ly, lr, 0, Math.PI * 2);
    stsCtx.fill();
  }
  const abebeStreetShoeLeatherMap = tuneTex(new THREE.CanvasTexture(stShoeCanvas), true);
  abebeStreetShoeLeatherMap.wrapS = THREE.RepeatWrapping;
  abebeStreetShoeLeatherMap.wrapT = THREE.RepeatWrapping;

  // Black sneaker tongue with antique gold Meskel Cross crest (matches high-top photo)
  const { canvas: stTongueCanvas, ctx: stgCtx } = makeCanvas(256, 256);
  stgCtx.drawImage(stShoeCanvas, 0, 0);
  stgCtx.strokeStyle = 'rgba(212, 173, 84, 0.35)';
  stgCtx.lineWidth = 2;
  stgCtx.beginPath();
  stgCtx.roundRect(14, 14, 228, 232, 28);
  stgCtx.stroke();
  // Draw antique gold Meskel cross directly onto black tongue canvas
  stgCtx.save();
  stgCtx.translate(128, 86);
  stgCtx.fillStyle = '#d8ae48';
  stgCtx.strokeStyle = '#9c7422';
  stgCtx.lineWidth = 2.2;
  for (let k = 0; k < 4; k++) {
    stgCtx.save();
    stgCtx.rotate((k * Math.PI) / 2);
    stgCtx.beginPath();
    stgCtx.moveTo(-6, -8);
    stgCtx.lineTo(-14, -28);
    stgCtx.lineTo(-22, -28);
    stgCtx.lineTo(0, -44);
    stgCtx.lineTo(22, -28);
    stgCtx.lineTo(14, -28);
    stgCtx.lineTo(6, -8);
    stgCtx.closePath();
    stgCtx.fill();
    stgCtx.stroke();
    stgCtx.beginPath();
    stgCtx.arc(0, -46, 3.6, 0, Math.PI * 2);
    stgCtx.fill();
    stgCtx.restore();
  }
  stgCtx.beginPath();
  stgCtx.arc(0, 0, 14, 0, Math.PI * 2);
  stgCtx.stroke();
  stgCtx.beginPath();
  stgCtx.arc(0, 0, 6, 0, Math.PI * 2);
  stgCtx.fill();
  stgCtx.restore();
  stgCtx.font = '700 26px "Inter", "Segoe UI", system-ui, sans-serif';
  stgCtx.textAlign = 'center';
  stgCtx.textBaseline = 'middle';
  stgCtx.fillStyle = '#d8ae48';
  stgCtx.fillText('ETHIOPIA', 128, 154);
  const abebeStreetShoeTongueMap = tuneTex(new THREE.CanvasTexture(stTongueCanvas), true);

  // Matte black high-top cupsole sidewall
  const { canvas: stSoleCanvas, ctx: stslCtx } = makeCanvas(512, 128);
  stslCtx.fillStyle = '#1b1a1e';
  stslCtx.fillRect(0, 0, 512, 128);
  stslCtx.fillStyle = '#2d2b31';
  stslCtx.fillRect(0, 14, 512, 3);
  stslCtx.strokeStyle = 'rgba(60, 56, 66, 0.55)';
  stslCtx.lineWidth = 2.5;
  for (let x = 0; x < 512; x += 44) {
    stslCtx.beginPath();
    stslCtx.moveTo(x + 4, 92);
    stslCtx.lineTo(x + 4, 42);
    stslCtx.lineTo(x + 36, 42);
    stslCtx.lineTo(x + 36, 82);
    stslCtx.lineTo(x + 16, 82);
    stslCtx.lineTo(x + 16, 58);
    stslCtx.lineTo(x + 26, 58);
    stslCtx.stroke();
  }
  const abebeStreetShoeSoleMap = tuneTex(new THREE.CanvasTexture(stSoleCanvas), true);
  abebeStreetShoeSoleMap.wrapS = THREE.RepeatWrapping;
  abebeStreetShoeSoleMap.wrapT = THREE.ClampToEdgeWrapping;

  // 13c. Abebe Royal Plum (Outfit 3) Reference-Matched Plum Linen, Tibeb Trim, Stole & Plum Low-Tops
  const { canvas: plLinenCanvas, ctx: plfCtx } = makeCanvas(256, 256);
  const { canvas: plLinenBmpCanvas, ctx: plfbCtx } = makeCanvas(256, 256);
  plfCtx.fillStyle = '#4c2358';
  plfCtx.fillRect(0, 0, 256, 256);
  plfbCtx.fillStyle = '#808080';
  plfbCtx.fillRect(0, 0, 256, 256);
  // Crisp linen-cotton slub warp & weft threads
  for (let y = 0; y < 256; y += 2) {
    const slub = (y * 17) % 11 === 0;
    plfCtx.fillStyle = slub
      ? 'rgba(136, 84, 152, 0.14)'
      : y % 4 === 0
        ? 'rgba(255, 232, 255, 0.038)'
        : 'rgba(24, 8, 34, 0.14)';
    plfCtx.fillRect(0, y, 256, 1);
    plfbCtx.fillStyle = y % 4 === 0 ? 'rgba(156,156,156,0.22)' : 'rgba(104,104,104,0.22)';
    plfbCtx.fillRect(0, y, 256, 1);
  }
  for (let x = 0; x < 256; x += 2) {
    const slub = (x * 13) % 9 === 0;
    plfCtx.fillStyle = slub
      ? 'rgba(128, 76, 144, 0.11)'
      : x % 4 === 0
        ? 'rgba(240, 210, 250, 0.028)'
        : 'rgba(28, 10, 38, 0.11)';
    plfCtx.fillRect(x, 0, 1, 256);
  }
  for (let i = 0; i < 2200; i++) {
    const lx = shoeRand(i * 2.7 + 11) * 256;
    const ly = shoeRand(i * 4.3 + 23) * 256;
    const light = i % 3 !== 0;
    plfCtx.fillStyle = light ? 'rgba(164, 112, 180, 0.06)' : 'rgba(22, 7, 32, 0.12)';
    plfCtx.fillRect(lx, ly, 2, 1.2);
    plfbCtx.fillStyle = light ? 'rgba(148, 148, 148, 0.2)' : 'rgba(110, 110, 110, 0.2)';
    plfbCtx.fillRect(lx, ly, 2, 1.2);
  }
  const abebePlumLinenMap = tuneTex(new THREE.CanvasTexture(plLinenCanvas), true);
  abebePlumLinenMap.wrapS = THREE.RepeatWrapping;
  abebePlumLinenMap.wrapT = THREE.RepeatWrapping;
  const abebePlumLinenBump = tuneTex(new THREE.CanvasTexture(plLinenBmpCanvas), false);
  abebePlumLinenBump.wrapS = THREE.RepeatWrapping;
  abebePlumLinenBump.wrapT = THREE.RepeatWrapping;

  // Royal Plum woven tibeb border (antique gold, magenta/wine, deep cobalt-indigo, rust & warm cream)
  const { canvas: plTibebCanvas, ctx: pltCtx } = makeCanvas(256, 128);
  const { canvas: plTibebBmpCanvas, ctx: pltbCtx } = makeCanvas(256, 128);
  pltCtx.fillStyle = '#472053';
  pltCtx.fillRect(0, 0, 256, 128);
  pltbCtx.fillStyle = '#686868';
  pltbCtx.fillRect(0, 0, 256, 128);

  // Subtle woven plum base warp texture
  for (let y = 0; y < 128; y += 3) {
    pltCtx.fillStyle = y % 6 === 0 ? 'rgba(245, 224, 186, 0.05)' : 'rgba(24, 8, 34, 0.18)';
    pltCtx.fillRect(0, y, 256, 1.5);
  }

  // Outer selvedge cream/gold/rust pinstripe rails
  for (const [yCream, yGold, yRust] of [
    [6, 12, 18],
    [118, 112, 106],
  ] as const) {
    pltCtx.fillStyle = '#ebdcb8';
    pltCtx.fillRect(0, yCream, 256, 3.5);
    pltCtx.fillStyle = '#d2a657';
    pltCtx.fillRect(0, yGold, 256, 3.5);
    pltCtx.fillStyle = '#a44b32';
    pltCtx.fillRect(0, yRust, 256, 2.5);

    pltbCtx.fillStyle = '#c2c2c2';
    pltbCtx.fillRect(0, yCream, 256, 3.5);
    pltbCtx.fillRect(0, yGold, 256, 3.5);
  }

  // Delicate cream tooth border lines framing the central geometric diamond band
  pltCtx.fillStyle = '#d2a657';
  pltCtx.fillRect(0, 25, 256, 2.5);
  pltCtx.fillRect(0, 100, 256, 2.5);
  for (let x = 0; x < 256; x += 12) {
    pltCtx.fillStyle = '#ebdcb8';
    pltCtx.fillRect(x + 2, 21, 5, 3);
    pltCtx.fillRect(x + 2, 104, 5, 3);
  }

  // Alternating Ethiopian stepped geometric diamond medallions (indigo-cobalt & magenta-wine with gold/cream steps)
  for (let i = 0; i < 4; i++) {
    const cx = 32 + i * 64;
    const cy = 64;
    const isCobaltLead = i % 2 === 0;
    const outerFill = isCobaltLead ? '#3e467a' : '#9c3370';
    const innerFill = isCobaltLead ? '#9c3370' : '#3e467a';

    const fillPlumDiamond = (
      ctx: CanvasRenderingContext2D,
      rx: number,
      ry: number,
      color: string,
    ) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(cx, cy - ry);
      ctx.lineTo(cx + rx, cy);
      ctx.lineTo(cx, cy + ry);
      ctx.lineTo(cx - rx, cy);
      ctx.closePath();
      ctx.fill();
    };

    fillPlumDiamond(pltCtx, 30, 34, '#d2a657');
    fillPlumDiamond(pltCtx, 25, 28, '#ebdcb8');
    fillPlumDiamond(pltCtx, 21, 24, outerFill);
    fillPlumDiamond(pltCtx, 14, 16, '#d2a657');
    fillPlumDiamond(pltCtx, 10, 11.5, innerFill);
    fillPlumDiamond(pltCtx, 4.5, 5, '#ebdcb8');

    fillPlumDiamond(pltbCtx, 30, 34, '#d6d6d6');
    fillPlumDiamond(pltbCtx, 21, 24, '#a8a8a8');
    fillPlumDiamond(pltbCtx, 14, 16, '#ededed');

    // Rust & gold chevron side-locks between medallions
    for (const sx of [-32, 32] as const) {
      pltCtx.fillStyle = '#a44b32';
      pltCtx.beginPath();
      pltCtx.moveTo(cx + sx, cy - 20);
      pltCtx.lineTo(cx + sx * 0.56, cy);
      pltCtx.lineTo(cx + sx, cy + 20);
      pltCtx.closePath();
      pltCtx.fill();

      pltCtx.fillStyle = '#ebdcb8';
      pltCtx.fillRect(cx + sx * 0.72 - 2, cy - 2, 4, 4);
    }
  }
  // Fine loom weave over tibeb band
  pltCtx.strokeStyle = 'rgba(245, 224, 186, 0.14)';
  pltCtx.lineWidth = 1;
  for (let x = 2; x < 256; x += 4) {
    pltCtx.beginPath();
    pltCtx.moveTo(x, 4);
    pltCtx.lineTo(x, 124);
    pltCtx.stroke();
  }
  const abebePlumTibebMap = tuneTex(new THREE.CanvasTexture(plTibebCanvas), true);
  abebePlumTibebMap.wrapS = THREE.RepeatWrapping;
  abebePlumTibebMap.wrapT = THREE.ClampToEdgeWrapping;
  const abebePlumTibebBump = tuneTex(new THREE.CanvasTexture(plTibebBmpCanvas), false);
  abebePlumTibebBump.wrapS = THREE.RepeatWrapping;
  abebePlumTibebBump.wrapT = THREE.ClampToEdgeWrapping;

  // Woven plum-and-gold stole fabric map (plum body edges + pinstripe rails + center geometric tibeb lattice)
  const { canvas: plStoleCanvas, ctx: plsCtx } = makeCanvas(256, 256);
  plsCtx.drawImage(plLinenCanvas, 0, 0);
  // Subtle plum-gold pinstripe flanks
  for (const px of [18, 28, 38, 214, 224, 234]) {
    plsCtx.fillStyle = px === 28 || px === 224 ? '#d2a657' : 'rgba(235, 220, 184, 0.48)';
    plsCtx.fillRect(px, 0, 2.5, 256);
  }
  // Central repeating gold/magenta/indigo diamond weave running vertically down stole
  plsCtx.fillStyle = '#3b1847';
  plsCtx.fillRect(58, 0, 140, 256);
  plsCtx.fillStyle = '#d2a657';
  plsCtx.fillRect(58, 0, 5, 256);
  plsCtx.fillRect(193, 0, 5, 256);
  plsCtx.fillStyle = '#a44b32';
  plsCtx.fillRect(67, 0, 3, 256);
  plsCtx.fillRect(186, 0, 3, 256);
  for (let row = 0; row < 4; row++) {
    const cy = 32 + row * 64;
    const cx = 128;
    const cOuter = row % 2 === 0 ? '#9c3370' : '#3e467a';
    const cInner = row % 2 === 0 ? '#3e467a' : '#d2a657';
    const drawSD = (rx: number, ry: number, col: string) => {
      plsCtx.fillStyle = col;
      plsCtx.beginPath();
      plsCtx.moveTo(cx, cy - ry);
      plsCtx.lineTo(cx + rx, cy);
      plsCtx.lineTo(cx, cy + ry);
      plsCtx.lineTo(cx - rx, cy);
      plsCtx.closePath();
      plsCtx.fill();
    };
    drawSD(48, 28, '#d2a657');
    drawSD(40, 23, '#ebdcb8');
    drawSD(34, 19, cOuter);
    drawSD(22, 13, '#d2a657');
    drawSD(14, 8, cInner);
    drawSD(6, 4, '#ebdcb8');
  }
  const abebePlumStoleMap = tuneTex(new THREE.CanvasTexture(plStoleCanvas), true);
  abebePlumStoleMap.wrapS = THREE.ClampToEdgeWrapping;
  abebePlumStoleMap.wrapT = THREE.RepeatWrapping;

  // Deep-plum tumbled leather sneaker upper for Royal Plum Low-Tops
  const { canvas: plShoeCanvas, ctx: plshCtx } = makeCanvas(256, 256);
  plshCtx.fillStyle = '#4a2359';
  plshCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2200; i++) {
    const lx = shoeRand(i * 1.9 + 7) * 256;
    const ly = shoeRand(i * 3.3 + 11) * 256;
    const lr = 1.0 + shoeRand(i * 4.1) * 1.6;
    plshCtx.fillStyle = i % 2 === 0 ? 'rgba(170, 114, 188, 0.12)' : 'rgba(26, 10, 34, 0.2)';
    plshCtx.beginPath();
    plshCtx.arc(lx, ly, lr, 0, Math.PI * 2);
    plshCtx.fill();
  }
  const abebePlumShoeLeatherMap = tuneTex(new THREE.CanvasTexture(plShoeCanvas), true);
  abebePlumShoeLeatherMap.wrapS = THREE.RepeatWrapping;
  abebePlumShoeLeatherMap.wrapT = THREE.RepeatWrapping;

  // Matte deep-plum suede nap for toe mudguard & heel counter
  const { canvas: plSuedeCanvas, ctx: plsuCtx } = makeCanvas(256, 256);
  plsuCtx.fillStyle = '#3a1946';
  plsuCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3400; i++) {
    const sx = shoeRand(i * 2.3 + 17) * 256;
    const sy = shoeRand(i * 3.7 + 29) * 256;
    plsuCtx.fillStyle = i % 2 === 0 ? 'rgba(130, 74, 148, 0.11)' : 'rgba(22, 6, 30, 0.22)';
    plsuCtx.fillRect(sx, sy, 2, 2);
  }
  const abebePlumShoeSuedeMap = tuneTex(new THREE.CanvasTexture(plSuedeCanvas), true);
  abebePlumShoeSuedeMap.wrapS = THREE.RepeatWrapping;
  abebePlumShoeSuedeMap.wrapT = THREE.RepeatWrapping;

  // Deep-plum sneaker tongue with woven antique-gold/magenta tibeb crest patch
  const { canvas: plTongueCanvas, ctx: pltgCtx } = makeCanvas(256, 256);
  pltgCtx.drawImage(plShoeCanvas, 0, 0);
  pltgCtx.strokeStyle = 'rgba(210, 166, 87, 0.45)';
  pltgCtx.lineWidth = 2;
  pltgCtx.beginPath();
  pltgCtx.roundRect(16, 16, 224, 224, 26);
  pltgCtx.stroke();
  // Woven gold/plum/cobalt tibeb crest tab at top of tongue
  pltgCtx.fillStyle = '#381744';
  pltgCtx.fillRect(58, 36, 140, 88);
  pltgCtx.strokeStyle = '#d2a657';
  pltgCtx.lineWidth = 4;
  pltgCtx.strokeRect(58, 36, 140, 88);
  for (const [cx, fillCol] of [
    [94, '#9c3370'],
    [128, '#3e467a'],
    [162, '#9c3370'],
  ] as const) {
    pltgCtx.fillStyle = '#d2a657';
    pltgCtx.beginPath();
    pltgCtx.moveTo(cx, 54);
    pltgCtx.lineTo(cx + 18, 80);
    pltgCtx.lineTo(cx, 106);
    pltgCtx.lineTo(cx - 18, 80);
    pltgCtx.closePath();
    pltgCtx.fill();
    pltgCtx.fillStyle = fillCol;
    pltgCtx.beginPath();
    pltgCtx.moveTo(cx, 62);
    pltgCtx.lineTo(cx + 11, 80);
    pltgCtx.lineTo(cx, 98);
    pltgCtx.lineTo(cx - 11, 80);
    pltgCtx.closePath();
    pltgCtx.fill();
  }
  const abebePlumShoeTongueMap = tuneTex(new THREE.CanvasTexture(plTongueCanvas), true);

  // Deep-plum low-top rubber cupsole sidewall
  const { canvas: plSoleCanvas, ctx: plslCtx } = makeCanvas(512, 128);
  plslCtx.fillStyle = '#3c1b48';
  plslCtx.fillRect(0, 0, 512, 128);
  plslCtx.fillStyle = '#572d66';
  plslCtx.fillRect(0, 12, 512, 4);
  plslCtx.fillStyle = '#291032';
  plslCtx.fillRect(0, 26, 512, 4);
  plslCtx.strokeStyle = 'rgba(104, 62, 120, 0.45)';
  plslCtx.lineWidth = 2;
  for (let x = 16; x < 512; x += 48) {
    plslCtx.beginPath();
    plslCtx.moveTo(x, 46);
    plslCtx.lineTo(x + 24, 46);
    plslCtx.lineTo(x + 12, 84);
    plslCtx.closePath();
    plslCtx.stroke();
  }
  const abebePlumShoeSoleMap = tuneTex(new THREE.CanvasTexture(plSoleCanvas), true);
  abebePlumShoeSoleMap.wrapS = THREE.RepeatWrapping;
  abebePlumShoeSoleMap.wrapT = THREE.ClampToEdgeWrapping;

  // 14. Procedural Ethiopian Woven Arch Textures (4 watermark-free variants + shared coil bump + radial medallions)
  const drawSefedDisc = (
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    r: number,
    rings: readonly string[],
    rayColorA: string,
    rayColorB: string,
    rays: number,
    rimColor: string,
  ) => {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.clip();

    // Base coil gradient fill
    ctx.fillStyle = rings[0];
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);

    // Concentric woven grass bands
    const bandCount = Math.max(6, Math.round(r / 8));
    for (let b = bandCount; b >= 1; b--) {
      const br = (b / bandCount) * r;
      ctx.beginPath();
      ctx.arc(cx, cy, br, 0, Math.PI * 2);
      ctx.fillStyle = rings[b % rings.length];
      ctx.fill();
    }

    // Radiating geometric star / triangular woven petals
    const step = (Math.PI * 2) / rays;
    for (let i = 0; i < rays; i++) {
      const a = i * step;
      const midA = a + step * 0.5;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * (r * 0.16), cy + Math.sin(a) * (r * 0.16));
      ctx.lineTo(cx + Math.cos(midA) * (r * 0.94), cy + Math.sin(midA) * (r * 0.94));
      ctx.lineTo(cx + Math.cos(a + step) * (r * 0.16), cy + Math.sin(a + step) * (r * 0.16));
      ctx.closePath();
      ctx.fillStyle = i % 2 === 0 ? rayColorA : rayColorB;
      ctx.globalAlpha = 0.88;
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Stepped zig-zag ring accent
    ctx.strokeStyle = rimColor;
    ctx.lineWidth = Math.max(1.5, r * 0.045);
    ctx.beginPath();
    const zigSteps = rays * 2;
    for (let i = 0; i <= zigSteps; i++) {
      const a = (i / zigSteps) * Math.PI * 2;
      const zr = i % 2 === 0 ? r * 0.62 : r * 0.48;
      const x = cx + Math.cos(a) * zr;
      const y = cy + Math.sin(a) * zr;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.stroke();

    // Inner natural straw eye
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.16, 0, Math.PI * 2);
    ctx.fillStyle = '#f5e6c4';
    ctx.fill();

    // Fine concentric grass coil grooves + stitch ticks
    for (let cr = r * 0.08; cr < r; cr += Math.max(4, r * 0.085)) {
      ctx.strokeStyle = 'rgba(28, 14, 6, 0.24)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(cx, cy, cr, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();

    // Outer braided rim
    ctx.beginPath();
    ctx.arc(cx, cy, r - 1.5, 0, Math.PI * 2);
    ctx.strokeStyle = rimColor;
    ctx.lineWidth = Math.max(3, r * 0.065);
    ctx.stroke();
  };

  const drawArchCoilOverlay = (ctx: CanvasRenderingContext2D, w: number, h: number, spacing: number, alpha: number) => {
    ctx.save();
    ctx.strokeStyle = `rgba(30, 15, 6, ${alpha})`;
    ctx.lineWidth = 1.3;
    const cx = w * 0.5;
    const cy = h * 0.52;
    for (let r = spacing; r < Math.max(w, h) * 0.95; r += spacing) {
      ctx.beginPath();
      ctx.ellipse(cx, cy, r * 0.95, r * 1.15, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Subtle vertical woven reed stitch lines
    ctx.strokeStyle = `rgba(255, 240, 200, ${alpha * 0.4})`;
    ctx.lineWidth = 1;
    for (let i = 0; i < 64; i++) {
      const a = (i / 64) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 18, cy + Math.sin(a) * 20);
      ctx.lineTo(cx + Math.cos(a) * w * 0.72, cy + Math.sin(a) * h * 0.78);
      ctx.stroke();
    }
    ctx.restore();
  };

  // Shared linear concentric coil bump map
  const { canvas: coilBumpCanvas, ctx: cbCtx } = makeCanvas(512, 512);
  cbCtx.fillStyle = '#555555';
  cbCtx.fillRect(0, 0, 512, 512);
  for (let r = 8; r < 420; r += 10) {
    cbCtx.beginPath();
    cbCtx.arc(256, 256, r, 0, Math.PI * 2);
    cbCtx.strokeStyle = '#d8d8d8';
    cbCtx.lineWidth = 5;
    cbCtx.stroke();
    cbCtx.beginPath();
    cbCtx.arc(256, 256, r + 4, 0, Math.PI * 2);
    cbCtx.strokeStyle = '#262626';
    cbCtx.lineWidth = 2;
    cbCtx.stroke();
  }
  // Radial grass stitch ticks over coils
  for (let i = 0; i < 90; i++) {
    const a = (i / 90) * Math.PI * 2;
    cbCtx.beginPath();
    cbCtx.moveTo(256 + Math.cos(a) * 14, 256 + Math.sin(a) * 14);
    cbCtx.lineTo(256 + Math.cos(a) * 370, 256 + Math.sin(a) * 370);
    cbCtx.strokeStyle = 'rgba(20, 20, 20, 0.25)';
    cbCtx.lineWidth = 1.6;
    cbCtx.stroke();
  }
  const wovenArchCoilBump = tuneTex(new THREE.CanvasTexture(coilBumpCanvas), false);
  wovenArchCoilBump.wrapS = THREE.ClampToEdgeWrapping;
  wovenArchCoilBump.wrapT = THREE.ClampToEdgeWrapping;

  // Variant 0: Colorful Sefed Basket Collage (inspired by images 1 & 2)
  const { canvas: wa0Canvas, ctx: wa0 } = makeCanvas(512, 512);
  wa0.fillStyle = '#1d100a';
  wa0.fillRect(0, 0, 512, 512);
  const collageDiscs: Array<[number, number, number, readonly string[], string, string, number, string]> = [
    [95, 110, 96, ['#15803d', '#facc15', '#b91c1c', '#fef3c7'], '#b91c1c', '#facc15', 8, '#15803d'],
    [418, 125, 92, ['#0284c7', '#fef3c7', '#b91c1c', '#f59e0b'], '#0284c7', '#f59e0b', 10, '#7f1d1d'],
    [258, 92, 86, ['#7e22ce', '#facc15', '#10b981', '#1e293b'], '#f472b6', '#facc15', 9, '#b91c1c'],
    [82, 300, 108, ['#b91c1c', '#1c1917', '#fef3c7', '#0284c7'], '#15803d', '#fef3c7', 12, '#eab308'],
    [426, 315, 104, ['#eab308', '#15803d', '#dc2626', '#1e1b4b'], '#dc2626', '#0ea5e9', 10, '#fef08a'],
    [256, 265, 118, ['#1e293b', '#facc15', '#0ea5e9', '#fef3c7', '#dc2626'], '#dc2626', '#16a34a', 10, '#fef3c7'],
    [138, 448, 98, ['#f59e0b', '#7c2d12', '#fef3c7', '#16a34a'], '#15803d', '#eab308', 8, '#b91c1c'],
    [372, 446, 98, ['#0e7490', '#f43f5e', '#fde047', '#f8fafc'], '#eab308', '#0284c7', 12, '#991b1b'],
  ];
  collageDiscs.forEach(([x, y, r, rings, a, b, rays, rim]) => {
    drawSefedDisc(wa0, x, y, r, rings, a, b, rays, rim);
  });
  // Top hero overlapping crown basket
  drawSefedDisc(wa0, 256, 256, 86, ['#991b1b', '#facc15', '#fef3c7', '#15803d'], '#15803d', '#facc15', 8, '#fef3c7');
  const wovenArchMap0 = tuneTex(new THREE.CanvasTexture(wa0Canvas), true);

  // Variant 1: Crimson & Gold Sunburst Coils (inspired by image 3)
  const { canvas: wa1Canvas, ctx: wa1 } = makeCanvas(512, 512);
  wa1.fillStyle = '#991b1b';
  wa1.fillRect(0, 0, 512, 512);
  const v1Rings = ['#b91c1c', '#d97706', '#7c2d12', '#991b1b', '#facc15', '#fef3c7'];
  for (let b = 22; b >= 1; b--) {
    wa1.beginPath();
    wa1.ellipse(256, 268, b * 14.5, b * 17.5, 0, 0, Math.PI * 2);
    wa1.fillStyle = v1Rings[b % v1Rings.length];
    wa1.fill();
  }
  // 8 bold radiating cream & amber star points
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const hw = 0.24;
    wa1.beginPath();
    wa1.moveTo(256 + Math.cos(a - hw) * 58, 268 + Math.sin(a - hw) * 68);
    wa1.lineTo(256 + Math.cos(a) * 238, 268 + Math.sin(a) * 265);
    wa1.lineTo(256 + Math.cos(a + hw) * 58, 268 + Math.sin(a + hw) * 68);
    wa1.closePath();
    wa1.fillStyle = i % 2 === 0 ? '#fdf6e3' : '#854d0e';
    wa1.fill();
    wa1.strokeStyle = '#eab308';
    wa1.lineWidth = 4;
    wa1.stroke();
  }
  drawSefedDisc(wa1, 256, 268, 72, ['#7c2d12', '#d97706', '#fef3c7', '#b91c1c'], '#facc15', '#fdf6e3', 8, '#facc15');
  drawArchCoilOverlay(wa1, 512, 512, 11, 0.3);
  const wovenArchMap1 = tuneTex(new THREE.CanvasTexture(wa1Canvas), true);

  // Variant 2: Turquoise & Plum Sunburst Coils (inspired by image 5)
  const { canvas: wa2Canvas, ctx: wa2 } = makeCanvas(512, 512);
  wa2.fillStyle = '#0e7490';
  wa2.fillRect(0, 0, 512, 512);
  const v2Rings = ['#0284c7', '#be123c', '#eab308', '#581c4f', '#38bdf8', '#d97706'];
  for (let b = 22; b >= 1; b--) {
    wa2.beginPath();
    wa2.ellipse(256, 272, b * 14.5, b * 17.5, 0, 0, Math.PI * 2);
    wa2.fillStyle = v2Rings[b % v2Rings.length];
    wa2.fill();
  }
  // Luminous cream sunburst teeth radiating from center
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    wa2.beginPath();
    wa2.moveTo(256 + Math.cos(a - 0.14) * 72, 272 + Math.sin(a - 0.14) * 80);
    wa2.lineTo(256 + Math.cos(a) * (i % 2 === 0 ? 195 : 148), 272 + Math.sin(a) * (i % 2 === 0 ? 225 : 168));
    wa2.lineTo(256 + Math.cos(a + 0.14) * 72, 272 + Math.sin(a + 0.14) * 80);
    wa2.closePath();
    wa2.fillStyle = i % 2 === 0 ? '#f8eed3' : '#eab308';
    wa2.fill();
  }
  drawSefedDisc(wa2, 256, 272, 86, ['#f5e7c1', '#ebd6a0', '#d8bc7e', '#f9f1db'], '#f8eed3', '#d8bc7e', 12, '#eab308');
  drawArchCoilOverlay(wa2, 512, 512, 11, 0.28);
  const wovenArchMap2 = tuneTex(new THREE.CanvasTexture(wa2Canvas), true);

  // Variant 3: Earthy Straw, Espresso & Burnt Orange (inspired by image 4)
  const { canvas: wa3Canvas, ctx: wa3 } = makeCanvas(512, 512);
  wa3.fillStyle = '#3b1f14';
  wa3.fillRect(0, 0, 512, 512);
  // Checkerboard terracotta/charcoal/ivory border bands
  for (let row = 0; row < 18; row++) {
    for (let col = 0; col < 18; col++) {
      const dist = Math.hypot((col - 8.5) / 8.5, (row - 8.5) / 8.5);
      if (dist > 0.68) {
        const mod = (row + col) % 4;
        wa3.fillStyle = mod === 0 ? '#d96b27' : mod === 1 ? '#3c4146' : mod === 2 ? '#f3e5c3' : '#3b1f14';
        wa3.fillRect(col * 29, row * 29, 28, 28);
      }
    }
  }
  // Bold dark espresso oval collar frame
  wa3.beginPath();
  wa3.ellipse(256, 266, 178, 212, 0, 0, Math.PI * 2);
  wa3.fillStyle = '#3b1f14';
  wa3.fill();
  // Warm golden natural-straw concentric center
  const strawRings = ['#e8cf9b', '#dcbf83', '#f0dbb0', '#cfa96c'];
  for (let b = 14; b >= 1; b--) {
    wa3.beginPath();
    wa3.ellipse(256, 266, b * 11.2, b * 13.4, 0, 0, Math.PI * 2);
    wa3.fillStyle = strawRings[b % strawRings.length];
    wa3.fill();
  }
  drawArchCoilOverlay(wa3, 512, 512, 11, 0.34);
  const wovenArchMap3 = tuneTex(new THREE.CanvasTexture(wa3Canvas), true);

  // 4 matching centered radial sefed basket medallion textures for the 3D relief discs
  const makeMedallionTex = (
    rings: readonly string[],
    rayA: string,
    rayB: string,
    rays: number,
    rim: string,
  ): THREE.CanvasTexture => {
    const { canvas, ctx } = makeCanvas(256, 256);
    ctx.fillStyle = rim;
    ctx.fillRect(0, 0, 256, 256);
    drawSefedDisc(ctx, 128, 128, 124, rings, rayA, rayB, rays, rim);
    return tuneTex(new THREE.CanvasTexture(canvas), true);
  };
  const wovenArchMedallionMaps: [
    THREE.CanvasTexture,
    THREE.CanvasTexture,
    THREE.CanvasTexture,
    THREE.CanvasTexture,
  ] = [
    makeMedallionTex(['#15803d', '#facc15', '#dc2626', '#0284c7', '#fef3c7'], '#dc2626', '#facc15', 10, '#14532d'),
    makeMedallionTex(['#991b1b', '#eab308', '#fdf6e3', '#7c2d12'], '#fdf6e3', '#eab308', 8, '#7c2d12'),
    makeMedallionTex(['#0284c7', '#be123c', '#eab308', '#581c4f', '#f8eed3'], '#f8eed3', '#0ea5e9', 12, '#581c4f'),
    makeMedallionTex(['#e8cf9b', '#d96b27', '#3b1f14', '#f3e5c3'], '#d96b27', '#3b1f14', 8, '#3b1f14'),
  ];

  const wovenArchMaps: [
    THREE.CanvasTexture,
    THREE.CanvasTexture,
    THREE.CanvasTexture,
    THREE.CanvasTexture,
  ] = [wovenArchMap0, wovenArchMap1, wovenArchMap2, wovenArchMap3];

  // Dedicated high-detail Sefed (ሰፌድ) power-up woven tray color + bump textures
  // Inspired by the reference images: natural cream/gold coiled straw spiral with bold
  // crimson red, emerald green, and golden yellow geometric stripes and segmented wrapped rim.
  const { canvas: sefedColCanvas, ctx: sfCtx } = makeCanvas(512, 512);
  const { canvas: sefedBmpCanvas, ctx: sfbCtx } = makeCanvas(512, 512);
  const sfCx = 256;
  const sfCy = 256;
  const sfR = 248;

  // Base cream-straw fill & neutral bump base
  sfCtx.fillStyle = '#e6d8b5';
  sfCtx.fillRect(0, 0, 512, 512);
  sfbCtx.fillStyle = '#7c7c7c';
  sfbCtx.fillRect(0, 0, 512, 512);

  // Subtle warm radial shading from center coil outward
  const strawGrad = sfCtx.createRadialGradient(sfCx, sfCy, 8, sfCx, sfCy, sfR);
  strawGrad.addColorStop(0, '#c8b896');
  strawGrad.addColorStop(0.28, '#e3d5b3');
  strawGrad.addColorStop(0.75, '#efe2c2');
  strawGrad.addColorStop(1, '#d8c598');
  sfCtx.fillStyle = strawGrad;
  sfCtx.beginPath();
  sfCtx.arc(sfCx, sfCy, sfR, 0, Math.PI * 2);
  sfCtx.fill();

  // Concentric coiled straw rings (24 tight coils) + matching bump ridges
  const coilCount = 24;
  const ringStep = sfR / coilCount;
  for (let i = 0; i < coilCount; i++) {
    const r = (i + 0.5) * ringStep;
    const isOuterRim = i >= coilCount - 1;
    const strawTone =
      i < 4
        ? i % 2 === 0 ? '#cbb996' : '#ddd0b2'
        : i % 3 === 0 ? '#e8dcc0' : i % 3 === 1 ? '#dccda9' : '#f1e5c8';
    sfCtx.strokeStyle = strawTone;
    sfCtx.lineWidth = ringStep * 0.9;
    sfCtx.beginPath();
    sfCtx.arc(sfCx, sfCy, r, 0, Math.PI * 2);
    sfCtx.stroke();

    // Subtle dark groove between coils
    sfCtx.strokeStyle = 'rgba(72, 48, 22, 0.34)';
    sfCtx.lineWidth = 1.6;
    sfCtx.beginPath();
    sfCtx.arc(sfCx, sfCy, (i + 1) * ringStep, 0, Math.PI * 2);
    sfCtx.stroke();

    // Bump coil ridge & valley
    sfbCtx.strokeStyle = isOuterRim ? '#dcdcdc' : '#b8b8b8';
    sfbCtx.lineWidth = ringStep * 0.68;
    sfbCtx.beginPath();
    sfbCtx.arc(sfCx, sfCy, r, 0, Math.PI * 2);
    sfbCtx.stroke();
    sfbCtx.strokeStyle = '#383838';
    sfbCtx.lineWidth = 1.8;
    sfbCtx.beginPath();
    sfbCtx.arc(sfCx, sfCy, (i + 1) * ringStep, 0, Math.PI * 2);
    sfbCtx.stroke();
  }

  // Natural radial stitch wrapping ticks around every coil
  for (let i = 1; i < coilCount; i++) {
    const r = (i + 0.5) * ringStep;
    const ticks = Math.max(18, Math.round((2 * Math.PI * r) / 7.5));
    for (let t = 0; t < ticks; t++) {
      const a = (t / ticks) * Math.PI * 2 + (i % 2) * 0.04;
      const cos = Math.cos(a);
      const sin = Math.sin(a);
      sfCtx.strokeStyle = (t + i) % 5 === 0 ? 'rgba(92, 62, 30, 0.32)' : 'rgba(255, 250, 232, 0.24)';
      sfCtx.lineWidth = 1.4;
      sfCtx.beginPath();
      sfCtx.moveTo(sfCx + cos * (r - ringStep * 0.42), sfCy + sin * (r - ringStep * 0.42));
      sfCtx.lineTo(sfCx + cos * (r + ringStep * 0.42), sfCy + sin * (r + ringStep * 0.42));
      sfCtx.stroke();

      sfbCtx.strokeStyle = (t + i) % 2 === 0 ? '#d8d8d8' : '#585858';
      sfbCtx.lineWidth = 1.2;
      sfbCtx.beginPath();
      sfbCtx.moveTo(sfCx + cos * (r - ringStep * 0.38), sfCy + sin * (r - ringStep * 0.38));
      sfbCtx.lineTo(sfCx + cos * (r + ringStep * 0.38), sfCy + sin * (r + ringStep * 0.38));
      sfbCtx.stroke();
    }
  }

  // Bold woven Ethiopian geometric stripes (crimson red, emerald green, golden yellow)
  // Inspired by ref 1's alternating stepped red/green/yellow triangles on natural straw
  const stripeWedges = 6;
  for (let w = 0; w < stripeWedges; w++) {
    const baseAngle = (w / stripeWedges) * Math.PI * 2 + 0.14;
    for (let i = 10; i < coilCount - 1; i++) {
      const rInner = i * ringStep + 1;
      const rOuter = (i + 1) * ringStep - 1;
      const rMid = (rInner + rOuter) * 0.5;
      const spread = 0.055 + (i - 10) * 0.022;

      // Wide crimson red core band
      sfCtx.strokeStyle = i % 2 === 0 ? '#c81e3a' : '#dc2626';
      sfCtx.lineWidth = ringStep - 1.5;
      sfCtx.beginPath();
      sfCtx.arc(sfCx, sfCy, rMid, baseAngle - spread, baseAngle + spread);
      sfCtx.stroke();

      // Flanking golden yellow & emerald green thin border stitches on both edges
      const edgeBand = 0.026;
      const yellowCol = '#facc15';
      const greenCol = '#059669';
      for (const side of [-1, 1]) {
        const yStart = side === -1 ? baseAngle - spread - edgeBand : baseAngle + spread;
        sfCtx.strokeStyle = yellowCol;
        sfCtx.lineWidth = ringStep - 1.4;
        sfCtx.beginPath();
        sfCtx.arc(sfCx, sfCy, rMid, yStart, yStart + edgeBand);
        sfCtx.stroke();

        const gStart = side === -1 ? baseAngle - spread - edgeBand * 2 : baseAngle + spread + edgeBand;
        sfCtx.strokeStyle = greenCol;
        sfCtx.lineWidth = ringStep - 1.4;
        sfCtx.beginPath();
        sfCtx.arc(sfCx, sfCy, rMid, gStart, gStart + edgeBand);
        sfCtx.stroke();
      }
    }
  }

  // Re-stamp crisp thin radial stitch lines across the dyed stripes so they read as woven threads
  for (let i = 10; i < coilCount - 1; i++) {
    const r = (i + 0.5) * ringStep;
    const ticks = Math.round((2 * Math.PI * r) / 6.8);
    sfCtx.strokeStyle = 'rgba(42, 22, 10, 0.22)';
    sfCtx.lineWidth = 1.1;
    for (let t = 0; t < ticks; t++) {
      const a = (t / ticks) * Math.PI * 2;
      sfCtx.beginPath();
      sfCtx.moveTo(sfCx + Math.cos(a) * (r - ringStep * 0.44), sfCy + Math.sin(a) * (r - ringStep * 0.44));
      sfCtx.lineTo(sfCx + Math.cos(a) * (r + ringStep * 0.44), sfCy + Math.sin(a) * (r + ringStep * 0.44));
      sfCtx.stroke();
    }
    sfCtx.strokeStyle = 'rgba(56, 30, 14, 0.28)';
    sfCtx.lineWidth = 1.3;
    sfCtx.beginPath();
    sfCtx.arc(sfCx, sfCy, (i + 1) * ringStep, 0, Math.PI * 2);
    sfCtx.stroke();
  }

  // Tight natural center spiral button accented in warm crimson & gold
  sfCtx.strokeStyle = '#b91c1c';
  sfCtx.lineWidth = 4.2;
  sfCtx.beginPath();
  sfCtx.arc(sfCx, sfCy, 11, 0, Math.PI * 2);
  sfCtx.stroke();
  sfCtx.fillStyle = '#facc15';
  sfCtx.beginPath();
  sfCtx.arc(sfCx, sfCy, 5.5, 0, Math.PI * 2);
  sfCtx.fill();

  // Multi-colored wrapped outer rim (red, emerald green, golden yellow, magenta/plum segments)
  const rimSegments = [
    '#dc2626', '#facc15', '#059669', '#a21caf',
    '#dc2626', '#facc15', '#059669', '#be123c',
    '#facc15', '#059669', '#dc2626', '#facc15',
  ];
  const segArc = (Math.PI * 2) / rimSegments.length;
  for (let s = 0; s < rimSegments.length; s++) {
    sfCtx.strokeStyle = rimSegments[s];
    sfCtx.lineWidth = ringStep * 1.45;
    sfCtx.beginPath();
    sfCtx.arc(sfCx, sfCy, sfR - ringStep * 0.52, s * segArc, (s + 1) * segArc + 0.01);
    sfCtx.stroke();
  }
  // Rim whip-stitch ticks
  const rimTicks = 120;
  sfCtx.strokeStyle = 'rgba(30, 16, 6, 0.28)';
  sfCtx.lineWidth = 1.5;
  for (let t = 0; t < rimTicks; t++) {
    const a = (t / rimTicks) * Math.PI * 2;
    sfCtx.beginPath();
    sfCtx.moveTo(sfCx + Math.cos(a) * (sfR - ringStep * 1.25), sfCy + Math.sin(a) * (sfR - ringStep * 1.25));
    sfCtx.lineTo(sfCx + Math.cos(a) * (sfR + 2), sfCy + Math.sin(a) * (sfR + 2));
    sfCtx.stroke();
  }

  const sefedPowerUpMap = tuneTex(new THREE.CanvasTexture(sefedColCanvas), true);
  const sefedPowerUpBump = tuneTex(new THREE.CanvasTexture(sefedBmpCanvas), false);

  const burlap = createBurlapPbrTextures(makeCanvas, tuneTex);
  const agelgel = createAgelgelPbrTextures(makeCanvas, tuneTex);

  return {
    roadMap,
    roadBump,
    outerRoadMap,
    crosswalkMap,
    corridorWalkMap,
    grassMap,
    modernGlassMap,
    modernGlassEmissiveMap,
    modernBalconyMap,
    modernBalconyEmissiveMap,
    lampGlowMap,
    moonGlowMap,
    tibebMap,
    royalTibebMap,
    kemisTibebMap,
    shemmaMap,
    abebeLinenMap,
    abebeChestBibMap,
    abebeChestBibBump,
    abebeChestBibMetal,
    abebeCuffMap,
    abebeCuffBump,
    abebeCuffMetal,
    abebeWatchDialMap,
    plasterMap,
    siniCupMap,
    siniCupBump,
    rekebotHoneyWoodMap,
    rekebotMahoganyWoodMap,
    rekebotGlowMap,
    contactShadowMap,
    bajajBodyMap,
    bajajMaskMap,
    bajajCanvasMap,
    bajajCanvasBump,
    bajajHeadlightMap,
    bajajBlinkerMap,
    bajajWindshieldMap,
    bajajTireTreadMap,
    bajajRimMap,
    shoeTreadMap,
    shoeTreadBump,
    abebeShoeLeatherMap,
    abebeShoeLeatherBump,
    abebeShoeSuedeMap,
    abebeShoeTibebMap,
    abebeShoeEyestayMap,
    abebeShoeToePerfMap,
    abebeShoeTongueMap,
    abebeShoeFlagTabMap,
    abebeShoeSoleMap,
    abebeShoeSoleBump,
    abebeStreetFleeceMap,
    abebeStreetFleeceBump,
    abebeStreetTibebMap,
    abebeStreetTibebBump,
    abebeStreetShoeLeatherMap,
    abebeStreetShoeTongueMap,
    abebeStreetShoeSoleMap,
    abebePlumLinenMap,
    abebePlumLinenBump,
    abebePlumTibebMap,
    abebePlumTibebBump,
    abebePlumStoleMap,
    abebePlumShoeLeatherMap,
    abebePlumShoeSuedeMap,
    abebePlumShoeTongueMap,
    abebePlumShoeSoleMap,
    wovenArchMaps,
    wovenArchMedallionMaps,
    wovenArchCoilBump,
    sefedPowerUpMap,
    sefedPowerUpBump,
    burlap,
    agelgel,
  };
}

export function disposeWorldTextures(textures: WorldTextures): void {
  const seen = new Set<THREE.Texture>();
  const disposeTex = (tex: THREE.Texture) => {
    if (seen.has(tex)) return;
    seen.add(tex);
    tex.dispose();
  };

  disposeBurlapPbrTextures(textures.burlap);
  disposeAgelgelPbrTextures(textures.agelgel);

  for (const [key, value] of Object.entries(textures)) {
    if (key === 'burlap' || key === 'agelgel') continue;
    if (Array.isArray(value)) {
      for (const item of value) {
        if (item instanceof THREE.Texture) disposeTex(item);
      }
    } else if (value instanceof THREE.Texture) {
      disposeTex(value);
    }
  }
}

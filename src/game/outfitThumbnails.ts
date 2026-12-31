import { getOutfitDefinition, getRunnerOutfits, VALID_RUNNER_IDS } from './outfits';
import type {
  OutfitThumbnailVariant,
  RunnerId,
  RunnerOutfitDefinition,
  RunnerOutfitId,
} from './types';

export const OUTFIT_THUMBNAIL_SIZE = 128;

const thumbnailCache = new Map<string, string>();

function makeCacheKey(runnerId: RunnerId, outfitId: RunnerOutfitId): string {
  return `${runnerId}:${outfitId}`;
}

function hexFromNumber(color: number): string {
  return `#${(color & 0xffffff).toString(16).padStart(6, '0')}`;
}

function shadeHex(hex: string, delta: number): string {
  const clean = hex.replace('#', '');
  const num = Number.parseInt(clean, 16);
  if (!Number.isFinite(num)) return hex;
  const r = Math.max(0, Math.min(255, ((num >> 16) & 0xff) + delta));
  const g = Math.max(0, Math.min(255, ((num >> 8) & 0xff) + delta));
  const b = Math.max(0, Math.min(255, (num & 0xff) + delta));
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawBackdrop(
  ctx: CanvasRenderingContext2D,
  size: number,
  backdrop: RunnerOutfitDefinition['thumbnailBackdrop'],
): void {
  const grad = ctx.createRadialGradient(
    size * 0.5,
    size * 0.42,
    size * 0.08,
    size * 0.5,
    size * 0.5,
    size * 0.72,
  );
  if (backdrop === 'warm_cream') {
    grad.addColorStop(0, '#f8efe0');
    grad.addColorStop(0.68, '#ebd9bc');
    grad.addColorStop(1, '#cfb38a');
  } else {
    grad.addColorStop(0, '#442312');
    grad.addColorStop(0.68, '#281308');
    grad.addColorStop(1, '#160a04');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Crisp subtle inner framing ring so garments stay cleanly separated from edges
  ctx.strokeStyle =
    backdrop === 'warm_cream' ? 'rgba(120, 53, 15, 0.22)' : 'rgba(250, 204, 21, 0.16)';
  ctx.lineWidth = 2;
  drawRoundedRectPath(ctx, 3, 3, size - 6, size - 6, 16);
  ctx.stroke();
}

interface GarmentPalette {
  shirt: string;
  shirtShade: string;
  pants: string;
  pantsShade: string;
  accent: string;
  hat: string;
  accessory: string;
  outline: string;
}

function buildPalette(outfit: RunnerOutfitDefinition): GarmentPalette {
  const shirt = hexFromNumber(outfit.shirtColor);
  const pants = hexFromNumber(outfit.pantsColor);
  return {
    shirt,
    shirtShade: shadeHex(shirt, -26),
    pants,
    pantsShade: shadeHex(pants, -22),
    accent: hexFromNumber(outfit.accentColor),
    hat: hexFromNumber(outfit.hatColor),
    accessory: hexFromNumber(outfit.accessoryColor),
    outline: outfit.thumbnailBackdrop === 'warm_cream' ? '#231208' : '#0f0703',
  };
}

function drawTorsoBase(
  ctx: CanvasRenderingContext2D,
  palette: GarmentPalette,
  options: {
    longSleeves: boolean;
    hemY: number;
    waistHalfW: number;
    shoulderHalfW: number;
    neckY: number;
  },
): void {
  const cx = 64;
  const { longSleeves, hemY, waistHalfW, shoulderHalfW, neckY } = options;
  const sleeveOuterX = longSleeves ? 36 : 33;
  const sleeveEndY = longSleeves ? 71 : 51;
  const sleeveEndW = longSleeves ? 10 : 12;

  ctx.save();
  ctx.shadowColor = 'rgba(15, 7, 3, 0.34)';
  ctx.shadowBlur = 6;
  ctx.shadowOffsetY = 3;

  ctx.beginPath();
  ctx.moveTo(cx - 10, neckY);
  ctx.quadraticCurveTo(cx, neckY + 5, cx + 10, neckY);
  ctx.lineTo(cx + shoulderHalfW, neckY + 5);
  ctx.lineTo(cx + sleeveOuterX, sleeveEndY);
  ctx.lineTo(cx + sleeveOuterX - sleeveEndW, sleeveEndY + 5);
  ctx.lineTo(cx + waistHalfW, neckY + 23);
  ctx.lineTo(cx + waistHalfW + 1, hemY);
  ctx.lineTo(cx - waistHalfW - 1, hemY);
  ctx.lineTo(cx - waistHalfW, neckY + 23);
  ctx.lineTo(cx - sleeveOuterX + sleeveEndW, sleeveEndY + 5);
  ctx.lineTo(cx - sleeveOuterX, sleeveEndY);
  ctx.lineTo(cx - shoulderHalfW, neckY + 5);
  ctx.closePath();

  const torsoGrad = ctx.createLinearGradient(cx - 24, neckY, cx + 24, hemY);
  torsoGrad.addColorStop(0, palette.shirt);
  torsoGrad.addColorStop(1, palette.shirtShade);
  ctx.fillStyle = torsoGrad;
  ctx.fill();

  ctx.shadowColor = 'transparent';
  ctx.lineWidth = 2;
  ctx.strokeStyle = palette.outline;
  ctx.stroke();
  ctx.restore();
}

function drawTrousersBase(
  ctx: CanvasRenderingContext2D,
  palette: GarmentPalette,
  options: {
    topY: number;
    bottomY: number;
    hipHalfW: number;
    legW: number;
    gapW: number;
    cuffed?: boolean;
    cargoPockets?: boolean;
    sideStripes?: { outer: string; inner: string };
    anklets?: string;
  },
): void {
  const cx = 64;
  const {
    topY,
    bottomY,
    hipHalfW,
    legW,
    gapW,
    cuffed = false,
    cargoPockets = false,
    sideStripes,
    anklets,
  } = options;

  ctx.save();
  ctx.shadowColor = 'rgba(15, 7, 3, 0.30)';
  ctx.shadowBlur = 5;
  ctx.shadowOffsetY = 2;

  ctx.beginPath();
  ctx.moveTo(cx - hipHalfW, topY);
  ctx.lineTo(cx + hipHalfW, topY);
  ctx.lineTo(cx + gapW * 0.5 + legW, bottomY);
  ctx.lineTo(cx + gapW * 0.5, bottomY);
  ctx.lineTo(cx, topY + 11);
  ctx.lineTo(cx - gapW * 0.5, bottomY);
  ctx.lineTo(cx - gapW * 0.5 - legW, bottomY);
  ctx.closePath();

  const legGrad = ctx.createLinearGradient(cx, topY, cx, bottomY);
  legGrad.addColorStop(0, palette.pants);
  legGrad.addColorStop(1, palette.pantsShade);
  ctx.fillStyle = legGrad;
  ctx.fill();

  ctx.shadowColor = 'transparent';
  ctx.lineWidth = 2;
  ctx.strokeStyle = palette.outline;
  ctx.stroke();
  ctx.restore();

  if (sideStripes) {
    ctx.lineWidth = 3.2;
    ctx.strokeStyle = sideStripes.outer;
    ctx.beginPath();
    ctx.moveTo(cx - hipHalfW + 2.5, topY + 2);
    ctx.lineTo(cx - gapW * 0.5 - legW + 2.5, bottomY - 2);
    ctx.moveTo(cx + hipHalfW - 2.5, topY + 2);
    ctx.lineTo(cx + gapW * 0.5 + legW - 2.5, bottomY - 2);
    ctx.stroke();

    ctx.lineWidth = 1.4;
    ctx.strokeStyle = sideStripes.inner;
    ctx.stroke();
  }

  if (cargoPockets) {
    ctx.fillStyle = shadeHex(palette.pants, 12);
    ctx.strokeStyle = palette.outline;
    ctx.lineWidth = 1.4;
    drawRoundedRectPath(ctx, cx - hipHalfW - 1.5, topY + 10, 6.5, 11, 2);
    ctx.fill();
    ctx.stroke();
    drawRoundedRectPath(ctx, cx + hipHalfW - 5, topY + 10, 6.5, 11, 2);
    ctx.fill();
    ctx.stroke();
  }

  if (cuffed) {
    ctx.fillStyle = shadeHex(palette.pants, 16);
    ctx.strokeStyle = palette.outline;
    ctx.lineWidth = 1.4;
    drawRoundedRectPath(ctx, cx - gapW * 0.5 - legW - 0.5, bottomY - 4.5, legW + 1, 4.5, 1.5);
    ctx.fill();
    ctx.stroke();
    drawRoundedRectPath(ctx, cx + gapW * 0.5 - 0.5, bottomY - 4.5, legW + 1, 4.5, 1.5);
    ctx.fill();
    ctx.stroke();
  }

  if (anklets) {
    ctx.fillStyle = anklets;
    ctx.fillRect(cx - gapW * 0.5 - legW - 0.5, bottomY - 4, legW + 1, 2.5);
    ctx.fillRect(cx + gapW * 0.5 - 0.5, bottomY - 4, legW + 1, 2.5);
  }
}

function drawShoePair(
  ctx: CanvasRenderingContext2D,
  options: {
    y: number;
    upper: string;
    sole: string;
    accent: string;
    outline: string;
    highTop?: boolean;
  },
): void {
  const { y, upper, sole, accent, outline, highTop = false } = options;
  const h = highTop ? 12 : 9.5;
  const drawSingle = (x: number, mirror: boolean) => {
    ctx.save();
    ctx.translate(x, y);
    if (mirror) ctx.scale(-1, 1);

    // Upper silhouette
    ctx.beginPath();
    ctx.moveTo(-10, -h);
    ctx.lineTo(-1, -h + 1);
    ctx.lineTo(3, -5);
    ctx.quadraticCurveTo(12, -5, 13, 0);
    ctx.lineTo(-11, 0);
    ctx.closePath();
    ctx.fillStyle = upper;
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = outline;
    ctx.stroke();

    // Accent side stripe / tibeb inlay
    ctx.fillStyle = accent;
    ctx.fillRect(-6, -5.5, 9, 2.6);

    // Midsole / outsole
    drawRoundedRectPath(ctx, -11.5, 0, 25, 3.5, 1.5);
    ctx.fillStyle = sole;
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  };

  drawSingle(49, false);
  drawSingle(79, true);
}

function drawDiagonalSash(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  primary: string,
  secondary: string,
): void {
  ctx.save();
  ctx.lineCap = 'butt';
  ctx.strokeStyle = primary;
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();

  ctx.strokeStyle = secondary;
  ctx.lineWidth = 2.6;
  ctx.stroke();
  ctx.restore();
}

function drawHeadwearAccent(
  ctx: CanvasRenderingContext2D,
  variant: OutfitThumbnailVariant,
  palette: GarmentPalette,
): void {
  const cx = 64;
  ctx.save();
  ctx.strokeStyle = palette.outline;
  ctx.lineWidth = 1.6;

  switch (variant) {
    case 'addis_indigo_crown': {
      // Braided royal headband crown
      drawRoundedRectPath(ctx, cx - 15, 13, 30, 8, 4);
      ctx.fillStyle = palette.hat;
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = palette.accessory;
      for (let i = -10; i <= 10; i += 5) {
        ctx.beginPath();
        ctx.arc(cx + i, 17, 1.9, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'sunrise_gala_tiara': {
      // Gold gala tiara peaks
      ctx.beginPath();
      ctx.moveTo(cx - 14, 21);
      ctx.lineTo(cx - 11, 13);
      ctx.lineTo(cx - 5, 17);
      ctx.lineTo(cx, 10);
      ctx.lineTo(cx + 5, 17);
      ctx.lineTo(cx + 11, 13);
      ctx.lineTo(cx + 14, 21);
      ctx.closePath();
      ctx.fillStyle = palette.hat;
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#34d399';
      ctx.beginPath();
      ctx.arc(cx, 16.5, 2, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'midnight_roast_cap':
    case 'yirgacheffe_pro_visor': {
      // Backwards cap dome + back strap + optional sport visor
      ctx.beginPath();
      ctx.arc(cx, 20, 12.5, Math.PI, 0);
      ctx.lineTo(cx + 18, 21);
      ctx.lineTo(cx + 12.5, 23);
      ctx.lineTo(cx - 12.5, 23);
      ctx.closePath();
      ctx.fillStyle = palette.hat;
      ctx.fill();
      ctx.stroke();

      if (variant === 'yirgacheffe_pro_visor') {
        drawRoundedRectPath(ctx, cx - 13, 21.5, 26, 4.5, 2);
        ctx.fillStyle = palette.accessory;
        ctx.fill();
        ctx.stroke();
      }
      break;
    }
    case 'mercato_tibeb':
    case 'bole_emerald_sport': {
      // Clean athletic/ceremony headband
      drawRoundedRectPath(ctx, cx - 14, 15.5, 28, 5.5, 2.8);
      ctx.fillStyle = palette.hat;
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = palette.accent;
      ctx.fillRect(cx - 4, 16.8, 8, 2.8);
      break;
    }
    default:
      break;
  }
  ctx.restore();
}

function drawOutfitVariantDetails(
  ctx: CanvasRenderingContext2D,
  outfit: RunnerOutfitDefinition,
  palette: GarmentPalette,
): void {
  const cx = 64;
  const v = outfit.thumbnailVariant;

  if (v === 'shemma_tunic') {
    // Classic cream Habesha tunic with U-bib gold/amber tibeb + emerald collar trim
    drawTrousersBase(ctx, palette, {
      topY: 67,
      bottomY: 103,
      hipHalfW: 15,
      legW: 12,
      gapW: 5,
    });
    drawTorsoBase(ctx, palette, {
      longSleeves: false,
      hemY: 72,
      waistHalfW: 16,
      shoulderHalfW: 20,
      neckY: 25,
    });

    // Mandarin split collar + emerald & gold border
    ctx.strokeStyle = palette.hat;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx - 10, 26);
    ctx.quadraticCurveTo(cx, 32, cx + 10, 26);
    ctx.stroke();

    // U-shaped woven gold/amber chest bib
    ctx.strokeStyle = palette.accent;
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.moveTo(cx - 8, 28);
    ctx.lineTo(cx - 8, 46);
    ctx.quadraticCurveTo(cx, 53, cx + 8, 46);
    ctx.lineTo(cx + 8, 28);
    ctx.stroke();

    ctx.strokeStyle = palette.accessory;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Hem tibeb border
    ctx.fillStyle = palette.accent;
    ctx.fillRect(cx - 16, 66.5, 32, 4);
    ctx.fillStyle = palette.hat;
    ctx.fillRect(cx - 16, 68, 32, 1.3);

    drawShoePair(ctx, {
      y: 114,
      upper: '#f5efe2',
      sole: '#ffffff',
      accent: '#d97706',
      outline: palette.outline,
    });
    return;
  }

  if (v === 'tibeb_hoodie_cargo') {
    // Black cargo trousers with side pockets + tibeb outer seam stripes
    drawTrousersBase(ctx, palette, {
      topY: 66,
      bottomY: 103,
      hipHalfW: 16,
      legW: 12.5,
      gapW: 5,
      cargoPockets: true,
      sideStripes: { outer: '#d4ad54', inner: '#8c1d23' },
    });

    // Open black zip hoodie with long sleeves
    drawTorsoBase(ctx, palette, {
      longSleeves: true,
      hemY: 70,
      waistHalfW: 16.5,
      shoulderHalfW: 21,
      neckY: 25,
    });

    // Hood cowl resting softly behind neckline
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(cx, 25, 16, 7.5, 0, Math.PI, Math.PI * 2);
    ctx.fillStyle = '#252329';
    ctx.fill();
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = palette.outline;
    ctx.stroke();
    ctx.restore();

    // Horizontal tibeb chest band across inner black tee
    ctx.fillStyle = '#d4ad54';
    ctx.fillRect(cx - 12, 38, 24, 5);
    ctx.fillStyle = '#8c1d23';
    ctx.fillRect(cx - 12, 39.4, 24, 2.2);

    // Vertical front zipper tibeb placket
    ctx.fillStyle = '#d4ad54';
    ctx.fillRect(cx - 2.6, 28, 5.2, 41);
    ctx.fillStyle = '#3d4d2a';
    ctx.fillRect(cx - 1.2, 29, 2.4, 39);

    // Bottom hem + sleeve tibeb cuffs
    ctx.fillStyle = '#d4ad54';
    ctx.fillRect(cx - 16.5, 65.5, 33, 3.8);
    ctx.fillStyle = '#8c1d23';
    ctx.fillRect(cx - 16.5, 66.8, 33, 1.4);

    // Long-sleeve wrist cuffs
    ctx.save();
    ctx.fillStyle = '#d4ad54';
    ctx.strokeStyle = palette.outline;
    ctx.lineWidth = 1.2;
    drawRoundedRectPath(ctx, 25, 67, 10, 4.5, 1.5);
    ctx.fill();
    ctx.stroke();
    drawRoundedRectPath(ctx, 93, 67, 10, 4.5, 1.5);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // White drawstring tips
    ctx.strokeStyle = '#efe7d6';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cx - 5, 29);
    ctx.lineTo(cx - 6, 37);
    ctx.moveTo(cx + 5, 29);
    ctx.lineTo(cx + 6, 37);
    ctx.stroke();

    drawShoePair(ctx, {
      y: 114,
      upper: '#1b1a1f',
      sole: '#f3ede0',
      accent: '#d4ad54',
      outline: palette.outline,
      highTop: true,
    });
    return;
  }

  if (v === 'royal_plum_henley') {
    // Pleated deep plum trousers with outer tibeb stripes & cuffed ankles
    drawTrousersBase(ctx, palette, {
      topY: 66,
      bottomY: 103,
      hipHalfW: 15.5,
      legW: 12,
      gapW: 5,
      cuffed: true,
      sideStripes: { outer: '#d2a657', inner: '#9c3370' },
    });

    // Short-sleeve plum mandarin-collar Henley
    drawTorsoBase(ctx, palette, {
      longSleeves: false,
      hemY: 70,
      waistHalfW: 16,
      shoulderHalfW: 20,
      neckY: 25,
    });

    // Mandarin collar tibeb trim
    ctx.strokeStyle = '#d2a657';
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.moveTo(cx - 10, 25.5);
    ctx.quadraticCurveTo(cx, 30.5, cx + 10, 25.5);
    ctx.stroke();
    ctx.strokeStyle = '#9c3370';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Center buttoned tibeb placket
    ctx.fillStyle = '#d2a657';
    ctx.fillRect(cx - 2.6, 28, 5.2, 18);
    ctx.fillStyle = '#9c3370';
    ctx.fillRect(cx - 1.2, 29, 2.4, 16);
    ctx.fillStyle = '#ebdcb8';
    for (const by of [31, 36, 41]) {
      ctx.beginPath();
      ctx.arc(cx, by, 1.1, 0, Math.PI * 2);
      ctx.fill();
    }

    // Horizontal tibeb chest-pocket band
    ctx.fillStyle = '#ebdcb8';
    ctx.fillRect(cx + 2.5, 37.5, 13, 4.5);
    ctx.fillStyle = '#3e467a';
    ctx.fillRect(cx + 3.2, 38.7, 11.6, 2.2);

    // Turned-up short-sleeve tibeb cuffs
    ctx.save();
    ctx.translate(33, 50);
    ctx.rotate(0.32);
    ctx.fillStyle = '#d2a657';
    ctx.fillRect(0, -4, 11, 4.5);
    ctx.fillStyle = '#9c3370';
    ctx.fillRect(0, -2.7, 11, 1.9);
    ctx.restore();

    ctx.save();
    ctx.translate(95, 50);
    ctx.rotate(-0.32);
    ctx.fillStyle = '#d2a657';
    ctx.fillRect(-11, -4, 11, 4.5);
    ctx.fillStyle = '#9c3370';
    ctx.fillRect(-11, -2.7, 11, 1.9);
    ctx.restore();

    // Draped woven plum-and-gold tibeb stole over one shoulder (viewer left)
    ctx.save();
    ctx.shadowColor = 'rgba(15, 7, 3, 0.35)';
    ctx.shadowBlur = 4;
    drawRoundedRectPath(ctx, cx - 18, 22, 9.5, 43, 2.5);
    ctx.fillStyle = '#3b1847';
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = palette.outline;
    ctx.stroke();

    // Gold border + magenta diamond motifs + fringe ends
    ctx.fillStyle = '#d2a657';
    ctx.fillRect(cx - 17, 23, 1.8, 39);
    ctx.fillRect(cx - 11.3, 23, 1.8, 39);
    ctx.fillStyle = '#9c3370';
    for (const dy of [30, 41, 52]) {
      ctx.beginPath();
      ctx.moveTo(cx - 13.2, dy - 3.2);
      ctx.lineTo(cx - 10.6, dy);
      ctx.lineTo(cx - 13.2, dy + 3.2);
      ctx.lineTo(cx - 15.8, dy);
      ctx.closePath();
      ctx.fill();
    }
    ctx.strokeStyle = '#d2a657';
    ctx.lineWidth = 1.2;
    for (let fx = cx - 17; fx <= cx - 10; fx += 2.2) {
      ctx.beginPath();
      ctx.moveTo(fx, 65);
      ctx.lineTo(fx, 69);
      ctx.stroke();
    }
    ctx.restore();

    // Plum leather & suede low-top sneakers with tibeb side inlay
    drawShoePair(ctx, {
      y: 114,
      upper: '#4e255b',
      sole: '#391a44',
      accent: '#d2a657',
      outline: palette.outline,
    });
    return;
  }

  // Selam & Dawit bespoke wardrobe silhouettes
  const hasWristguards = outfit.accessories.includes('wristguards');
  const hasAnklets = outfit.accessories.includes('anklet_bangles');

  drawHeadwearAccent(ctx, v, palette);

  drawTrousersBase(ctx, palette, {
    topY: 66,
    bottomY: 103,
    hipHalfW: 15,
    legW: 11.5,
    gapW: 5,
    anklets: hasAnklets ? palette.accessory : undefined,
    sideStripes:
      v === 'bole_emerald_sport' || v === 'yirgacheffe_pro_visor'
        ? { outer: palette.accent, inner: palette.accessory }
        : undefined,
  });

  drawTorsoBase(ctx, palette, {
    longSleeves: false,
    hemY: 70,
    waistHalfW: 15.5,
    shoulderHalfW: 19.5,
    neckY: 28,
  });

  // Diagonal sash / tibeb chest trim tailored to character outfit
  drawDiagonalSash(ctx, cx - 14, 34, cx + 15, 65, palette.accent, palette.accessory);

  // Clean neckline trim
  ctx.strokeStyle = palette.accent;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(cx - 9.5, 28.5);
  ctx.quadraticCurveTo(cx, 33.5, cx + 9.5, 28.5);
  ctx.stroke();

  // Wristguards on sleeves when present
  if (hasWristguards) {
    ctx.fillStyle = palette.accessory;
    ctx.strokeStyle = palette.outline;
    ctx.lineWidth = 1.2;
    ctx.fillRect(34, 48, 8, 4.5);
    ctx.strokeRect(34, 48, 8, 4.5);
    ctx.fillRect(86, 48, 8, 4.5);
    ctx.strokeRect(86, 48, 8, 4.5);
  }

  drawShoePair(ctx, {
    y: 114,
    upper: palette.shirt,
    sole: '#f8fafc',
    accent: palette.accent,
    outline: palette.outline,
  });
}

export function renderOutfitThumbnailToCanvas(
  ctx: CanvasRenderingContext2D,
  size: number,
  outfit: RunnerOutfitDefinition,
): void {
  ctx.clearRect(0, 0, size, size);
  drawBackdrop(ctx, size, outfit.thumbnailBackdrop);
  const scale = size / OUTFIT_THUMBNAIL_SIZE;
  ctx.save();
  if (scale !== 1) {
    ctx.scale(scale, scale);
  }
  const palette = buildPalette(outfit);
  drawOutfitVariantDetails(ctx, outfit, palette);
  ctx.restore();
}

export function getOutfitThumbnailDataUrl(
  runnerId: RunnerId,
  outfitId: RunnerOutfitId,
): string | null {
  const key = makeCacheKey(runnerId, outfitId);
  const cached = thumbnailCache.get(key);
  if (cached) return cached;

  if (typeof document === 'undefined') return null;

  let canvas: HTMLCanvasElement | null = null;
  try {
    canvas = document.createElement('canvas');
    canvas.width = OUTFIT_THUMBNAIL_SIZE;
    canvas.height = OUTFIT_THUMBNAIL_SIZE;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    const outfit = getOutfitDefinition(runnerId, outfitId);
    renderOutfitThumbnailToCanvas(ctx, OUTFIT_THUMBNAIL_SIZE, outfit);
    const dataUrl = canvas.toDataURL('image/png');
    if (!dataUrl) return null;

    thumbnailCache.set(key, dataUrl);
    return dataUrl;
  } finally {
    if (canvas) {
      canvas.width = 0;
      canvas.height = 0;
    }
  }
}

export function prewarmOutfitThumbnails(runnerId?: RunnerId): void {
  if (typeof document === 'undefined') return;
  const targets = runnerId ? [runnerId] : VALID_RUNNER_IDS;
  for (const rId of targets) {
    const outfits = getRunnerOutfits(rId);
    for (const outfit of outfits) {
      getOutfitThumbnailDataUrl(rId, outfit.id);
    }
  }
}

export function clearOutfitThumbnailCache(): void {
  thumbnailCache.clear();
}

export function getOutfitThumbnailCacheSize(): number {
  return thumbnailCache.size;
}

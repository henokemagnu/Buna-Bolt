import { CUSTOM_AVATAR_MAX_CHARS, sanitizeCustomAvatarDataUrl } from './profileHelpers';

export const ACCEPTED_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

export const MAX_UPLOAD_FILE_BYTES = 10 * 1024 * 1024; // 10 MB
export const EXPORT_SIZE_PX = 256;
export const MAX_EXPORT_DATA_URL_CHARS = CUSTOM_AVATAR_MAX_CHARS;
export const MIN_CROP_ZOOM = 1;
export const MAX_CROP_ZOOM = 4;

export type QuarterRotationDeg = 0 | 90 | 180 | 270;

export interface CropPanBounds {
  panX: number;
  panY: number;
  maxPanX: number;
  maxPanY: number;
}

export interface LoadedCropImage {
  image: HTMLImageElement;
  width: number;
  height: number;
  objectUrl: string;
  cleanup: () => void;
}

export interface CropExportInput {
  image: CanvasImageSource;
  imageWidth: number;
  imageHeight: number;
  viewportSize: number;
  zoom: number;
  panX: number;
  panY: number;
  rotationDeg: number;
}

const ACCEPTED_MIME_SET = new Set<string>(ACCEPTED_IMAGE_MIME_TYPES);
const SAFE_EXTENSION_RE = /\.(jpe?g|png|webp)$/i;
const BLOCKED_EXTENSION_RE = /\.(svg|svgz|gif|html?|pdf|bmp|ico)$/i;

export function normalizeQuarterRotation(deg: number): QuarterRotationDeg {
  if (!Number.isFinite(deg)) return 0;
  const normalized = ((Math.round(deg / 90) * 90) % 360 + 360) % 360;
  if (normalized === 90 || normalized === 180 || normalized === 270) {
    return normalized;
  }
  return 0;
}

export function getRotatedDimensions(
  width: number,
  height: number,
  rotationDeg: number,
): { width: number; height: number } {
  const safeW = Number.isFinite(width) && width > 0 ? width : 1;
  const safeH = Number.isFinite(height) && height > 0 ? height : 1;
  const rot = normalizeQuarterRotation(rotationDeg);
  if (rot === 90 || rot === 270) {
    return { width: safeH, height: safeW };
  }
  return { width: safeW, height: safeH };
}

export function computeCoverScale(
  imageWidth: number,
  imageHeight: number,
  rotationDeg: number,
  viewportSize: number,
): number {
  const safeViewport = Number.isFinite(viewportSize) && viewportSize > 0 ? viewportSize : 280;
  const rotated = getRotatedDimensions(imageWidth, imageHeight, rotationDeg);
  return Math.max(safeViewport / rotated.width, safeViewport / rotated.height);
}

export function clampCropZoom(zoom: number): number {
  if (!Number.isFinite(zoom)) return MIN_CROP_ZOOM;
  return Math.min(MAX_CROP_ZOOM, Math.max(MIN_CROP_ZOOM, zoom));
}

export function clampCropPan(params: {
  panX: number;
  panY: number;
  zoom: number;
  imageWidth: number;
  imageHeight: number;
  rotationDeg: number;
  viewportSize: number;
}): CropPanBounds {
  const safeViewport =
    Number.isFinite(params.viewportSize) && params.viewportSize > 0 ? params.viewportSize : 280;
  const safeZoom = clampCropZoom(params.zoom);
  const rotated = getRotatedDimensions(params.imageWidth, params.imageHeight, params.rotationDeg);
  const coverScale = computeCoverScale(
    params.imageWidth,
    params.imageHeight,
    params.rotationDeg,
    safeViewport,
  );
  const effectiveScale = coverScale * safeZoom;
  const drawnWidth = rotated.width * effectiveScale;
  const drawnHeight = rotated.height * effectiveScale;
  const maxPanX = Math.max(0, (drawnWidth - safeViewport) / 2);
  const maxPanY = Math.max(0, (drawnHeight - safeViewport) / 2);
  const rawX = Number.isFinite(params.panX) ? params.panX : 0;
  const rawY = Number.isFinite(params.panY) ? params.panY : 0;
  return {
    panX: Math.min(maxPanX, Math.max(-maxPanX, rawX)),
    panY: Math.min(maxPanY, Math.max(-maxPanY, rawY)),
    maxPanX,
    maxPanY,
  };
}

export function computeCropDrawTransform(params: {
  imageWidth: number;
  imageHeight: number;
  viewportSize: number;
  zoom: number;
  panX: number;
  panY: number;
  rotationDeg: number;
}): {
  rotationDeg: QuarterRotationDeg;
  zoom: number;
  coverScale: number;
  effectiveScale: number;
  panX: number;
  panY: number;
  centerX: number;
  centerY: number;
} {
  const safeViewport =
    Number.isFinite(params.viewportSize) && params.viewportSize > 0 ? params.viewportSize : 280;
  const rotationDeg = normalizeQuarterRotation(params.rotationDeg);
  const zoom = clampCropZoom(params.zoom);
  const coverScale = computeCoverScale(
    params.imageWidth,
    params.imageHeight,
    rotationDeg,
    safeViewport,
  );
  const effectiveScale = coverScale * zoom;
  const clamped = clampCropPan({
    panX: params.panX,
    panY: params.panY,
    zoom,
    imageWidth: params.imageWidth,
    imageHeight: params.imageHeight,
    rotationDeg,
    viewportSize: safeViewport,
  });
  return {
    rotationDeg,
    zoom,
    coverScale,
    effectiveScale,
    panX: clamped.panX,
    panY: clamped.panY,
    centerX: safeViewport / 2 + clamped.panX,
    centerY: safeViewport / 2 + clamped.panY,
  };
}

export function validateAvatarImageFile(
  file: Pick<File, 'name' | 'type' | 'size'> | null | undefined,
): { valid: true } | { valid: false; error: string } {
  if (!file) {
    return { valid: false, error: 'Please select an image file.' };
  }
  const mime = typeof file.type === 'string' ? file.type.trim().toLowerCase() : '';
  const fileName = typeof file.name === 'string' ? file.name.trim() : '';

  if (mime === 'image/svg+xml' || BLOCKED_EXTENSION_RE.test(fileName)) {
    return {
      valid: false,
      error: 'Please choose a JPG, PNG, or WebP photo.',
    };
  }
  if (mime) {
    const normalizedMime = mime === 'image/jpg' ? 'image/jpeg' : mime;
    if (!ACCEPTED_MIME_SET.has(normalizedMime)) {
      return {
        valid: false,
        error: 'Unsupported image format. Please choose a JPG, PNG, or WebP photo.',
      };
    }
  } else if (!SAFE_EXTENSION_RE.test(fileName)) {
    return {
      valid: false,
      error: 'Unsupported file type. Please choose a JPG, PNG, or WebP photo.',
    };
  }

  if (!Number.isFinite(file.size) || file.size <= 0) {
    return { valid: false, error: 'The selected image file appears to be empty.' };
  }
  if (file.size > MAX_UPLOAD_FILE_BYTES) {
    return {
      valid: false,
      error: 'Image is too large. Please choose a photo under 10 MB.',
    };
  }
  return { valid: true };
}

export async function loadImageForCrop(file: File): Promise<LoadedCropImage> {
  const check = validateAvatarImageFile(file);
  if (!check.valid) {
    throw new Error(check.error);
  }
  if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
    throw new Error('Image loading is not supported in this browser.');
  }

  const objectUrl = URL.createObjectURL(file);
  const cleanup = () => {
    try {
      URL.revokeObjectURL(objectUrl);
    } catch {
      // Ignore object URL revocation failures
    }
  };

  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Could not decode this image. Please choose another JPG, PNG, or WebP photo.'));
      img.src = objectUrl;
    });
    const width = image.naturalWidth || image.width;
    const height = image.naturalHeight || image.height;
    if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
      throw new Error('Image dimensions could not be read.');
    }
    return {
      image,
      width,
      height,
      objectUrl,
      cleanup,
    };
  } catch (err) {
    cleanup();
    throw err;
  }
}

export function exportCroppedSquareAvatar(input: CropExportInput): string {
  if (typeof document === 'undefined') {
    throw new Error('Canvas image cropping is unavailable in this environment.');
  }
  const canvas = document.createElement('canvas');
  canvas.width = EXPORT_SIZE_PX;
  canvas.height = EXPORT_SIZE_PX;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Unable to initialize image crop canvas.');
  }

  const transform = computeCropDrawTransform({
    imageWidth: input.imageWidth,
    imageHeight: input.imageHeight,
    viewportSize: input.viewportSize,
    zoom: input.zoom,
    panX: input.panX,
    panY: input.panY,
    rotationDeg: input.rotationDeg,
  });

  const safeViewport =
    Number.isFinite(input.viewportSize) && input.viewportSize > 0 ? input.viewportSize : 280;
  const outputScale = EXPORT_SIZE_PX / safeViewport;

  ctx.save();
  ctx.fillStyle = '#1a0d05';
  ctx.fillRect(0, 0, EXPORT_SIZE_PX, EXPORT_SIZE_PX);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.translate(transform.centerX * outputScale, transform.centerY * outputScale);
  ctx.rotate((transform.rotationDeg * Math.PI) / 180);
  ctx.scale(transform.effectiveScale * outputScale, transform.effectiveScale * outputScale);
  ctx.drawImage(
    input.image,
    -input.imageWidth / 2,
    -input.imageHeight / 2,
    input.imageWidth,
    input.imageHeight,
  );
  ctx.restore();

  const webpProbe = canvas.toDataURL('image/webp', 0.86);
  const formats: Array<{ mime: 'image/webp' | 'image/jpeg'; qualities: number[] }> =
    webpProbe.startsWith('data:image/webp;')
      ? [
          { mime: 'image/webp', qualities: [0.86, 0.78, 0.68, 0.56, 0.44] },
          { mime: 'image/jpeg', qualities: [0.84, 0.72, 0.58] },
        ]
      : [{ mime: 'image/jpeg', qualities: [0.86, 0.76, 0.66, 0.52] }];

  for (const fmt of formats) {
    for (const quality of fmt.qualities) {
      const candidate = canvas.toDataURL(fmt.mime, quality);
      const valid = sanitizeCustomAvatarDataUrl(candidate);
      if (valid && valid.length <= MAX_EXPORT_DATA_URL_CHARS) {
        return valid;
      }
    }
  }

  throw new Error('Cropped image is too detailed to sync. Try zooming in or choosing another photo.');
}

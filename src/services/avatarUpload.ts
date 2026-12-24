const MAX_UPLOAD_BYTES = 2 * 1024 * 1024; // 2 MB
const ALLOWED_IMAGE_MIME = new Set(['image/png', 'image/jpeg', 'image/webp']);
const AVATAR_SIZE_PX = 160;

/**
 * Validates an uploaded image file and resizes it to a compact square JPEG data URL
 * so it stays fast and well within browser storage quotas.
 */
export function processAvatarUploadFile(file: File): Promise<string> {
  if (!ALLOWED_IMAGE_MIME.has(file.type)) {
    return Promise.reject(new Error('Please choose a PNG, JPEG, or WebP image.'));
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return Promise.reject(new Error('Please pick an image smaller than 2 MB.'));
  }

  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = AVATAR_SIZE_PX;
        canvas.height = AVATAR_SIZE_PX;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          throw new Error('Image processing is not supported on this device.');
        }

        const scale = Math.max(AVATAR_SIZE_PX / img.width, AVATAR_SIZE_PX / img.height);
        const drawW = img.width * scale;
        const drawH = img.height * scale;
        const offsetX = (AVATAR_SIZE_PX - drawW) / 2;
        const offsetY = (AVATAR_SIZE_PX - drawH) / 2;
        ctx.drawImage(img, offsetX, offsetY, drawW, drawH);

        const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
        URL.revokeObjectURL(objectUrl);
        if (!dataUrl || !dataUrl.startsWith('data:image/jpeg;base64,')) {
          reject(new Error('Could not process that image. Please try another photo.'));
          return;
        }
        resolve(dataUrl);
      } catch (err) {
        URL.revokeObjectURL(objectUrl);
        reject(err instanceof Error ? err : new Error('Could not process that image.'));
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Could not read that image file.'));
    };
    img.src = objectUrl;
  });
}

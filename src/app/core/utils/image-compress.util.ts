/**
 * Photo preparation before upload.
 *
 * A phone photo is 3–12 Mo (HEIC on an iPhone) while a receipt or an odometer only needs to be readable. Sending the
 * original made every request heavy and, on some iPhones, failed outright: the server received the request with every
 * field missing. The photo is redrawn in a canvas and sent as a light JPEG instead (Safari decodes HEIC natively, so
 * this also turns it into a JPEG that every viewer opens). Anything that goes wrong returns the original file —
 * preparing the photo is an optimisation, never a reason to refuse it.
 */

/** Longest side of the prepared photo, in pixels — a receipt stays perfectly legible. */
export const MAX_PHOTO_SIDE = 1600;
export const PHOTO_JPEG_QUALITY = 0.82;
/** A JPEG/PNG/WebP already this small is sent untouched. */
export const SMALL_ENOUGH_BYTES = 800 * 1024;

const IMAGE_NAME = /\.(jpe?g|png|heic|heif|webp|bmp)$/i;

/** True when the file is a still image worth preparing (GIF is left alone to keep any animation, PDF and others are not images). */
export function isPreparableImage(file: Pick<File, 'name' | 'type'>): boolean {
  const type = file.type.toLowerCase();
  if (type === 'image/gif') return false;
  return type.startsWith('image/') || (type === '' && IMAGE_NAME.test(file.name));
}

/** A small JPEG/PNG/WebP needs nothing; a HEIC is always converted, however small, so the server and every viewer can read it. */
export function needsPreparation(file: Pick<File, 'name' | 'type' | 'size'>): boolean {
  if (!isPreparableImage(file)) return false;
  const type = file.type.toLowerCase();
  const universal = type === 'image/jpeg' || type === 'image/png' || type === 'image/webp';
  return !(universal && file.size <= SMALL_ENOUGH_BYTES);
}

/** Dimensions that fit in a `max`-pixel square, ratio kept, never enlarged. */
export function fitWithin(width: number, height: number, max = MAX_PHOTO_SIDE): { width: number; height: number } {
  const scale = Math.min(1, max / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/** `IMG_0042.HEIC` → `IMG_0042.jpg`; a name without extension gets one. */
export function jpegName(name: string): string {
  const base = name.replace(/\.[^./\\]+$/, '') || 'photo';
  return `${base}.jpg`;
}

function loadImage(file: File): Promise<{ image: HTMLImageElement; release: () => void }> {
  const url = URL.createObjectURL(file);
  const release = () => URL.revokeObjectURL(url);
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve({ image, release });
    image.onerror = () => {
      release();
      reject(new Error('image illisible'));
    };
    image.src = url;
  });
}

/**
 * Returns a light JPEG of the photo, or the original file when it needs no preparation, cannot be decoded, or would
 * not get any smaller. Never throws.
 */
export async function preparePhoto(file: File): Promise<File> {
  if (!needsPreparation(file)) return file;

  try {
    const { image, release } = await loadImage(file);
    try {
      // Orientation (EXIF) is applied by the browser when it draws an <img> — an upright photo stays upright.
      const { width, height } = fitWithin(image.naturalWidth, image.naturalHeight);
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext('2d');
      if (!context) return file;
      context.drawImage(image, 0, 0, width, height);

      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', PHOTO_JPEG_QUALITY));
      // A conversion that does not shrink a file that was already readable is not worth it — except HEIC, which must become JPEG.
      const isHeic = /heic|heif/i.test(file.type) || /\.(heic|heif)$/i.test(file.name);
      if (!blob || blob.size === 0 || (blob.size >= file.size && !isHeic)) return file;

      return new File([blob], jpegName(file.name), { type: 'image/jpeg', lastModified: file.lastModified });
    } finally {
      release();
    }
  } catch {
    return file;
  }
}

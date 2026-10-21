import { fitWithin, isPreparableImage, jpegName, needsPreparation, preparePhoto, SMALL_ENOUGH_BYTES } from './image-compress.util';

const file = (name: string, type: string, size: number): File => {
  const f = new File(['x'], name, { type });
  Object.defineProperty(f, 'size', { value: size });
  return f;
};

describe('image-compress.util', () => {
  it('recognises still images, including a HEIC reported without MIME type, and leaves GIF and PDF alone', () => {
    expect(isPreparableImage(file('a.jpg', 'image/jpeg', 1))).toBe(true);
    expect(isPreparableImage(file('IMG_1.HEIC', '', 1))).toBe(true);
    expect(isPreparableImage(file('a.gif', 'image/gif', 1))).toBe(false);
    expect(isPreparableImage(file('a.pdf', 'application/pdf', 1))).toBe(false);
  });

  it('sends a small JPEG/PNG untouched but always converts a HEIC and any heavy photo', () => {
    expect(needsPreparation(file('a.jpg', 'image/jpeg', SMALL_ENOUGH_BYTES))).toBe(false);
    expect(needsPreparation(file('capture.png', 'image/png', 200 * 1024))).toBe(false);
    expect(needsPreparation(file('a.jpg', 'image/jpeg', 3.6 * 1024 * 1024))).toBe(true);
    expect(needsPreparation(file('IMG_1.HEIC', 'image/heic', 90 * 1024))).toBe(true);
    expect(needsPreparation(file('a.pdf', 'application/pdf', 20 * 1024 * 1024))).toBe(false);
  });

  it('fits a 4032 × 3024 photo in 1600 px without distortion and never enlarges', () => {
    expect(fitWithin(4032, 3024)).toEqual({ width: 1600, height: 1200 });
    expect(fitWithin(3024, 4032)).toEqual({ width: 1200, height: 1600 });
    expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 });
  });

  it('renames the converted file with a .jpg extension', () => {
    expect(jpegName('IMG_0042.HEIC')).toBe('IMG_0042.jpg');
    expect(jpegName('photo.facture.png')).toBe('photo.facture.jpg');
    expect(jpegName('image')).toBe('image.jpg');
  });

  it('returns the very same file when it needs no preparation', async () => {
    const small = file('a.jpg', 'image/jpeg', 100 * 1024);
    const pdf = file('a.pdf', 'application/pdf', 5 * 1024 * 1024);

    expect(await preparePhoto(small)).toBe(small);
    expect(await preparePhoto(pdf)).toBe(pdf);
  });

  it('falls back to the original file when the image cannot be decoded (never blocks the user)', async () => {
    // jsdom cannot decode images: Image.onerror fires, the original photo must come back unchanged.
    const heavy = file('a.jpg', 'image/jpeg', 4 * 1024 * 1024);
    const originalCreate = URL.createObjectURL;
    const originalRevoke = URL.revokeObjectURL;
    URL.createObjectURL = () => 'blob:test';
    URL.revokeObjectURL = () => {};
    const OriginalImage = globalThis.Image;
    globalThis.Image = class {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_value: string) {
        queueMicrotask(() => this.onerror?.());
      }
    } as unknown as typeof Image;

    try {
      expect(await preparePhoto(heavy)).toBe(heavy);
    } finally {
      URL.createObjectURL = originalCreate;
      URL.revokeObjectURL = originalRevoke;
      globalThis.Image = OriginalImage;
    }
  });
});

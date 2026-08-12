export function fileToImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(`Impossible de charger l'image "${file.name}".`));
    };
    img.src = url;
  });
}

/** Draws `img` onto a new canvas, scaled down so its longer edge never exceeds `maxDim`. */
export function downscaleToCanvas(img: HTMLImageElement, maxDim: number): HTMLCanvasElement {
  const longerEdge = Math.max(img.naturalWidth, img.naturalHeight);
  const scale = longerEdge > maxDim ? maxDim / longerEdge : 1;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(img.naturalWidth * scale);
  canvas.height = Math.round(img.naturalHeight * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Contexte canvas 2D indisponible.');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/** Draws `source` onto a new canvas, scaled down so its longer edge never exceeds `maxDim` —
 * canvas-to-canvas equivalent of `downscaleToCanvas`, used to build the small live-preview proxy
 * in scanner-crop-step without re-decoding the original file. */
export function downscaleCanvas(source: HTMLCanvasElement, maxDim: number): HTMLCanvasElement {
  const longerEdge = Math.max(source.width, source.height);
  const scale = longerEdge > maxDim ? maxDim / longerEdge : 1;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(source.width * scale);
  canvas.height = Math.round(source.height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Contexte canvas 2D indisponible.');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

export function cloneCanvas(source: HTMLCanvasElement): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = source.width;
  canvas.height = source.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Contexte canvas 2D indisponible.');
  ctx.drawImage(source, 0, 0);
  return canvas;
}

export function canvasToBlob(canvas: HTMLCanvasElement, type = 'image/jpeg', quality = 0.92): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Échec de conversion du canvas en blob.'));
    }, type, quality);
  });
}

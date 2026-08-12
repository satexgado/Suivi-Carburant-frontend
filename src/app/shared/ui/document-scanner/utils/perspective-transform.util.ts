import { Corners, Point } from '../models/scanner.types';

/**
 * Solves the square linear system A·x = b via Gaussian elimination with partial pivoting.
 * `A` is mutated in place (augmented with `b` as its last column) — pass a fresh copy if the
 * caller needs to keep the original matrix.
 */
function solveLinearSystem(a: number[][], b: number[]): number[] {
  const n = b.length;
  const augmented = a.map((row, i) => [...row, b[i]]);

  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    for (let row = col + 1; row < n; row++) {
      if (Math.abs(augmented[row][col]) > Math.abs(augmented[pivotRow][col])) pivotRow = row;
    }
    [augmented[col], augmented[pivotRow]] = [augmented[pivotRow], augmented[col]];

    const pivot = augmented[col][col];
    if (Math.abs(pivot) < 1e-12) continue; // degenerate quad — caller gets a best-effort result

    for (let row = col + 1; row < n; row++) {
      const factor = augmented[row][col] / pivot;
      for (let k = col; k <= n; k++) augmented[row][k] -= factor * augmented[col][k];
    }
  }

  const x = new Array<number>(n).fill(0);
  for (let row = n - 1; row >= 0; row--) {
    let sum = augmented[row][n];
    for (let k = row + 1; k < n; k++) sum -= augmented[row][k] * x[k];
    const pivot = augmented[row][row];
    x[row] = Math.abs(pivot) < 1e-12 ? 0 : sum / pivot;
  }
  return x;
}

/**
 * Solves the 3x3 projective transform (8 degrees of freedom, h33 fixed to 1) mapping each
 * `dst[i]` to `src[i]`. Returns the 9 matrix entries [h11,h12,h13,h21,h22,h23,h31,h32,1] so a
 * destination pixel (u,v) maps to source (x,y) via:
 *   x = (h0*u + h1*v + h2) / (h6*u + h7*v + 1)
 *   y = (h3*u + h4*v + h5) / (h6*u + h7*v + 1)
 */
export function solveHomography(dst: [Point, Point, Point, Point], src: [Point, Point, Point, Point]): number[] {
  const a: number[][] = [];
  const b: number[] = [];

  for (let i = 0; i < 4; i++) {
    const { x: u, y: v } = dst[i];
    const { x, y } = src[i];
    a.push([u, v, 1, 0, 0, 0, -u * x, -v * x]);
    b.push(x);
    a.push([0, 0, 0, u, v, 1, -u * y, -v * y]);
    b.push(y);
  }

  const [h11, h12, h13, h21, h22, h23, h31, h32] = solveLinearSystem(a, b);
  return [h11, h12, h13, h21, h22, h23, h31, h32, 1];
}

/** Bilinear sample of `data` at (x, y), clamping out-of-bounds coordinates to the edge. */
function sampleBilinear(data: ImageData, x: number, y: number): [number, number, number, number] {
  const { width, height } = data;
  const cx = Math.min(Math.max(x, 0), width - 1);
  const cy = Math.min(Math.max(y, 0), height - 1);
  const x0 = Math.floor(cx);
  const y0 = Math.floor(cy);
  const x1 = Math.min(x0 + 1, width - 1);
  const y1 = Math.min(y0 + 1, height - 1);
  const fx = cx - x0;
  const fy = cy - y0;

  const px = data.data;
  const i00 = (y0 * width + x0) * 4;
  const i10 = (y0 * width + x1) * 4;
  const i01 = (y1 * width + x0) * 4;
  const i11 = (y1 * width + x1) * 4;

  const out: [number, number, number, number] = [0, 0, 0, 0];
  for (let c = 0; c < 4; c++) {
    const top = px[i00 + c] * (1 - fx) + px[i10 + c] * fx;
    const bottom = px[i01 + c] * (1 - fx) + px[i11 + c] * fx;
    out[c] = top * (1 - fy) + bottom * fy;
  }
  return out;
}

function cubicWeight(t: number): number {
  // Catmull-Rom kernel (a = -0.5) — the standard "bicubic" curve used by most image editors.
  const a = -0.5;
  const absT = Math.abs(t);
  if (absT <= 1) return (a + 2) * absT ** 3 - (a + 3) * absT ** 2 + 1;
  if (absT < 2) return a * absT ** 3 - 5 * a * absT ** 2 + 8 * a * absT - 4 * a;
  return 0;
}

/** Bicubic sample of `data` at (x, y) over a 4x4 neighborhood (Catmull-Rom kernel), clamping
 * out-of-bounds coordinates to the edge. ~4x the per-pixel cost of `sampleBilinear` — reserved for
 * the one-shot full-resolution warp at crop confirmation (see `warpPerspective`'s `sampling`
 * param), never the per-frame live-preview warp, which must stay cheap for drag responsiveness. */
function sampleBicubic(data: ImageData, x: number, y: number): [number, number, number, number] {
  const { width, height } = data;
  const cx = Math.min(Math.max(x, 0), width - 1);
  const cy = Math.min(Math.max(y, 0), height - 1);
  const x0 = Math.floor(cx);
  const y0 = Math.floor(cy);
  const fx = cx - x0;
  const fy = cy - y0;
  const px = data.data;

  const out: [number, number, number, number] = [0, 0, 0, 0];
  for (let c = 0; c < 4; c++) {
    let value = 0;
    for (let m = -1; m <= 2; m++) {
      const sy = Math.min(Math.max(y0 + m, 0), height - 1);
      const wy = cubicWeight(m - fy);
      let rowValue = 0;
      for (let n = -1; n <= 2; n++) {
        const sx = Math.min(Math.max(x0 + n, 0), width - 1);
        const wx = cubicWeight(n - fx);
        rowValue += px[(sy * width + sx) * 4 + c] * wx;
      }
      value += rowValue * wy;
    }
    out[c] = Math.min(255, Math.max(0, value));
  }
  return out;
}

/** Estimates a sensible flattened output size from the dragged quad's edge lengths — keeps a
 * natural aspect ratio instead of forcing a fixed size. */
export function estimateOutputSize(corners: Corners): { width: number; height: number } {
  const dist = (p: Point, q: Point) => Math.hypot(q.x - p.x, q.y - p.y);
  const width = Math.round((dist(corners.tl, corners.tr) + dist(corners.bl, corners.br)) / 2);
  const height = Math.round((dist(corners.tl, corners.bl) + dist(corners.tr, corners.br)) / 2);
  return { width: Math.max(width, 10), height: Math.max(height, 10) };
}

/**
 * Flattens `source` by inverse-warping the quadrilateral described by `corners` into a new
 * `outWidth`×`outHeight` canvas. One `getImageData` read, one destination-pixel loop, one
 * `putImageData` write — cheap enough for a one-shot "confirm crop" action, too slow to run on
 * every `pointermove` during a drag (see scanner-crop-step for the cheap live-preview strategy).
 *
 * `sampling` defaults to `'bilinear'` (fast, used everywhere including the per-frame live-preview
 * warp). Pass `'bicubic'` only for one-shot, full-resolution warps where the sharper result is
 * worth ~4x the per-pixel cost — currently just `scanner-crop-step`'s `confirmCrop()`.
 */
export function warpPerspective(
  source: HTMLCanvasElement,
  corners: Corners,
  outWidth: number,
  outHeight: number,
  sampling: 'bilinear' | 'bicubic' = 'bilinear'
): HTMLCanvasElement {
  const dst: [Point, Point, Point, Point] = [
    { x: 0, y: 0 },
    { x: outWidth, y: 0 },
    { x: outWidth, y: outHeight },
    { x: 0, y: outHeight },
  ];
  const src: [Point, Point, Point, Point] = [corners.tl, corners.tr, corners.br, corners.bl];
  const h = solveHomography(dst, src);

  const srcCtx = source.getContext('2d', { willReadFrequently: true });
  if (!srcCtx) throw new Error('Contexte canvas 2D indisponible.');
  const srcData = srcCtx.getImageData(0, 0, source.width, source.height);

  const out = document.createElement('canvas');
  out.width = outWidth;
  out.height = outHeight;
  const outCtx = out.getContext('2d');
  if (!outCtx) throw new Error('Contexte canvas 2D indisponible.');
  const outData = outCtx.createImageData(outWidth, outHeight);
  const sample = sampling === 'bicubic' ? sampleBicubic : sampleBilinear;

  for (let v = 0; v < outHeight; v++) {
    for (let u = 0; u < outWidth; u++) {
      const denom = h[6] * u + h[7] * v + 1;
      const x = (h[0] * u + h[1] * v + h[2]) / denom;
      const y = (h[3] * u + h[4] * v + h[5]) / denom;
      const [r, g, b, alpha] = sample(srcData, x, y);
      const di = (v * outWidth + u) * 4;
      outData.data[di] = r;
      outData.data[di + 1] = g;
      outData.data[di + 2] = b;
      outData.data[di + 3] = alpha;
    }
  }
  outCtx.putImageData(outData, 0, 0);
  return out;
}

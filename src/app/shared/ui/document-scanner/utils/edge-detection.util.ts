import { boxBlur1Channel, closeMask, flattenIlluminationChannel, illuminationRadius } from './box-blur.util';
import { computeOtsuThreshold } from './histogram.util';
import { downscaleCanvas } from './canvas.util';
import { scaleCorners, quadFromHull } from './corners.util';
import { toGrayscale } from './image-filters.util';
import { Corners, Point } from '../models/scanner.types';

const PROXY_MAX_DIM = 700;
const DENOISE_RADIUS = 1;
const CLOSE_RADIUS = 1;
const MARGIN_RATIO = 0.02;
const MIN_COMPONENT_AREA_RATIO = 0.005;
const MIN_QUAD_AREA_RATIO = 0.1;
const MAX_QUAD_AREA_RATIO = 0.98;
const MIN_CORNER_DISTANCE_RATIO = 0.05;
const BOUNDARY_DISTANCE_RATIO = 0.025;
const MIN_BOUNDARY_ADHERENCE_RATIO = 0.6;
const TOP_N_CANDIDATES = 4;

/**
 * Finds the document's 4 corners automatically by looking for the connected edge ring in the
 * photo that best fits a document boundary. Pure TypeScript (no OpenCV/WASM — deliberately kept
 * that way, see the "OpenCV.js evaluation" chantier: the one documented weak spot here has
 * concrete pure-TS mitigations below with no CSP/bundle-size/dependency cost). Runs synchronously
 * on a small proxy. Returns `null` when no confident quadrilateral is found — the caller
 * (scanner-crop-step) falls back to its existing fixed inset default.
 *
 * Pipeline: grayscale -> denoise blur -> Sobel gradient magnitude -> normalize to 0-255 -> Otsu
 * threshold -> morphological closing (bridges small residual gaps) -> exclude a thin border margin
 * (so the photo's own frame is never mistaken for the document edge) -> keep the top-N largest
 * 8-connected components (not just the single largest — a textured background can otherwise beat
 * the true document ring on raw pixel count) -> score each by confidence + boundary-adherence,
 * keep the best -> refine its corners via convex-hull reduction (robust to single-pixel outliers,
 * unlike raw diagonal-extrema tracking) -> scale back up to `source`'s pixel space.
 *
 * Two attempts, cheapest first: a plain global-Otsu threshold on the raw gradient magnitude finds
 * the document in the large majority of cases and produces the tightest boundary ring (measured:
 * ~0.9 boundary-adherence on typical test photos). Only if that finds no confident candidate does
 * a second attempt locally flatten the gradient magnitude first (same illumination-flattening
 * technique already used by the B&W/Magic Pro filters) — this targets the specific case of a
 * shadow crossing one edge weakening it below a global threshold, at the cost of also amplifying
 * background texture/noise into the mask (measured: dilutes boundary-adherence to ~0.5 on a plain
 * background by pulling in interior noise pixels) — a real tradeoff, so it's kept as a fallback
 * rather than the primary path.
 */
export function detectDocumentCorners(source: HTMLCanvasElement): Corners | null {
  const proxy = downscaleCanvas(source, PROXY_MAX_DIM);
  const width = proxy.width;
  const height = proxy.height;
  const ctx = proxy.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  const imageData = ctx.getImageData(0, 0, width, height);
  toGrayscale(imageData);

  const gray = new Float32Array(width * height);
  for (let i = 0, p = 0; i < gray.length; i++, p += 4) gray[i] = imageData.data[p];

  const blurred = boxBlur1Channel(gray, width, height, DENOISE_RADIUS);
  const gradMag = sobelMagnitude(blurred, width, height);
  const normalizedMag = normalizeMagnitude(gradMag);

  const plainWinner = findBestCandidate(otsuBinarize(normalizedMag, width, height), width, height);
  const winner =
    plainWinner ??
    findBestCandidate(
      otsuBinarize(flattenIlluminationChannel(normalizedMag, width, height, illuminationRadius(width, height)), width, height),
      width,
      height
    );

  if (!winner) return null;

  const refined = quadFromHull(winner.xs, winner.ys);
  const finalCorners = refined && isConfidentQuad(refined, width, height) ? refined : winner.corners;

  const scale = source.width / width;
  return scaleCorners(finalCorners, scale);
}

/** Runs the closing/margin-exclusion/candidate-ranking/scoring stages on an already-binarized edge
 * mask and returns the best-scoring confident quad, or `null` if none clears both bars. Factored
 * out so `detectDocumentCorners` can try it against two different masks (plain Otsu, then
 * illumination-flattened Otsu as a fallback) without duplicating the scoring logic. */
function findBestCandidate(
  rawMask: Uint8Array,
  width: number,
  height: number
): { corners: Corners; xs: Int32Array; ys: Int32Array } | null {
  const edgeMask = closeMask(rawMask, width, height, CLOSE_RADIUS);
  excludeMargin(edgeMask, width, height, Math.round(MARGIN_RATIO * Math.min(width, height)));

  const candidates = findComponentCandidates(edgeMask, width, height, TOP_N_CANDIDATES);
  const minComponentArea = MIN_COMPONENT_AREA_RATIO * width * height;
  const maxBoundaryDistance = BOUNDARY_DISTANCE_RATIO * Math.min(width, height);

  let winner: { corners: Corners; xs: Int32Array; ys: Int32Array } | null = null;
  let bestScore = -1;

  for (const candidate of candidates) {
    if (candidate.count < minComponentArea) continue;
    const corners: Corners = { tl: candidate.tl, tr: candidate.tr, br: candidate.br, bl: candidate.bl };
    if (!isConfidentQuad(corners, width, height)) continue;

    const { xs, ys } = collectComponentPixels(edgeMask, width, height, candidate.startIndex, candidate.count);
    const score = boundaryAdherenceRatio(xs, ys, corners, maxBoundaryDistance);
    if (score < MIN_BOUNDARY_ADHERENCE_RATIO) continue;

    if (score > bestScore) {
      bestScore = score;
      winner = { corners, xs, ys };
    }
  }

  return winner;
}

function sobelMagnitude(gray: Float32Array, width: number, height: number): Float32Array {
  const mag = new Float32Array(width * height);
  const at = (x: number, y: number): number => {
    const cx = Math.min(Math.max(x, 0), width - 1);
    const cy = Math.min(Math.max(y, 0), height - 1);
    return gray[cy * width + cx];
  };

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const gx =
        -at(x - 1, y - 1) + at(x + 1, y - 1) - 2 * at(x - 1, y) + 2 * at(x + 1, y) - at(x - 1, y + 1) + at(x + 1, y + 1);
      const gy =
        -at(x - 1, y - 1) - 2 * at(x, y - 1) - at(x + 1, y - 1) + at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1);
      mag[y * width + x] = Math.sqrt(gx * gx + gy * gy);
    }
  }
  return mag;
}

/** Rescales raw Sobel magnitude to 0-255 — kept as its own step (rather than folded into Otsu
 * binarization directly) so the illumination-flattening pass can run on a channel whose range
 * matches what `flattenIlluminationChannel` (and its internal `clamp255`) expects. */
function normalizeMagnitude(gradMag: Float32Array): Float32Array {
  let maxMag = 0;
  for (let i = 0; i < gradMag.length; i++) if (gradMag[i] > maxMag) maxMag = gradMag[i];

  const normalized = new Float32Array(gradMag.length);
  if (maxMag === 0) return normalized;
  for (let i = 0; i < gradMag.length; i++) normalized[i] = (gradMag[i] / maxMag) * 255;
  return normalized;
}

function otsuBinarize(values: Float32Array, width: number, height: number): Uint8Array {
  const histogram = new Uint32Array(256);
  const rounded = new Uint8Array(values.length);
  for (let i = 0; i < values.length; i++) {
    const v = Math.min(255, Math.max(0, Math.round(values[i])));
    rounded[i] = v;
    histogram[v]++;
  }

  const threshold = computeOtsuThreshold(histogram);
  const mask = new Uint8Array(width * height);
  for (let i = 0; i < rounded.length; i++) mask[i] = rounded[i] > threshold ? 1 : 0;
  return mask;
}

function excludeMargin(mask: Uint8Array, width: number, height: number, marginPx: number): void {
  if (marginPx <= 0) return;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (x < marginPx || x >= width - marginPx || y < marginPx || y >= height - marginPx) {
        mask[y * width + x] = 0;
      }
    }
  }
}

interface ComponentCandidate {
  count: number;
  startIndex: number;
  tl: Point;
  tr: Point;
  br: Point;
  bl: Point;
}

/** Iterative (stack-based, no recursion) 8-connected flood fill over the whole mask — tracks the
 * diagonal-extrema corners of each component incrementally as pixels are discovered (cheap, O(1)
 * extra per pixel), and keeps the `topN` largest components by pixel count rather than only the
 * single largest. Ranking by area alone can pick a textured background (see
 * `boundaryAdherenceRatio` below) or lose the true document ring if it's smaller than some other
 * component in the scene — keeping several candidates lets the caller score each one and pick the
 * best-*fitting* rather than merely the largest. */
function findComponentCandidates(mask: Uint8Array, width: number, height: number, topN: number): ComponentCandidate[] {
  const visited = new Uint8Array(width * height);
  const stack: number[] = [];
  const candidates: ComponentCandidate[] = [];

  for (let start = 0; start < mask.length; start++) {
    if (mask[start] === 0 || visited[start]) continue;

    let count = 0;
    let minSum = Infinity;
    let maxSum = -Infinity;
    let minDiff = Infinity;
    let maxDiff = -Infinity;
    let tl: Point = { x: 0, y: 0 };
    let br: Point = { x: 0, y: 0 };
    let tr: Point = { x: 0, y: 0 };
    let bl: Point = { x: 0, y: 0 };

    visited[start] = 1;
    stack.push(start);

    while (stack.length > 0) {
      const idx = stack.pop()!;
      const x = idx % width;
      const y = (idx - x) / width;
      count++;

      const sum = x + y;
      const diff = x - y;
      if (sum < minSum) { minSum = sum; tl = { x, y }; }
      if (sum > maxSum) { maxSum = sum; br = { x, y }; }
      if (diff > maxDiff) { maxDiff = diff; tr = { x, y }; }
      if (diff < minDiff) { minDiff = diff; bl = { x, y }; }

      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
          const nIdx = ny * width + nx;
          if (mask[nIdx] === 1 && !visited[nIdx]) {
            visited[nIdx] = 1;
            stack.push(nIdx);
          }
        }
      }
    }

    candidates.push({ count, startIndex: start, tl, tr, br, bl });
  }

  candidates.sort((a, b) => b.count - a.count);
  return candidates.slice(0, topN);
}

/** Re-floods a single, already-identified component to collect its actual pixel coordinates.
 * Bounded cost = that component's own size (`count`), not the whole mask — flood fill on an
 * unchanged mask is deterministic, so re-seeding from the same start index retraces exactly the
 * same connected component `findComponentCandidates` already found. */
function collectComponentPixels(
  mask: Uint8Array,
  width: number,
  height: number,
  startIndex: number,
  count: number
): { xs: Int32Array; ys: Int32Array } {
  const visited = new Uint8Array(width * height);
  const xs = new Int32Array(count);
  const ys = new Int32Array(count);
  const stack: number[] = [startIndex];
  visited[startIndex] = 1;
  let n = 0;

  while (stack.length > 0) {
    const idx = stack.pop()!;
    const x = idx % width;
    const y = (idx - x) / width;
    xs[n] = x;
    ys[n] = y;
    n++;

    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) continue;
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
        const nIdx = ny * width + nx;
        if (mask[nIdx] === 1 && !visited[nIdx]) {
          visited[nIdx] = 1;
          stack.push(nIdx);
        }
      }
    }
  }

  return { xs, ys };
}

function pointToSegmentDistance(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const abx = bx - ax;
  const aby = by - ay;
  const lenSq = abx * abx + aby * aby;
  let t = lenSq > 0 ? ((px - ax) * abx + (py - ay) * aby) / lenSq : 0;
  t = Math.min(1, Math.max(0, t));
  const cx = ax + t * abx;
  const cy = ay + t * aby;
  return Math.hypot(px - cx, py - cy);
}

/** Fraction of the component's pixels lying within `maxDistance` of one of the quad's 4 boundary
 * segments (tl-tr, tr-br, br-bl, bl-tl). A genuine document-edge ring is almost entirely made of
 * such pixels; a busy background texture (e.g. a tiled floor's grout lines) that happened to win
 * "largest component" has most of its mass scattered in the interior, far from all 4 sides — this
 * catches that false positive and lets the caller fall back to the manual-crop default instead of
 * confidently returning a wrong quad. */
function boundaryAdherenceRatio(xs: Int32Array, ys: Int32Array, corners: Corners, maxDistance: number): number {
  const { tl, tr, br, bl } = corners;
  const segments: [Point, Point][] = [
    [tl, tr],
    [tr, br],
    [br, bl],
    [bl, tl],
  ];
  let onBoundary = 0;

  for (let i = 0; i < xs.length; i++) {
    const x = xs[i];
    const y = ys[i];
    let minDist = Infinity;
    for (const [a, b] of segments) {
      const d = pointToSegmentDistance(x, y, a.x, a.y, b.x, b.y);
      if (d < minDist) minDist = d;
      if (minDist <= maxDistance) break;
    }
    if (minDist <= maxDistance) onBoundary++;
  }

  return onBoundary / xs.length;
}

function distance(a: Point, b: Point): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

function crossSign(o: Point, a: Point, b: Point): number {
  const cross = (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  return Math.sign(cross);
}

function isConfidentQuad(corners: Corners, proxyWidth: number, proxyHeight: number): boolean {
  const { tl, tr, br, bl } = corners;
  const proxyArea = proxyWidth * proxyHeight;

  // Shoelace formula.
  const quadArea =
    Math.abs(tl.x * tr.y - tr.x * tl.y + tr.x * br.y - br.x * tr.y + br.x * bl.y - bl.x * br.y + bl.x * tl.y - tl.x * bl.y) / 2;
  const areaRatio = quadArea / proxyArea;
  if (areaRatio < MIN_QUAD_AREA_RATIO || areaRatio > MAX_QUAD_AREA_RATIO) return false;

  const diagonal = Math.hypot(proxyWidth, proxyHeight);
  const minAllowedDistance = MIN_CORNER_DISTANCE_RATIO * diagonal;
  const points = [tl, tr, br, bl];
  for (let i = 0; i < points.length; i++) {
    for (let j = i + 1; j < points.length; j++) {
      if (distance(points[i], points[j]) < minAllowedDistance) return false;
    }
  }

  const signs = [
    crossSign(tl, tr, br),
    crossSign(tr, br, bl),
    crossSign(br, bl, tl),
    crossSign(bl, tl, tr),
  ];
  const allPositive = signs.every((s) => s > 0);
  const allNegative = signs.every((s) => s < 0);
  if (!allPositive && !allNegative) return false;

  return true;
}

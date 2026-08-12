import { Corners, Point } from '../models/scanner.types';

/** Scales all 4 corners by a uniform factor — used to move a `Corners` between a downscaled
 * proxy's pixel space and the full-resolution source canvas's pixel space (and back). */
export function scaleCorners(corners: Corners, scale: number): Corners {
  const s = (p: Point): Point => ({ x: p.x * scale, y: p.y * scale });
  return { tl: s(corners.tl), tr: s(corners.tr), br: s(corners.br), bl: s(corners.bl) };
}

/** Andrew's monotone chain convex hull, O(n log n). Returns hull points in order, with no 3
 * consecutive collinear points. */
function convexHull(xs: Int32Array, ys: Int32Array): Point[] {
  const n = xs.length;
  const points: Point[] = new Array(n);
  for (let i = 0; i < n; i++) points[i] = { x: xs[i], y: ys[i] };
  points.sort((a, b) => (a.x === b.x ? a.y - b.y : a.x - b.x));

  const cross = (o: Point, a: Point, b: Point): number => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);

  const lower: Point[] = [];
  for (const p of points) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
    lower.push(p);
  }
  const upper: Point[] = [];
  for (let i = points.length - 1; i >= 0; i--) {
    const p = points[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop();
    upper.push(p);
  }
  lower.pop();
  upper.pop();
  return lower.concat(upper);
}

/** Reduces a convex polygon to its 4 most significant vertices by repeatedly dropping the vertex
 * whose removal shrinks the polygon the least (Visvalingam-Whyatt style simplification, adapted
 * for a closed loop) — robust to a handful of outlier boundary pixels since it reasons about the
 * whole hull's shape rather than 4 single extremal points. Returns null if the hull has fewer than
 * 4 vertices to begin with (degenerate component, caller should fall back). */
function reduceHullToQuad(hull: Point[]): Point[] | null {
  if (hull.length < 4) return null;
  const poly = hull.slice();

  while (poly.length > 4) {
    const n = poly.length;
    let minContribution = Infinity;
    let dropIndex = 0;
    for (let i = 0; i < n; i++) {
      const prev = poly[(i - 1 + n) % n];
      const cur = poly[i];
      const next = poly[(i + 1) % n];
      // Triangle area this vertex contributes to the polygon (shoelace half-cross) — the vertex
      // whose removal changes the overall shape least is the one with the smallest triangle.
      const contribution = Math.abs((cur.x - prev.x) * (next.y - prev.y) - (next.x - prev.x) * (cur.y - prev.y)) / 2;
      if (contribution < minContribution) {
        minContribution = contribution;
        dropIndex = i;
      }
    }
    poly.splice(dropIndex, 1);
  }

  return poly;
}

/** Fits a `Corners` quad to a connected component's pixels via convex hull + reduction to 4
 * dominant vertices, then assigns tl/tr/br/bl using the same diagonal-extrema convention used
 * elsewhere in this module (min/max of x+y and x-y). More robust than tracking a single extremal
 * pixel per corner directly off the raw pixel set — a single stray outlier pixel can't skew the
 * result the way it can with a pure per-pixel extrema scan, since the hull already summarizes the
 * whole boundary shape before the 4 corners are chosen. Returns null if the pixel set is too
 * degenerate to form a hull with at least 4 vertices — callers should fall back to a cheaper
 * corner estimate in that case. */
export function quadFromHull(xs: Int32Array, ys: Int32Array): Corners | null {
  if (xs.length < 4) return null;
  const hull = convexHull(xs, ys);
  const quad = reduceHullToQuad(hull);
  if (!quad) return null;

  let tl = quad[0];
  let tr = quad[0];
  let br = quad[0];
  let bl = quad[0];
  let minSum = Infinity;
  let maxSum = -Infinity;
  let minDiff = Infinity;
  let maxDiff = -Infinity;

  for (const p of quad) {
    const sum = p.x + p.y;
    const diff = p.x - p.y;
    if (sum < minSum) { minSum = sum; tl = p; }
    if (sum > maxSum) { maxSum = sum; br = p; }
    if (diff > maxDiff) { maxDiff = diff; tr = p; }
    if (diff < minDiff) { minDiff = diff; bl = p; }
  }

  return { tl, tr, br, bl };
}

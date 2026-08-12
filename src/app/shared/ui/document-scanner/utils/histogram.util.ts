/**
 * Otsu's method — finds the threshold that maximizes between-class variance over a 256-bin
 * histogram. O(256) after the histogram itself (O(n) to build, done by the caller).
 */
export function computeOtsuThreshold(histogram: ArrayLike<number>): number {
  let total = 0;
  let sumAll = 0;
  for (let v = 0; v < 256; v++) {
    total += histogram[v];
    sumAll += v * histogram[v];
  }
  if (total === 0) return 128;

  let sumB = 0;
  let wB = 0;
  let best = 128;
  let bestVariance = -1;

  for (let t = 0; t < 256; t++) {
    wB += histogram[t];
    if (wB === 0) continue;
    const wF = total - wB;
    if (wF === 0) break;

    sumB += t * histogram[t];
    const mB = sumB / wB;
    const mF = (sumAll - sumB) / wF;
    const variance = wB * wF * (mB - mF) * (mB - mF);

    if (variance > bestVariance) {
      bestVariance = variance;
      best = t;
    }
  }

  return best;
}

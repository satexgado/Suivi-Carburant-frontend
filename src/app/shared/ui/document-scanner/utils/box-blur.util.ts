/**
 * Separable box blur over a single-channel buffer using a sliding-window running sum — O(n)
 * total, independent of `radius` (unlike a naive per-pixel O(r²) box blur). Two passes
 * (horizontal then vertical), edge-clamped boundary (same convention as `sampleBilinear`'s
 * clamp-to-edge in perspective-transform.util.ts).
 */
export function boxBlur1Channel(src: Float32Array, width: number, height: number, radius: number): Float32Array {
  const horizontal = boxBlurPass(src, width, height, radius, true);
  return boxBlurPass(horizontal, width, height, radius, false);
}

function boxBlurPass(src: Float32Array, width: number, height: number, radius: number, isHorizontal: boolean): Float32Array {
  const out = new Float32Array(width * height);
  const lineLength = isHorizontal ? width : height;
  const lineCount = isHorizontal ? height : width;
  const windowSize = radius * 2 + 1;

  const at = (line: number, pos: number): number => (isHorizontal ? line * width + pos : pos * width + line);

  for (let line = 0; line < lineCount; line++) {
    let sum = 0;
    for (let k = -radius; k <= radius; k++) {
      const clamped = Math.min(Math.max(k, 0), lineLength - 1);
      sum += src[at(line, clamped)];
    }
    out[at(line, 0)] = sum / windowSize;

    for (let pos = 1; pos < lineLength; pos++) {
      const addIdx = Math.min(pos + radius, lineLength - 1);
      const removeIdx = Math.max(pos - radius - 1, 0);
      sum += src[at(line, addIdx)] - src[at(line, removeIdx)];
      out[at(line, pos)] = sum / windowSize;
    }
  }

  return out;
}

function clamp255(v: number): number {
  return Math.min(255, Math.max(0, v));
}

/** Radius for the local-illumination box blur shared by the B&W/Magic Pro filters and edge
 * detection's adaptive gradient thresholding: large enough to average out shading over roughly
 * 1/6 of the image's shorter dimension — bigger than any real text stroke, paper wrinkle, or
 * document edge, so it estimates background lighting rather than local detail — capped so cost
 * stays bounded on large sources, floored so small proxies still get *some* smoothing. */
export function illuminationRadius(width: number, height: number): number {
  return Math.min(400, Math.max(15, Math.round(Math.min(width, height) / 6)));
}

/** Shared by image-filters.util.ts (applyMagicPro per RGB channel, toBlackAndWhite on the
 * grayscale channel) and edge-detection.util.ts (on the Sobel gradient-magnitude channel):
 * estimates a channel's local background level via a large-radius box blur (O(n), see
 * `boxBlur1Channel` above) and flattens it by dividing each pixel by its local neighborhood mean,
 * renormalized to the channel's own global mean. The `Math.max(blurred[i], 1)` floor guards
 * against dividing by a near-zero local mean (e.g. a flat, low-gradient background region) blowing
 * up residual noise into false positives. Does not mutate `channel`; returns a new buffer. */
export function flattenIlluminationChannel(
  channel: Float32Array,
  width: number,
  height: number,
  radius: number
): Float32Array {
  const n = width * height;
  let sum = 0;
  for (let i = 0; i < n; i++) sum += channel[i];
  const targetMean = sum / n;
  const blurred = boxBlur1Channel(channel, width, height, radius);

  const flattened = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    flattened[i] = clamp255((channel[i] / Math.max(blurred[i], 1)) * targetMean);
  }
  return flattened;
}

/**
 * Separable sliding-window extremum (max for dilation, min for erosion) over a single-channel
 * mask. Deliberately a direct O(n·radius) scan rather than a monotonic-deque O(n) sliding window:
 * this is only ever called with a small radius (1-2px, see `closeMask`), where the asymptotic win
 * wouldn't matter but the deque bookkeeping would meaningfully hurt readability/review-ability.
 */
function extremumPass(
  src: Uint8Array,
  width: number,
  height: number,
  radius: number,
  isHorizontal: boolean,
  isMax: boolean
): Uint8Array {
  const out = new Uint8Array(width * height);
  const lineLength = isHorizontal ? width : height;
  const lineCount = isHorizontal ? height : width;
  const at = (line: number, pos: number): number => (isHorizontal ? line * width + pos : pos * width + line);

  for (let line = 0; line < lineCount; line++) {
    for (let pos = 0; pos < lineLength; pos++) {
      let extremum = isMax ? 0 : 1;
      for (let k = -radius; k <= radius; k++) {
        const clamped = Math.min(Math.max(pos + k, 0), lineLength - 1);
        const v = src[at(line, clamped)];
        extremum = isMax ? Math.max(extremum, v) : Math.min(extremum, v);
      }
      out[at(line, pos)] = extremum;
    }
  }
  return out;
}

/** Grayscale/binary dilation (sliding-window maximum), separable two-pass like `boxBlur1Channel`. */
function dilate1Channel(src: Uint8Array, width: number, height: number, radius: number): Uint8Array {
  const horizontal = extremumPass(src, width, height, radius, true, true);
  return extremumPass(horizontal, width, height, radius, false, true);
}

/** Grayscale/binary erosion (sliding-window minimum) — see `dilate1Channel`. */
function erode1Channel(src: Uint8Array, width: number, height: number, radius: number): Uint8Array {
  const horizontal = extremumPass(src, width, height, radius, true, false);
  return extremumPass(horizontal, width, height, radius, false, false);
}

/** Morphological closing (dilate then erode by the same radius) — bridges small gaps in a binary
 * edge mask (e.g. 1-3px breaks from glare or a hard shadow edge) without growing the mask's
 * overall footprint, since the dilation is undone by the matching erosion everywhere except at
 * genuine narrow gaps. Used by edge-detection.util.ts right before the connected-component search,
 * as a cheap safety net for breaks that survive the adaptive gradient thresholding above. */
export function closeMask(src: Uint8Array, width: number, height: number, radius: number): Uint8Array {
  return erode1Channel(dilate1Channel(src, width, height, radius), width, height, radius);
}

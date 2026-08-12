import { cloneCanvas } from './canvas.util';
import { flattenIlluminationChannel, illuminationRadius } from './box-blur.util';
import { computeOtsuThreshold } from './histogram.util';
import { ScannerFilterPreset } from '../models/scanner.types';

function clamp255(v: number): number {
  return Math.min(255, Math.max(0, v));
}

/** In-place grayscale conversion (luminosity method). */
export function toGrayscale(imageData: ImageData): void {
  const px = imageData.data;
  for (let i = 0; i < px.length; i += 4) {
    const gray = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
    px[i] = gray;
    px[i + 1] = gray;
    px[i + 2] = gray;
  }
}

/** In-place black & white binarization with an automatic (Otsu) threshold — no manual slider, the
 * split point is computed from the image's own grayscale histogram. The grayscale channel is first
 * flattened against its own local illumination (same technique as Magic Pro Filter) so a single
 * global threshold doesn't crush a shadow or an unevenly lit background to solid black. */
export function toBlackAndWhite(imageData: ImageData): void {
  toGrayscale(imageData);
  const px = imageData.data;
  const { width, height } = imageData;
  const n = width * height;

  const gray = new Float32Array(n);
  for (let i = 0, p = 0; i < n; i++, p += 4) gray[i] = px[p];

  const flattened = flattenIlluminationChannel(gray, width, height, illuminationRadius(width, height));

  const histogram = new Uint32Array(256);
  const rounded = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const v = Math.round(flattened[i]);
    rounded[i] = v;
    histogram[v]++;
  }
  const threshold = computeOtsuThreshold(histogram);

  for (let i = 0, p = 0; i < n; i++, p += 4) {
    const v = rounded[i] > threshold ? 255 : 0;
    px[p] = v;
    px[p + 1] = v;
    px[p + 2] = v;
  }
}

/** In-place per-channel percentile-clipped linear contrast stretch (auto-levels). Clipping to
 * 0.5%/99.5% instead of the true min/max resists outlier pixels (sensor noise, a stray dark
 * corner) skewing the whole stretch. */
function percentileStretchChannel(imageData: ImageData, channelOffset: 0 | 1 | 2, lowPct = 0.005, highPct = 0.995): void {
  const px = imageData.data;
  const histogram = new Uint32Array(256);
  for (let i = channelOffset; i < px.length; i += 4) histogram[px[i]]++;

  const total = imageData.width * imageData.height;
  let cumulative = 0;
  let low = 0;
  for (let v = 0; v < 256; v++) {
    cumulative += histogram[v];
    if (cumulative >= total * lowPct) { low = v; break; }
  }
  cumulative = 0;
  let high = 255;
  for (let v = 255; v >= 0; v--) {
    cumulative += histogram[v];
    if (cumulative >= total * (1 - highPct)) { high = v; break; }
  }
  if (high <= low) return; // flat channel — nothing to stretch

  const scale = 255 / (high - low);
  for (let i = channelOffset; i < px.length; i += 4) {
    px[i] = clamp255((px[i] - low) * scale);
  }
}

/** "Enhance" — automatic brightness/contrast improvement via per-channel auto-levels. */
export function applyEnhance(imageData: ImageData): void {
  percentileStretchChannel(imageData, 0);
  percentileStretchChannel(imageData, 1);
  percentileStretchChannel(imageData, 2);
}

/** "Magic Color" — gray-world white balance (removes a color cast, whitens the paper background)
 * followed by Enhance's contrast stretch, then a saturation boost so ink/color content pops. */
export function applyMagicColor(imageData: ImageData): void {
  const px = imageData.data;
  const pixelCount = px.length / 4;

  let sumR = 0, sumG = 0, sumB = 0;
  for (let i = 0; i < px.length; i += 4) {
    sumR += px[i]; sumG += px[i + 1]; sumB += px[i + 2];
  }
  const avgR = sumR / pixelCount || 1;
  const avgG = sumG / pixelCount || 1;
  const avgB = sumB / pixelCount || 1;
  const gray = (avgR + avgG + avgB) / 3;

  const clampGain = (g: number): number => Math.min(1.6, Math.max(0.7, g));
  const gainR = clampGain(gray / avgR);
  const gainG = clampGain(gray / avgG);
  const gainB = clampGain(gray / avgB);

  for (let i = 0; i < px.length; i += 4) {
    px[i] = clamp255(px[i] * gainR);
    px[i + 1] = clamp255(px[i + 1] * gainG);
    px[i + 2] = clamp255(px[i + 2] * gainB);
  }

  applyEnhance(imageData);

  const SATURATION = 1.3;
  for (let i = 0; i < px.length; i += 4) {
    const l = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
    px[i] = clamp255(l + (px[i] - l) * SATURATION);
    px[i + 1] = clamp255(l + (px[i + 1] - l) * SATURATION);
    px[i + 2] = clamp255(l + (px[i + 2] - l) * SATURATION);
  }
}

/** "Lighten" — gamma correction (gamma < 1 lifts shadows/midtones, leaves white untouched) via a
 * precomputed LUT. A curve, not a flat brightness shift — that's what distinguishes it from
 * Enhance/Magic Color. */
export function applyLighten(imageData: ImageData): void {
  const GAMMA = 0.6;
  const lut = new Uint8ClampedArray(256);
  for (let v = 0; v < 256; v++) lut[v] = Math.round(255 * Math.pow(v / 255, GAMMA));

  const px = imageData.data;
  for (let i = 0; i < px.length; i += 4) {
    px[i] = lut[px[i]];
    px[i + 1] = lut[px[i + 1]];
    px[i + 2] = lut[px[i + 2]];
  }
}

/** "Magic Pro Filter" — shading/illumination correction: estimate each channel's local background
 * illumination via a large-radius box blur (radius-independent O(n) cost, see box-blur.util.ts),
 * then flatten by dividing the original by that estimate and renormalizing to the channel's own
 * mean — this evens out creases/water stains/shadows the way a real flatbed scanner would, since
 * each pixel is corrected relative to its own local lighting rather than a single global level.
 * Finishes with an Enhance contrast stretch. */
export function applyMagicPro(imageData: ImageData, width: number, height: number): void {
  const px = imageData.data;
  const n = width * height;
  const radius = illuminationRadius(width, height);

  for (const channelOffset of [0, 1, 2] as const) {
    const channel = new Float32Array(n);
    for (let i = 0, p = channelOffset; i < n; i++, p += 4) channel[i] = px[p];

    const flattened = flattenIlluminationChannel(channel, width, height, radius);
    for (let i = 0, p = channelOffset; i < n; i++, p += 4) px[p] = flattened[i];
  }

  applyEnhance(imageData);
}

/** Entry point every step calls: clones `source` (never mutates it), applies the selected preset,
 * and returns the new canvas. `'original'` short-circuits before any pixel work. */
export function applyFilters(source: HTMLCanvasElement, preset: ScannerFilterPreset): HTMLCanvasElement {
  const canvas = cloneCanvas(source);
  if (preset === 'original') return canvas;

  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Contexte canvas 2D indisponible.');
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);

  switch (preset) {
    case 'magicColor': applyMagicColor(imageData); break;
    case 'gray': toGrayscale(imageData); break;
    case 'bw': toBlackAndWhite(imageData); break;
    case 'lighten': applyLighten(imageData); break;
    case 'magicPro': applyMagicPro(imageData, canvas.width, canvas.height); break;
    case 'enhance': applyEnhance(imageData); break;
  }

  ctx.putImageData(imageData, 0, 0);
  return canvas;
}

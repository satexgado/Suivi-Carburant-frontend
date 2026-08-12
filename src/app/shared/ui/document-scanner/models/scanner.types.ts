export interface Point {
  x: number;
  y: number;
}

/** Always ordered TL, TR, BR, BL — in `sourceCanvas` pixel space. */
export interface Corners {
  tl: Point;
  tr: Point;
  br: Point;
  bl: Point;
}

/** Each preset is a fully-automatic, deterministic function of the image's own pixels (Otsu
 * threshold, gray-world gain, percentile clipping, ...) — no per-page user-tunable state to carry,
 * so this is a bare string union rather than a settings object (see plan for rationale). */
export type ScannerFilterPreset = 'original' | 'magicColor' | 'gray' | 'bw' | 'lighten' | 'magicPro' | 'enhance';

export function defaultFilterPreset(): ScannerFilterPreset {
  return 'original';
}

export interface ScanPage {
  id: string;
  /** Original capture, downscaled to the working resolution cap — never mutated. */
  sourceCanvas: HTMLCanvasElement;
  corners: Corners;
  /** Perspective-corrected, filter-free — recomputed when the crop step is confirmed. */
  warpedCanvas: HTMLCanvasElement | null;
  filters: ScannerFilterPreset;
  /** warpedCanvas with the selected filter applied — what's shown/exported. */
  previewCanvas: HTMLCanvasElement | null;
}

export type ScannerStepId = 'capture' | 'crop' | 'enhance' | 'pages' | 'export';

export interface ScanSessionResult {
  pdfBlob: Blob;
  pages: { id: string; blob: Blob }[];
}

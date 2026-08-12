import { Component, DestroyRef, ElementRef, computed, effect, inject, input, output, signal, viewChild } from '@angular/core';
import { downscaleCanvas } from '../../utils/canvas.util';
import { estimateOutputSize, warpPerspective } from '../../utils/perspective-transform.util';
import { detectDocumentCorners } from '../../utils/edge-detection.util';
import { scaleCorners } from '../../utils/corners.util';
import { Corners, Point } from '../../models/scanner.types';

const CORNER_KEYS = ['tl', 'tr', 'br', 'bl'] as const;
type CornerKey = (typeof CORNER_KEYS)[number];

/** Fallback used only when automatic edge detection (`detectDocumentCorners`) finds no confident
 * quadrilateral — a fixed inset so the user always has a sane starting point to drag from. */
function defaultCorners(source: HTMLCanvasElement): Corners {
  const inset = 0.05;
  const w = source.width;
  const h = source.height;
  return {
    tl: { x: w * inset, y: h * inset },
    tr: { x: w * (1 - inset), y: h * inset },
    br: { x: w * (1 - inset), y: h * (1 - inset) },
    bl: { x: w * inset, y: h * (1 - inset) },
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/** Desktop-ideal width for the crop stage — shrinks below this via `displayWidth` when the
 * container (mobile viewport) is narrower, see the responsive-audit fix in the constructor. */
const MAX_DISPLAY_WIDTH = 420;

@Component({
  selector: 'app-scanner-crop-step',
  standalone: true,
  templateUrl: './scanner-crop-step.component.html',
  styleUrl: './scanner-crop-step.component.scss',
})
export class ScannerCropStepComponent {
  readonly sourceCanvas = input.required<HTMLCanvasElement>();
  /** Pre-existing corners when re-opening the crop step for a page already added to the session. */
  readonly initialCorners = input<Corners | null>(null);

  readonly cropConfirmed = output<{ corners: Corners; warpedCanvas: HTMLCanvasElement }>();

  protected readonly cornerKeys = CORNER_KEYS;
  private readonly destroyRef = inject(DestroyRef);
  private resizeObserver: ResizeObserver | null = null;
  private readonly availableWidth = signal<number | null>(null);
  /** Caps at MAX_DISPLAY_WIDTH (the original fixed size) but shrinks to fit a narrower container
   * (mobile) — without this, the stage's fixed width could exceed the viewport and force the
   * whole page into horizontal scroll (found by the responsive audit on `/scanner`'s crop step
   * and the file-upload modal at 375-480px). */
  protected readonly displayWidth = computed(() => {
    const available = this.availableWidth();
    return available ? Math.min(MAX_DISPLAY_WIDTH, Math.floor(available)) : MAX_DISPLAY_WIDTH;
  });
  private readonly proxyMaxDim = 280;

  protected readonly corners = signal<Corners>({
    tl: { x: 0, y: 0 },
    tr: { x: 0, y: 0 },
    br: { x: 0, y: 0 },
    bl: { x: 0, y: 0 },
  });
  protected readonly draggingCorner = signal<CornerKey | null>(null);
  protected readonly confirming = signal(false);
  private readonly proxyCanvas = signal<HTMLCanvasElement | null>(null);
  private dirty = false;
  private rafHandle: number | null = null;

  private readonly displayCanvasRef = viewChild<ElementRef<HTMLCanvasElement>>('displayCanvas');
  private readonly previewCanvasRef = viewChild<ElementRef<HTMLCanvasElement>>('previewCanvas');
  protected readonly stageRef = viewChild<ElementRef<HTMLDivElement>>('stage');
  private readonly layoutRef = viewChild<ElementRef<HTMLDivElement>>('layout');

  protected readonly displayScale = computed(() => this.displayWidth() / this.sourceCanvas().width);
  protected readonly displayHeight = computed(() => Math.round(this.sourceCanvas().height * this.displayScale()));
  protected readonly handlePositions = computed(() => {
    const scale = this.displayScale();
    const c = this.corners();
    return {
      tl: { x: c.tl.x * scale, y: c.tl.y * scale },
      tr: { x: c.tr.x * scale, y: c.tr.y * scale },
      br: { x: c.br.x * scale, y: c.br.y * scale },
      bl: { x: c.bl.x * scale, y: c.bl.y * scale },
    };
  });

  constructor() {
    // Tracks the stage's available width via its layout container (not the stage itself, which
    // would create a feedback loop since displayWidth drives the stage's own width) — lets the
    // crop canvas shrink to fit a narrow mobile viewport instead of forcing horizontal scroll.
    effect(() => {
      const layoutEl = this.layoutRef()?.nativeElement;
      if (!layoutEl || this.resizeObserver) return;
      this.resizeObserver = new ResizeObserver((entries) => {
        const width = entries[0]?.contentRect.width;
        if (width) this.availableWidth.set(width);
      });
      this.resizeObserver.observe(layoutEl);
    });
    this.destroyRef.onDestroy(() => this.resizeObserver?.disconnect());

    // Draws the source image into the display canvas whenever the page (or the view) changes.
    effect(() => {
      const source = this.sourceCanvas();
      const displayEl = this.displayCanvasRef()?.nativeElement;
      if (!displayEl) return;
      const width = this.displayWidth();
      displayEl.width = width;
      displayEl.height = this.displayHeight();
      displayEl.getContext('2d')?.drawImage(source, 0, 0, width, this.displayHeight());
    });

    // Resets corners/proxy whenever a new page is loaded into this step. Uses only locally
    // computed values (never reads `this.corners`/`this.proxyCanvas` back) so it never
    // re-triggers itself despite writing to those same signals.
    effect(() => {
      const source = this.sourceCanvas();
      const initial = this.initialCorners();
      const corners = initial ?? detectDocumentCorners(source) ?? defaultCorners(source);
      const proxy = downscaleCanvas(source, this.proxyMaxDim);
      this.corners.set(corners);
      this.proxyCanvas.set(proxy);
      this.redrawPreview(corners, proxy);
    });
  }

  protected onPointerDown(corner: CornerKey, event: PointerEvent): void {
    event.preventDefault();
    (event.target as HTMLElement).setPointerCapture(event.pointerId);
    this.draggingCorner.set(corner);
    this.startRafLoop();
  }

  protected onPointerMove(event: PointerEvent): void {
    const corner = this.draggingCorner();
    const stageEl = this.stageRef()?.nativeElement;
    if (!corner || !stageEl) return;

    const rect = stageEl.getBoundingClientRect();
    const x = clamp(event.clientX - rect.left, 0, this.displayWidth());
    const y = clamp(event.clientY - rect.top, 0, this.displayHeight());
    const scale = this.displayScale();
    const sourcePoint: Point = { x: x / scale, y: y / scale };

    this.corners.update((c) => ({ ...c, [corner]: sourcePoint }));
    this.dirty = true;
  }

  protected onPointerUp(event: PointerEvent): void {
    (event.target as HTMLElement).releasePointerCapture(event.pointerId);
    this.draggingCorner.set(null);
    const proxy = this.proxyCanvas();
    if (proxy) this.redrawPreview(this.corners(), proxy);
  }

  protected confirmCrop(): void {
    if (this.confirming()) return;
    this.confirming.set(true);
    // Defers the heavy synchronous warp (bicubic, full resolution — can take a few seconds on a
    // large photo) by one tick so Angular can paint the loading state first. A signal alone
    // wouldn't be enough: the click and the warp would otherwise run in the same JS tick, blocking
    // the browser from ever rendering the spinner before the warp finishes.
    setTimeout(() => {
      try {
        const corners = this.corners();
        const { width, height } = estimateOutputSize(corners);
        // Bicubic here (never in redrawPreview's per-frame live warp): a one-shot, full-resolution
        // operation can afford the sharper 4x4-neighborhood sampling.
        const warpedCanvas = warpPerspective(this.sourceCanvas(), corners, width, height, 'bicubic');
        this.cropConfirmed.emit({ corners, warpedCanvas });
      } finally {
        this.confirming.set(false);
      }
    }, 0);
  }

  private startRafLoop(): void {
    if (this.rafHandle !== null) return;
    const tick = (): void => {
      if (this.draggingCorner() === null) {
        this.rafHandle = null;
        return;
      }
      if (this.dirty) {
        const proxy = this.proxyCanvas();
        if (proxy) this.redrawPreview(this.corners(), proxy);
        this.dirty = false;
      }
      this.rafHandle = requestAnimationFrame(tick);
    };
    this.rafHandle = requestAnimationFrame(tick);
  }

  /** Warps the small `proxy` (not the full-resolution source) so this can run every animation
   * frame during a drag — the expensive full-resolution warp only happens in `confirmCrop()`. */
  private redrawPreview(corners: Corners, proxy: HTMLCanvasElement): void {
    const previewEl = this.previewCanvasRef()?.nativeElement;
    if (!previewEl) return;
    const scale = proxy.width / this.sourceCanvas().width;
    const scaledCorners = scaleCorners(corners, scale);
    const { width, height } = estimateOutputSize(scaledCorners);
    const warped = warpPerspective(proxy, scaledCorners, width, height);
    previewEl.width = width;
    previewEl.height = height;
    previewEl.getContext('2d')?.drawImage(warped, 0, 0);
  }
}

import { Component, ElementRef, HostListener, effect, input, output, signal, viewChild } from '@angular/core';
import { CdkTrapFocus } from '@angular/cdk/a11y';

const MIN_SCALE = 1;
const MAX_SCALE = 4;
const WHEEL_STEP = 0.15;
const BUTTON_STEP = 0.5;
const DBLCLICK_SCALE = 2.5;

/** Generic image lightbox — same backdrop/panel/CdkTrapFocus/Escape pattern already used by
 * PreviewDrawerComponent and ConfirmDialogComponent, owned by whichever screen opens it (no global
 * service). Zoom/pan is hand-rolled (pointer events + CSS transform) since no zoom/pan library is
 * installed and the CSP forbids loading one from a CDN. */
@Component({
  selector: 'app-image-lightbox',
  standalone: true,
  imports: [CdkTrapFocus],
  templateUrl: './image-lightbox.component.html',
  styleUrl: './image-lightbox.component.scss',
})
export class ImageLightboxComponent {
  readonly open = input(false);
  readonly src = input<string | null>(null);
  readonly alt = input('');
  /** Shows a « Remplacer » button in the toolbar (the owner screen opens its file picker on `replace`). */
  readonly replaceable = input(false);

  readonly closed = output<void>();
  readonly replace = output<void>();

  protected readonly scale = signal(1);
  protected readonly translateX = signal(0);
  protected readonly translateY = signal(0);
  protected readonly zoomPercent = signal(100);

  private readonly imgRef = viewChild<ElementRef<HTMLImageElement>>('lightboxImg');
  private readonly wrapperRef = viewChild<ElementRef<HTMLDivElement>>('imageWrapper');
  private dragOrigin: { x: number; y: number; tx: number; ty: number } | null = null;

  constructor() {
    // Resets zoom/pan on every open/src change so a stale transform never leaks into the next image.
    effect(() => {
      this.open();
      this.src();
      this.reset();
    });
  }

  protected onWheel(event: WheelEvent): void {
    event.preventDefault();
    this.setScale(this.scale() + (event.deltaY < 0 ? WHEEL_STEP : -WHEEL_STEP));
  }

  protected zoomIn(): void {
    this.setScale(this.scale() + BUTTON_STEP);
  }

  protected zoomOut(): void {
    this.setScale(this.scale() - BUTTON_STEP);
  }

  protected reset(): void {
    this.scale.set(MIN_SCALE);
    this.zoomPercent.set(MIN_SCALE * 100);
    this.translateX.set(0);
    this.translateY.set(0);
  }

  protected toggleZoom(): void {
    if (this.scale() > MIN_SCALE) {
      this.reset();
    } else {
      this.setScale(DBLCLICK_SCALE);
    }
  }

  protected onPointerDown(event: PointerEvent): void {
    if (this.scale() <= MIN_SCALE) return;
    (event.target as HTMLElement).setPointerCapture(event.pointerId);
    this.dragOrigin = { x: event.clientX, y: event.clientY, tx: this.translateX(), ty: this.translateY() };
  }

  protected onPointerMove(event: PointerEvent): void {
    if (!this.dragOrigin) return;
    this.setTranslate(
      this.dragOrigin.tx + (event.clientX - this.dragOrigin.x),
      this.dragOrigin.ty + (event.clientY - this.dragOrigin.y)
    );
  }

  protected onPointerUp(event: PointerEvent): void {
    this.dragOrigin = null;
    if ((event.target as HTMLElement).hasPointerCapture?.(event.pointerId)) {
      (event.target as HTMLElement).releasePointerCapture(event.pointerId);
    }
  }

  protected close(): void {
    this.closed.emit();
  }

  @HostListener('document:keydown.escape')
  protected onEscape(): void {
    if (this.open()) this.close();
  }

  private setScale(next: number): void {
    const clamped = Math.min(MAX_SCALE, Math.max(MIN_SCALE, next));
    this.scale.set(clamped);
    this.zoomPercent.set(Math.round(clamped * 100));
    this.setTranslate(this.translateX(), this.translateY());
  }

  /** Clamps pan so the image can never be dragged fully off-screen. */
  private setTranslate(x: number, y: number): void {
    const { maxX, maxY } = this.maxOffsets();
    this.translateX.set(Math.min(maxX, Math.max(-maxX, x)));
    this.translateY.set(Math.min(maxY, Math.max(-maxY, y)));
  }

  private maxOffsets(): { maxX: number; maxY: number } {
    const img = this.imgRef()?.nativeElement;
    const wrapper = this.wrapperRef()?.nativeElement;
    if (!img || !wrapper) return { maxX: 0, maxY: 0 };
    const s = this.scale();
    return {
      maxX: Math.max(0, (img.offsetWidth * s - wrapper.clientWidth) / 2),
      maxY: Math.max(0, (img.offsetHeight * s - wrapper.clientHeight) / 2),
    };
  }
}

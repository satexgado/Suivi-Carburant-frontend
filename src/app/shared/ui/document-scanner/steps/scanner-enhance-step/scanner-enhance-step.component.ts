import { Component, ElementRef, effect, input, output, signal, viewChild } from '@angular/core';
import { applyFilters } from '../../utils/image-filters.util';
import { downscaleCanvas } from '../../utils/canvas.util';
import { defaultFilterPreset, ScannerFilterPreset } from '../../models/scanner.types';
import { ImageLightboxComponent } from '../../../../../shared/ui/image-lightbox/image-lightbox.component';

interface GalleryTile {
  preset: ScannerFilterPreset;
  label: string;
  description: string;
  thumbSrc: string;
}

const PRESET_ORDER: ScannerFilterPreset[] = ['original', 'magicColor', 'gray', 'bw', 'lighten', 'magicPro', 'enhance'];

const PRESET_LABELS: Record<ScannerFilterPreset, string> = {
  original: 'Original',
  magicColor: 'Couleur magique',
  gray: 'Niveaux de gris',
  bw: 'Noir & blanc',
  lighten: 'Éclaircir',
  magicPro: 'Filtre Pro Magique',
  enhance: 'Amélioration',
};

const PRESET_DESCRIPTIONS: Record<ScannerFilterPreset, string> = {
  original: 'Image brute sans modification.',
  magicColor: 'Améliore les couleurs pour rendre le document plus clair et plus net.',
  gray: "Convertit l'image en niveaux de gris pour une meilleure lisibilité.",
  bw: 'Rend l’image en noir et blanc, idéal pour les documents texte.',
  lighten: "Éclaircit l'image pour réduire les ombres et améliorer la visibilité.",
  magicPro: 'Supprime les plis, taches d’eau, ombres et autres imperfections pour un rendu propre.',
  enhance: 'Amélioration automatique de la netteté et du contraste.',
};

const PREVIEW_PROXY_MAX_DIM = 900;
const THUMB_MAX_DIM = 160;

@Component({
  selector: 'app-scanner-enhance-step',
  standalone: true,
  imports: [ImageLightboxComponent],
  templateUrl: './scanner-enhance-step.component.html',
  styleUrl: './scanner-enhance-step.component.scss',
})
export class ScannerEnhanceStepComponent {
  readonly warpedCanvas = input.required<HTMLCanvasElement>();
  /** Pre-existing selected preset when re-opening this step for a page already added. */
  readonly initialFilters = input<ScannerFilterPreset | null>(null);

  readonly filtersConfirmed = output<{ preset: ScannerFilterPreset; previewCanvas: HTMLCanvasElement }>();

  protected readonly preset = signal<ScannerFilterPreset>(defaultFilterPreset());
  protected readonly galleryTiles = signal<GalleryTile[]>([]);

  private readonly previewProxy = signal<HTMLCanvasElement | null>(null);
  private readonly previewCanvasRef = viewChild<ElementRef<HTMLCanvasElement>>('previewCanvas');

  constructor() {
    // Recomputed once per page: resets the selected preset, builds the preview proxy, and
    // renders all 7 gallery thumbnails off a small shared proxy — not on every change-detection
    // tick. Only writes signals here, never reads them back, so it can't re-trigger itself.
    effect(() => {
      const warped = this.warpedCanvas();
      const initial = this.initialFilters();
      this.preset.set(initial ?? defaultFilterPreset());

      const proxy = downscaleCanvas(warped, PREVIEW_PROXY_MAX_DIM);
      this.previewProxy.set(proxy);

      const thumbProxy = downscaleCanvas(proxy, THUMB_MAX_DIM);
      this.galleryTiles.set(
        PRESET_ORDER.map((p) => ({
          preset: p,
          label: PRESET_LABELS[p],
          description: PRESET_DESCRIPTIONS[p],
          thumbSrc: applyFilters(thumbProxy, p).toDataURL('image/jpeg', 0.75),
        }))
      );
    });

    // Live main preview whenever the proxy or the selected preset changes.
    effect(() => {
      const proxy = this.previewProxy();
      if (!proxy) return;
      this.redraw(proxy, this.preset());
    });
  }

  protected readonly lightboxOpen = signal(false);
  protected readonly lightboxSrc = signal<string | null>(null);

  protected onPresetChange(preset: ScannerFilterPreset): void {
    this.preset.set(preset);
  }

  protected openLightbox(): void {
    const el = this.previewCanvasRef()?.nativeElement;
    if (!el) return;
    this.lightboxSrc.set(el.toDataURL('image/jpeg', 0.92));
    this.lightboxOpen.set(true);
  }

  protected confirm(): void {
    const preset = this.preset();
    const previewCanvas = applyFilters(this.warpedCanvas(), preset); // full resolution, once
    this.filtersConfirmed.emit({ preset, previewCanvas });
  }

  private redraw(source: HTMLCanvasElement, preset: ScannerFilterPreset): void {
    const el = this.previewCanvasRef()?.nativeElement;
    if (!el) return;
    const filtered = applyFilters(source, preset);
    el.width = filtered.width;
    el.height = filtered.height;
    el.getContext('2d')?.drawImage(filtered, 0, 0);
  }
}

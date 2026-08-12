import { Component, computed, input, output, signal } from '@angular/core';
import { ScanPage } from '../../models/scanner.types';
import { ImageLightboxComponent } from '../../../../../shared/ui/image-lightbox/image-lightbox.component';

interface PageThumbnail {
  id: string;
  src: string;
  canvas: HTMLCanvasElement;
}

@Component({
  selector: 'app-scanner-page-list',
  standalone: true,
  imports: [ImageLightboxComponent],
  templateUrl: './scanner-page-list.component.html',
  styleUrl: './scanner-page-list.component.scss',
})
export class ScannerPageListComponent {
  readonly pages = input.required<ScanPage[]>();
  readonly maxPages = input(20);

  readonly pageRemoved = output<string>();
  readonly pageMoved = output<{ id: string; direction: 'up' | 'down' }>();
  readonly addPageRequested = output<void>();
  readonly continueRequested = output<void>();

  protected readonly thumbnails = computed<PageThumbnail[]>(() =>
    this.pages().map((page) => {
      const canvas = page.previewCanvas ?? page.warpedCanvas ?? page.sourceCanvas;
      return { id: page.id, canvas, src: canvas.toDataURL('image/jpeg', 0.7) };
    })
  );

  protected readonly canAddPage = computed(() => this.pages().length < this.maxPages());

  protected readonly lightboxOpen = signal(false);
  protected readonly lightboxSrc = signal<string | null>(null);

  protected openLightbox(thumb: PageThumbnail): void {
    this.lightboxSrc.set(thumb.canvas.toDataURL('image/jpeg', 0.92));
    this.lightboxOpen.set(true);
  }
}

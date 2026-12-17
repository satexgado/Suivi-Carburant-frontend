import { Component, computed, input, output, signal } from '@angular/core';
import { ScanPage, ScanSessionResult } from '../../models/scanner.types';
import { canvasToBlob } from '../../utils/canvas.util';
import { buildMultiPagePdf, downloadPageAsImage } from '../../utils/pdf-export.util';
import { downloadBlob } from '../../../../../core/utils/download-blob.util';
import { ImageLightboxComponent } from '../../../../../shared/ui/image-lightbox/image-lightbox.component';

interface ExportThumbnail {
  id: string;
  index: number;
  src: string;
  canvas: HTMLCanvasElement;
}

@Component({
  selector: 'app-scanner-export-step',
  standalone: true,
  imports: [ImageLightboxComponent],
  templateUrl: './scanner-export-step.component.html',
  styleUrl: './scanner-export-step.component.scss',
})
export class ScannerExportStepComponent {
  readonly pages = input.required<ScanPage[]>();
  /** When false, suppresses the automatic browser download of the combined PDF on completion —
   * needed once this step runs inside a real upload flow, where a surprise `scan.pdf` landing in
   * the user's Downloads folder on every scan would be unwanted. Defaults to true so the
   * standalone design-system demo page keeps its existing behavior unchanged. */
  readonly autoDownload = input(true);

  readonly finished = output<ScanSessionResult>();

  protected readonly exporting = signal(false);

  protected readonly thumbnails = computed<ExportThumbnail[]>(() =>
    this.pages().map((page, index) => {
      const canvas = page.previewCanvas ?? page.warpedCanvas ?? page.sourceCanvas;
      return { id: page.id, index, canvas, src: canvas.toDataURL('image/jpeg', 0.8) };
    })
  );

  protected downloadPage(thumb: ExportThumbnail): void {
    downloadPageAsImage(thumb.canvas, `page-${thumb.index + 1}.jpg`);
  }

  protected readonly lightboxOpen = signal(false);
  protected readonly lightboxSrc = signal<string | null>(null);

  protected openLightbox(thumb: ExportThumbnail): void {
    this.lightboxSrc.set(thumb.canvas.toDataURL('image/jpeg', 0.92));
    this.lightboxOpen.set(true);
  }

  protected async exportAndFinish(): Promise<void> {
    if (this.exporting()) return;
    this.exporting.set(true);
    try {
      const canvases = this.thumbnails().map((t) => t.canvas);
      const pdfBlob = await buildMultiPagePdf(canvases);
      const pages = await Promise.all(
        this.thumbnails().map(async (t) => ({ id: t.id, blob: await canvasToBlob(t.canvas) }))
      );
      if (this.autoDownload()) downloadBlob(pdfBlob, 'scan.pdf');
      this.finished.emit({ pdfBlob, pages });
    } finally {
      this.exporting.set(false);
    }
  }
}

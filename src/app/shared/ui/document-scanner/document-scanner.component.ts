import { Component, computed, inject, input, output, signal } from '@angular/core';
import { DsProcessStepperComponent, ProcessStepView } from '../../../design-system/ui/ds-process-stepper/ds-process-stepper.component';
import { ConfirmDialogService } from '../confirm-dialog/confirm-dialog.service';
import { ScannerCaptureStepComponent } from './steps/scanner-capture-step/scanner-capture-step.component';
import { ScannerCropStepComponent } from './steps/scanner-crop-step/scanner-crop-step.component';
import { ScannerEnhanceStepComponent } from './steps/scanner-enhance-step/scanner-enhance-step.component';
import { ScannerPageListComponent } from './steps/scanner-page-list/scanner-page-list.component';
import { ScannerExportStepComponent } from './steps/scanner-export-step/scanner-export-step.component';
import { Corners, ScannerFilterPreset, ScanPage, ScanSessionResult, ScannerStepId } from './models/scanner.types';

const STEP_ORDER: ScannerStepId[] = ['capture', 'crop', 'enhance', 'pages', 'export'];
const STEP_LABELS: Record<ScannerStepId, string> = {
  capture: 'Import',
  crop: 'Recadrage',
  enhance: 'Amélioration',
  pages: 'Pages',
  export: 'Export',
};

@Component({
  selector: 'app-document-scanner',
  standalone: true,
  imports: [
    DsProcessStepperComponent,
    ScannerCaptureStepComponent,
    ScannerCropStepComponent,
    ScannerEnhanceStepComponent,
    ScannerPageListComponent,
    ScannerExportStepComponent,
  ],
  templateUrl: './document-scanner.component.html',
  styleUrl: './document-scanner.component.scss',
})
export class DocumentScannerComponent {
  private readonly confirmDialog = inject(ConfirmDialogService);

  readonly maxPages = input(20);
  readonly maxWorkingDimension = input(3000);
  readonly autoDownloadPdf = input(true);

  readonly pageAdded = output<ScanPage>();
  readonly pageRemoved = output<string>();
  readonly sessionComplete = output<ScanSessionResult>();

  protected readonly pages = signal<ScanPage[]>([]);
  protected readonly currentStep = signal<ScannerStepId>('capture');

  // Transient state for the page currently moving through capture → crop → enhance,
  // before it's pushed into `pages`.
  protected readonly pendingSourceCanvas = signal<HTMLCanvasElement | null>(null);
  private readonly pendingCorners = signal<Corners | null>(null);
  protected readonly pendingWarpedCanvas = signal<HTMLCanvasElement | null>(null);

  protected readonly stepperSteps = computed<ProcessStepView[]>(() => {
    const currentIndex = STEP_ORDER.indexOf(this.currentStep());
    return STEP_ORDER.map((id, i) => ({
      label: STEP_LABELS[id],
      state: i < currentIndex ? 'done' : i === currentIndex ? 'current' : 'upcoming',
    }));
  });

  protected onImagePicked(canvas: HTMLCanvasElement): void {
    this.pendingSourceCanvas.set(canvas);
    this.currentStep.set('crop');
  }

  protected onCropConfirmed(event: { corners: Corners; warpedCanvas: HTMLCanvasElement }): void {
    this.pendingCorners.set(event.corners);
    this.pendingWarpedCanvas.set(event.warpedCanvas);
    this.currentStep.set('enhance');
  }

  protected onFiltersConfirmed(event: { preset: ScannerFilterPreset; previewCanvas: HTMLCanvasElement }): void {
    const sourceCanvas = this.pendingSourceCanvas();
    const corners = this.pendingCorners();
    const warpedCanvas = this.pendingWarpedCanvas();
    if (!sourceCanvas || !corners || !warpedCanvas) return;

    const page: ScanPage = {
      id: crypto.randomUUID(),
      sourceCanvas,
      corners,
      warpedCanvas,
      filters: event.preset,
      previewCanvas: event.previewCanvas,
    };
    this.pages.update((pages) => [...pages, page]);
    this.pageAdded.emit(page);
    this.resetPendingState();
    this.currentStep.set('pages');
  }

  protected onAddPageRequested(): void {
    this.resetPendingState();
    this.currentStep.set('capture');
  }

  protected onPageRemoved(id: string): void {
    this.pages.update((pages) => pages.filter((p) => p.id !== id));
    this.pageRemoved.emit(id);
  }

  protected onPageMoved(event: { id: string; direction: 'up' | 'down' }): void {
    this.pages.update((pages) => {
      const index = pages.findIndex((p) => p.id === event.id);
      const swapWith = event.direction === 'up' ? index - 1 : index + 1;
      if (index < 0 || swapWith < 0 || swapWith >= pages.length) return pages;
      const next = [...pages];
      [next[index], next[swapWith]] = [next[swapWith], next[index]];
      return next;
    });
  }

  protected onSessionFinished(result: ScanSessionResult): void {
    this.sessionComplete.emit(result);
  }

  protected backToPages(): void {
    this.currentStep.set('pages');
  }

  /**
   * "Précédent" on the Recadrage step — back to Import to retake the photo. Unlike
   * cancelSession(), this only discards the in-progress source image, never the
   * already-confirmed `pages()` array (see plan Lot 3 §2 — the audit found the only
   * way back from crop/enhance used to be "Annuler", which wipes the whole session).
   */
  protected backToCapture(): void {
    this.pendingSourceCanvas.set(null);
    this.currentStep.set('capture');
  }

  /**
   * "Précédent" on the Amélioration step — back to Recadrage on the SAME source photo
   * (pendingSourceCanvas is left untouched, so app-scanner-crop-step re-renders it for
   * a fresh crop rather than forcing a re-capture).
   */
  protected backToCrop(): void {
    this.currentStep.set('crop');
  }

  protected cancelSession(): void {
    const hasWorkInProgress = this.pages().length > 0 || this.pendingSourceCanvas() !== null;
    if (!hasWorkInProgress) {
      this.resetSession();
      return;
    }
    this.confirmDialog
      .confirm({
        title: 'Annuler le scan en cours ?',
        message: 'La ou les pages déjà capturées seront perdues. Cette action est irréversible.',
        confirmLabel: 'Annuler le scan',
        cancelLabel: 'Continuer le scan',
        danger: true,
      })
      .subscribe((confirmed) => {
        if (confirmed) this.resetSession();
      });
  }

  private resetSession(): void {
    this.pages.set([]);
    this.resetPendingState();
    this.currentStep.set('capture');
  }

  private resetPendingState(): void {
    this.pendingSourceCanvas.set(null);
    this.pendingCorners.set(null);
    this.pendingWarpedCanvas.set(null);
  }
}

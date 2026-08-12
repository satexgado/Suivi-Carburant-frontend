import { Component, ElementRef, HostListener, inject, input, output, signal } from '@angular/core';
import { ExportFormat } from '../../../core/models/reporting/reporting.model';

/**
 * 3-option export popover (CSV/Excel/PDF), projected into chart-renderer's
 * `[chart-actions]` slot next to its existing download/print buttons. Purely UI —
 * the parent (statistics-page) owns the actual export request/polling and passes
 * progress back in via `progress`.
 */
@Component({
  selector: 'app-export-menu',
  templateUrl: './export-menu.component.html',
  styleUrl: './export-menu.component.scss',
  // Forces this whole component onto its own line within the parent toolbar's flex-wrap
  // row while an export is running, so the progress bar never crowds the icon buttons.
  host: { '[class.export-menu--exporting]': '!!progress()' },
})
export class ExportMenuComponent {
  private readonly elementRef = inject(ElementRef);

  /** Set while an async export job is running (see ReportExportController's >5000-row path) — null otherwise. */
  readonly progress = input<{ processedRows: number; totalRows: number } | null>(null);
  readonly disabled = input(false);

  readonly exportRequested = output<ExportFormat>();

  protected readonly open = signal(false);

  protected toggle(): void {
    this.open.set(!this.open());
  }

  protected select(format: ExportFormat): void {
    this.open.set(false);
    this.exportRequested.emit(format);
  }

  @HostListener('document:click', ['$event'])
  protected onDocumentClick(event: MouseEvent): void {
    if (this.open() && !this.elementRef.nativeElement.contains(event.target)) {
      this.open.set(false);
    }
  }
}

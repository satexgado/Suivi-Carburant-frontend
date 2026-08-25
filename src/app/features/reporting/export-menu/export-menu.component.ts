import { Component, ElementRef, HostListener, inject, input, output, signal } from '@angular/core';

export interface ExportMenuOption {
  value: string;
  label: string;
  icon: string;
}

/** Default 3-format options (CSV/Excel/PDF) — the statistics page's original, only
 * consumer of this menu before it was generalized to accept arbitrary `options`. */
export const EXPORT_FORMAT_OPTIONS: ExportMenuOption[] = [
  { value: 'csv', label: 'Exporter en CSV', icon: 'fas fa-file-csv' },
  { value: 'xlsx', label: 'Exporter en Excel', icon: 'fas fa-file-excel' },
  { value: 'pdf', label: 'Exporter en PDF', icon: 'fas fa-file-pdf' },
];

/**
 * Generic export popover: renders one menu entry per `options()` item and emits its
 * `value` on click. Originally hardcoded to the 3 CSV/Excel/PDF formats for
 * chart-renderer's `[chart-actions]` slot (still the default) — generalized so other
 * screens (e.g. vehicle-list's "affichés"/"tout" scope choice) can reuse the same
 * dropdown instead of two separate toolbar buttons. Purely UI — the parent owns the
 * actual export request and passes progress back in via `progress`.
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
  readonly options = input<ExportMenuOption[]>(EXPORT_FORMAT_OPTIONS);
  /** When set, the trigger renders as a labeled `.btn` (e.g. toolbar usage) instead of
   * the default icon-only button (chart-renderer toolbar, alongside other icon buttons). */
  readonly triggerLabel = input<string | null>(null);
  readonly triggerTitle = input('Exporter');

  readonly exportRequested = output<string>();

  protected readonly open = signal(false);

  protected toggle(): void {
    this.open.set(!this.open());
  }

  protected select(value: string): void {
    this.open.set(false);
    this.exportRequested.emit(value);
  }

  @HostListener('document:click', ['$event'])
  protected onDocumentClick(event: MouseEvent): void {
    if (this.open() && !this.elementRef.nativeElement.contains(event.target)) {
      this.open.set(false);
    }
  }
}

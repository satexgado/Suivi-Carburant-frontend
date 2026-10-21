import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { EMPTY, expand } from 'rxjs';
import { EmptyStateComponent, FileUploadComponent, FileUploadValue, HelpTooltipComponent, UserLinkComponent } from '../../../shared';
import { DsBadgeComponent, DsBadgeVariant } from '../../../design-system/ui/ds-badge/ds-badge.component';
import { DsCardComponent } from '../../../design-system/ui/ds-card/ds-card.component';
import { DsPaginationComponent } from '../../../design-system/ui/ds-pagination/ds-pagination.component';
import { PaginationMeta } from '../../../core/models/common/pagination.model';
import { ImportEntity, ImportLog, ImportPreviewResult, ImportPreviewRow, ImportRowStatus } from '../../../core/models/import-export/import-export.model';
import { NotificationService } from '../../../core/services/notification.service';
import { downloadBlob } from '../../../core/utils/download-blob.util';
import { ImportExportService } from './data/import-export.service';
import { DemandeCarburantService, FuelExportError } from '../../ravitaillement/data/demande-carburant.service';
import { PluralPipe } from '../../../shared/pipes/plural.pipe';

const ENTITY_LABELS: Record<ImportEntity, string> = {
  vehicles: 'véhicules',
};

/** Rows per page of the preview / result table. */
const PAGE_SIZE = 25;
/** While the import runs, the table follows it: this many rows already done above the current one, this many waiting below. */
const LIVE_BEFORE = 6;
const LIVE_AFTER = 8;

interface ImportColumn {
  key: string;
  label: string;
  format?: (value: unknown) => string;
}

const FUEL_LABELS: Record<string, string> = { essence: 'Essence', gasoil: 'Gasoil' };

/** 'YYYY-MM-DD' → 'DD/MM/YYYY'. */
const formatDate = (value: unknown): string => {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value));
  return match ? `${match[3]}/${match[2]}/${match[1]}` : String(value);
};

/** What the preview / follow-up tables show per row, by entity (keys of the server's `display`). */
const IMPORT_COLUMNS: Record<ImportEntity, ImportColumn[]> = {
  vehicles: [
    { key: 'immatriculation', label: 'Immatriculation' },
    { key: 'marque', label: 'Marque' },
    { key: 'modele', label: 'Modèle' },
    { key: 'type', label: 'Type' },
    { key: 'typeCarburant', label: 'Carburant', format: (v) => FUEL_LABELS[String(v).toLowerCase()] ?? String(v) },
    { key: 'puissance', label: 'Puissance' },
    { key: 'dateMiseEnCirculation', label: 'Mise en circulation', format: formatDate },
  ],
};

type PreviewFilter = 'all' | ImportRowStatus;
type TrackedState = 'done' | 'error' | 'current' | 'pending';
type TrackedFilter = 'all' | 'done' | 'error';

interface TrackedRow {
  row: ImportPreviewRow;
  state: TrackedState;
  message: string | null;
}

/**
 * Admin-only (route-guarded via requiresFullAccess, backend-enforced too — see
 * ImportExportController::ensureAdmin()) Excel import/export screen. Two-phase import:
 * onPreview() parses + validates without writing anything (✅/⚠️/❌ per row, reusing the
 * exact same validation as manual creation — see backend Create*Action::rules()) and shows the
 * data of every row, onCommitValid() processes only non-error rows via a queued job. While it runs
 * the same rows are followed one by one (done / error / current / waiting), derived from the polled
 * log: the job handles the rows in order, so the first `processedRows` are finished and the errors
 * it reports carry their row number.
 */
@Component({
  selector: 'app-import-export',
  imports: [PluralPipe,
    DatePipe,
    NgTemplateOutlet,
    ReactiveFormsModule,
    EmptyStateComponent,
    FileUploadComponent,
    HelpTooltipComponent,
    DsBadgeComponent,
    DsCardComponent,
    DsPaginationComponent,
    UserLinkComponent,
  ],
  templateUrl: './import-export.component.html',
  styleUrl: './import-export.component.scss',
})
export class ImportExportComponent implements OnInit {
  private readonly service = inject(ImportExportService);
  private readonly demandeService = inject(DemandeCarburantService);
  private readonly notifications = inject(NotificationService);
  private readonly destroyRef = inject(DestroyRef);

  /** "YYYY-MM", bound to an <input type="month"> for the "Exporter (Team)" canevas — defaults to the current month. */
  protected readonly exportMonth = signal(new Date().toISOString().slice(0, 7));

  protected readonly entity = signal<ImportEntity>('vehicles');
  protected readonly entityLabel = computed(() => ENTITY_LABELS[this.entity()]);

  protected readonly fileControl = new FormControl<FileUploadValue | null>(null);
  protected readonly previewing = signal(false);
  protected readonly preview = signal<ImportPreviewResult | null>(null);

  protected readonly columns = computed(() => IMPORT_COLUMNS[this.entity()]);

  // ---- Preview: the data of every row, by status, paged ----
  protected readonly previewFilter = signal<PreviewFilter>('all');
  protected readonly previewPage = signal(1);
  protected readonly previewTabs = computed(() => {
    const p = this.preview();
    return [
      { key: 'all' as const, label: 'Tout', count: p?.totalRows ?? 0 },
      { key: 'valid' as const, label: 'Valides', count: p?.validCount ?? 0 },
      { key: 'warning' as const, label: 'Avertissements', count: p?.warningCount ?? 0 },
      { key: 'error' as const, label: 'Erreurs', count: p?.errorCount ?? 0 },
    ];
  });
  private readonly previewRows = computed(() => {
    const p = this.preview();
    const filter = this.previewFilter();
    if (!p) return [];
    return filter === 'all' ? p.rows : p.rows.filter((row) => row.status === filter);
  });
  protected readonly previewPageRows = computed(() => {
    const start = (this.previewPage() - 1) * PAGE_SIZE;
    return this.previewRows().slice(start, start + PAGE_SIZE);
  });
  protected readonly previewMeta = computed(() => this.metaFor(this.previewRows().length, this.previewPage()));
  /** "12 Gasoil, 3 Essence" — what the rows to import are made of (vehicles only). */
  protected readonly previewHighlights = computed(() => {
    const p = this.preview();
    if (!p || p.entity !== 'vehicles') return '';
    const counts = new Map<string, number>();
    for (const row of p.rows.filter((r) => r.status !== 'error')) {
      const fuel = String(row.display['typeCarburant'] ?? '').toLowerCase();
      if (fuel) counts.set(fuel, (counts.get(fuel) ?? 0) + 1);
    }
    return [...counts].map(([fuel, n]) => `${n} ${FUEL_LABELS[fuel] ?? fuel}`).join(', ');
  });

  protected readonly committing = signal(false);
  protected readonly activeLog = signal<ImportLog | null>(null);
  /** A batch call failed (network, server): the import stopped where it was and can be resumed. */
  protected readonly interrupted = signal(false);
  private currentLogId: number | null = null;

  // ---- Follow-up of the running / finished import ----
  /** The rows the job handles (the preview's non-error rows, in its order), kept after « Importer ». */
  private readonly committedRows = signal<ImportPreviewRow[]>([]);
  protected readonly trackedFilter = signal<TrackedFilter>('all');
  protected readonly trackedPage = signal(1);
  protected readonly tracked = computed<TrackedRow[]>(() => {
    const log = this.activeLog();
    const rows = this.committedRows();
    if (!log || rows.length === 0) return [];
    const errors = new Map(log.errors.map((e) => [e.row, e.message]));
    const processing = log.status === 'processing';
    return rows.map((row, index) => {
      const state: TrackedState =
        index < log.processedRows ? (errors.has(row.rowNumber) ? 'error' : 'done') : processing && index === log.processedRows ? 'current' : 'pending';
      return { row, state, message: errors.get(row.rowNumber) ?? null };
    });
  });
  /** Rows on screen: a window around the current row while it runs, the filtered page once it is over. */
  protected readonly trackedVisible = computed(() => {
    const all = this.tracked();
    const log = this.activeLog();
    if (log?.status === 'processing') {
      const start = Math.max(0, Math.min(log.processedRows - LIVE_BEFORE, all.length - (LIVE_BEFORE + LIVE_AFTER)));
      return all.slice(start, start + LIVE_BEFORE + LIVE_AFTER);
    }
    const start = (this.trackedPage() - 1) * PAGE_SIZE;
    return this.trackedFiltered().slice(start, start + PAGE_SIZE);
  });
  private readonly trackedFiltered = computed(() => {
    const filter = this.trackedFilter();
    return filter === 'all' ? this.tracked() : this.tracked().filter((t) => t.state === filter);
  });
  protected readonly trackedMeta = computed(() => this.metaFor(this.trackedFiltered().length, this.trackedPage()));
  protected readonly trackedTabs = computed(() => {
    const all = this.tracked();
    return [
      { key: 'all' as const, label: 'Tout', count: all.length },
      { key: 'done' as const, label: 'Importées', count: all.filter((t) => t.state === 'done').length },
      { key: 'error' as const, label: 'Erreurs', count: all.filter((t) => t.state === 'error').length },
    ];
  });
  /** The job could not even start (expired preview…): it reports one error on row 0 and handled nothing. */
  protected readonly startFailure = computed(() => {
    const log = this.activeLog();
    return log?.status === 'failed' ? (log.errors.find((e) => e.row === 0)?.message ?? null) : null;
  });

  protected readonly logs = signal<ImportLog[]>([]);
  protected readonly logsMeta = signal<PaginationMeta | null>(null);
  private logsPage = 1;

  ngOnInit(): void {
    this.loadLogs();
  }

  protected selectEntity(entity: ImportEntity): void {
    this.entity.set(entity);
    this.onCancelPreview();
  }

  protected entityLabelFor(entity: ImportEntity): string {
    return ENTITY_LABELS[entity];
  }

  protected onDownloadTemplate(): void {
    this.service.downloadTemplate(this.entity()).subscribe((blob) => {
      downloadBlob(blob, `${this.entity()}_modele.xlsx`);
    });
  }

  protected onExportAll(): void {
    this.service.exportData(this.entity(), {}, true).subscribe((blob) => {
      downloadBlob(blob, `${this.entity()}_export.xlsx`);
    });
  }

  /** "Canevas FUEL" (plan addendum 3/11) — always the full, unfiltered export, matching this page's own "Exporter tout" convention (no filter UI exists here, unlike the Historique screen this was moved from). */
  protected onExportFuel(): void {
    this.demandeService.exportFuelCanevasFile().subscribe({
      next: (file) => {
        downloadBlob(file.blob, file.filename);
        if (file.switchedToCsv) {
          this.notifications.info("Trop de demandes pour Excel : le fichier a été exporté en CSV (il s'ouvre dans Excel).");
        }
      },
      error: (error: unknown) => this.notifications.error(error instanceof FuelExportError ? error.message : "L'export a échoué. Réessayez."),
    });
  }

  protected onExportMonthChange(value: string): void {
    this.exportMonth.set(value);
  }

  /** "Canevas Team" (plan addendum 5/11) — chauffeur × jour grid for the selected month. */
  protected onExportTeam(): void {
    const [year, month] = this.exportMonth().split('-').map(Number);
    this.demandeService.exportTeamCanevas(month, year).subscribe((blob) => {
      downloadBlob(blob, 'team_export.xlsx');
    });
  }

  protected onPreview(): void {
    const file = this.fileControl.value?.file;
    if (!file) {
      return;
    }

    this.previewing.set(true);
    this.service.preview(this.entity(), file).subscribe({
      next: (result) => {
        this.preview.set(result);
        this.previewing.set(false);
      },
      error: () => {
        this.previewing.set(false);
        this.notifications.error("Impossible d'analyser ce fichier. Vérifiez qu'il s'agit bien d'un fichier .xlsx valide.");
      },
    });
  }

  protected onCancelPreview(): void {
    this.preview.set(null);
    this.fileControl.setValue(null);
    this.activeLog.set(null);
    this.committedRows.set([]);
    this.interrupted.set(false);
    this.currentLogId = null;
    this.previewFilter.set('all');
    this.previewPage.set(1);
    this.trackedFilter.set('all');
    this.trackedPage.set(1);
  }

  protected setPreviewFilter(filter: PreviewFilter): void {
    this.previewFilter.set(filter);
    this.previewPage.set(1);
  }

  protected setTrackedFilter(filter: TrackedFilter): void {
    this.trackedFilter.set(filter);
    this.trackedPage.set(1);
  }

  /** A cell of the preview / follow-up tables: the value the row will be imported with. */
  protected cell(row: ImportPreviewRow, column: ImportColumn): string {
    const value = row.display?.[column.key];
    if (value === null || value === undefined || value === '') return '—';
    return column.format ? column.format(value) : String(value);
  }

  protected onCommitValid(): void {
    const p = this.preview();
    if (!p) {
      return;
    }

    this.committing.set(true);
    this.service.commit(p.entity, p.previewToken).subscribe({
      next: ({ importLogId }) => {
        this.committing.set(false);
        this.committedRows.set(p.rows.filter((row) => row.status !== 'error'));
        this.trackedFilter.set('all');
        this.trackedPage.set(1);
        this.preview.set(null);
        this.fileControl.setValue(null);
        // Shown at once, before the first batch answers.
        this.activeLog.set({ id: importLogId, entityType: p.entity, originalFilename: p.originalFilename, status: 'processing', totalRows: this.committedRows().length, processedRows: 0, successCount: 0, errorCount: 0, errors: [], actorId: null, actorName: '', createdAt: '' });
        this.runImport(importLogId);
      },
      error: (err) => {
        this.committing.set(false);
        this.notifications.error(err?.error?.message ?? "Impossible de lancer l'import.");
      },
    });
  }

  protected onDownloadErrorReport(format: 'xlsx' | 'csv'): void {
    const log = this.activeLog();
    if (!log) {
      return;
    }
    this.service.downloadErrorReport(log.id, format).subscribe((blob) => {
      downloadBlob(blob, `erreurs_import_${log.id}.${format}`);
    });
  }

  protected badgeVariant(status: string): DsBadgeVariant {
    switch (status) {
      case 'success':
      case 'valid':
        return 'success';
      case 'partial':
      case 'warning':
        return 'warning';
      case 'failed':
      case 'error':
        return 'danger';
      default:
        return 'neutral'; // 'processing'
    }
  }

  protected statusLabel(status: string): string {
    const labels: Record<string, string> = {
      success: 'Réussi',
      partial: 'Partiel',
      failed: 'Échoué',
      processing: 'En cours',
      valid: 'Valide',
      warning: 'Avertissement',
      error: 'Erreur',
    };
    return labels[status] ?? status;
  }

  protected statusIcon(status: string): string {
    const icons: Record<string, string> = {
      valid: 'fas fa-check',
      warning: 'fas fa-exclamation-triangle',
      error: 'fas fa-times',
    };
    return icons[status] ?? '';
  }

  protected onLogsPageChange(page: number): void {
    this.logsPage = page;
    this.loadLogs();
  }

  /** « Reprendre » after an interruption: the server kept the progress, it carries on from the next row. */
  protected onResume(): void {
    const id = this.currentLogId;
    if (id !== null) this.runImport(id);
  }

  /**
   * Drives the import: each call handles the next rows on the server (a few seconds at most) and returns the up-to-date
   * log, which is shown at once; the next call starts when the previous answered, until the import is over. No queue
   * worker is involved. A failed call stops the loop (« interrompu » + Reprendre) — nothing is lost, the progress is
   * saved server-side after every batch.
   */
  private runImport(importLogId: number): void {
    this.currentLogId = importLogId;
    this.interrupted.set(false);
    this.service
      .process(importLogId)
      .pipe(
        expand((log) => (log.status === 'processing' ? this.service.process(importLogId) : EMPTY)),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe({
        next: (log) => {
          this.activeLog.set(log);
          if (log.status !== 'processing') this.loadLogs();
        },
        error: () => this.interrupted.set(true),
      });
  }

  private metaFor(total: number, page: number): PaginationMeta {
    const lastPage = Math.max(1, Math.ceil(total / PAGE_SIZE));
    const from = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
    return { current_page: page, last_page: lastPage, per_page: PAGE_SIZE, total, from, to: Math.min(page * PAGE_SIZE, total) };
  }

  private loadLogs(): void {
    this.service.listLogs({ page: this.logsPage, per_page: 10 }).subscribe((response) => {
      this.logs.set(response.data);
      this.logsMeta.set(response.meta);
    });
  }
}

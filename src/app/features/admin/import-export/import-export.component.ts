import { DatePipe } from '@angular/common';
import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { interval, switchMap, takeWhile } from 'rxjs';
import { EmptyStateComponent, FileUploadComponent, FileUploadValue, HelpTooltipComponent, UserLinkComponent } from '../../../shared';
import { DsBadgeComponent, DsBadgeVariant } from '../../../design-system/ui/ds-badge/ds-badge.component';
import { DsCardComponent } from '../../../design-system/ui/ds-card/ds-card.component';
import { DsPaginationComponent } from '../../../design-system/ui/ds-pagination/ds-pagination.component';
import { PaginationMeta } from '../../../core/models/common/pagination.model';
import { ImportEntity, ImportLog, ImportPreviewResult } from '../../../core/models/import-export/import-export.model';
import { NotificationService } from '../../../core/services/notification.service';
import { downloadBlob } from '../../../core/utils/download-blob.util';
import { ImportExportService } from './data/import-export.service';
import { DemandeCarburantService } from '../../ravitaillement/data/demande-carburant.service';
import { PluralPipe } from '../../../shared/pipes/plural.pipe';

const ENTITY_LABELS: Record<ImportEntity, string> = {
  vehicles: 'véhicules',
};

/** 40 × 1.5s = 60s — if the queue worker is down, stop polling and surface an explicit error instead of spinning forever. */
const POLL_TIMEOUT_ATTEMPTS = 40;

/**
 * Admin-only (route-guarded via requiresFullAccess, backend-enforced too — see
 * ImportExportController::ensureAdmin()) Excel import/export screen. Two-phase import:
 * onPreview() parses + validates without writing anything (✅/⚠️/❌ per row, reusing the
 * exact same validation as manual creation — see backend Create*Action::rules()),
 * onCommitValid() processes only non-error rows via a queued job, polled here for a
 * progress bar.
 */
@Component({
  selector: 'app-import-export',
  imports: [PluralPipe, 
    DatePipe,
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

  protected readonly committing = signal(false);
  protected readonly activeLog = signal<ImportLog | null>(null);
  protected readonly pollTimedOut = signal(false);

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
    this.demandeService.exportFuelCanevas().subscribe((blob) => {
      downloadBlob(blob, 'fuel_export.xlsx');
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
    this.pollTimedOut.set(false);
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
        this.preview.set(null);
        this.fileControl.setValue(null);
        this.pollLog(importLogId);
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

  private pollLog(importLogId: number): void {
    this.pollTimedOut.set(false);
    let attempts = 0;
    interval(1500)
      .pipe(
        switchMap(() => this.service.getLog(importLogId)),
        takeWhile((log) => log.status === 'processing' && ++attempts <= POLL_TIMEOUT_ATTEMPTS, true),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe({
        next: (log) => {
          this.activeLog.set(log);
          if (log.status !== 'processing') {
            this.loadLogs();
          } else if (attempts > POLL_TIMEOUT_ATTEMPTS) {
            this.pollTimedOut.set(true);
          }
        },
      });
  }

  private loadLogs(): void {
    this.service.listLogs({ page: this.logsPage, per_page: 10 }).subscribe((response) => {
      this.logs.set(response.data);
      this.logsMeta.set(response.meta);
    });
  }
}

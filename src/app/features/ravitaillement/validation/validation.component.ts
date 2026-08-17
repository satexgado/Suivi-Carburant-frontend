import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DatePipe } from '@angular/common';
import { DemandeCarburantService } from '../data/demande-carburant.service';
import { DemandeCarburant } from '../../../core/models/ravitaillement/demande-carburant.model';
import { PaginationMeta } from '../../../core/models/common/pagination.model';
import { NotificationService } from '../../../core/services/notification.service';
import { ConfirmDialogService } from '../../../shared/ui/confirm-dialog/confirm-dialog.service';
import { RavitaillementBadgeService } from '../../../core/services/ravitaillement-badge.service';
import { EmptyStateComponent } from '../../../shared';
import { DsCardComponent } from '../../../design-system/ui/ds-card/ds-card.component';
import { DsPaginationComponent } from '../../../design-system/ui/ds-pagination/ds-pagination.component';
import { DsOfflineBannerComponent } from '../../../design-system/ui/ds-offline-banner/ds-offline-banner.component';
import { OfflineReadCacheService } from '../../../core/services/offline-read-cache.service';
import { isNetworkFailure } from '../../../core/utils/http-network-failure.util';

interface ValidationListSnapshot {
  rows: DemandeCarburant[];
  meta: PaginationMeta | null;
}

const OFFLINE_CACHE_KEY = 'validation-list';

@Component({
  selector: 'app-validation',
  imports: [RouterLink, DatePipe, EmptyStateComponent, DsCardComponent, DsPaginationComponent, DsOfflineBannerComponent],
  templateUrl: './validation.component.html',
  styleUrl: './validation.component.scss',
})
export class ValidationComponent implements OnInit {
  private readonly demandeService = inject(DemandeCarburantService);
  private readonly notifications = inject(NotificationService);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly badges = inject(RavitaillementBadgeService);
  private readonly offlineCache = inject(OfflineReadCacheService);

  /** Bloc 3 PWA — true once a load falls back to the last known snapshot after a network failure. */
  protected readonly offlineMode = signal(false);
  protected readonly offlineSyncedAt = signal<Date | null>(null);

  protected readonly rows = signal<DemandeCarburant[]>([]);
  protected readonly meta = signal<PaginationMeta | null>(null);
  protected readonly loading = signal(false);
  protected readonly processingId = signal<number | null>(null);

  private page = 1;

  ngOnInit(): void {
    this.load();
  }

  protected onPageChange(page: number): void {
    this.page = page;
    this.load();
  }

  protected approve(demande: DemandeCarburant): void {
    if (this.blockIfOffline()) {
      return;
    }
    this.confirmDialog
      .confirm({ title: 'Valider la demande', message: `Valider la demande de « ${demande.matricule} » ? Cette décision est définitive.`, confirmLabel: 'Valider' })
      .subscribe((confirmed) => {
        if (!confirmed) return;
        this.processingId.set(demande.id);
        this.demandeService.validateDemande(demande.id).subscribe({
          next: () => {
            this.notifications.success(`Demande « ${demande.matricule} » validée.`);
            this.processingId.set(null);
            this.load();
            this.badges.refreshPending();
          },
          error: () => this.processingId.set(null),
        });
      });
  }

  protected reject(demande: DemandeCarburant): void {
    if (this.blockIfOffline()) {
      return;
    }
    this.confirmDialog
      .confirm({ title: 'Rejeter la demande', message: `Rejeter la demande de « ${demande.matricule} » ?`, danger: true })
      .subscribe((confirmed) => {
        if (!confirmed) return;
        this.processingId.set(demande.id);
        this.demandeService.reject(demande.id).subscribe({
          next: () => {
            this.notifications.success(`Demande « ${demande.matricule} » rejetée.`);
            this.processingId.set(null);
            this.load();
            this.badges.refreshPending();
          },
          error: () => this.processingId.set(null),
        });
      });
  }

  /** Bloc 3 PWA — explicit message rather than a silent failure once a write action is attempted while serving the offline snapshot. */
  private blockIfOffline(): boolean {
    if (this.offlineMode()) {
      this.notifications.error('Action indisponible hors-ligne — reconnectez-vous pour effectuer cette action.');
    }
    return this.offlineMode();
  }

  private load(): void {
    this.loading.set(true);
    this.demandeService.pendingList({ page: this.page, per_page: 15 }).subscribe({
      next: (response) => {
        this.rows.set(response.data);
        this.meta.set(response.meta);
        this.loading.set(false);
        this.offlineMode.set(false);
        this.offlineCache.save<ValidationListSnapshot>(OFFLINE_CACHE_KEY, { rows: response.data, meta: response.meta });
      },
      error: (err) => {
        this.loading.set(false);
        if (!isNetworkFailure(err)) {
          return;
        }
        const snapshot = this.offlineCache.get<ValidationListSnapshot>(OFFLINE_CACHE_KEY);
        if (!snapshot) {
          return;
        }
        this.rows.set(snapshot.data.rows);
        this.meta.set(snapshot.data.meta);
        this.offlineMode.set(true);
        this.offlineSyncedAt.set(snapshot.syncedAt);
      },
    });
  }
}

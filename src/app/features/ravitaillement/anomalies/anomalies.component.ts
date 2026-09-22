import { Component, OnInit, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { DatePipe } from '@angular/common';
import { AnomalieService, AnomalyCounts } from '../data/anomalie.service';
import { DemandeCarburant, StatutDemande } from '../../../core/models/ravitaillement/demande-carburant.model';
import { AnomalyType } from '../../../core/models/ravitaillement/anomalie.model';
import { PaginationMeta } from '../../../core/models/common/pagination.model';
import { DsCardComponent } from '../../../design-system/ui/ds-card/ds-card.component';
import { DsBadgeComponent, DsBadgeVariant } from '../../../design-system/ui/ds-badge/ds-badge.component';
import { DsPaginationComponent } from '../../../design-system/ui/ds-pagination/ds-pagination.component';
import { EmptyStateComponent } from '../../../shared';
import { DsOfflineBannerComponent } from '../../../design-system/ui/ds-offline-banner/ds-offline-banner.component';
import { OfflineReadCacheService } from '../../../core/services/offline-read-cache.service';
import { EntityPreviewService } from '../../../core/services/entity-preview.service';
import { isNetworkFailure } from '../../../core/utils/http-network-failure.util';

const ANOMALY_LABELS: Record<AnomalyType, string> = {
  [AnomalyType.KmRegression]: 'Kilométrage en régression',
  [AnomalyType.MissingInvoice]: 'Facture manquante',
  [AnomalyType.MissingOdometerPhoto]: 'Photo du compteur manquante',
  [AnomalyType.AmountOverCeiling]: 'Montant supérieur au plafond',
  [AnomalyType.HighConsumption]: 'Consommation anormale',
  [AnomalyType.ConcurrentZones]: 'Utilisation simultanée dans deux zones',
};

interface AnomaliesListSnapshot {
  rows: DemandeCarburant[];
  meta: PaginationMeta | null;
}

const OFFLINE_CACHE_KEY = 'anomalies-list';

@Component({
  selector: 'app-anomalies',
  imports: [DatePipe, DsCardComponent, DsBadgeComponent, DsPaginationComponent, EmptyStateComponent, DsOfflineBannerComponent],
  templateUrl: './anomalies.component.html',
  styleUrl: './anomalies.component.scss',
})
export class AnomaliesComponent implements OnInit {
  private readonly anomalieService = inject(AnomalieService);
  private readonly router = inject(Router);
  private readonly offlineCache = inject(OfflineReadCacheService);
  protected readonly entityPreview = inject(EntityPreviewService);

  protected readonly anomalyLabels = ANOMALY_LABELS;
  protected readonly anomalyTypes = Object.values(AnomalyType);

  /** Bloc 3 PWA — true once a load falls back to the last known snapshot after a network failure. */
  protected readonly offlineMode = signal(false);
  protected readonly offlineSyncedAt = signal<Date | null>(null);

  protected readonly rows = signal<DemandeCarburant[]>([]);
  protected readonly meta = signal<PaginationMeta | null>(null);
  protected readonly counts = signal<AnomalyCounts | null>(null);
  protected readonly loading = signal(false);
  protected readonly activeFilter = signal<AnomalyType | 'tous'>('tous');

  private page = 1;

  ngOnInit(): void {
    this.anomalieService.counts().subscribe((counts) => this.counts.set(counts));
    this.load();
  }

  protected setFilter(filter: AnomalyType | 'tous'): void {
    this.activeFilter.set(filter);
    this.page = 1;
    this.load();
  }

  protected onPageChange(page: number): void {
    this.page = page;
    this.load();
  }

  protected statutVariant(statut: StatutDemande): DsBadgeVariant {
    switch (statut) {
      case StatutDemande.Valide:
        return 'success';
      case StatutDemande.Rejete:
        return 'danger';
      default:
        return 'neutral';
    }
  }

  protected statutLabel(statut: StatutDemande): string {
    switch (statut) {
      case StatutDemande.Valide:
        return 'Validée';
      case StatutDemande.Rejete:
        return 'Rejetée';
      default:
        return 'En attente';
    }
  }

  protected openDemande(demande: DemandeCarburant): void {
    this.router.navigate(['/demandes', demande.id], { state: { from: 'anomalies' } });
  }

  private load(): void {
    this.loading.set(true);
    const filter = this.activeFilter();
    this.anomalieService.index({ type: filter === 'tous' ? undefined : filter, page: this.page, per_page: 15 }).subscribe({
      next: (response) => {
        this.rows.set(response.data);
        this.meta.set(response.meta);
        this.loading.set(false);
        this.offlineMode.set(false);
        this.offlineCache.save<AnomaliesListSnapshot>(OFFLINE_CACHE_KEY, { rows: response.data, meta: response.meta });
      },
      error: (err) => {
        this.loading.set(false);
        if (!isNetworkFailure(err)) {
          return;
        }
        const snapshot = this.offlineCache.get<AnomaliesListSnapshot>(OFFLINE_CACHE_KEY);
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

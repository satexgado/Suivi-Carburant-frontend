import { Component, OnInit, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { DatePipe } from '@angular/common';
import { DemandeCarburantService } from '../data/demande-carburant.service';
import { DemandeCarburant, DemandeCarburantFilter, StatutDemande } from '../../../core/models/ravitaillement/demande-carburant.model';
import { PaginationMeta } from '../../../core/models/common/pagination.model';
import { DsCardComponent } from '../../../design-system/ui/ds-card/ds-card.component';
import { DsBadgeComponent, DsBadgeVariant } from '../../../design-system/ui/ds-badge/ds-badge.component';
import { DsPaginationComponent } from '../../../design-system/ui/ds-pagination/ds-pagination.component';
import { EmptyStateComponent } from '../../../shared';
import { downloadBlob } from '../../../core/utils/download-blob.util';
import { DsOfflineBannerComponent } from '../../../design-system/ui/ds-offline-banner/ds-offline-banner.component';
import { OfflineReadCacheService } from '../../../core/services/offline-read-cache.service';
import { isNetworkFailure } from '../../../core/utils/http-network-failure.util';

interface HistoriqueListSnapshot {
  rows: DemandeCarburant[];
  meta: PaginationMeta | null;
}

const OFFLINE_CACHE_KEY = 'historique-list';

@Component({
  selector: 'app-historique',
  imports: [DatePipe, DsCardComponent, DsBadgeComponent, DsPaginationComponent, EmptyStateComponent, DsOfflineBannerComponent],
  templateUrl: './historique.component.html',
  styleUrl: './historique.component.scss',
})
export class HistoriqueComponent implements OnInit {
  private readonly demandeService = inject(DemandeCarburantService);
  private readonly router = inject(Router);
  private readonly offlineCache = inject(OfflineReadCacheService);
  protected readonly StatutDemande = StatutDemande;

  /** Bloc 3 PWA — true once a load falls back to the last known snapshot after a network failure. */
  protected readonly offlineMode = signal(false);
  protected readonly offlineSyncedAt = signal<Date | null>(null);

  protected readonly rows = signal<DemandeCarburant[]>([]);
  protected readonly meta = signal<PaginationMeta | null>(null);
  protected readonly loading = signal(false);
  protected readonly search = signal('');
  protected readonly statutFilter = signal<StatutDemande | ''>('');
  /** "YYYY-MM", bound to an <input type="month"> — defaults to the current month. */
  protected readonly exportMonth = signal(new Date().toISOString().slice(0, 7));

  /** Fixed-length placeholder array for skeleton rows while loading() — same pattern as vehicle-list. */
  protected readonly skeletonRows = Array.from({ length: 6 }, (_, i) => i);

  private filter: DemandeCarburantFilter = { page: 1, per_page: 20 };

  ngOnInit(): void {
    this.load();
  }

  protected onSearch(value: string): void {
    this.search.set(value);
    this.filter = { ...this.filter, search: value, page: 1 };
    this.load();
  }

  protected onStatutChange(value: string): void {
    this.statutFilter.set(value as StatutDemande | '');
    this.filter = { ...this.filter, statut: (value as StatutDemande) || undefined, page: 1 };
    this.load();
  }

  protected onPageChange(page: number): void {
    this.filter = { ...this.filter, page };
    this.load();
  }

  protected openDemande(demande: DemandeCarburant): void {
    this.router.navigate(['/demandes', demande.id], { state: { from: 'historique' } });
  }

  protected onExportFuel(): void {
    this.demandeService.exportFuelCanevas(this.filter).subscribe((blob) => {
      downloadBlob(blob, 'fuel_export.xlsx');
    });
  }

  protected onExportMonthChange(value: string): void {
    this.exportMonth.set(value);
  }

  protected onExportTeam(): void {
    const [year, month] = this.exportMonth().split('-').map(Number);
    this.demandeService.exportTeamCanevas(month, year).subscribe((blob) => {
      downloadBlob(blob, 'team_export.xlsx');
    });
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

  private load(): void {
    this.loading.set(true);
    this.demandeService.list(this.filter).subscribe({
      next: (response) => {
        this.rows.set(response.data);
        this.meta.set(response.meta);
        this.loading.set(false);
        this.offlineMode.set(false);
        this.offlineCache.save<HistoriqueListSnapshot>(OFFLINE_CACHE_KEY, { rows: response.data, meta: response.meta });
      },
      error: (err) => {
        this.loading.set(false);
        if (!isNetworkFailure(err)) {
          return;
        }
        const snapshot = this.offlineCache.get<HistoriqueListSnapshot>(OFFLINE_CACHE_KEY);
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

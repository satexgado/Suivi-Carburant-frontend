import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, debounceTime, distinctUntilChanged } from 'rxjs';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { DatePipe } from '@angular/common';
import { DemandeCarburantService } from '../data/demande-carburant.service';
import { DemandeCarburant, DemandeCarburantFilter, StatutDemande } from '../../../core/models/ravitaillement/demande-carburant.model';
import { PaginationMeta } from '../../../core/models/common/pagination.model';
import { AuthService } from '../../../core/services/auth.service';
import { Permission } from '../../../core/models/auth/permission.enum';
import { DsCardComponent } from '../../../design-system/ui/ds-card/ds-card.component';
import { DsBadgeComponent, DsBadgeVariant } from '../../../design-system/ui/ds-badge/ds-badge.component';
import { DsPaginationComponent } from '../../../design-system/ui/ds-pagination/ds-pagination.component';
import { EmptyStateComponent, FcfaPipe } from '../../../shared';
import { DsOfflineBannerComponent } from '../../../design-system/ui/ds-offline-banner/ds-offline-banner.component';
import { DsFilterPopoverComponent } from '../../../design-system/ui/ds-filter-popover/ds-filter-popover.component';
import { OfflineReadCacheService } from '../../../core/services/offline-read-cache.service';
import { EntityPreviewService } from '../../../core/services/entity-preview.service';
import { isNetworkFailure } from '../../../core/utils/http-network-failure.util';

interface HistoriqueListSnapshot {
  rows: DemandeCarburant[];
  meta: PaginationMeta | null;
}

const OFFLINE_CACHE_KEY = 'historique-list';

@Component({
  selector: 'app-historique',
  imports: [DatePipe, RouterLink, DsCardComponent, DsBadgeComponent, DsPaginationComponent, EmptyStateComponent, DsOfflineBannerComponent, DsFilterPopoverComponent, FcfaPipe],
  templateUrl: './historique.component.html',
  styleUrl: './historique.component.scss',
})
export class HistoriqueComponent implements OnInit {
  private readonly demandeService = inject(DemandeCarburantService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly offlineCache = inject(OfflineReadCacheService);
  protected readonly entityPreview = inject(EntityPreviewService);
  protected readonly authService = inject(AuthService);
  protected readonly Permission = Permission;
  protected readonly StatutDemande = StatutDemande;

  /** Bloc 3 PWA — true once a load falls back to the last known snapshot after a network failure. */
  protected readonly offlineMode = signal(false);
  protected readonly offlineSyncedAt = signal<Date | null>(null);

  protected readonly rows = signal<DemandeCarburant[]>([]);
  protected readonly meta = signal<PaginationMeta | null>(null);
  protected readonly loading = signal(false);
  protected readonly search = signal('');
  protected readonly statutFilter = signal<StatutDemande | ''>('');
  protected readonly sansVehiculeFilter = signal(false);
  protected readonly sansChauffeurFilter = signal(false);
  protected readonly nonLieFilter = signal(false);

  protected readonly activeFilterCount = computed(
    () =>
      (this.statutFilter() ? 1 : 0) +
      (this.sansVehiculeFilter() ? 1 : 0) +
      (this.sansChauffeurFilter() ? 1 : 0) +
      (this.nonLieFilter() ? 1 : 0)
  );

  /** Fixed-length placeholder array for skeleton rows while loading() — same pattern as vehicle-list. */
  protected readonly skeletonRows = Array.from({ length: 6 }, (_, i) => i);

  private filter: DemandeCarburantFilter = { page: 1, per_page: 20 };

  /** Debounces rapid typing into a single request per pause, instead of one per keystroke. */
  private readonly searchChanges = new Subject<string>();
  private readonly searchSubscription = this.searchChanges
    .pipe(debounceTime(250), distinctUntilChanged(), takeUntilDestroyed())
    .subscribe((value) => {
      this.filter = { ...this.filter, search: value, page: 1 };
      this.load();
    });

  ngOnInit(): void {
    // Deep-link from the dashboard's "Demandes à régulariser" widget (plan Lot 4 §1) — pre-applies
    // the combined filter instead of landing on an unfiltered list.
    if (this.route.snapshot.queryParamMap.get('non_lie') === '1') {
      this.nonLieFilter.set(true);
      this.filter = { ...this.filter, non_lie: true };
    }
    this.load();
  }

  protected onSearch(value: string): void {
    this.search.set(value);
    this.searchChanges.next(value);
  }

  protected onStatutChange(value: string): void {
    this.statutFilter.set(value as StatutDemande | '');
    this.filter = { ...this.filter, statut: (value as StatutDemande) || undefined, page: 1 };
    this.load();
  }

  protected onSansVehiculeChange(value: boolean): void {
    this.sansVehiculeFilter.set(value);
    this.filter = { ...this.filter, sans_vehicule: value || undefined, page: 1 };
    this.load();
  }

  protected onSansChauffeurChange(value: boolean): void {
    this.sansChauffeurFilter.set(value);
    this.filter = { ...this.filter, sans_chauffeur: value || undefined, page: 1 };
    this.load();
  }

  protected onNonLieChange(value: boolean): void {
    this.nonLieFilter.set(value);
    this.filter = { ...this.filter, non_lie: value || undefined, page: 1 };
    this.load();
  }

  protected clearFilters(): void {
    this.statutFilter.set('');
    this.sansVehiculeFilter.set(false);
    this.sansChauffeurFilter.set(false);
    this.nonLieFilter.set(false);
    this.filter = { ...this.filter, statut: undefined, sans_vehicule: undefined, sans_chauffeur: undefined, non_lie: undefined, page: 1 };
    this.load();
  }

  protected onPageChange(page: number): void {
    this.filter = { ...this.filter, page };
    this.load();
  }

  protected openDemande(demande: DemandeCarburant): void {
    this.router.navigate(['/demandes', demande.id], { state: { from: 'historique' } });
  }

  protected anomaliesTooltip(demande: DemandeCarburant): string {
    return (demande.anomalies ?? []).map((a) => a.label).join(', ');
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

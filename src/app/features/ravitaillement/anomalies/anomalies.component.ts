import { LoadErrorComponent } from '../../../shared/ui/load-error/load-error.component';
import { Component, OnDestroy, OnInit, computed, effect, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { DatePipe } from '@angular/common';
import { AnomalieService, AnomalyCounts } from '../data/anomalie.service';
import { DemandeCarburant, StatutDemande } from '../../../core/models/ravitaillement/demande-carburant.model';
import { AnomalyType } from '../../../core/models/ravitaillement/anomalie.model';
import { PaginationMeta } from '../../../core/models/common/pagination.model';
import { DsBadgeComponent, DsBadgeVariant } from '../../../design-system/ui/ds-badge/ds-badge.component';
import { DsPaginationComponent } from '../../../design-system/ui/ds-pagination/ds-pagination.component';
import { OfflineReadCacheService } from '../../../core/services/offline-read-cache.service';
import { NetworkStatusService } from '../../../core/services/network-status.service';
import { EntityPreviewService } from '../../../core/services/entity-preview.service';
import { AuthService } from '../../../core/services/auth.service';
import { Permission } from '../../../core/models/auth/permission.enum';
import { isNetworkFailure } from '../../../core/utils/http-network-failure.util';
import { EmptyStateComponent, FcfaPipe } from '../../../shared';
import { ReferenceDataService } from '../data/reference-data.service';
import { ReferenceDataOption } from '../../../core/models/ravitaillement/reference-data.model';

const ANOMALY_LABELS: Record<AnomalyType, string> = {
  [AnomalyType.KmRegression]: 'Kilométrage en régression',
  [AnomalyType.MissingInvoice]: 'Facture manquante',
  [AnomalyType.MissingOdometerPhoto]: 'Photo du compteur manquante',
  [AnomalyType.AmountOverCeiling]: 'Montant supérieur au plafond',
  [AnomalyType.HighConsumption]: 'Consommation anormale',
  [AnomalyType.SameDaySamePlace]: 'Utilisé deux fois le même jour au même endroit',
};

interface AnomaliesListSnapshot {
  rows: DemandeCarburant[];
  meta: PaginationMeta | null;
}

const OFFLINE_CACHE_KEY = 'anomalies-list';

type StatutFilter = 'en_attente' | 'traitees' | 'toutes';

const STATUT_FILTER_PARAM: Record<StatutFilter, string | undefined> = {
  en_attente: 'en_attente',
  traitees: 'validé,rejeté',
  toutes: undefined,
};

@Component({
  selector: 'app-anomalies',
  imports: [LoadErrorComponent, DatePipe, DsBadgeComponent, DsPaginationComponent, EmptyStateComponent, FcfaPipe],
  templateUrl: './anomalies.component.html',
  styleUrl: './anomalies.component.scss',
})
export class AnomaliesComponent implements OnInit, OnDestroy {
  private readonly anomalieService = inject(AnomalieService);
  private readonly router = inject(Router);
  private readonly offlineCache = inject(OfflineReadCacheService);
  private readonly networkStatus = inject(NetworkStatusService);
  private readonly referenceDataService = inject(ReferenceDataService);
  protected readonly entityPreview = inject(EntityPreviewService);
  private readonly authService = inject(AuthService);

  /** Examiner / Voir open the demande, which needs ravitaillement:read or :validate (anomalies:read alone can't open it). */
  protected readonly canOpenDemande = this.authService.hasAnyPermission([Permission.RavitaillementRead, Permission.RavitaillementValidate]);

  protected readonly anomalyLabels = ANOMALY_LABELS;
  protected readonly anomalyTypes = Object.values(AnomalyType);

  protected readonly rows = signal<DemandeCarburant[]>([]);
  protected readonly meta = signal<PaginationMeta | null>(null);
  protected readonly counts = signal<AnomalyCounts | null>(null);
  protected readonly loading = signal(false);
  protected readonly loadFailed = signal(false);
  protected readonly skeletonRows = Array.from({ length: 6 }, (_, i) => i);
  protected readonly activeFilter = signal<AnomalyType | 'tous'>('tous');
  protected readonly statutFilter = signal<StatutFilter>('en_attente');
  protected readonly regionFilter = signal<number | ''>('');
  protected readonly regionOptions = signal<ReferenceDataOption[]>([]);

  /** Header pill + tab counts — follow the Type / Région menus (see AnomaliesController::counts). */
  protected readonly pendingCount = computed(() => this.counts()?.byStatut?.en_attente ?? 0);

  /** T5 — the screen is now a severity-grouped triage queue rather than a flat list;
   * rows are bucketed client-side after each fetch (the page is small — 15/page). */
  protected readonly hauteRows = computed(() => this.rows().filter((demande) => this.demandeSeverite(demande) === 'haute'));
  protected readonly moyenneRows = computed(() => this.rows().filter((demande) => this.demandeSeverite(demande) === 'moyenne'));

  /** The two severity bands of the single table, empty ones skipped by the template. */
  protected readonly groups = computed(() => [
    { key: 'haute' as const, label: 'Gravité haute', icon: 'fa-exclamation-triangle', rows: this.hauteRows() },
    { key: 'moyenne' as const, label: 'Gravité moyenne', icon: 'fa-exclamation-circle', rows: this.moyenneRows() },
  ]);

  private page = 1;

  /** F1 — auto-retry: reload once the browser comes back online while this screen is
   * still showing a stale cached snapshot, instead of leaving it stale until the user
   * manually refreshes. */
  private readonly reconnectEffect = effect(() => {
    if (this.networkStatus.online() && this.networkStatus.staleScreens().has(OFFLINE_CACHE_KEY)) {
      this.load();
    }
  });

  ngOnInit(): void {
    this.referenceDataService.get().subscribe({ next: (data) => this.regionOptions.set(data.regions), error: () => {} });
    this.loadCounts();
    this.load();
  }

  ngOnDestroy(): void {
    this.networkStatus.clearScreenStale(OFFLINE_CACHE_KEY);
  }

  /** Type / Région menus: the list and the tab counts both follow. */
  protected setFilter(filter: AnomalyType | 'tous'): void {
    this.activeFilter.set(filter);
    this.page = 1;
    this.load();
    this.loadCounts();
  }

  protected setRegionFilter(value: string): void {
    this.regionFilter.set(value === '' ? '' : Number(value));
    this.page = 1;
    this.load();
    this.loadCounts();
  }

  private loadCounts(): void {
    const type = this.activeFilter();
    const region = this.regionFilter();
    this.anomalieService
      .counts({ type: type === 'tous' ? undefined : type, region_id: region === '' ? undefined : region })
      .subscribe((counts) => this.counts.set(counts));
  }

  protected setStatutFilter(filter: StatutFilter): void {
    this.statutFilter.set(filter);
    this.page = 1;
    this.load();
  }

  protected onPageChange(page: number): void {
    this.page = page;
    this.load();
  }

  /** The row's headline anomaly: the most severe one (haute first), then the fixed type order. */
  protected primaryAnomaly(demande: DemandeCarburant) {
    const order = this.anomalyTypes;
    return [...(demande.anomalies ?? [])].sort(
      (a, b) => Number(b.severite === 'haute') - Number(a.severite === 'haute') || order.indexOf(a.type) - order.indexOf(b.type),
    )[0];
  }

  protected demandeSeverite(demande: DemandeCarburant): 'haute' | 'moyenne' {
    return demande.anomalies?.some((anomalie) => anomalie.severite === 'haute') ? 'haute' : 'moyenne';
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

  /** A1 — replaces the unconditional 🔴 that used to render regardless of the anomaly's
   * actual severite, an accuracy bug fixed as a byproduct of this accessibility pass. */
  protected severiteVariant(severite: 'haute' | 'moyenne'): DsBadgeVariant {
    return severite === 'haute' ? 'danger' : 'warning';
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
    const filter = this.activeFilter();
    const region = this.regionFilter();
    const statut = STATUT_FILTER_PARAM[this.statutFilter()];
    // The list's filters (no paging): the detail page replays them to walk through the whole list.
    const query: Record<string, string | number> = {};
    if (filter !== 'tous') query['type'] = filter;
    if (region !== '') query['region_id'] = region as number;
    if (statut) query['statut'] = statut;
    this.router.navigate(['/demandes', demande.id], { state: { from: 'anomalies', label: 'Anomalies', query } });
  }

  protected load(): void {
    this.loading.set(true);
    const filter = this.activeFilter();
    this.loadFailed.set(false);
    this.anomalieService
      .index({
        type: filter === 'tous' ? undefined : filter,
        region_id: this.regionFilter() === '' ? undefined : (this.regionFilter() as number),
        statut: STATUT_FILTER_PARAM[this.statutFilter()],
        page: this.page,
        per_page: 15,
      })
      .subscribe({
      next: (response) => {
        this.rows.set(response.data);
        this.meta.set(response.meta);
        this.loading.set(false);
        this.networkStatus.clearScreenStale(OFFLINE_CACHE_KEY);
        this.offlineCache.save<AnomaliesListSnapshot>(OFFLINE_CACHE_KEY, { rows: response.data, meta: response.meta });
      },
      error: (err) => {
        this.loading.set(false);
        if (!isNetworkFailure(err)) {
          this.loadFailed.set(true);
          return;
        }
        const snapshot = this.offlineCache.get<AnomaliesListSnapshot>(OFFLINE_CACHE_KEY);
        if (!snapshot) {
          this.loadFailed.set(true);
          return;
        }
        this.rows.set(snapshot.data.rows);
        this.meta.set(snapshot.data.meta);
        this.networkStatus.markScreenStale(OFFLINE_CACHE_KEY, snapshot.syncedAt);
      },
    });
  }
}

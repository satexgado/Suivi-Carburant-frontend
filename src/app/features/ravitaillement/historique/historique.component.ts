import { Component, DestroyRef, OnInit, computed, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, debounceTime, distinctUntilChanged } from 'rxjs';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { DemandeCarburantService, FuelExportError, HistoriqueListResponse } from '../data/demande-carburant.service';
import { DecisionHooks, DemandeActionsService } from '../data/demande-actions.service';
import { DemandeNavState } from '../data/demande-navigation';
import {
  DemandeCarburant,
  DemandeCarburantFilter,
  HistoriqueSavedView,
  REJECTION_REASONS,
  RejectDemandePayload,
  StatutDemande,
  VALIDATION_REASONS,
  ValidateDemandePayload,
} from '../../../core/models/ravitaillement/demande-carburant.model';
import { Anomalie } from '../../../core/models/ravitaillement/anomalie.model';
import { PaginationMeta } from '../../../core/models/common/pagination.model';
import { AuthService } from '../../../core/services/auth.service';
import { WorkspaceProfileService } from '../../../core/services/workspace-profile.service';
import { Permission } from '../../../core/models/auth/permission.enum';
import { DsCardComponent } from '../../../design-system/ui/ds-card/ds-card.component';
import { DsBadgeComponent, DsBadgeVariant } from '../../../design-system/ui/ds-badge/ds-badge.component';
import { EmptyStateComponent, FcfaPipe } from '../../../shared';
import { DsFilterPillComponent } from '../../../design-system/ui/ds-filter-pill/ds-filter-pill.component';
import { DsDropdownMenuComponent } from '../../../design-system/ui/ds-dropdown-menu/ds-dropdown-menu.component';
import { DemandePreviewDrawerComponent } from '../../../shared/ui/demande-preview-drawer/demande-preview-drawer.component';
import { RejectDemandeModalComponent } from '../../../shared/ui/reject-demande-modal/reject-demande-modal.component';
import { ValidateDemandeModalComponent } from '../../../shared/ui/validate-demande-modal/validate-demande-modal.component';
import { RavitaillementBadgeService } from '../../../core/services/ravitaillement-badge.service';
import { OfflineReadCacheService } from '../../../core/services/offline-read-cache.service';
import { NetworkStatusService } from '../../../core/services/network-status.service';
import { EntityPreviewService } from '../../../core/services/entity-preview.service';
import { isNetworkFailure } from '../../../core/utils/http-network-failure.util';
import { FIELD_LABELS } from '../../../core/config/field-labels';
import { ReferenceDataService } from '../data/reference-data.service';
import { ReferenceDataOption } from '../../../core/models/ravitaillement/reference-data.model';
import { NotificationService } from '../../../core/services/notification.service';
import { UndoToastService } from '../../../shared/ui/undo-toast/undo-toast.service';
import { DeferredDeleteService } from '../../../core/services/deferred-delete.service';
import { ConfirmDialogService } from '../../../shared/ui/confirm-dialog/confirm-dialog.service';
import { downloadBlob } from '../../../core/utils/download-blob.util';
import { PERIOD_PRESET_OPTIONS as PERIOD_OPTIONS, PeriodPreset, localIso, periodPresetRange as periodRange } from '../../../core/utils/period.util';
import { InfiniteScrollDirective } from '../../../shared/directives/infinite-scroll.directive';
import { ScrollHintDirective } from '../../../shared/directives/scroll-hint.directive';

interface HistoriqueListSnapshot {
  rows: DemandeCarburant[];
  meta: PaginationMeta | null;
  totals?: HistoriqueListResponse['totals'];
  dayTotals?: HistoriqueListResponse['dayTotals'];
}

type Completude = 'toutes' | 'sans_vehicule' | 'sans_chauffeur' | 'a_regulariser';
type AnomalieChoice = 'toutes' | 'avec' | 'sans';
type SortField = 'date' | 'montant' | 'litres';
type SortDirection = 'asc' | 'desc';

interface BuiltinView {
  id: string;
  label: string;
  /** Resolved at apply-time (not baked into a static object) — "Mes demandes"/"Anomalies du
   * mois" depend on the current user id / today's date. */
  filters: () => Partial<DemandeCarburantFilter>;
}

/** One tab of the views row: a built-in view or one the user saved. */
interface ViewTab {
  id: string;
  label: string;
  saved: boolean;
}

/** One day of the table (rows are sorted by date): header figures come from the server for the whole selection. */
interface DayGroup {
  date: string;
  label: string;
  count: number;
  montant: number;
  rows: DemandeCarburant[];
}

const OFFLINE_CACHE_KEY = 'historique-list';

/** Tabs shown before the rest moves into the « … » menu. */
const MAX_VISIBLE_TABS = 5;

const STATUT_ORDER: StatutDemande[] = [StatutDemande.EnAttente, StatutDemande.Valide, StatutDemande.Rejete];

const COMPLETUDE_OPTIONS: { value: Completude; label: string }[] = [
  { value: 'toutes', label: 'Toutes' },
  { value: 'sans_vehicule', label: 'Sans véhicule' },
  { value: 'sans_chauffeur', label: 'Sans chauffeur' },
  { value: 'a_regulariser', label: 'À régulariser' },
];

/** Comparable form of a set of list filters: pagination and defaults dropped, statut list sorted. */
function normalizeFilters(filters: Partial<DemandeCarburantFilter>): string {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(filters)) {
    if (key === 'page' || key === 'per_page') continue;
    if (value === undefined || value === null || value === '' || value === false) continue;
    if (key === 'sort' && value === 'date') continue;
    if (key === 'direction' && value === 'desc') continue;
    out[key] = key === 'statut' ? String(value).split(',').filter(Boolean).sort().join(',') : value;
  }
  return JSON.stringify(Object.keys(out).sort().map((key) => [key, out[key]]));
}

@Component({
  selector: 'app-historique',
  imports: [
    ScrollHintDirective,
    DatePipe,
    NgTemplateOutlet,
    RouterLink,
    DsCardComponent,
    DsBadgeComponent,
    InfiniteScrollDirective,
    EmptyStateComponent,
    DsFilterPillComponent,
    DsDropdownMenuComponent,
    DemandePreviewDrawerComponent,
    RejectDemandeModalComponent,
    ValidateDemandeModalComponent,
    FcfaPipe,
  ],
  templateUrl: './historique.component.html',
  styleUrl: './historique.component.scss',
})
export class HistoriqueComponent implements OnInit {
  private readonly demandeService = inject(DemandeCarburantService);
  private readonly route = inject(ActivatedRoute);
  private readonly offlineCache = inject(OfflineReadCacheService);
  private readonly networkStatus = inject(NetworkStatusService);
  protected readonly entityPreview = inject(EntityPreviewService);
  protected readonly authService = inject(AuthService);
  protected readonly workspaceProfile = inject(WorkspaceProfileService);
  protected readonly Permission = Permission;
  protected readonly StatutDemande = StatutDemande;
  protected readonly fieldLabels = FIELD_LABELS;
  protected readonly statutOptions = STATUT_ORDER;
  protected readonly completudeOptions = COMPLETUDE_OPTIONS;
  protected readonly periodOptions = PERIOD_OPTIONS;

  /** What the server returned for the page. `rows` is this with the decisions still inside their « Annuler » window applied. */
  private readonly allRows = signal<DemandeCarburant[]>([]);
  /** A decision shown at once (validate / reject) while its request is held behind the undo toast; `committed` once it went through, until the next load lands. */
  private readonly decisionOverlay = signal<ReadonlyMap<number, { outcome: Partial<DemandeCarburant>; committed: boolean }>>(new Map());
  protected readonly rows = computed(() => {
    const overlay = this.decisionOverlay();
    if (overlay.size === 0) return this.allRows();
    const statuts = this.statutFilter();
    const out: DemandeCarburant[] = [];
    for (const row of this.allRows()) {
      const decided = overlay.get(row.id);
      const next = decided ? { ...row, ...decided.outcome } : row;
      // With a statut filter on, a row whose new statut is filtered out leaves the list — like it will after the reload.
      if (decided && statuts.length > 0 && !statuts.includes(next.statut)) continue;
      out.push(next);
    }
    return out;
  });
  protected readonly meta = signal<PaginationMeta | null>(null);
  /** Totals of the whole filtered selection (footer, « Exporter N demandes ») and per-day figures of the page's days. */
  protected readonly totals = signal<HistoriqueListResponse['totals'] | null>(null);
  protected readonly dayTotals = signal<HistoriqueListResponse['dayTotals']>({});
  protected readonly loading = signal(false);
  /** The next page is being fetched (infinite scroll) / failed to be. */
  protected readonly loadingMore = signal(false);
  protected readonly loadMoreFailed = signal(false);
  protected readonly hasMore = computed(() => {
    const m = this.meta();
    return !!m && m.current_page < m.last_page;
  });
  /** Bumped by every load(): an answer for the page of an older selection is dropped. */
  private loadSeq = 0;
  protected readonly search = signal('');
  /** The selected statuts (empty = all). */
  protected readonly statutFilter = signal<StatutDemande[]>([]);

  protected readonly dateFrom = signal('');
  protected readonly dateTo = signal('');
  protected readonly siteFilter = signal<number | ''>('');
  protected readonly projetFilter = signal<number | ''>('');
  protected readonly anomalieFilter = signal<AnomalieChoice>('toutes');
  protected readonly siteOptions = signal<ReferenceDataOption[]>([]);
  protected readonly projetOptions = signal<ReferenceDataOption[]>([]);
  protected readonly exporting = signal(false);
  private readonly referenceDataService = inject(ReferenceDataService);
  private readonly notifications = inject(NotificationService);
  private readonly badges = inject(RavitaillementBadgeService);

  /** T2 — replaces the 3 overlapping checkboxes (sans_vehicule/sans_chauffeur/non_lie) with
   * one selector mapping to exactly one of the same underlying params, never a combination. */
  protected readonly completudeFilter = signal<Completude>('toutes');

  /** Date/Montant/Volume all have clickable <th> headers. */
  protected readonly sortField = signal<SortField>('date');
  protected readonly sortDirection = signal<SortDirection>('desc');

  // ---- Views: tabs with their size, "modified since the view" banner ----
  protected readonly activeViewId = signal<string | null>(null);
  protected readonly savingView = signal(false);
  /** Phone only: the filter pills are folded behind a « Filtres » button until it is opened. */
  protected readonly filtersOpen = signal(false);
  protected readonly newViewLabel = signal('');
  /** Size of every view (server-side, same filters as the list), by view id. */
  protected readonly viewCounts = signal<Record<string, number>>({});

  protected readonly builtinViews: BuiltinView[] = [
    { id: 'toutes', label: 'Toutes', filters: () => ({}) },
    {
      id: 'mes-demandes',
      label: 'Mes demandes',
      filters: () => ({ created_by: this.authService.currentUser?.id }),
    },
    { id: 'a-regulariser', label: 'À régulariser', filters: () => ({ non_lie: true }) },
    {
      id: 'anomalies-du-mois',
      label: 'Anomalies du mois',
      filters: () => {
        const now = new Date();
        const first = new Date(now.getFullYear(), now.getMonth(), 1);
        const last = new Date(now.getFullYear(), now.getMonth() + 1, 0);
        return { has_anomalies: true, date_from: localIso(first), date_to: localIso(last) };
      },
    },
  ];

  /** "Mes demandes" only makes sense for someone who submits; "À régulariser" only for someone who can act on it. */
  protected readonly visibleBuiltinViews = computed(() =>
    this.builtinViews.filter((view) => {
      if (view.id === 'mes-demandes') return this.authService.hasPermission(Permission.RavitaillementWrite);
      if (view.id === 'a-regulariser') {
        return this.authService.hasAnyPermission([Permission.RavitaillementValidate, Permission.VehiclesWrite, Permission.ChauffeursManage]);
      }
      return true;
    })
  );

  private readonly allTabs = computed<ViewTab[]>(() => [
    ...this.visibleBuiltinViews().map((view) => ({ id: view.id, label: view.label, saved: false })),
    ...this.workspaceProfile
      .historiqueSavedViews()
      .filter((view) => !this.viewsBeingDeleted().has(view.id))
      .map((view) => ({ id: view.id, label: view.label, saved: true })),
  ]);

  /** Saved views whose « Annuler » toast is still open: gone from the tabs, not yet deleted server side. */
  private readonly viewsBeingDeleted = signal<ReadonlySet<string>>(new Set());

  /** The tabs shown in the row — the active view always is one of them, even when it would overflow. */
  protected readonly visibleTabs = computed<ViewTab[]>(() => {
    const tabs = this.allTabs();
    if (tabs.length <= MAX_VISIBLE_TABS) return tabs;
    const head = tabs.slice(0, MAX_VISIBLE_TABS);
    const active = tabs.find((tab) => tab.id === this.activeViewId());
    return active && !head.includes(active) ? [...head.slice(0, MAX_VISIBLE_TABS - 1), active] : head;
  });

  protected readonly overflowTabs = computed<ViewTab[]>(() => this.allTabs().filter((tab) => !this.visibleTabs().includes(tab)));

  protected readonly activeView = computed(() => this.allTabs().find((tab) => tab.id === this.activeViewId()) ?? null);

  /** Bumped by every load(): `filter` is a plain object, so computed() can't see it change on its own. */
  private readonly filterTick = signal(0);

  /**
   * Router state passed to the detail page: the list's current filters + sort (no paging) and the active
   * tab's name, so the page can walk through exactly this list ("4 sur 23", ↑/↓, "Valider et suivante").
   * A computed (not a method): bound in the template, it must keep the same object between change detections.
   */
  protected readonly detailState = computed<DemandeNavState>(() => {
    this.filterTick();
    const { page, per_page, ...query } = this.filter;
    void page;
    void per_page;
    const clean = Object.fromEntries(Object.entries(query).filter(([, value]) => value !== undefined && value !== null && value !== ''));
    return { from: 'historique', label: this.activeView()?.label ?? 'Historique', query: clean as DemandeNavState['query'] };
  });

  /** The active view's filters differ from what is applied now → « Filtres modifiés depuis la vue … ». */
  protected readonly viewDirty = computed(() => {
    this.filterTick();
    const id = this.activeViewId();
    const view = id ? this.viewFilters(id) : null;
    return !!view && normalizeFilters(view) !== normalizeFilters(this.filter);
  });

  // ---- Filter menus ----
  /** Active filters that live behind the phone « Filtres » button (the search box stays visible, so it is not counted). */
  protected readonly pillFilterCount = computed(() => this.activeFilterCount() - (this.search() ? 1 : 0));
  protected readonly activeFilterCount = computed(
    () =>
      (this.search() ? 1 : 0) +
      (this.statutFilter().length > 0 ? 1 : 0) +
      (this.completudeFilter() !== 'toutes' ? 1 : 0) +
      (this.dateFrom() || this.dateTo() ? 1 : 0) +
      (this.siteFilter() !== '' ? 1 : 0) +
      (this.projetFilter() !== '' ? 1 : 0) +
      (this.anomalieFilter() !== 'toutes' ? 1 : 0)
  );

  protected readonly statutValue = computed(() => this.statutFilter().map((s) => this.statutLabel(s)).join(', '));
  protected readonly siteValue = computed(() => this.siteOptions().find((o) => o.id === this.siteFilter())?.nom ?? '');
  protected readonly projetValue = computed(() => this.projetOptions().find((o) => o.id === this.projetFilter())?.nom ?? '');
  protected readonly completudeValue = computed(() =>
    this.completudeFilter() === 'toutes' ? '' : COMPLETUDE_OPTIONS.find((o) => o.value === this.completudeFilter())?.label ?? ''
  );
  protected readonly anomalieLabel = computed(() =>
    this.anomalieFilter() === 'avec' ? 'Avec anomalie' : this.anomalieFilter() === 'sans' ? 'Sans anomalie' : 'Anomalie'
  );

  /** « septembre 2026 » for a whole calendar month, a preset's own name, else « 01/09 → 15/09 ». */
  protected readonly periodValue = computed(() => {
    const from = this.dateFrom();
    const to = this.dateTo();
    if (!from && !to) return '';
    if (from && to) {
      const start = this.parseDay(from);
      const end = this.parseDay(to);
      const lastOfMonth = new Date(start.getFullYear(), start.getMonth() + 1, 0);
      if (start.getDate() === 1 && localIso(lastOfMonth) === to) {
        return start.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
      }
      const today = new Date();
      if (to === localIso(today)) {
        const days = Math.round((end.getTime() - start.getTime()) / 86_400_000);
        if (days === 0) return "Aujourd'hui";
        if (days === 6) return '7 derniers jours';
        if (days === 29) return '30 derniers jours';
      }
    }
    return `${from ? this.formatDay(from) : '…'} → ${to ? this.formatDay(to) : '…'}`;
  });

  /** Fixed-length placeholder array for skeleton rows while loading() — same pattern as vehicle-list. */
  protected readonly skeletonRows = Array.from({ length: 6 }, (_, i) => i);

  private filter: DemandeCarburantFilter = { page: 1, per_page: 30, sort: 'date', direction: 'desc' };

  /** Debounces rapid typing into a single request per pause, instead of one per keystroke. */
  private readonly searchChanges = new Subject<string>();
  private readonly searchSubscription = this.searchChanges
    .pipe(debounceTime(250), distinctUntilChanged(), takeUntilDestroyed())
    .subscribe((value) => {
      this.filter = { ...this.filter, search: value, page: 1 };
      this.load();
    });

  /** F1 — auto-retry: reload once the browser comes back online while this screen is
   * still showing a stale cached snapshot, instead of leaving it stale until the user
   * manually refreshes. */
  private readonly reconnectEffect = effect(() => {
    if (this.networkStatus.online() && this.networkStatus.staleScreens().has(OFFLINE_CACHE_KEY)) {
      this.load();
    }
  });

  /** The tabs' numbers follow the set of views (a view saved or deleted, preferences loaded). */
  private readonly viewCountsEffect = effect(() => {
    this.allTabs();
    untracked(() => this.refreshViewCounts());
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => this.networkStatus.clearScreenStale(OFFLINE_CACHE_KEY));
  }

  ngOnInit(): void {
    // Deep-link from the dashboard's "Demandes à régulariser" widget (plan Lot 4 §1) — pre-applies
    // the combined filter instead of landing on an unfiltered list.
    if (this.route.snapshot.queryParamMap.get('non_lie') === '1') {
      this.completudeFilter.set('a_regulariser');
      this.filter = { ...this.filter, non_lie: true };
    }
    // Deep-link from the dashboard's "À faire" tile — audit v2, B1 — same pattern as above.
    if (this.route.snapshot.queryParamMap.get('rejetees_mine') === '1') {
      this.statutFilter.set([StatutDemande.Rejete]);
      this.filter = { ...this.filter, statut: StatutDemande.Rejete, created_by: this.authService.currentUser?.id };
    }
    // Deep-link from a vehicle / chauffeur detail page (« Voir les 56 dans l'historique »): the plate or the name, typed
    // in the search box so the user sees what the list is filtered on and can clear it.
    const search = this.route.snapshot.queryParamMap.get('search')?.trim();
    if (search) {
      this.search.set(search);
      this.filter = { ...this.filter, search };
    }
    this.activeViewId.set(this.matchingViewId());
    // Options of the Site / Projet filters (same reference data as the Saisie form).
    this.referenceDataService.get().subscribe({
      next: (data) => {
        this.siteOptions.set(
          Object.values(data.sitesByRegion)
            .flat()
            .sort((a, b) => a.nom.localeCompare(b.nom, 'fr'))
        );
        this.projetOptions.set(data.projets);
      },
      error: () => {},
    });
    this.load();
  }

  // ---- Dates ----

  private parseDay(iso: string): Date {
    const [year, month, day] = iso.split('-').map(Number);
    return new Date(year, month - 1, day);
  }

  private formatDay(iso: string): string {
    const [, month, day] = iso.split('-');
    return `${day}/${month}`;
  }

  /** « Lundi 22 septembre » (the year only when it isn't the current one). */
  private dayLabel(iso: string): string {
    const date = this.parseDay(iso);
    const label = date.toLocaleDateString('fr-FR', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      ...(date.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' as const }),
    });
    return label.charAt(0).toUpperCase() + label.slice(1);
  }

  protected setPeriod(preset: PeriodPreset): void {
    const { from, to } = periodRange(preset);
    this.onPeriodChange(from, to);
  }

  /** The preset whose dates the period pill currently holds (highlighted in its panel), if any. */
  protected readonly activePeriodPreset = computed<PeriodPreset | null>(
    () => PERIOD_OPTIONS.find((o) => {
      const range = periodRange(o.value);
      return range.from === this.dateFrom() && range.to === this.dateTo();
    })?.value ?? null,
  );

  /** What the empty list says: why it is empty and the one click that brings demandes back. */
  protected readonly emptyState = computed(() => {
    const from = this.dateFrom();
    const to = this.dateTo();
    if (from || to) {
      const range = from && to ? `du ${this.formatDayYear(from)} au ${this.formatDayYear(to)}` : from ? `depuis le ${this.formatDayYear(from)}` : `jusqu'au ${this.formatDayYear(to)}`;
      const outside = this.outsidePeriod();
      const hint = outside && outside.count > 0
        ? ` ${outside.count} demande${outside.count > 1 ? 's existent' : ' existe'} hors de cette période${outside.latest ? ` — la plus récente date du ${this.formatDayYear(outside.latest)}` : ''}.`
        : '';
      return { title: 'Aucune demande sur cette période', message: `Aucune demande ${range}.${hint}`, actionLabel: 'Toutes les dates' };
    }
    if (this.activeFilterCount() > 0) {
      return { title: 'Aucune demande', message: 'Aucune demande ne correspond à ces filtres.', actionLabel: 'Effacer les filtres' };
    }
    return { title: 'Aucune demande', message: 'Aucune demande ne correspond à ces critères.', actionLabel: undefined };
  });

  /** When a period is active and empties the list: how many demandes the other filters leave outside it, and the latest one. */
  protected readonly outsidePeriod = signal<{ count: number; latest: string | null } | null>(null);

  protected onEmptyAction(): void {
    if (this.dateFrom() || this.dateTo()) {
      this.onPeriodChange('', '');
    } else {
      this.clearFilters();
    }
  }

  private formatDayYear(iso: string): string {
    const [year, month, day] = iso.split('-');
    return `${day}/${month}/${year}`;
  }

  protected onPeriodChange(from: string, to: string): void {
    this.dateFrom.set(from);
    this.dateTo.set(to);
    this.filter = { ...this.filter, date_from: from || undefined, date_to: to || undefined, page: 1 };
    this.load();
  }

  // ---- Filters ----

  protected toggleStatut(statut: StatutDemande): void {
    const next = new Set(this.statutFilter());
    if (next.has(statut)) next.delete(statut);
    else next.add(statut);
    const ordered = STATUT_ORDER.filter((s) => next.has(s));
    this.statutFilter.set(ordered);
    this.filter = { ...this.filter, statut: ordered.length > 0 ? ordered.join(',') : undefined, page: 1 };
    this.load();
  }

  protected onSiteChange(value: string): void {
    const id = value === '' ? '' : Number(value);
    this.siteFilter.set(id);
    this.filter = { ...this.filter, site_id: id === '' ? undefined : id, page: 1 };
    this.load();
  }

  protected onProjetChange(value: string): void {
    const id = value === '' ? '' : Number(value);
    this.projetFilter.set(id);
    this.filter = { ...this.filter, projet_id: id === '' ? undefined : id, page: 1 };
    this.load();
  }

  protected setAnomalieFilter(choice: AnomalieChoice): void {
    this.anomalieFilter.set(choice);
    this.filter = { ...this.filter, has_anomalies: choice === 'avec' || undefined, sans_anomalies: choice === 'sans' || undefined, page: 1 };
    this.load();
  }

  /** T2 decision 9 — maps to exactly one of the existing sans_vehicule/sans_chauffeur/non_lie
   * params, never a combination; no backend change needed. */
  protected onCompletudeChange(value: Completude): void {
    this.completudeFilter.set(value);
    this.filter = {
      ...this.filter,
      sans_vehicule: value === 'sans_vehicule' || undefined,
      sans_chauffeur: value === 'sans_chauffeur' || undefined,
      non_lie: value === 'a_regulariser' || undefined,
      page: 1,
    };
    this.load();
  }

  protected onSearch(value: string): void {
    this.search.set(value);
    this.searchChanges.next(value);
  }

  /** « Effacer » — every filter (not the sort) back to nothing; the list is then the « Toutes » view. */
  protected clearFilters(): void {
    this.search.set('');
    this.statutFilter.set([]);
    this.completudeFilter.set('toutes');
    this.dateFrom.set('');
    this.dateTo.set('');
    this.siteFilter.set('');
    this.projetFilter.set('');
    this.anomalieFilter.set('toutes');
    this.filter = {
      page: 1,
      per_page: this.filter.per_page,
      sort: this.filter.sort,
      direction: this.filter.direction,
    };
    this.activeViewId.set(this.matchingViewId() ?? 'toutes');
    this.load();
  }

  /** Clickable Date/Montant/Volume <th> headers (T3/T7) — re-clicking the active column
   * flips direction, clicking a different one resets to descending. */
  protected onSort(field: SortField): void {
    if (this.sortField() === field) {
      this.sortDirection.set(this.sortDirection() === 'asc' ? 'desc' : 'asc');
    } else {
      this.sortField.set(field);
      this.sortDirection.set('desc');
    }
    this.filter = { ...this.filter, sort: this.sortField(), direction: this.sortDirection(), page: 1 };
    this.load();
  }

  // ---- Views ----

  /** The filters a view stands for (built-in ones are resolved now: « Mes demandes » needs the user, « du mois » the date). */
  private viewFilters(id: string): Partial<DemandeCarburantFilter> | null {
    const builtin = this.builtinViews.find((view) => view.id === id);
    if (builtin) return builtin.filters();
    return this.workspaceProfile.historiqueSavedViews().find((view) => view.id === id)?.filters ?? null;
  }

  /** The view whose filters are exactly the ones applied now, if any. */
  private matchingViewId(): string | null {
    const current = normalizeFilters(this.filter);
    return this.allTabs().find((tab) => normalizeFilters(this.viewFilters(tab.id) ?? {}) === current && this.viewFilters(tab.id) !== null)?.id ?? null;
  }

  protected selectView(id: string): void {
    const filters = this.viewFilters(id);
    if (filters) this.applyFilters(filters, id);
  }

  /** « Revenir à la vue » of the modified-filters banner. */
  protected revertToView(): void {
    const id = this.activeViewId();
    if (id) this.selectView(id);
  }

  private applyFilters(filters: Partial<DemandeCarburantFilter>, id: string): void {
    this.activeViewId.set(id);
    this.savingView.set(false);

    this.statutFilter.set(
      STATUT_ORDER.filter((s) =>
        String(filters.statut ?? '')
          .split(',')
          .includes(s)
      )
    );
    this.completudeFilter.set(
      filters.sans_vehicule ? 'sans_vehicule' : filters.sans_chauffeur ? 'sans_chauffeur' : filters.non_lie ? 'a_regulariser' : 'toutes'
    );
    this.search.set(filters.search ?? '');
    this.dateFrom.set(filters.date_from ?? '');
    this.dateTo.set(filters.date_to ?? '');
    this.siteFilter.set(filters.site_id ?? '');
    this.projetFilter.set(filters.projet_id ?? '');
    this.anomalieFilter.set(filters.has_anomalies ? 'avec' : filters.sans_anomalies ? 'sans' : 'toutes');
    this.sortField.set((filters.sort as SortField) ?? 'date');
    this.sortDirection.set((filters.direction as SortDirection) ?? 'desc');

    this.filter = { page: 1, per_page: 30, ...filters };
    this.load();
  }

  protected startSaveView(): void {
    this.savingView.set(true);
    this.newViewLabel.set('');
  }

  protected cancelSaveView(): void {
    this.savingView.set(false);
  }

  protected confirmSaveView(): void {
    const label = this.newViewLabel().trim();
    if (!label) return;
    const { page: _page, per_page: _perPage, ...filters } = this.filter;
    const view: HistoriqueSavedView = { id: crypto.randomUUID(), label, filters };
    this.workspaceProfile.saveHistoriqueView(view).subscribe(() => {
      this.activeViewId.set(view.id);
      this.savingView.set(false);
    });
  }

  /** Same flow as the file library: confirmation, the tab leaves at once, the real deletion waits for the « Annuler » toast. */
  protected deleteView(id: string, event: Event): void {
    event.stopPropagation();
    const view = this.allTabs().find((tab) => tab.id === id);
    if (!view) return;
    const setHidden = (hidden: boolean) =>
      this.viewsBeingDeleted.update((ids) => {
        const next = new Set(ids);
        if (hidden) next.add(id);
        else next.delete(id);
        return next;
      });
    this.confirmDialog
      .confirm({ title: 'Supprimer la vue', message: `Supprimer la vue « ${view.label} » ?`, danger: true })
      .subscribe((confirmed) => {
        if (!confirmed) return;
        setHidden(true);
        this.deferredDelete.scheduleDeletion({
          key: `historique-views:${id}`,
          message: `Vue « ${view.label} » supprimée.`,
          delete$: () => this.workspaceProfile.deleteHistoriqueView(id),
          onUndo: () => setHidden(false),
          onDeleted: () => {
            setHidden(false);
            if (this.activeViewId() === id) {
              this.activeViewId.set(this.matchingViewId());
            }
          },
          onError: () => setHidden(false),
        });
      });
  }

  /** The numbers of the tabs: one server call for every view, independent of the filters applied now. */
  private refreshViewCounts(): void {
    const views = this.allTabs()
      .map((tab) => ({ id: tab.id, filters: this.viewFilters(tab.id) }))
      .filter((view): view is { id: string; filters: Partial<DemandeCarburantFilter> } => view.filters !== null);
    if (views.length === 0) return;
    this.demandeService.viewCounts(views).subscribe({ next: (counts) => this.viewCounts.set(counts), error: () => {} });
  }

  // ---- Export / table helpers ----

  /** Excel export of the demandes matching the CURRENT filters — as CSV when the selection is too big for a workbook. */
  protected exportCurrentView(): void {
    if (this.exporting()) return;
    this.exporting.set(true);
    const { page: _page, per_page: _perPage, ...filters } = this.filter;
    this.demandeService.exportFuelCanevasFile(filters).subscribe({
      next: (file) => {
        downloadBlob(file.blob, file.switchedToCsv ? 'demandes_carburant.csv' : 'demandes_carburant.xlsx');
        this.exporting.set(false);
        if (file.switchedToCsv) {
          this.notifications.info("Sélection trop grande pour Excel : le fichier a été exporté en CSV (il s'ouvre dans Excel).");
        }
      },
      error: (error: unknown) => {
        this.exporting.set(false);
        this.notifications.error(error instanceof FuelExportError ? error.message : "L'export a échoué. Réessayez.");
      },
    });
  }

  protected readonly exportLabel = computed(() => {
    const totals = this.totals();
    const count = totals ? (totals.exportCount ?? totals.count) : undefined;
    return count === undefined ? 'Exporter' : `Exporter ${count} demande${count > 1 ? 's' : ''}`;
  });

  /** Infinite scroll: appends the next page of the current selection when the sentinel under the table comes into view. */
  protected loadMore(): void {
    const m = this.meta();
    if (!m || this.loading() || this.loadingMore() || m.current_page >= m.last_page) return;
    const seq = this.loadSeq;
    this.loadingMore.set(true);
    this.loadMoreFailed.set(false);
    this.demandeService.list({ ...this.filter, page: m.current_page + 1 }).subscribe({
      next: (response) => {
        if (seq !== this.loadSeq) return;
        const known = new Set(this.allRows().map((r) => r.id));
        const fresh = response.data.filter((r) => !known.has(r.id) && !this.undoToast.isPending(`demandes:${r.id}`));
        this.allRows.update((rows) => [...rows, ...fresh]);
        this.meta.set(response.meta);
        this.dayTotals.update((totals) => ({ ...totals, ...(response.dayTotals ?? {}) }));
        this.loadingMore.set(false);
      },
      error: () => {
        if (seq !== this.loadSeq) return;
        this.loadingMore.set(false);
        this.loadMoreFailed.set(true);
      },
    });
  }

  /** Day sections only make sense when the rows are in date order; another sort gives a flat list. */
  protected readonly dayGroups = computed<DayGroup[]>(() => {
    if (this.sortField() !== 'date') return [];
    const totals = this.dayTotals();
    const groups: DayGroup[] = [];
    for (const row of this.rows()) {
      let group = groups[groups.length - 1];
      if (!group || group.date !== row.date) {
        group = { date: row.date, label: this.dayLabel(row.date), count: 0, montant: 0, rows: [] };
        groups.push(group);
      }
      group.rows.push(row);
    }
    for (const group of groups) {
      const server = totals[group.date];
      group.count = server?.count ?? group.rows.length;
      group.montant = server?.montant ?? group.rows.reduce((sum, r) => sum + r.montant, 0);
    }
    return groups;
  });

  /** The row's headline anomaly (the most severe one) — shown under the statut. */
  protected topAnomaly(demande: DemandeCarburant): Anomalie | null {
    const anomalies = demande.anomalies ?? [];
    return anomalies.find((a) => a.severite === 'haute') ?? anomalies[0] ?? null;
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

  protected readonly loadError = signal(false);

  protected retry(): void {
    this.load();
  }

  // ---- Row actions (Aperçu drawer + ⋮ menu). The row itself is no longer clickable: every
  // action is an explicit button, so a stray click on the table never opens/changes anything. ----

  /** Offline (or showing a stale cached snapshot): the actions that write are disabled. */
  protected readonly offline = computed(() => !this.networkStatus.online() || this.networkStatus.staleScreens().has(OFFLINE_CACHE_KEY));

  protected readonly previewDemande = signal<DemandeCarburant | null>(null);
  protected readonly rejectTarget = signal<DemandeCarburant | null>(null);
  protected readonly validateTarget = signal<DemandeCarburant | null>(null);
  private readonly demandeActions = inject(DemandeActionsService);
  private readonly undoToast = inject(UndoToastService);
  private readonly deferredDelete = inject(DeferredDeleteService);
  private readonly confirmDialog = inject(ConfirmDialogService);

  protected openPreview(demande: DemandeCarburant): void {
    this.previewDemande.set(demande);
  }

  protected closePreview(): void {
    this.previewDemande.set(null);
  }

  /** After an action the list and the tabs' numbers are stale. */
  private reloadAfterAction(): void {
    this.closePreview();
    this.load();
    this.refreshViewCounts();
  }

  /** Valide (reason modal first when the demande carries a haute anomaly), then the shared undo-window flow. */
  protected approveDemande(demande: DemandeCarburant): void {
    if (this.demandeActions.hasHauteAnomalie(demande)) {
      this.validateTarget.set(demande);
      return;
    }
    this.runValidate(demande);
  }

  protected closeValidate(): void {
    this.validateTarget.set(null);
  }

  protected confirmValidate(reason: ValidateDemandePayload): void {
    const demande = this.validateTarget();
    if (!demande) return;
    this.validateTarget.set(null);
    this.runValidate(demande, reason);
  }

  private runValidate(demande: DemandeCarburant, reason?: ValidateDemandePayload): void {
    const label = VALIDATION_REASONS.find((r) => r.value === reason?.motifValidation)?.label;
    this.demandeActions.validate(
      demande,
      reason,
      this.decisionHooks(demande.id, { statut: StatutDemande.Valide, motifValidation: reason?.motifValidation, motifValidationLabel: label, motifValidationPrecision: reason?.precision }),
    );
  }

  protected startReject(demande: DemandeCarburant): void {
    this.rejectTarget.set(demande);
  }

  protected closeReject(): void {
    this.rejectTarget.set(null);
  }

  protected confirmReject(payload: RejectDemandePayload): void {
    const demande = this.rejectTarget();
    if (!demande) return;
    this.rejectTarget.set(null);
    const label = REJECTION_REASONS.find((r) => r.value === payload.motifRejet)?.label;
    this.demandeActions.reject(
      demande,
      payload,
      this.decisionHooks(demande.id, { statut: StatutDemande.Rejete, motifRejet: payload.motifRejet, motifRejetLabel: label, motifRejetPrecision: payload.precision }),
    );
  }

  /**
   * A decision is held behind the « Annuler » toast (see DemandeActionsService.validate): the row shows its new statut
   * at once (and leaves the list if a statut filter excludes it); undo or a failed request puts it back; once the
   * request went through the list is reloaded and the overlay dropped when that reload lands.
   */
  private decisionHooks(id: number, outcome: Partial<DemandeCarburant>): DecisionHooks {
    const setOverlay = (committed: boolean) => this.decisionOverlay.update((map) => new Map(map).set(id, { outcome, committed }));
    const clearOverlay = () =>
      this.decisionOverlay.update((map) => {
        const next = new Map(map);
        next.delete(id);
        return next;
      });
    return {
      apply: () => {
        this.closePreview();
        setOverlay(false);
      },
      restore: clearOverlay,
      settled: () => {
        setOverlay(true);
        this.reloadAfterAction();
      },
    };
  }

  /** Overlays whose request went through are dropped once the reload that follows has replaced the rows. */
  private dropCommittedOverlays(): void {
    this.decisionOverlay.update((map) => {
      if (![...map.values()].some((o) => o.committed)) return map;
      return new Map([...map].filter(([, o]) => !o.committed));
    });
  }

  protected redoDemande(demande: DemandeCarburant): void {
    this.demandeActions.redo(demande);
  }

  protected editDemande(demande: DemandeCarburant): void {
    this.demandeActions.edit(demande);
  }

  protected deleteDemande(demande: DemandeCarburant): void {
    const index = this.rows().findIndex((r) => r.id === demande.id);
    this.demandeActions.remove(demande, {
      hide: () => {
        this.closePreview();
        this.allRows.update((rows) => rows.filter((r) => r.id !== demande.id));
      },
      restore: () =>
        this.allRows.update((rows) => {
          if (rows.some((r) => r.id === demande.id) || index === -1) return rows;
          const at = Math.min(index, rows.length);
          return [...rows.slice(0, at), demande, ...rows.slice(at)];
        }),
      done: () => this.reloadAfterAction(),
    });
  }

  /** An empty list under a period: ask what the same filters give without it, so the empty state can say so. */
  private loadOutsidePeriodHint(empty: boolean): void {
    this.outsidePeriod.set(null);
    if (!empty || !(this.dateFrom() || this.dateTo())) return;
    this.demandeService
      .list({ ...this.filter, date_from: undefined, date_to: undefined, page: 1, per_page: 1, sort: 'date', direction: 'desc' })
      .subscribe({
        next: (response) => this.outsidePeriod.set({ count: response.totals?.count ?? response.meta.total, latest: response.data[0]?.date ?? null }),
        error: () => this.outsidePeriod.set(null),
      });
  }

  private load(): void {
    this.loadSeq++;
    this.loadingMore.set(false);
    this.loadMoreFailed.set(false);
    this.loading.set(true);
    this.loadError.set(false);
    this.filterTick.update((n) => n + 1);
    this.demandeService.list(this.filter).subscribe({
      next: (response) => {
        // A demande being deleted (« Annuler » toast still open) stays out of reloads until the DELETE settles.
        this.allRows.set(response.data.filter((r) => !this.undoToast.isPending(`demandes:${r.id}`)));
        this.meta.set(response.meta);
        this.totals.set(response.totals ?? null);
        this.dayTotals.set(response.dayTotals ?? {});
        this.loading.set(false);
        this.networkStatus.clearScreenStale(OFFLINE_CACHE_KEY);
        this.dropCommittedOverlays();
        this.loadOutsidePeriodHint(response.data.length === 0);
        this.offlineCache.save<HistoriqueListSnapshot>(OFFLINE_CACHE_KEY, {
          rows: response.data,
          meta: response.meta,
          totals: response.totals,
          dayTotals: response.dayTotals,
        });
      },
      error: (err) => {
        this.loading.set(false);
        this.dropCommittedOverlays();
        const snapshot = isNetworkFailure(err) ? this.offlineCache.get<HistoriqueListSnapshot>(OFFLINE_CACHE_KEY) : null;
        if (!snapshot) {
          // Not an empty history: say the load failed and offer a retry (audit B-16).
          this.loadError.set(true);
          this.allRows.set([]);
          this.meta.set(null);
          this.totals.set(null);
          return;
        }
        this.allRows.set(snapshot.data.rows);
        this.meta.set(snapshot.data.meta);
        this.totals.set(snapshot.data.totals ?? null);
        this.dayTotals.set(snapshot.data.dayTotals ?? {});
        this.networkStatus.markScreenStale(OFFLINE_CACHE_KEY, snapshot.syncedAt);
      },
    });
  }
}

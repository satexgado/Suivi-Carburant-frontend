import { ApercuService } from '../../apercu/apercu.service';
import { ApercuLinkDirective } from '../../apercu/apercu-link.directive';
import { Component, OnInit, computed, effect, inject, signal, untracked } from '@angular/core';
import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';
import { Subject, catchError, debounceTime, distinctUntilChanged, forkJoin, map, of } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DemandesService } from '../demandes.service';
import { AuthService } from '../../../../core/services/auth.service';
import { WorkspaceProfileService } from '../../../../core/services/workspace-profile.service';
import { Permission } from '../../../../core/models/auth/permission.enum';
import { DemandeNavState } from '../../../../core/models/ravitaillement/demande-nav-state.model';
import { DemandeMateriel, DemandeMaterielSavedView, DemandeStatut } from '../../../../core/models/achats/demande-materiel.model';
import { FcfaPipe } from '../../../../shared/pipes/fcfa.pipe';
import { DsBadgeComponent } from '../../../../design-system/ui/ds-badge/ds-badge.component';
import { DsCardComponent } from '../../../../design-system/ui/ds-card/ds-card.component';
import { DsFilterPillComponent } from '../../../../design-system/ui/ds-filter-pill/ds-filter-pill.component';
import { DsDropdownMenuComponent } from '../../../../design-system/ui/ds-dropdown-menu/ds-dropdown-menu.component';
import { EmptyStateComponent } from '../../../../shared/ui/empty-state/empty-state.component';
import { ConfirmDialogService } from '../../../../shared/ui/confirm-dialog/confirm-dialog.service';
import { DeferredDeleteService } from '../../../../core/services/deferred-delete.service';
import { InfiniteScrollDirective } from '../../../../shared/directives/infinite-scroll.directive';
import { ScrollHintDirective } from '../../../../shared/directives/scroll-hint.directive';
import { PERIOD_PRESET_OPTIONS, PeriodPreset, localIso, periodPresetRange } from '../../../../core/utils/period.util';
import { statutBadge } from '../statut.util';

type Filters = DemandeMaterielSavedView['filters'];

/** One tab of the views row: a built-in view or one the user saved. */
interface ViewTab {
  id: string;
  label: string;
  saved: boolean;
}

interface BuiltinView {
  id: string;
  label: string;
  filters: Filters;
}

/** One day of the table: its rows, and (for who sees the amounts) their estimated total. */
interface DayGroup {
  date: string;
  label: string;
  rows: DemandeMateriel[];
  total: number;
}

const PAGE_SIZE = 30;

/** Tabs shown before the rest moves into the « … » menu (same as the Historique). */
const MAX_VISIBLE_TABS = 5;

const STATUTS: { value: DemandeStatut; label: string }[] = [
  { value: 'en_attente', label: 'En attente' },
  { value: 'validee', label: 'Validées' },
  { value: 'en_approvisionnement', label: 'En approvisionnement' },
  { value: 'cloturee', label: 'Clôturées' },
  { value: 'rejetee', label: 'Rejetées' },
];

/** Comparable form of a set of filters: empty values dropped. */
function normalize(filters: Filters): string {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(filters)) {
    if (value === undefined || value === null || value === '' || value === false) continue;
    out[key] = value;
  }
  return JSON.stringify(Object.keys(out).sort().map((key) => [key, out[key as keyof typeof out]]));
}

/**
 * « Demandes » — every request the caller may see. Same screen as the fuel Historique (views as tabs with their size and the
 * user's own saved views, filter pills, rows grouped by day, infinite scroll) so that someone who knows one knows the other.
 * A requester without wider rights only ever gets their own requests.
 */
@Component({
  selector: 'app-achats-demandes-liste',
  imports: [ApercuLinkDirective, RouterLink, DatePipe, NgTemplateOutlet, FcfaPipe, DsBadgeComponent, DsCardComponent, DsFilterPillComponent, DsDropdownMenuComponent, EmptyStateComponent, InfiniteScrollDirective, ScrollHintDirective],
  templateUrl: './demandes-liste.component.html',
  styleUrl: './demandes-liste.component.scss',
})
export class DemandesListeComponent implements OnInit {
  private readonly service = inject(DemandesService);
  private readonly workspace = inject(WorkspaceProfileService);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly deferredDelete = inject(DeferredDeleteService);
  protected readonly auth = inject(AuthService);

  protected readonly statutOptions = STATUTS;
  protected readonly periodOptions = PERIOD_PRESET_OPTIONS;
  protected readonly skeletonRows = Array.from({ length: 6 }, (_, i) => i);

  protected readonly rows = signal<DemandeMateriel[]>([]);
  protected readonly projets = signal<{ id: number; nom: string }[]>([]);
  protected readonly total = signal(0);
  protected readonly page = signal(1);
  protected readonly lastPage = signal(1);
  protected readonly loading = signal(true);
  protected readonly loadingMore = signal(false);
  protected readonly loadFailed = signal(false);
  protected readonly loadMoreFailed = signal(false);
  protected readonly hasMore = computed(() => this.page() < this.lastPage());
  private loadSeq = 0;

  protected readonly statut = signal<'' | DemandeStatut>('');
  protected readonly search = signal('');
  protected readonly projetId = signal<number | ''>('');
  protected readonly mine = signal(false);
  protected readonly from = signal('');
  protected readonly to = signal('');

  protected readonly canCreate = computed(() => this.auth.hasPermission(Permission.MaterielDemander));
  protected readonly canSeeAll = computed(() =>
    this.auth.hasAnyPermission([Permission.MaterielConsulter, Permission.MaterielValider, Permission.MaterielEstimer, Permission.MaterielApprovisionner]),
  );
  /** The total of a day is only meaningful (and only sent) to who sees the amounts. */
  protected readonly showPrices = computed(() => this.auth.hasPermission(Permission.MaterielPrix));

  protected badge = statutBadge;

  // ---- Views ----
  protected readonly activeViewId = signal<string | null>('toutes');
  protected readonly savingView = signal(false);
  /** Phone only (DC-29): the filter pills fold behind one « Filtres » button, as on the fuel Historique. */
  protected readonly filtersOpen = signal(false);
  protected readonly newViewLabel = signal('');
  protected readonly viewCounts = signal<Record<string, number>>({});
  private readonly viewsBeingDeleted = signal<ReadonlySet<string>>(new Set());

  private readonly builtinViews = computed<BuiltinView[]>(() => [
    { id: 'toutes', label: 'Toutes', filters: {} },
    ...(this.canSeeAll() && this.canCreate() ? [{ id: 'mes-demandes', label: 'Mes demandes', filters: { mine: true } }] : []),
    ...STATUTS.map((s) => ({ id: s.value, label: s.label, filters: { statut: s.value } })),
  ]);

  private readonly allTabs = computed<ViewTab[]>(() => [
    ...this.builtinViews().map((view) => ({ id: view.id, label: view.label, saved: false })),
    ...this.workspace
      .achatsDemandesSavedViews()
      .filter((view) => !this.viewsBeingDeleted().has(view.id))
      .map((view) => ({ id: view.id, label: view.label, saved: true })),
  ]);

  protected readonly visibleTabs = computed<ViewTab[]>(() => {
    const tabs = this.allTabs();
    if (tabs.length <= MAX_VISIBLE_TABS) return tabs;
    const head = tabs.slice(0, MAX_VISIBLE_TABS);
    const active = tabs.find((tab) => tab.id === this.activeViewId());
    return active && !head.includes(active) ? [...head.slice(0, MAX_VISIBLE_TABS - 1), active] : head;
  });

  protected readonly overflowTabs = computed<ViewTab[]>(() => this.allTabs().filter((tab) => !this.visibleTabs().includes(tab)));
  protected readonly activeView = computed(() => this.allTabs().find((tab) => tab.id === this.activeViewId()) ?? null);

  /** The filters applied now. */
  /** What the page of a request needs to walk through this list (« 4 sur 23 », ↑/↓): where it comes from, the view's name and its filters. */
  protected readonly detailState = computed<DemandeNavState>(() => {
    const query = Object.fromEntries(Object.entries(this.currentFilters()).filter(([, v]) => v !== undefined));
    return { from: 'achats-demandes', label: this.allTabs().find((v) => v.id === this.activeViewId())?.label ?? 'Demandes', query: query as DemandeNavState['query'] };
  });

  private readonly currentFilters = computed<Filters>(() => {
    const projet = this.projetId();

    return {
      statut: this.statut() || undefined,
      search: this.search().trim() || undefined,
      projet_id: projet === '' ? undefined : projet,
      mine: this.mine() || undefined,
      from: this.from() || undefined,
      to: this.to() || undefined,
    };
  });

  /** The active view's filters differ from what is applied now → « Filtres modifiés depuis la vue … ». */
  protected readonly viewDirty = computed(() => {
    const id = this.activeViewId();
    const view = id ? this.viewFilters(id) : null;
    return !!view && normalize(view) !== normalize(this.currentFilters());
  });

  protected readonly activeFilterCount = computed(
    () => (this.search().trim() ? 1 : 0) + (this.statut() ? 1 : 0) + (this.projetId() !== '' ? 1 : 0) + (this.from() || this.to() ? 1 : 0) + (this.mine() ? 1 : 0),
  );

  /** Active filters behind the phone « Filtres » button (the search box stays visible, so it is not counted). */
  protected readonly pillFilterCount = computed(() => this.activeFilterCount() - (this.search().trim() ? 1 : 0));

  protected readonly statutValue = computed(() => STATUTS.find((s) => s.value === this.statut())?.label ?? '');
  protected readonly projetValue = computed(() => this.projets().find((p) => p.id === this.projetId())?.nom ?? '');

  protected readonly periodValue = computed(() => {
    const from = this.from();
    const to = this.to();
    if (!from && !to) return '';
    const preset = this.activePeriodPreset();
    if (preset) return this.periodOptions.find((o) => o.value === preset)?.label ?? '';
    return `${from ? this.formatDay(from) : '…'} → ${to ? this.formatDay(to) : '…'}`;
  });

  protected readonly activePeriodPreset = computed<PeriodPreset | null>(
    () =>
      this.periodOptions.find((o) => {
        const range = periodPresetRange(o.value);
        return range.from === this.from() && range.to === this.to();
      })?.value ?? null,
  );

  /** Day sections: the rows are in date order (newest first). */
  protected readonly dayGroups = computed<DayGroup[]>(() => {
    const groups: DayGroup[] = [];
    for (const row of this.rows()) {
      const date = localIso(new Date(row.createdAt));
      let group = groups[groups.length - 1];
      if (!group || group.date !== date) {
        group = { date, label: this.dayLabel(date), rows: [], total: 0 };
        groups.push(group);
      }
      group.rows.push(row);
      group.total += row.totalReel ?? row.totalEstime ?? 0;
    }
    return groups;
  });

  protected readonly emptyState = computed(() => {
    if (this.activeFilterCount() > 0) {
      return { title: 'Aucune demande', message: 'Aucune demande ne correspond à ces filtres.', actionLabel: 'Effacer les filtres' as string | undefined };
    }
    return {
      title: 'Aucune demande',
      message: this.canCreate() && !this.canSeeAll() ? 'Vous n’avez encore fait aucune demande de matériel.' : 'Aucune demande de matériel pour le moment.',
      actionLabel: undefined as string | undefined,
    };
  });

  private readonly searchChanges = new Subject<string>();
  private readonly searchSubscription = this.searchChanges
    .pipe(debounceTime(250), distinctUntilChanged(), takeUntilDestroyed())
    .subscribe(() => this.applyChange());

  /** The tabs' numbers follow the set of views (a view saved or deleted, preferences loaded). */
  private readonly viewCountsEffect = effect(() => {
    this.allTabs();
    untracked(() => this.refreshViewCounts());
  });

  constructor() {
    inject(ApercuService)
      .changed$.pipe(takeUntilDestroyed())
      .subscribe(() => this.actualiser());
  }

  ngOnInit(): void {
    this.reload();
  }

  // ---- Loading ----

  private params(page: number): Record<string, unknown> {
    return { ...this.currentFilters(), page, per_page: PAGE_SIZE };
  }

  private reload(): void {
    const seq = ++this.loadSeq;
    this.loading.set(true);
    this.loadFailed.set(false);
    this.loadingMore.set(false);
    this.loadMoreFailed.set(false);
    this.service.list(this.params(1)).subscribe({
      next: (r) => {
        if (seq !== this.loadSeq) return;
        this.rows.set(r.data);
        this.projets.set(r.projets);
        this.total.set(r.meta.total);
        this.page.set(r.meta.current_page);
        this.lastPage.set(r.meta.last_page);
        this.loading.set(false);
      },
      error: () => {
        if (seq !== this.loadSeq) return;
        this.loading.set(false);
        this.loadFailed.set(true);
        this.rows.set([]);
        this.total.set(0);
      },
    });
  }

  /** After an action in the side panel: the same pages are read again, without blanking the list, so the place is kept. */
  private actualiser(): void {
    const seq = ++this.loadSeq;
    this.loadingMore.set(false);
    const pages = Array.from({ length: Math.max(this.page(), 1) }, (_, i) => this.service.list(this.params(i + 1)));
    forkJoin(pages).subscribe({
      next: (results) => {
        if (seq !== this.loadSeq) return;
        const last = results[results.length - 1];
        this.rows.set([...new Map(results.flatMap((r) => r.data).map((row) => [row.id, row])).values()]);
        this.total.set(last.meta.total);
        this.page.set(Math.min(last.meta.current_page, last.meta.last_page));
        this.lastPage.set(last.meta.last_page);
      },
      error: () => undefined,
    });
    this.refreshViewCounts();
  }

  /** Infinite scroll: appends the next page of the current selection when the sentinel under the table comes into view. */
  protected loadMore(): void {
    if (this.loading() || this.loadingMore() || !this.hasMore()) return;
    const seq = this.loadSeq;
    this.loadingMore.set(true);
    this.loadMoreFailed.set(false);
    this.service.list(this.params(this.page() + 1)).subscribe({
      next: (r) => {
        if (seq !== this.loadSeq) return;
        const known = new Set(this.rows().map((row) => row.id));
        this.rows.update((rows) => [...rows, ...r.data.filter((row) => !known.has(row.id))]);
        this.total.set(r.meta.total);
        this.page.set(r.meta.current_page);
        this.lastPage.set(r.meta.last_page);
        this.loadingMore.set(false);
      },
      error: () => {
        if (seq !== this.loadSeq) return;
        this.loadingMore.set(false);
        this.loadMoreFailed.set(true);
      },
    });
  }

  protected retry(): void {
    this.reload();
  }

  /** A filter changed by hand: the list starts again from the first page (the active tab stays, the banner says it was modified). */
  private applyChange(): void {
    this.reload();
  }

  // ---- Filters ----

  protected onSearch(value: string): void {
    this.search.set(value);
    this.searchChanges.next(value);
  }

  protected setStatut(value: '' | DemandeStatut): void {
    this.statut.set(value);
    this.applyChange();
  }

  protected setProjet(value: string): void {
    this.projetId.set(value === '' ? '' : Number(value));
    this.applyChange();
  }

  protected setPeriod(from: string, to: string): void {
    this.from.set(from);
    this.to.set(to);
    this.applyChange();
  }

  protected setPreset(preset: PeriodPreset): void {
    const { from, to } = periodPresetRange(preset);
    this.setPeriod(from, to);
  }

  protected clearFilters(): void {
    this.search.set('');
    this.statut.set('');
    this.projetId.set('');
    this.mine.set(false);
    this.from.set('');
    this.to.set('');
    this.activeViewId.set(this.matchingViewId() ?? 'toutes');
    this.reload();
  }

  // ---- Views ----

  private viewFilters(id: string): Filters | null {
    const builtin = this.builtinViews().find((view) => view.id === id);
    if (builtin) return builtin.filters;
    return this.workspace.achatsDemandesSavedViews().find((view) => view.id === id)?.filters ?? null;
  }

  private matchingViewId(): string | null {
    const current = normalize(this.currentFilters());
    return this.allTabs().find((tab) => {
      const filters = this.viewFilters(tab.id);
      return filters !== null && normalize(filters) === current;
    })?.id ?? null;
  }

  protected selectView(id: string): void {
    const filters = this.viewFilters(id);
    if (!filters) return;
    this.activeViewId.set(id);
    this.savingView.set(false);
    this.statut.set((filters.statut as DemandeStatut | undefined) ?? '');
    this.search.set(filters.search ?? '');
    this.projetId.set(filters.projet_id ?? '');
    this.mine.set(!!filters.mine);
    this.from.set(filters.from ?? '');
    this.to.set(filters.to ?? '');
    this.reload();
  }

  protected revertToView(): void {
    const id = this.activeViewId();
    if (id) this.selectView(id);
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
    const filters = Object.fromEntries(Object.entries(this.currentFilters()).filter(([, v]) => v !== undefined)) as Filters;
    const view: DemandeMaterielSavedView = { id: crypto.randomUUID(), label, filters };
    this.workspace.saveAchatsDemandesView(view).subscribe(() => {
      this.activeViewId.set(view.id);
      this.savingView.set(false);
    });
  }

  /** Same flow as the Historique's: confirmation, the tab leaves at once, the real deletion waits for the « Annuler » toast. */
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
    this.confirmDialog.confirm({ title: 'Supprimer la vue', message: `Supprimer la vue « ${view.label} » ?`, danger: true }).subscribe((confirmed) => {
      if (!confirmed) return;
      setHidden(true);
      this.deferredDelete.scheduleDeletion({
        key: `achats-demandes-views:${id}`,
        message: `Vue « ${view.label} » supprimée.`,
        delete$: () => this.workspace.deleteAchatsDemandesView(id),
        onUndo: () => setHidden(false),
        onDeleted: () => {
          setHidden(false);
          if (this.activeViewId() === id) this.activeViewId.set(this.matchingViewId());
        },
        onError: () => setHidden(false),
      });
    });
  }

  /** The numbers of the tabs: one call for the whole set (it also gives the count of each status), one for « Mes demandes », one per saved view. */
  private refreshViewCounts(): void {
    const tiny = (filters: Filters) => this.service.list({ ...filters, per_page: 1 }).pipe(catchError(() => of(null)));
    const saved = this.workspace.achatsDemandesSavedViews().filter((view) => !this.viewsBeingDeleted().has(view.id));
    const wantsMine = this.builtinViews().some((view) => view.id === 'mes-demandes');
    forkJoin({
      all: tiny({}),
      mine: wantsMine ? tiny({ mine: true }) : of(null),
      saved: saved.length > 0 ? forkJoin(saved.map((view) => tiny(view.filters).pipe(map((r) => [view.id, r?.meta.total] as const)))) : of([]),
    }).subscribe(({ all, mine, saved: savedCounts }) => {
      const counts: Record<string, number> = {};
      if (all) {
        counts['toutes'] = all.meta.total;
        for (const s of STATUTS) counts[s.value] = all.counts[s.value] ?? 0;
      }
      if (mine) counts['mes-demandes'] = mine.meta.total;
      for (const [id, total] of savedCounts) if (total !== undefined) counts[id] = total;
      this.viewCounts.set(counts);
    });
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
}

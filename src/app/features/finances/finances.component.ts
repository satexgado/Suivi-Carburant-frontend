import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { DsCardComponent } from '../../design-system/ui/ds-card/ds-card.component';
import { DsFilterPillComponent } from '../../design-system/ui/ds-filter-pill/ds-filter-pill.component';
import { DsFilterPopoverComponent } from '../../design-system/ui/ds-filter-popover/ds-filter-popover.component';
import { KpiTileComponent, KpiTone } from '../../shared/ui/kpi-tile/kpi-tile.component';
import { PreviewDrawerComponent } from '../../shared/ui/preview-drawer/preview-drawer.component';
import { downloadBlob } from '../../core/utils/download-blob.util';
import { FR_MONTHS, PERIOD_PRESETS, PeriodKey, PeriodSelection, localIso, resolvePeriod } from '../../core/utils/period.util';
import {
  FinanceDimension,
  FinanceGroup,
  FinanceLine,
  FinanceQuery,
  FinanceSortField,
  FinanceStatut,
  FinanceSummary,
} from '../../core/models/finances/finances.model';
import { ReferenceData, ReferenceDataOption } from '../../core/models/ravitaillement/reference-data.model';
import { ReferenceDataService } from '../ravitaillement/data/reference-data.service';
import { FinancesService } from './data/finances.service';
import { FinancesMonthlyChartComponent } from './monthly-chart/finances-monthly-chart.component';
import { FinancesBreakdownListComponent } from './breakdown/finances-breakdown-list.component';
import { FinancesTableComponent } from './table/finances-table.component';
import { FilterChip, FinancesFilterChipsComponent } from './filter-chips/finances-filter-chips.component';

const FR = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 });
const FR_1 = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 });

/** Rows asked per page of the table; the infinite scroll appends the next page as the reader nears the end. */
const PAGE_SIZE = 25;

const DIMENSIONS: { key: FinanceDimension; label: string; title: string }[] = [
  { key: 'projet', label: 'Projet', title: 'projet' },
  { key: 'site', label: 'Site', title: 'site' },
  { key: 'vehicule', label: 'Véhicule', title: 'véhicule' },
  { key: 'chauffeur', label: 'Chauffeur', title: 'chauffeur' },
  { key: 'motif', label: 'Motif', title: 'motif' },
];

const CARBURANTS = [
  { value: 'essence', label: 'Essence' },
  { value: 'gasoil', label: 'Gasoil' },
];

const STATUTS: { value: FinanceStatut; label: string }[] = [
  { value: 'validé', label: 'Validée' },
  { value: 'en_attente', label: 'En attente' },
];

/**
 * Finances (fuel spend) — reserved to `finances:read`, i.e. the administrator for now. Everything is computed by the server
 * for the period and filters chosen here: the figures and the months chart (GET /finances/summary), the breakdown by
 * projet / site / véhicule / chauffeur / motif (/repartition), the demandes table (/lignes, appended page after page by the
 * infinite scroll) and the CSV (/export). The validated amount is the spend, pending ones are shown apart and rejected ones
 * never appear. A click on a month, or on a row of the breakdown, narrows the whole page to it.
 */
@Component({
  selector: 'app-finances',
  imports: [
    NgTemplateOutlet,
    DsCardComponent,
    DsFilterPillComponent,
    DsFilterPopoverComponent,
    KpiTileComponent,
    PreviewDrawerComponent,
    FinancesMonthlyChartComponent,
    FinancesBreakdownListComponent,
    FinancesTableComponent,
    FinancesFilterChipsComponent,
  ],
  templateUrl: './finances.component.html',
  styleUrl: './finances.component.scss',
})
export class FinancesComponent {
  private readonly finances = inject(FinancesService);
  private readonly referenceDataService = inject(ReferenceDataService);

  protected readonly presets = PERIOD_PRESETS;
  protected readonly dimensions = DIMENSIONS;
  /** Placeholder rows of the breakdown while it loads (the real card shows the top 3). */
  protected readonly skeletonRows = [0, 1, 2];
  protected readonly carburants = CARBURANTS;
  protected readonly statuts = STATUTS;
  protected readonly today = localIso(new Date());
  protected readonly years = [new Date().getFullYear(), new Date().getFullYear() - 1];

  // ---- What the reader chose ----
  // « Toutes les dates » to begin with: the page opens on the whole history, the reader narrows it down from there.
  protected readonly period = signal<PeriodSelection>({ key: 'all' });
  protected readonly resolved = computed(() => resolvePeriod(this.period()));

  protected readonly search = signal('');
  protected readonly regionId = signal('');
  protected readonly siteId = signal('');
  protected readonly projetId = signal('');
  protected readonly motif = signal('');
  protected readonly typeCarburant = signal('');
  protected readonly statut = signal<FinanceStatut | ''>('');

  protected readonly dimension = signal<FinanceDimension>('projet');
  protected readonly sortField = signal<FinanceSortField>('date');
  protected readonly sortDirection = signal<'asc' | 'desc'>('desc');
  protected readonly drawerOpen = signal(false);

  private searchTimer: ReturnType<typeof setTimeout> | undefined;

  // ---- Reference lists (the same as the Saisie form's) ----
  protected readonly regions = signal<ReferenceDataOption[]>([]);
  private readonly sitesByRegion = signal<Record<number, ReferenceDataOption[]>>({});
  protected readonly projets = signal<ReferenceDataOption[]>([]);
  protected readonly motifs = signal<ReferenceDataOption[]>([]);

  /** The sites of the chosen region, else every site. */
  protected readonly siteOptions = computed(() => {
    const byRegion = this.sitesByRegion();
    const region = this.regionId();
    const sites = region ? (byRegion[Number(region)] ?? []) : Object.values(byRegion).flat();

    return [...sites].sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
  });

  // ---- What the server answered ----
  protected readonly summary = signal<FinanceSummary | null>(null);
  protected readonly summaryLoading = signal(true);
  /** The last request for the figures failed (the global interceptor already told why): the tiles say so and offer a retry. */
  protected readonly summaryFailed = signal(false);
  protected readonly groups = signal<FinanceGroup[]>([]);
  protected readonly groupsLoading = signal(true);
  protected readonly groupsFailed = signal(false);
  /** The dimension the groups on screen belong to: another one is cleared at once rather than shown dimmed. */
  private groupsDimension: FinanceDimension | null = null;
  protected readonly lines = signal<FinanceLine[]>([]);
  protected readonly totals = signal<{ count: number; montant: number; litres: number } | null>(null);
  protected readonly linesLoading = signal(false);
  protected readonly linesFailed = signal(false);
  /** The closest plate / name when the search found nothing (from the first page of the table). */
  protected readonly didYouMean = signal<{ label: string; search: string } | null>(null);
  protected readonly exporting = signal(false);
  private readonly linesPage = signal(0);
  private readonly linesLastPage = signal(1);

  // Answers of requests that were superseded (another period, filter or sort chosen meanwhile) are dropped.
  private summaryGeneration = 0;
  private groupsGeneration = 0;
  private linesGeneration = 0;

  protected readonly linesHasMore = computed(() => this.linesPage() < this.linesLastPage());

  /** No figures yet and none failed: the tiles are shimmering bars. */
  protected readonly kpisLoading = computed(() => this.summary() === null && !this.summaryFailed());
  /** Data is on screen while newer data loads — dimmed, never emptied. */
  protected readonly summaryRefreshing = computed(() => this.summaryLoading() && this.summary() !== null);
  protected readonly groupsRefreshing = computed(() => this.groupsLoading() && this.groups().length > 0);
  /**
   * Something the reader asked for is on its way (first load or a new period / filter / sort): drives the thin progress bar.
   * The next pages of the infinite scroll are not counted: the table says so itself, at its foot.
   */
  protected readonly working = computed(() => this.summaryLoading() || this.groupsLoading() || (this.linesLoading() && this.lines().length === 0));

  protected readonly query = computed<FinanceQuery>(() => {
    const period = this.resolved();

    return {
      search: this.search(),
      regionId: this.regionId(),
      siteId: this.siteId(),
      projetId: this.projetId(),
      motif: this.motif(),
      typeCarburant: this.typeCarburant(),
      statut: this.statut(),
      dateFrom: period.from,
      dateTo: period.to,
      prevFrom: period.prevFrom,
      prevTo: period.prevTo,
    };
  });

  protected readonly periodLabel = computed(() => {
    const summary = this.summary();
    const resolved = this.resolved();
    // « Toutes les dates » starts where the data does, which only the server knows.
    if (this.period().key === 'all' && summary) {
      const [year, month] = summary.period.from.split('-').map(Number);

      return `${resolved.label} · depuis ${FR_MONTHS[month - 1]} ${year}`;
    }

    return resolved.label;
  });

  protected readonly exportLabel = computed(() => {
    const count = this.totals()?.count;

    return count === undefined ? 'Exporter' : `Exporter · ${FR.format(count)} ligne${count > 1 ? 's' : ''}`;
  });

  protected readonly kpis = computed<{ label: string; value: string; unit: string; sub: string; tone: KpiTone }[]>(() => {
    const summary = this.summary();
    if (!summary) {
      // Not known (yet): while loading the tiles show bars instead; after a failure they say the figure is unavailable.
      return ['Dépense validée', 'Litres', 'Coût au km', 'Demandes', 'En attente'].map((label) => ({ label, value: '—', unit: '', sub: 'indisponible', tone: 'neutral' as const }));
    }

    const k = summary.kpis;
    const variation = k.variationPct === null ? 'sur la période' : `${k.variationPct > 0 ? '+' : k.variationPct < 0 ? '−' : ''}${Math.abs(k.variationPct)} % vs ${this.resolved().prevLabel}`;

    return [
      { label: 'Dépense validée', value: FR.format(k.depenseValidee), unit: 'FCFA', sub: variation, tone: 'neutral' },
      { label: 'Litres', value: FR.format(k.litres), unit: 'L', sub: `prix moyen ${k.prixMoyen === null ? '—' : FR.format(k.prixMoyen)} FCFA/L`, tone: 'neutral' },
      {
        label: 'Coût au km',
        value: k.coutKm === null ? '—' : k.coutKm >= 10 ? FR.format(k.coutKm) : FR_1.format(k.coutKm),
        unit: 'FCFA/km',
        sub: k.kmParcourus > 0 ? `${FR.format(k.kmParcourus)} km parcourus` : 'non calculable',
        tone: 'neutral',
      },
      {
        label: 'Demandes',
        value: String(k.demandes),
        unit: '',
        sub: k.auDessusPlafond > 0 ? `${k.auDessusPlafond} au-dessus du plafond` : 'aucune au-dessus du plafond',
        tone: 'neutral',
      },
      {
        label: 'En attente',
        value: FR.format(k.enAttenteMontant),
        unit: 'FCFA',
        sub: `${k.enAttenteCount} demande${k.enAttenteCount > 1 ? 's' : ''} à valider`,
        tone: k.enAttenteCount > 0 ? 'warning' : 'neutral',
      },
    ];
  });

  protected readonly plafond = computed(() => this.summary()?.kpis.plafond ?? 0);
  protected readonly topGroups = computed(() => this.groups().slice(0, 3));
  protected readonly dimensionTitle = computed(() => DIMENSIONS.find((d) => d.key === this.dimension())?.title ?? '');
  protected readonly spentText = computed(() => `${FR.format(this.summary()?.kpis.depenseValidee ?? 0)} FCFA`);

  protected readonly activeFilterCount = computed(() => [this.regionId(), this.siteId(), this.projetId(), this.motif(), this.typeCarburant(), this.statut()].filter(Boolean).length);

  protected readonly chips = computed<FilterChip[]>(() => {
    const name = (options: ReferenceDataOption[], id: string) => options.find((o) => String(o.id) === id)?.nom ?? id;
    const sites = Object.values(this.sitesByRegion()).flat();
    const chips: FilterChip[] = [];

    if (this.regionId()) chips.push({ key: 'region', label: `Région : ${name(this.regions(), this.regionId())}` });
    if (this.siteId()) chips.push({ key: 'site', label: `Site : ${name(sites, this.siteId())}` });
    if (this.projetId()) chips.push({ key: 'projet', label: `Projet : ${name(this.projets(), this.projetId())}` });
    if (this.motif()) chips.push({ key: 'motif', label: `Motif : ${this.motif()}` });
    if (this.typeCarburant()) chips.push({ key: 'carburant', label: `Carburant : ${CARBURANTS.find((c) => c.value === this.typeCarburant())?.label}` });
    if (this.statut()) chips.push({ key: 'statut', label: `Statut : ${STATUTS.find((s) => s.value === this.statut())?.label}` });
    if (this.search()) chips.push({ key: 'search', label: `Recherche : ${this.search()}` });

    return chips;
  });

  // ---- Period popover ----
  protected readonly periodKey = computed<PeriodKey>(() => this.period().key);
  protected readonly isPreciseMonth = computed(() => this.period().key === 'ym');
  protected readonly isCustom = computed(() => this.period().key === 'custom');
  /** The year of a precise month / whole year; empty (« Année » placeholder) for every other period, so the selector never suggests a year that is not applied. */
  protected readonly yearValue = computed(() => (this.period().key === 'ym' ? String(this.period().year ?? new Date().getFullYear()) : ''));
  protected readonly monthValue = computed(() => (this.period().key === 'ym' && this.period().month !== null && this.period().month !== undefined ? String(this.period().month) : ''));
  protected readonly monthOptions = computed(() => {
    const year = Number(this.yearValue()) || new Date().getFullYear();
    const last = year === new Date().getFullYear() ? new Date().getMonth() : 11;

    return FR_MONTHS.slice(0, last + 1).map((label, value) => ({ value: String(value), label: label.charAt(0).toUpperCase() + label.slice(1) }));
  });
  protected readonly fromValue = computed(() => (this.isCustom() ? (this.period().from ?? '') : (this.resolved().from ?? '')));
  protected readonly toValue = computed(() => (this.isCustom() ? (this.period().to ?? '') : this.period().key === 'all' ? '' : this.resolved().to));

  constructor() {
    this.referenceDataService.get().subscribe({
      next: (data: ReferenceData) => {
        this.regions.set(data.regions);
        this.sitesByRegion.set(data.sitesByRegion);
        this.projets.set(data.projets);
        this.motifs.set(data.motifs);
      },
      error: () => {},
    });

    // One effect per answer: a change of period or filter reloads all three, a change of dimension only the breakdown, a
    // change of sort only the table.
    effect(() => {
      const query = this.query();
      untracked(() => this.loadSummary(query));
    });
    effect(() => {
      const query = this.query();
      const dimension = this.dimension();
      untracked(() => this.loadGroups(query, dimension));
    });
    effect(() => {
      this.query();
      this.sortField();
      this.sortDirection();
      untracked(() => this.restartLines());
    });
  }

  // ---- Loading ----

  private loadSummary(query: FinanceQuery): void {
    const generation = ++this.summaryGeneration;
    this.summaryLoading.set(true);
    this.summaryFailed.set(false);
    this.finances.summary(query).subscribe({
      next: (summary) => {
        if (generation !== this.summaryGeneration) return;
        this.summary.set(summary);
        this.summaryLoading.set(false);
      },
      error: () => {
        if (generation !== this.summaryGeneration) return;
        // The figures on screen belong to another period: they must not pass for this one's.
        this.summary.set(null);
        this.summaryLoading.set(false);
        this.summaryFailed.set(true);
      },
    });
  }

  private loadGroups(query: FinanceQuery, dimension: FinanceDimension): void {
    const generation = ++this.groupsGeneration;
    this.groupsLoading.set(true);
    this.groupsFailed.set(false);
    // Rows of another dimension would read as this one's, dimmed: clear them, the skeleton takes their place.
    if (this.groupsDimension !== dimension) {
      this.groups.set([]);
    }
    this.finances.repartition(query, dimension).subscribe({
      next: (result) => {
        if (generation !== this.groupsGeneration) return;
        this.groups.set(result.groups);
        this.groupsDimension = dimension;
        this.groupsLoading.set(false);
      },
      error: () => {
        if (generation !== this.groupsGeneration) return;
        this.groups.set([]);
        this.groupsLoading.set(false);
        this.groupsFailed.set(true);
      },
    });
  }

  protected retrySummary(): void {
    this.loadSummary(this.query());
  }

  protected retryGroups(): void {
    this.loadGroups(this.query(), this.dimension());
  }

  /** Empties the table and loads its first page (period, filter or sort changed). */
  private restartLines(): void {
    this.linesGeneration++;
    this.lines.set([]);
    this.totals.set(null);
    this.linesPage.set(0);
    this.linesLastPage.set(1);
    this.linesFailed.set(false);
    this.linesLoading.set(false);
    this.didYouMean.set(null);
    this.fetchNextLines();
  }

  /** The infinite scroll reached the end of what is loaded. */
  protected loadMoreLines(): void {
    if (!this.linesLoading() && this.linesHasMore() && !this.linesFailed()) {
      this.fetchNextLines();
    }
  }

  protected retryLines(): void {
    this.linesFailed.set(false);
    this.fetchNextLines();
  }

  private fetchNextLines(): void {
    const generation = this.linesGeneration;
    this.linesLoading.set(true);
    this.finances.lignes(this.query(), this.linesPage() + 1, PAGE_SIZE, this.sortField(), this.sortDirection()).subscribe({
      next: (page) => {
        if (generation !== this.linesGeneration) return;
        this.lines.update((lines) => [...lines, ...page.data]);
        this.linesPage.set(page.meta.current_page);
        this.linesLastPage.set(page.meta.last_page);
        this.totals.set(page.totals);
        this.didYouMean.set(page.meta.didYouMean ?? null);
        this.linesLoading.set(false);
      },
      error: () => {
        if (generation !== this.linesGeneration) return;
        this.linesLoading.set(false);
        this.linesFailed.set(true);
      },
    });
  }

  // ---- Period ----

  protected setPreset(key: PeriodKey, pill: { close(): void }): void {
    this.period.set({ key });
    pill.close();
  }

  protected setYear(value: string): void {
    // « Année » (the empty choice): no year, hence no month either — back to the whole history.
    if (value === '') {
      this.period.set({ key: 'all' });
      return;
    }

    const year = Number(value);
    const month = this.period().key === 'ym' ? this.period().month : null;
    // A month of the current year that is still to come does not exist yet: fall back to the whole year.
    const valid = month !== null && month !== undefined && (year < new Date().getFullYear() || month <= new Date().getMonth());
    this.period.set({ key: 'ym', year, month: valid ? month : null });
  }

  protected setMonth(value: string): void {
    this.period.set({ key: 'ym', year: Number(this.yearValue()), month: value === '' ? null : Number(value) });
  }

  protected setFrom(value: string): void {
    this.period.set({ key: 'custom', from: value, to: this.toValue() });
  }

  protected setTo(value: string): void {
    this.period.set({ key: 'custom', from: this.fromValue(), to: value });
  }

  /** A click on a month of the chart shows that month alone. */
  protected showMonth(selection: { year: number; month: number }): void {
    this.period.set({ key: 'ym', year: selection.year, month: selection.month });
  }

  // ---- Filters ----

  /**
   * Typing waits 250 ms after the last key, like the Historique — and here it matters more: each change of search reloads
   * three endpoints (≈ 7 queries), and two of them share the `analyze` rate limit (120 per minute, the dashboard's too), so one
   * request per keystroke would soon get answers refused. Do not "simplify" this into an immediate search.
   */
  protected onSearch(value: string): void {
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => this.search.set(value.trim()), 250);
  }

  /** Enter applies at once, as in the Historique: a deliberate action is one request, there is nothing to wait for. */
  protected submitSearch(value: string): void {
    clearTimeout(this.searchTimer);
    this.search.set(value.trim());
  }

  /** « Vouliez-vous dire … ? » accepted. */
  protected applySuggestion(search: string): void {
    clearTimeout(this.searchTimer);
    this.search.set(search);
  }

  protected setRegion(value: string): void {
    this.regionId.set(value);
    // A site of another region no longer applies.
    if (this.siteId() && !this.siteOptions().some((site) => String(site.id) === this.siteId())) {
      this.siteId.set('');
    }
  }

  protected clearFilters(): void {
    this.regionId.set('');
    this.siteId.set('');
    this.projetId.set('');
    this.motif.set('');
    this.typeCarburant.set('');
    this.statut.set('');
  }

  protected clearAll(): void {
    this.clearFilters();
    clearTimeout(this.searchTimer);
    this.search.set('');
  }

  protected removeChip(key: string): void {
    switch (key) {
      case 'region':
        this.regionId.set('');
        this.siteId.set('');
        break;
      case 'site':
        this.siteId.set('');
        break;
      case 'projet':
        this.projetId.set('');
        break;
      case 'motif':
        this.motif.set('');
        break;
      case 'carburant':
        this.typeCarburant.set('');
        break;
      case 'statut':
        this.statut.set('');
        break;
      default:
        this.search.set('');
    }
  }

  // ---- Breakdown ----

  protected readonly isGroupActive = (group: FinanceGroup): boolean => {
    switch (this.dimension()) {
      case 'projet':
        return this.projetId() === String(group.key);
      case 'site':
        return this.siteId() === String(group.key);
      case 'motif':
        return this.motif() === group.name;
      default:
        return this.search() === group.name;
    }
  };

  /** Applies the row as a filter of the page, or removes it when it already is (as in the maquette). */
  protected applyGroup(group: FinanceGroup): void {
    const active = this.isGroupActive(group);

    switch (this.dimension()) {
      case 'projet':
        this.projetId.set(active ? '' : String(group.key));
        break;
      case 'site':
        this.siteId.set(active ? '' : String(group.key));
        if (!active && group.regionId) this.regionId.set(String(group.regionId));
        break;
      case 'motif':
        this.motif.set(active ? '' : group.name);
        break;
      default:
        // A plate or a driver: it goes in the search box, where the reader sees it and can clear it.
        this.search.set(active ? '' : group.name);
    }
  }

  protected openDrawer(): void {
    this.drawerOpen.set(true);
  }

  // ---- Table ----

  protected sortBy(field: FinanceSortField): void {
    if (this.sortField() === field) {
      this.sortDirection.update((direction) => (direction === 'desc' ? 'asc' : 'desc'));
    } else {
      this.sortField.set(field);
      this.sortDirection.set('desc');
    }
  }

  // ---- Export ----

  protected exportCsv(): void {
    if (this.exporting()) return;

    const query = this.query();
    const period = this.summary()?.period;
    const name = `finances_${period?.from ?? query.dateFrom ?? 'debut'}_${period?.to ?? query.dateTo}.csv`;

    this.exporting.set(true);
    this.finances.export(query).subscribe({
      next: (blob) => {
        downloadBlob(blob, name);
        this.exporting.set(false);
      },
      // The global interceptor already shows the server's sentence (« trop pour un seul export… »).
      error: () => this.exporting.set(false),
    });
  }
}

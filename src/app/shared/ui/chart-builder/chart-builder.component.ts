import { Component, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormArray, FormControl, FormGroup, NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import {
  CHART_TYPE_ICONS,
  CHART_TYPE_LABELS,
  ChartFilterTypeConfig,
  ChartFormData,
  ChartFormDataset,
  ChartFormFilter,
  ChartOption,
  ChartSortDirection,
  ChartType,
} from '../../../core/models/common/chart.model';
import { parseYearRange, yearRangeValidator } from './year-range.util';
import { periodRangeValidator } from './period-range.validator';
import { PeriodPillComponent } from '../period-pill/period-pill.component';
import { PeriodSelection, parseIso, periodSelectionToRange, rangeToPeriodSelection } from '../../../core/utils/period.util';
import { DsBadgeComponent } from '../../../design-system/ui/ds-badge/ds-badge.component';
import { HelpTooltipComponent } from '../help-tooltip/help-tooltip.component';
import { ConfirmDialogService } from '../confirm-dialog/confirm-dialog.service';

type FilterGroup = FormGroup<{
  type: FormControl<string>;
  value: FormControl<string | string[]>;
}>;

type DatasetGroup = FormGroup<{
  libelle: FormControl<string>;
  couleur: FormControl<string>;
  chartType: FormControl<ChartType>;
  filters: FormArray<FilterGroup>;
  sort: FormControl<ChartSortDirection | ''>;
  limit: FormControl<string>;
}>;

/**
 * Config-form half of the generic chart-builder module (ported from the
 * legacy `design/analyse-entrant` "courrier entrant" dashboard's
 * ChoosingComponent). Purely presentational — no HTTP, no domain knowledge.
 * The consumer supplies every selectable vocabulary (metrics/dimensions/
 * filter types, with any async option lists already resolved) and receives
 * the built query via `submitted`.
 */
@Component({
  selector: 'app-chart-builder',
  imports: [ReactiveFormsModule, DsBadgeComponent, HelpTooltipComponent, PeriodPillComponent],
  templateUrl: './chart-builder.component.html',
  styleUrl: './chart-builder.component.scss',
})
export class ChartBuilderComponent implements OnInit {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly confirmDialog = inject(ConfirmDialogService);

  metrics = input.required<ChartOption[]>();
  dimensions = input.required<ChartOption[]>();
  /** Metric key -> allowed dimension values (mirrors MetricCatalog.php's `allowedDimensions`). Optional — when empty/unset, every dimension is offered for every metric (no constraint). */
  dimensionsByMetric = input<Record<string, string[]>>({});
  filterTypes = input<ChartFilterTypeConfig[]>([]);
  /** Metric key -> filter types that actually apply to it (mirrors FilterApplier.php). Optional — when empty/unset, every filter type is offered for every metric. */
  filterTypesByMetric = input<Record<string, string[]>>({});
  /** Metric key -> (dimension or filter value -> label), for the words that change with what the metric measures (« Type » is a type d'anomalie or a type de véhicule). */
  dimensionLabelsByMetric = input<Record<string, Record<string, string>>>({});
  filterLabelsByMetric = input<Record<string, Record<string, string>>>({});
  chartTypes = input<ChartType[]>(['bar', 'line', 'scatter']);
  initialValue = input<ChartFormData | null>(null);

  submitted = output<ChartFormData>();

  protected readonly form = this.fb.group({
    metric: this.fb.control('', Validators.required),
    qualite: this.fb.control('', Validators.required),
    chartType: this.fb.control<ChartType>('bar', Validators.required),
    datasets: this.fb.array<DatasetGroup>([]),
  });

  /** Which series cards are expanded — tracked by FormGroup identity, not index, so it survives add/remove without shifting onto the wrong card. */
  protected readonly expandedDatasets = signal<Set<DatasetGroup>>(new Set());

  /** Which multiselect filters have their checkbox list open — same identity-based pattern as expandedDatasets. */
  protected readonly expandedFilterValues = signal<Set<FilterGroup>>(new Set());

  private readonly metricValue = toSignal(this.form.controls.metric.valueChanges, { initialValue: this.form.controls.metric.value });

  /** Dimensions valid for the currently selected metric — every dimension when the metric has no entry in dimensionsByMetric (unconstrained). */
  protected readonly availableDimensions = computed(() => {
    const allowed = this.dimensionsByMetric()[this.metricValue()];
    const labels = this.dimensionLabelsByMetric()[this.metricValue()] ?? {};
    return this.dimensions()
      .filter((d) => !allowed || allowed.includes(d.value))
      .map((d) => (labels[d.value] ? { ...d, label: labels[d.value] } : d));
  });

  /** Filter types that have an effect for the currently selected metric — the filter selects only offer these (a filter the server would ignore is never proposed). */
  protected readonly availableFilterTypes = computed(() => {
    const allowed = this.filterTypesByMetric()[this.metricValue()];
    const labels = this.filterLabelsByMetric()[this.metricValue()] ?? {};
    return this.filterTypes()
      .filter((f) => !allowed || allowed.includes(f.value))
      .map((f) => (labels[f.value] ? { ...f, label: labels[f.value] } : f));
  });

  /** Set when picking a metric dropped filters that do not apply to it, so the removal is never silent. */
  protected readonly removedFiltersNotice = signal<string | null>(null);

  ngOnInit(): void {
    const initial = this.initialValue();
    if (initial) {
      this.seedFrom(initial);
    } else {
      this.addDataset();
    }

    // Dimension and filter choices depend on the metric — clear what stops being valid for the newly picked metric.
    // (The seeded value above was emitted before this subscription, so every emission here is a real change.)
    this.form.controls.metric.valueChanges.subscribe(() => {
      const qualite = this.form.controls.qualite;
      if (qualite.value && !this.availableDimensions().some((d) => d.value === qualite.value)) {
        qualite.setValue('');
      }
      this.dropInapplicableFilters();
    });
  }

  /** Removes, in every series, the filters whose type has no effect for the selected metric, and says so. */
  private dropInapplicableFilters(): number {
    const allowed = this.availableFilterTypes().map((f) => f.value);
    let removed = 0;
    this.datasets.controls.forEach((dataset) => {
      const filters = this.filtersOf(dataset);
      for (let i = filters.length - 1; i >= 0; i--) {
        if (!allowed.includes(filters.at(i).controls.type.value)) {
          filters.removeAt(i);
          removed++;
        }
      }
    });
    this.removedFiltersNotice.set(removed > 0 ? `${removed} filtre${removed > 1 ? 's' : ''} retiré${removed > 1 ? 's' : ''} : sans effet pour cette métrique.` : null);
    return removed;
  }

  protected get datasets(): FormArray<DatasetGroup> {
    return this.form.controls.datasets;
  }

  protected filtersOf(dataset: DatasetGroup): FormArray<FilterGroup> {
    return dataset.controls.filters;
  }

  protected chartTypeLabel(type: ChartType): string {
    return CHART_TYPE_LABELS[type] ?? type;
  }

  protected chartTypeIcon(type: ChartType): string {
    return CHART_TYPE_ICONS[type] ?? '';
  }

  protected setDefaultChartType(type: ChartType): void {
    this.form.controls.chartType.setValue(type);
  }

  protected datasetBodyId(index: number): string {
    return `dataset-body-${index}`;
  }

  protected isExpanded(dataset: DatasetGroup): boolean {
    return this.expandedDatasets().has(dataset);
  }

  protected toggleExpanded(dataset: DatasetGroup): void {
    const next = new Set(this.expandedDatasets());
    if (next.has(dataset)) {
      next.delete(dataset);
    } else {
      next.add(dataset);
    }
    this.expandedDatasets.set(next);
  }

  /** New series start expanded — the user just added it and needs to fill it in. */
  protected addDataset(): void {
    const dataset = this.buildDatasetGroup('', '#244ec9', this.chartTypes()[0] ?? 'bar', []);
    this.filtersOf(dataset).push(this.createFilter());
    this.datasets.push(dataset);
    this.setExpanded(dataset, true);
  }

  protected duplicateDataset(dataset: DatasetGroup): void {
    const raw = dataset.getRawValue();
    const clone = this.buildDatasetGroup(
      raw.libelle ? `${raw.libelle} (copie)` : '',
      raw.couleur,
      raw.chartType,
      raw.filters,
      raw.sort,
      raw.limit
    );
    this.datasets.push(clone);
    this.setExpanded(clone, true);
  }

  protected removeDataset(dataset: DatasetGroup, index: number): void {
    this.confirmDialog
      .confirm({ title: 'Supprimer la série', message: 'Supprimer cette série ?', danger: true })
      .subscribe((confirmed) => {
        if (!confirmed) return;
        this.datasets.removeAt(index);
        this.setExpanded(dataset, false);
      });
  }

  protected addFilter(dataset: DatasetGroup): void {
    this.filtersOf(dataset).push(this.createFilter());
  }

  protected removeFilter(dataset: DatasetGroup, index: number): void {
    this.confirmDialog
      .confirm({ title: 'Supprimer le filtre', message: 'Supprimer ce filtre ?', danger: true })
      .subscribe((confirmed) => {
        if (!confirmed) return;
        this.filtersOf(dataset).removeAt(index);
      });
  }

  protected filterKindOf(filterType: string): 'yearRange' | 'multiselect' | 'period' | undefined {
    return this.filterTypes().find((f) => f.value === filterType)?.kind;
  }

  /** The types the select of a filter row offers: a legacy type (kept so an old report still opens) only on the row that already has it. */
  protected offeredFilterTypes(filter: FilterGroup): ChartFilterTypeConfig[] {
    return this.availableFilterTypes().filter((f) => !f.legacy || f.value === filter.controls.type.value);
  }

  /** What the period pill shows for a filter's [from, to] (a whole year or month reads as such). */
  protected periodSelectionOf(filter: FilterGroup): PeriodSelection {
    const [from, to] = this.periodValue(filter);
    return rangeToPeriodSelection(from, to);
  }

  protected onPeriodChange(filter: FilterGroup, selection: PeriodSelection): void {
    filter.controls.value.setValue(periodSelectionToRange(selection));
    filter.controls.value.markAsTouched();
  }

  /** « du 1 janv. 2026 au 31 déc. 2026 », « depuis le … », « jusqu'au … », or a prompt when nothing is chosen. */
  protected periodText(filter: FilterGroup): string {
    const [from, to] = this.periodValue(filter);
    const day = (iso: string) => parseIso(iso)?.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }) ?? iso;
    if (from && to) {
      return `du ${day(from)} au ${day(to)}`;
    }
    return from ? `depuis le ${day(from)}` : to ? `jusqu'au ${day(to)}` : 'Aucune période choisie';
  }

  private periodValue(filter: FilterGroup): [string, string] {
    const value = filter.controls.value.value;
    return Array.isArray(value) ? [value[0] ?? '', value[1] ?? ''] : ['', ''];
  }

  /** The message under an invalid filter value, specific to what that kind of value needs. */
  protected filterErrorText(filter: FilterGroup): string {
    const errors = filter.controls.value.errors ?? {};
    if (this.filterKindOf(filter.controls.type.value) === 'period') {
      return errors['periodOrder'] ? 'La première date doit précéder la dernière.' : 'Choisissez une période (au moins une date).';
    }
    return 'Valeur de filtre invalide.';
  }

  protected optionsFor(filterType: string): ChartOption[] {
    return this.filterTypes().find((f) => f.value === filterType)?.options ?? [];
  }

  protected isFilterValuesExpanded(filter: FilterGroup): boolean {
    return this.expandedFilterValues().has(filter);
  }

  protected toggleFilterValues(filter: FilterGroup): void {
    const next = new Set(this.expandedFilterValues());
    if (next.has(filter)) {
      next.delete(filter);
    } else {
      next.add(filter);
    }
    this.expandedFilterValues.set(next);
  }

  protected isOptionSelected(filter: FilterGroup, value: string): boolean {
    const current = filter.controls.value.value;
    return Array.isArray(current) && current.includes(value);
  }

  protected toggleOption(filter: FilterGroup, value: string): void {
    const current = filter.controls.value.value;
    const values = Array.isArray(current) ? current : [];
    const next = values.includes(value) ? values.filter((v) => v !== value) : [...values, value];
    filter.controls.value.setValue(next);
  }

  /** Selected multiselect values resolved to their human-readable labels, for the toggle summary and chips. */
  protected selectedOptionLabels(filter: FilterGroup): string[] {
    const current = filter.controls.value.value;
    if (!Array.isArray(current)) {
      return [];
    }
    const options = this.optionsFor(filter.controls.type.value);
    return current.map((v) => options.find((o) => o.value === v)?.label ?? v);
  }

  /** One-line "type : valeurs" summary for a filter — shown in the collapsed card's meta line. */
  protected filterSummary(filter: FilterGroup): string {
    const type = filter.controls.type.value;
    const label = this.filterTypes().find((f) => f.value === type)?.label ?? type;
    if (this.filterKindOf(type) === 'yearRange') {
      const value = filter.controls.value.value;
      return `${label} : ${typeof value === 'string' && value ? value : '—'}`;
    }
    if (this.filterKindOf(type) === 'period') {
      return `${label} : ${this.periodText(filter)}`;
    }
    const labels = this.selectedOptionLabels(filter);
    return `${label} : ${labels.length ? labels.join(', ') : '—'}`;
  }

  /** Filter-value control shape depends on the sibling `type` control's kind — reset + revalidate on change. */
  protected onFilterTypeChange(filterGroup: FilterGroup, filterType: string): void {
    const kind = this.filterKindOf(filterType);
    filterGroup.controls.value.setValue(this.emptyValueOf(kind));
    this.setFilterValidators(filterGroup, kind);
  }

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const raw = this.form.getRawValue();
    const datasets: ChartFormDataset[] = raw.datasets.map((d) => ({
      libelle: d.libelle,
      couleur: d.couleur,
      chartType: d.chartType,
      filters: d.filters.map((f): ChartFormFilter => ({
        type: f.type,
        value: this.filterKindOf(f.type) === 'yearRange' ? parseYearRange(f.value as string) ?? [] : (f.value as string[]),
      })),
      sort: d.sort || null,
      limit: d.limit ? Number(d.limit) : null,
    }));

    this.removedFiltersNotice.set(null);
    this.submitted.emit({ metric: raw.metric, qualite: raw.qualite, chartType: raw.chartType, datasets });
  }

  private setExpanded(dataset: DatasetGroup, expanded: boolean): void {
    const next = new Set(this.expandedDatasets());
    expanded ? next.add(dataset) : next.delete(dataset);
    this.expandedDatasets.set(next);
  }

  private buildDatasetGroup(
    libelle: string,
    couleur: string,
    chartType: ChartType,
    filters: { type: string; value: string | string[] }[],
    sort: ChartSortDirection | '' = '',
    limit: string = ''
  ): DatasetGroup {
    const group = this.fb.group({
      libelle: this.fb.control(libelle),
      couleur: this.fb.control(couleur, Validators.required),
      chartType: this.fb.control<ChartType>(chartType, Validators.required),
      filters: this.fb.array<FilterGroup>([]),
      sort: this.fb.control<ChartSortDirection | ''>(sort),
      limit: this.fb.control(limit),
    });
    filters.forEach((filter) => group.controls.filters.push(this.buildFilterGroup(filter.type, filter.value)));
    return group;
  }

  private createFilter(): FilterGroup {
    const firstType = this.availableFilterTypes().find((f) => !f.legacy)?.value ?? '';
    return this.buildFilterGroup(firstType, this.emptyValueOf(this.filterKindOf(firstType)));
  }

  /** What a filter holds before anything is chosen, by the kind of value it takes. */
  private emptyValueOf(kind: 'yearRange' | 'multiselect' | 'period' | undefined): string | string[] {
    return kind === 'multiselect' ? [] : kind === 'period' ? ['', ''] : '';
  }

  private buildFilterGroup(type: string, value: string | string[]): FilterGroup {
    const kind = this.filterKindOf(type);
    const group = this.fb.group({
      type: this.fb.control(type, Validators.required),
      value: this.fb.control<string | string[]>(value),
    });
    this.setFilterValidators(group, kind);
    this.watchFilterType(group);
    return group;
  }

  /** Resets + revalidates the value control whenever the filter's type changes, since its shape depends on the type's kind. */
  private watchFilterType(group: FilterGroup): void {
    group.controls.type.valueChanges.subscribe((type) => this.onFilterTypeChange(group, type));
  }

  private setFilterValidators(filterGroup: FilterGroup, kind: 'yearRange' | 'multiselect' | 'period' | undefined): void {
    const valueControl = filterGroup.controls.value;
    valueControl.clearValidators();
    valueControl.addValidators(kind === 'yearRange' ? yearRangeValidator : kind === 'period' ? periodRangeValidator : Validators.required);
    valueControl.updateValueAndValidity();
  }

  private seedFrom(initial: ChartFormData): void {
    this.form.patchValue({ metric: initial.metric, qualite: initial.qualite, chartType: initial.chartType });

    initial.datasets.forEach((dataset) => {
      // yearRange filters are stored as expanded string[] on the wire but edited as
      // comma-joined free text — re-join before handing to the shared builder.
      const filters = dataset.filters.map((f) => ({
        type: f.type,
        value: this.filterKindOf(f.type) === 'yearRange' ? f.value.join(', ') : this.filterKindOf(f.type) === 'period' ? [f.value[0] ?? '', f.value[1] ?? ''] : f.value,
      }));
      // Restored from a prior submission — collapsed by default, unlike a freshly-added series.
      this.datasets.push(
        this.buildDatasetGroup(
          dataset.libelle,
          dataset.couleur,
          dataset.chartType,
          filters,
          dataset.sort ?? '',
          dataset.limit != null ? String(dataset.limit) : ''
        )
      );
    });

    // A saved report may carry a filter its metric ignores (the server skips it silently): do not show it as if it applied.
    this.dropInapplicableFilters();
  }
}

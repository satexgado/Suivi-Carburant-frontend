import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ChartFilterTypeConfig } from '../../../core/models/common/chart.model';
import { ConfirmDialogService } from '../confirm-dialog/confirm-dialog.service';
import { ChartBuilderComponent } from './chart-builder.component';

interface FilterRow {
  controls: { type: { value: string; setValue(v: string): void } };
}

/**
 * Statistiques et Analyse: a filter that the server would ignore for the chosen metric is never offered,
 * and is dropped (with a notice) when the metric changes.
 */
describe('ChartBuilderComponent — filters follow the metric', () => {
  let fixture: ComponentFixture<ChartBuilderComponent>;
  // The builder keeps its form and computed lists protected: the spec reads them through a loose view of the instance.
  let view: {
    form: { controls: { metric: { setValue(v: string): void } } };
    datasets: { at(i: number): unknown };
    filtersOf(dataset: unknown): { length: number; at(i: number): FilterRow; clear(): void };
    availableFilterTypes(): ChartFilterTypeConfig[];
    removedFiltersNotice(): string | null;
    addFilter(dataset: unknown): void;
  };

  const FILTER_TYPES: ChartFilterTypeConfig[] = [
    { value: 'annee', label: 'Année', kind: 'yearRange' },
    { value: 'statut', label: 'Statut', kind: 'multiselect', options: [{ value: 'validé', label: 'Validée' }] },
    { value: 'type_carburant', label: 'Type de carburant', kind: 'multiselect', options: [{ value: 'essence', label: 'Essence' }] },
  ];

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ChartBuilderComponent],
      providers: [{ provide: ConfirmDialogService, useValue: { confirm: () => ({ subscribe: () => {} }) } }],
    });
    fixture = TestBed.createComponent(ChartBuilderComponent);
    fixture.componentRef.setInput('metrics', [
      { value: 'demandes_count', label: 'Demandes' },
      { value: 'anomalies_count', label: 'Anomalies' },
    ]);
    fixture.componentRef.setInput('dimensions', [{ value: 'statut', label: 'Statut' }]);
    fixture.componentRef.setInput('filterTypes', FILTER_TYPES);
    fixture.componentRef.setInput('filterTypesByMetric', {
      demandes_count: ['annee', 'statut', 'type_carburant'],
      anomalies_count: ['annee'],
    });
    fixture.detectChanges();
    view = fixture.componentInstance as unknown as typeof view;
  });

  /** Leaves exactly one filter row, of the given type, in the first series (a new series starts with one default row). */
  function addFilterOf(type: string): unknown {
    const dataset = view.datasets.at(0);
    view.filtersOf(dataset).clear();
    view.addFilter(dataset);
    const filters = view.filtersOf(dataset);
    filters.at(filters.length - 1).controls.type.setValue(type);
    return dataset;
  }

  it('offers every filter type for a metric that allows them all', () => {
    view.form.controls.metric.setValue('demandes_count');

    expect(view.availableFilterTypes().map((f) => f.value)).toEqual(['annee', 'statut', 'type_carburant']);
  });

  it('offers only the year for the anomalies metric', () => {
    view.form.controls.metric.setValue('anomalies_count');

    expect(view.availableFilterTypes().map((f) => f.value)).toEqual(['annee']);
  });

  it('drops the filters that stop applying when the metric changes, and says so', () => {
    view.form.controls.metric.setValue('demandes_count');
    const dataset = addFilterOf('statut');

    view.form.controls.metric.setValue('anomalies_count');

    expect(view.filtersOf(dataset).length).toBe(0);
    expect(view.removedFiltersNotice()).toBe('1 filtre retiré : sans effet pour cette métrique.');
  });

  it('keeps the filters that still apply', () => {
    view.form.controls.metric.setValue('demandes_count');
    const dataset = addFilterOf('annee');

    view.form.controls.metric.setValue('anomalies_count');

    expect(view.filtersOf(dataset).length).toBe(1);
    expect(view.removedFiltersNotice()).toBeNull();
  });
});

/** The period filter (two days, picked in the shared period pill) replaces the free-text years; the old year filter only stays for the reports saved with it. */
describe('ChartBuilderComponent — period filter', () => {
  let fixture: ComponentFixture<ChartBuilderComponent>;
  interface PeriodFilter {
    controls: { type: { value: string; setValue(v: string): void }; value: { value: string | string[]; valid: boolean; errors: Record<string, unknown> | null } };
  }
  let view: {
    form: { controls: { metric: { setValue(v: string): void }; qualite: { setValue(v: string): void } } };
    datasets: { at(i: number): unknown };
    filtersOf(dataset: unknown): { length: number; at(i: number): PeriodFilter; clear(): void };
    addFilter(dataset: unknown): void;
    offeredFilterTypes(filter: PeriodFilter): { value: string; label: string }[];
    availableDimensions(): { value: string; label: string }[];
    onPeriodChange(filter: PeriodFilter, selection: unknown): void;
    periodSelectionOf(filter: PeriodFilter): unknown;
    periodText(filter: PeriodFilter): string;
    filterErrorText(filter: PeriodFilter): string;
    submit(): void;
  };
  let emitted: { datasets: { filters: { type: string; value: string[] }[] }[] }[];

  const FILTER_TYPES: ChartFilterTypeConfig[] = [
    { value: 'periode', label: 'Période', kind: 'period' },
    { value: 'annee', label: 'Année (ancien format)', kind: 'yearRange', legacy: true },
    { value: 'statut', label: 'Statut', kind: 'multiselect', options: [{ value: 'validé', label: 'Validée' }] },
  ];

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ChartBuilderComponent],
      providers: [{ provide: ConfirmDialogService, useValue: { confirm: () => ({ subscribe: () => {} }) } }],
    });
    fixture = TestBed.createComponent(ChartBuilderComponent);
    fixture.componentRef.setInput('metrics', [{ value: 'vehicles_count', label: 'Véhicules' }]);
    fixture.componentRef.setInput('dimensions', [{ value: 'type', label: 'Type' }]);
    fixture.componentRef.setInput('dimensionLabelsByMetric', { vehicles_count: { type: 'Type de véhicule' } });
    fixture.componentRef.setInput('filterTypes', FILTER_TYPES);
    fixture.componentRef.setInput('filterLabelsByMetric', { vehicles_count: { periode: "Période d'ajout" } });
    fixture.detectChanges();
    view = fixture.componentInstance as unknown as typeof view;
    emitted = [];
    fixture.componentInstance.submitted.subscribe((value) => emitted.push(value as never));
    view.form.controls.metric.setValue('vehicles_count');
    view.form.controls.qualite.setValue('type');
  });

  function periodRow(): PeriodFilter {
    const dataset = view.datasets.at(0);
    view.filtersOf(dataset).clear();
    view.addFilter(dataset);
    return view.filtersOf(dataset).at(0);
  }

  it('proposes the period — not the former year filter — for a new filter', () => {
    const filter = periodRow();

    expect(filter.controls.type.value).toBe('periode');
    expect(view.offeredFilterTypes(filter).map((f) => f.value)).toEqual(['periode', 'statut']);
  });

  it('keeps the former year filter selectable on the row of a report saved with it', () => {
    const filter = periodRow();
    filter.controls.type.setValue('annee');

    expect(view.offeredFilterTypes(filter).map((f) => f.value)).toEqual(['periode', 'annee', 'statut']);
  });

  it('is invalid until a day is chosen, and says what is expected', () => {
    const filter = periodRow();

    expect(filter.controls.value.valid).toBe(false);
    expect(view.filterErrorText(filter)).toBe('Choisissez une période (au moins une date).');
  });

  it('keeps a whole year as its two bounds (to 31 December), shows it as a year, and emits [from, to]', () => {
    const filter = periodRow();

    view.onPeriodChange(filter, { key: 'ym', year: 2026, month: null });

    expect(filter.controls.value.value).toEqual(['2026-01-01', '2026-12-31']);
    expect(filter.controls.value.valid).toBe(true);
    expect(view.periodSelectionOf(filter)).toEqual({ key: 'ym', year: 2026, month: null });
    view.submit();
    expect(emitted[0].datasets[0].filters).toEqual([{ type: 'periode', value: ['2026-01-01', '2026-12-31'] }]);
  });

  it('accepts a period with one open end and refuses reversed dates', () => {
    const filter = periodRow();

    view.onPeriodChange(filter, { key: 'custom', from: '2026-03-01', to: '' });
    expect(filter.controls.value.valid).toBe(true);
    expect(view.periodText(filter)).toContain('depuis le');

    view.onPeriodChange(filter, { key: 'custom', from: '2026-03-10', to: '2026-03-01' });
    expect(filter.controls.value.valid).toBe(false);
    expect(view.filterErrorText(filter)).toBe('La première date doit précéder la dernière.');
  });

  it('words the dimension and the filter for what the metric measures', () => {
    expect(view.availableDimensions()).toEqual([{ value: 'type', label: 'Type de véhicule' }]);
    expect(view.offeredFilterTypes(periodRow())[0].label).toBe("Période d'ajout");
  });
});

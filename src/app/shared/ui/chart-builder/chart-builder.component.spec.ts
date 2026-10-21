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

import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ReportTableService } from './report-table.service';
import { SavedReportsService } from './saved-reports.service';
import { StatisticsService } from './statistics.service';
import { toChartSeries } from './analytics-response.util';
import { SKIP_ERROR_HANDLING } from '../../../core/services/http/api-error.util';

describe('toChartSeries', () => {
  it('carries the unit, whether the values can be added, and the filters the server could not apply', () => {
    const [series] = toChartSeries([
      { libelle: 'Dépense', couleur: '#111', type: 'bar', unit: 'FCFA', additive: true, ignoredFilters: ['domaine_id'], data: [{ libelle: 'Plateau', data: 100 }] },
    ]);

    expect(series).toEqual({
      label: 'Dépense',
      color: '#111',
      type: 'bar',
      unit: 'FCFA',
      additive: true,
      ignoredFilters: ['domaine_id'],
      points: [{ label: 'Plateau', value: 100 }],
    });
  });

  it('copes with an answer that does not say (an older server): no unit, values that add up, nothing ignored', () => {
    const [series] = toChartSeries([{ libelle: 'S', couleur: '#111', type: 'line', data: [] }]);

    expect(series).toMatchObject({ unit: '', additive: true, ignoredFilters: [] });
  });
});

describe('reporting services', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('the analysis maps the answer with its unit', () => {
    let unit: string | undefined;
    TestBed.inject(StatisticsService)
      .analyze({ metric: 'demandes_montant_total', dimension: 'site_id', datasets: [] })
      .subscribe((series) => (unit = series[0].unit));

    http.expectOne((r) => r.url.endsWith('/reporting/analyze')).flush([{ libelle: 'A', couleur: '#000', type: 'bar', unit: 'FCFA', additive: true, ignoredFilters: [], data: [] }]);

    expect(unit).toBe('FCFA');
  });

  it('the table asks for a report\'s own rows by sending its scope, and only then', () => {
    const service = TestBed.inject(ReportTableService);
    const scope = { metric: 'demandes_montant_total', filters: [{ type: 'periode', value: ['2026-01-01', '2026-12-31'] }] };

    service.fetch({ entity: 'demandes-carburant', columns: ['matricule', 'montant'], scope, page: 2 }).subscribe();
    const scoped = http.expectOne((r) => r.url.endsWith('/reporting/table'));
    expect(JSON.parse(scoped.request.params.get('scope')!)).toEqual(scope);
    expect(scoped.request.params.getAll('columns[]')).toEqual(['matricule', 'montant']);
    expect(scoped.request.params.get('page')).toBe('2');
    scoped.flush({ data: [], columns: [], meta: {} });

    service.fetch({ entity: 'vehicles', columns: ['marque'], filters: { search: 'toyota', empty: '' } }).subscribe();
    const free = http.expectOne((r) => r.url.endsWith('/reporting/table'));
    expect(free.request.params.has('scope')).toBe(false);
    expect(free.request.params.get('search')).toBe('toyota');
    expect(free.request.params.has('empty')).toBe(false);
    free.flush({ data: [], columns: [], meta: {} });
  });

  it('a saved report is read and re-run silently only when the caller shows the failure itself', () => {
    const service = TestBed.inject(SavedReportsService);

    service.run(5).subscribe();
    expect(http.expectOne((r) => r.url.endsWith('/saved-reports/5/run')).request.headers.has(SKIP_ERROR_HANDLING)).toBe(false);

    service.run(5, { silent: true }).subscribe();
    const silent = http.expectOne((r) => r.url.endsWith('/saved-reports/5/run'));
    expect(silent.request.headers.has(SKIP_ERROR_HANDLING)).toBe(true);
    silent.flush([]);

    service.get(5, { silent: true }).subscribe();
    expect(http.expectOne((r) => r.url.endsWith('/saved-reports/5')).request.headers.has(SKIP_ERROR_HANDLING)).toBe(true);
  });
});

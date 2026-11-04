import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { FinancesService } from './finances.service';
import { FinanceQuery } from '../../../core/models/finances/finances.model';

const QUERY: FinanceQuery = {
  search: '  DK 1 ',
  regionId: '3',
  siteId: '',
  projetId: '7',
  motif: 'Mission',
  typeCarburant: 'gasoil',
  statut: 'validé',
  dateFrom: '2026-10-05',
  dateTo: '2026-11-03',
  prevFrom: '2026-09-05',
  prevTo: '2026-10-04',
};

describe('FinancesService', () => {
  let service: FinancesService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(FinancesService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('sends the filters under the API names, trimmed, and leaves the empty ones out', () => {
    service.summary(QUERY).subscribe();

    const request = http.expectOne((r) => r.url.endsWith('/finances/summary'));
    expect(request.request.params.get('search')).toBe('DK 1');
    expect(request.request.params.get('region_id')).toBe('3');
    expect(request.request.params.get('projet_id')).toBe('7');
    expect(request.request.params.get('motif')).toBe('Mission');
    expect(request.request.params.get('type_carburant')).toBe('gasoil');
    expect(request.request.params.get('statut')).toBe('validé');
    expect(request.request.params.get('date_from')).toBe('2026-10-05');
    expect(request.request.params.get('date_to')).toBe('2026-11-03');
    expect(request.request.params.has('site_id')).toBe(false);
    request.flush({});
  });

  it('gives the previous period to the figures only', () => {
    service.summary(QUERY).subscribe();
    const summary = http.expectOne((r) => r.url.endsWith('/finances/summary'));
    expect(summary.request.params.get('prev_from')).toBe('2026-09-05');
    expect(summary.request.params.get('prev_to')).toBe('2026-10-04');
    summary.flush({});

    service.repartition(QUERY, 'site').subscribe();
    const breakdown = http.expectOne((r) => r.url.endsWith('/finances/repartition'));
    expect(breakdown.request.params.get('dimension')).toBe('site');
    expect(breakdown.request.params.has('prev_from')).toBe(false);
    breakdown.flush({ dimension: 'site', groups: [] });
  });

  it('leaves the lower bound out for « Toutes les dates »', () => {
    service.summary({ ...QUERY, dateFrom: null, prevFrom: null, prevTo: null }).subscribe();

    const request = http.expectOne((r) => r.url.endsWith('/finances/summary'));
    expect(request.request.params.has('date_from')).toBe(false);
    expect(request.request.params.has('prev_from')).toBe(false);
    request.flush({});
  });

  it('asks for a page of lines with its sort', () => {
    service.lignes(QUERY, 3, 25, 'montant', 'asc').subscribe();

    const request = http.expectOne((r) => r.url.endsWith('/finances/lignes'));
    expect(request.request.params.get('page')).toBe('3');
    expect(request.request.params.get('per_page')).toBe('25');
    expect(request.request.params.get('sort')).toBe('montant');
    expect(request.request.params.get('direction')).toBe('asc');
    request.flush({ data: [], meta: { current_page: 3, last_page: 3, per_page: 25, total: 60 }, totals: { count: 60, montant: 0, litres: 0 } });
  });

  it('downloads the export as a blob', () => {
    let received: Blob | undefined;
    service.export(QUERY).subscribe((blob) => (received = blob));

    const request = http.expectOne((r) => r.url.endsWith('/finances/export'));
    expect(request.request.responseType).toBe('blob');
    request.flush(new Blob(['a;b']));
    expect(received).toBeInstanceOf(Blob);
  });
});

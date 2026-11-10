import { TestBed } from '@angular/core/testing';
import { HttpRequest, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { errorInterceptor } from '../../../../core/interceptors/error.interceptor';
import { NotificationService } from '../../../../core/services/notification.service';
import { SKIP_ERROR_HANDLING } from '../../../../core/services/http/api-error.util';
import { ExportFile, ExportRequest } from '../../../../core/models/ravitaillement/export-ravitaillement.model';
import { FuelExportError } from '../../../ravitaillement/data/demande-carburant.service';
import { ExportRavitaillementService } from './export-ravitaillement.service';

const REQUEST: ExportRequest = {
  template: 'custom',
  filters: { date_from: '2026-10-01' },
  limit: null,
  order: 'recent',
  columns: [{ key: 'montant', on: true }],
  computed: [],
};

/**
 * The page's calls: the preview and the formula test answer inside the page (no toast), the download tries Excel and falls back to
 * CSV when the server says the selection is too big. A refusal of a download is a JSON body inside a Blob — the error interceptor
 * opens it, so the fallback and the message work.
 */
describe('ExportRavitaillementService', () => {
  let service: ExportRavitaillementService;
  let http: HttpTestingController;
  const error = vi.fn();

  beforeEach(() => {
    error.mockClear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: NotificationService, useValue: { error, info: vi.fn(), success: vi.fn(), warning: vi.fn() } },
      ],
    });
    service = TestBed.inject(ExportRavitaillementService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  const refusal = (body: object) => new Blob([JSON.stringify(body)], { type: 'application/json' });
  const formatOf = (r: HttpRequest<unknown>) => (r.body as { format: string }).format;

  it('asks for the catalogue', () => {
    service.catalogue().subscribe();

    const request = http.expectOne((r) => r.url.endsWith('/ravitaillement-export/catalogue'));
    expect(request.request.method).toBe('GET');
    request.flush({});
  });

  it('previews silently: the page shows the refusal itself, a toast would say it twice', () => {
    service.preview(REQUEST).subscribe({ error: () => {} });

    const request = http.expectOne((r) => r.url.endsWith('/ravitaillement-export/preview'));
    expect(request.request.method).toBe('POST');
    expect(request.request.headers.get(SKIP_ERROR_HANDLING)).toBe('1');
    expect(request.request.body).toEqual(REQUEST);
    request.flush({ message: 'Colonne inconnue' }, { status: 422, statusText: 'Unprocessable Entity' });

    expect(error).not.toHaveBeenCalled();
  });

  it('sends the formula under test next to the request, silently', () => {
    service.formulaTest(REQUEST, { key: 'cout', label: 'Coût', formula: '[Montant] / 2' }).subscribe();

    const request = http.expectOne((r) => r.url.endsWith('/ravitaillement-export/formula-test'));
    expect(request.request.headers.get(SKIP_ERROR_HANDLING)).toBe('1');
    expect((request.request.body as { candidate: unknown }).candidate).toEqual({ key: 'cout', label: 'Coût', formula: '[Montant] / 2' });
    request.flush({ ok: true, value: 5 });
  });

  it('returns the Excel file when the server accepts the selection', async () => {
    let file: ExportFile | undefined;
    service.download(REQUEST, 'ravitaillement-custom-tout').subscribe((f) => (file = f));

    http.expectOne((r) => r.url.endsWith('/ravitaillement-export/download') && formatOf(r) === 'xlsx').flush(new Blob(['xlsx']));
    await vi.waitFor(() => expect(file).toBeDefined());

    expect(file?.filename).toBe('ravitaillement-custom-tout.xlsx');
    expect(file?.switchedToCsv).toBe(false);
  });

  it('falls back to CSV, without any error toast, when the server suggests it', async () => {
    let file: ExportFile | undefined;
    service.download(REQUEST, 'ravitaillement-custom-tout').subscribe((f) => (file = f));

    http
      .expectOne((r) => formatOf(r) === 'xlsx')
      .flush(refusal({ message: '12 000 demandes : trop pour un fichier Excel.', total: 12000, max: 3000, suggestion: 'csv' }), { status: 422, statusText: 'Unprocessable Entity' });
    await vi.waitFor(() => http.expectOne((r) => formatOf(r) === 'csv').flush(new Blob(['csv'])));
    await vi.waitFor(() => expect(file).toBeDefined());

    expect(file?.filename).toBe('ravitaillement-custom-tout.csv');
    expect(file?.switchedToCsv).toBe(true);
    expect(error).not.toHaveBeenCalled();
  });

  it('surfaces the server sentence when the file cannot be made at all', async () => {
    let failure: unknown;
    service.download(REQUEST, 'x').subscribe({ error: (e) => (failure = e) });

    http
      .expectOne((r) => formatOf(r) === 'xlsx')
      .flush(refusal({ message: 'Cochez au moins une colonne.' }), { status: 422, statusText: 'Unprocessable Entity' });
    await vi.waitFor(() => expect(failure).toBeDefined());

    expect(failure).toBeInstanceOf(FuelExportError);
    expect((failure as Error).message).toBe('Cochez au moins une colonne.');
    http.expectNone((r) => formatOf(r) === 'csv');
  });
});

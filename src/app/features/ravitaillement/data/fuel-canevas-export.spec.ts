import { TestBed } from '@angular/core/testing';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { errorInterceptor } from '../../../core/interceptors/error.interceptor';
import { NotificationService } from '../../../core/services/notification.service';
import { DemandeCarburantService, FuelCanevasFile, FuelExportError } from './demande-carburant.service';

/**
 * P-01: the canevas FUEL export tries Excel first and falls back to CSV when the server says the selection is too big.
 * The server's refusal is a JSON body inside a Blob (the download asks for `responseType: 'blob'`) — the error
 * interceptor has to open it for the fallback (and the message shown to the user) to work.
 */
describe('DemandeCarburantService.exportFuelCanevasFile', () => {
  let service: DemandeCarburantService;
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
    service = TestBed.inject(DemandeCarburantService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  const refusal = (body: object) => new Blob([JSON.stringify(body)], { type: 'application/json' });
  const flushed = () => new Promise((resolve) => setTimeout(resolve, 0));

  it('returns the Excel file when the server accepts the selection', async () => {
    let file: FuelCanevasFile | undefined;
    service.exportFuelCanevasFile().subscribe((f) => (file = f));

    http.expectOne((r) => r.params.get('format') === 'xlsx').flush(new Blob(['xlsx']));
    await flushed();

    expect(file?.filename).toBe('fuel_export.xlsx');
    expect(file?.switchedToCsv).toBe(false);
  });

  it('falls back to CSV, without any error toast, when the server suggests it', async () => {
    let file: FuelCanevasFile | undefined;
    service.exportFuelCanevasFile().subscribe((f) => (file = f));

    http
      .expectOne((r) => r.params.get('format') === 'xlsx')
      .flush(refusal({ message: '12 000 demandes : trop pour un fichier Excel.', total: 12000, max: 3000, suggestion: 'csv' }), { status: 422, statusText: 'Unprocessable Entity' });
    // Reading the refusal's Blob is asynchronous: wait for the CSV request instead of guessing a delay.
    await vi.waitFor(() => http.expectOne((r) => r.params.get('format') === 'csv').flush(new Blob(['csv'])));
    await vi.waitFor(() => expect(file).toBeDefined());

    expect(file?.filename).toBe('fuel_export.csv');
    expect(file?.switchedToCsv).toBe(true);
    expect(error).not.toHaveBeenCalled();
  });

  it('surfaces the server sentence when even a CSV is too big', async () => {
    let failure: unknown;
    service.exportFuelCanevasFile().subscribe({ error: (e) => (failure = e) });

    http
      .expectOne((r) => r.params.get('format') === 'xlsx')
      .flush(refusal({ message: '150 000 demandes : trop pour un seul export. Affinez la période.', suggestion: 'affiner' }), { status: 422, statusText: 'Unprocessable Entity' });
    await vi.waitFor(() => expect(failure).toBeDefined());

    expect(failure).toBeInstanceOf(FuelExportError);
    expect((failure as FuelExportError).message).toBe('150 000 demandes : trop pour un seul export. Affinez la période.');
  });
});

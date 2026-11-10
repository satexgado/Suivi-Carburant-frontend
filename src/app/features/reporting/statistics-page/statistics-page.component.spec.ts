import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { StatisticsPageComponent } from './statistics-page.component';
import { AuthService } from '../../../core/services/auth.service';
import { NotificationService } from '../../../core/services/notification.service';
import { WorkspaceProfileService } from '../../../core/services/workspace-profile.service';
import { SavedReport } from '../../../core/models/reporting/reporting.model';
import { ChartFormDataset } from '../../../core/models/common/chart.model';

const dataset = (filters: ChartFormDataset['filters'] = [], libelle = 'Série'): ChartFormDataset => ({ libelle, couleur: '#244ec9', chartType: 'bar', filters, sort: null, limit: null });

const report = (over: Partial<SavedReport> = {}): SavedReport => ({
  id: 7,
  name: 'Dépense validée par site',
  description: null,
  category: 'consommation_couts',
  ownerId: null,
  isDefault: true,
  metric: 'demandes_montant_total',
  dimension: 'site_id',
  chartType: 'bar',
  datasets: [dataset([{ type: 'periode', value: ['2026-01-01', '2026-12-31'] }])],
  columns: null,
  tableFilters: null,
  createdAt: '2026-01-01',
  ...over,
});

const REFERENCE = { regions: [], sitesByRegion: {}, motifs: [], projets: [] };
const ANSWER = [{ libelle: 'S', couleur: '#000', type: 'bar', unit: 'FCFA', additive: true, ignoredFilters: [], data: [{ libelle: 'Plateau', data: 100 }] }];

interface PageView {
  metrics: { value: string; label: string }[];
  dimensionsByMetric: Record<string, string[]>;
  filterTypesByMetric: Record<string, string[]>;
  tableScope(): { metric: string; filters: unknown[] } | null;
  showTableFacet(): boolean;
  tableEntity(): string | null;
  tableCaption(): string | null;
  saveDialogOpen(): boolean;
  loadFailed(): boolean;
  onRunReport(report: SavedReport): void;
  onSaveReport(): void;
  onSubmitted(data: unknown): void;
}

describe('StatisticsPageComponent', () => {
  let fixture: ComponentFixture<StatisticsPageComponent>;
  let http: HttpTestingController;
  let root: HTMLElement;
  let page: PageView;
  let notifications: { error: ReturnType<typeof vi.fn>; success: ReturnType<typeof vi.fn> };
  let granted: Set<string> | 'all';

  const settle = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const url = (suffix: string) => (r: { url: string }) => r.url.endsWith(suffix);
  const defaultList = (): TestRequest => http.expectOne((r) => r.url.endsWith('/reporting/saved-reports') && r.params.get('default') === '1');
  const mineList = (): TestRequest => http.expectOne((r) => r.url.endsWith('/reporting/saved-reports') && !r.params.has('default'));

  async function start(reports: SavedReport[] = [report()]) {
    fixture = TestBed.createComponent(StatisticsPageComponent);
    root = fixture.nativeElement;
    page = fixture.componentInstance as unknown as PageView;
    await settle();
    defaultList().flush(reports);
    mineList().flush([]);
    http.expectOne(url('/ravitaillement/reference-data')).flush(REFERENCE);
    await settle();
  }

  beforeEach(() => {
    granted = 'all';
    notifications = { error: vi.fn(), success: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: AuthService, useValue: { hasPermission: (p: string) => granted === 'all' || granted.has(p) } },
        { provide: WorkspaceProfileService, useValue: { effectiveWidgets: () => [], updateWidgets: () => of({}) } },
        { provide: NotificationService, useValue: notifications },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.match(() => true));

  it('offers the spend as what it is — the validated demandes — and the pending amount as a figure of its own', async () => {
    await start();

    const labels = page.metrics.map((m) => m.label);
    expect(labels).toContain('Dépense validée');
    expect(labels).toContain('Litres validés');
    expect(labels).toContain('Montant en attente');
    expect(labels).toContain('Nombre de demandes (tous statuts)');
    expect(labels).toContain('Délai moyen de traitement (validation ou rejet)');
    expect(labels).not.toContain('Montant total (hors rejetées)');
  });

  it('only offers the metrics the account may run', async () => {
    granted = new Set(['anomalies:read']);
    await start();

    expect(page.metrics.map((m) => m.value)).toEqual(['anomalies_count']);
  });

  it('offers no Statut dimension nor filter for the metrics whose scope already fixes the status', async () => {
    await start();

    for (const metric of ['demandes_montant_total', 'demandes_montant_attente', 'demandes_litres_total']) {
      expect(page.dimensionsByMetric[metric]).not.toContain('statut');
      expect(page.filterTypesByMetric[metric]).not.toContain('statut');
    }
    expect(page.dimensionsByMetric['demandes_count']).toContain('statut');
    expect(page.filterTypesByMetric['demandes_count']).toContain('statut');
  });

  it('offers the period filter for every metric, and keeps the former year filter for the reports saved with it', async () => {
    await start();

    for (const filters of Object.values(page.filterTypesByMetric)) {
      expect(filters).toContain('periode');
      expect(filters).toContain('annee');
    }
  });

  it('says so and offers to try again when the lists the filters need cannot be loaded', async () => {
    fixture = TestBed.createComponent(StatisticsPageComponent);
    root = fixture.nativeElement;
    page = fixture.componentInstance as unknown as PageView;
    await settle();
    defaultList().flush([]);
    mineList().flush([]);
    http.expectOne(url('/ravitaillement/reference-data')).flush('boom', { status: 500, statusText: 'Server Error' });
    await settle();

    expect(page.loadFailed()).toBe(true);
    expect(root.textContent).toContain("Les données n'ont pas pu être chargées");

    root.querySelector<HTMLButtonElement>('.empty-state__action')!.click();
    await settle();
    http.expectOne(url('/ravitaillement/reference-data')).flush(REFERENCE);
    await settle();

    expect(page.loadFailed()).toBe(false);
    expect(root.querySelector('.reports-section-header')).not.toBeNull();
    // One toast per failure is the global interceptor's job: the page adds none of its own.
    expect(notifications.error).not.toHaveBeenCalled();
  });

  it('lists in the table exactly what the chart adds up: the metric and the filters of the report, with its saved columns', async () => {
    await start();

    page.onRunReport(report({ columns: ['matricule', 'montant'] }));
    http.expectOne(url('/saved-reports/7/run')).flush(ANSWER);
    await settle();

    expect(page.showTableFacet()).toBe(true);
    expect(page.tableScope()).toEqual({ metric: 'demandes_montant_total', filters: [{ type: 'periode', value: ['2026-01-01', '2026-12-31'] }] });
    const table = http.expectOne(url('/reporting/table'));
    expect(JSON.parse(table.request.params.get('scope')!)).toMatchObject({ metric: 'demandes_montant_total' });
    expect(table.request.params.getAll('columns[]')).toEqual(['matricule', 'montant']);
  });

  it('says that the table follows the first series when several are compared', async () => {
    await start();

    page.onRunReport(report({ datasets: [dataset([], '2026'), dataset([], '2027')] }));
    http.expectOne(url('/saved-reports/7/run')).flush(ANSWER);
    await settle();

    expect(page.tableCaption()).toContain('première série');
    expect(page.tableCaption()).toContain('2026');
  });

  it('offers no table of the anomalies: there is none, so the switch is not there', async () => {
    await start();

    page.onRunReport(report({ metric: 'anomalies_count', dimension: 'type', columns: ['matricule'] }));
    http.expectOne(url('/saved-reports/7/run')).flush(ANSWER);
    await settle();

    expect(page.tableEntity()).toBeNull();
    expect(page.showTableFacet()).toBe(false);
    expect(root.querySelector('.table-facet-toggle')).toBeNull();
    expect(root.querySelector('[role=switch]')).toBeNull();
  });

  it('shows the table switch for a metric that has a table, named for assistive technology', async () => {
    await start();

    page.onRunReport(report());
    http.expectOne(url('/saved-reports/7/run')).flush(ANSWER);
    await settle();

    const toggle = root.querySelector<HTMLElement>('[role=switch]')!;
    expect(toggle.getAttribute('aria-labelledby')).toBe('table-facet-label');
    expect(root.querySelector('#table-facet-label')!.textContent).toContain('Afficher aussi en tableau');
  });

  it('adds no toast of its own when an analysis fails (the interceptor shows the server\'s explanation once)', async () => {
    await start();

    page.onSubmitted({ metric: 'demandes_count', qualite: 'statut', chartType: 'bar', datasets: [dataset()] });
    http.expectOne(url('/reporting/analyze')).flush({ message: 'Métrique ou dimension inconnue.' }, { status: 422, statusText: 'Unprocessable' });
    await settle();

    expect(notifications.error).not.toHaveBeenCalled();
    expect(root.textContent).toContain('Aucune analyse encore');
  });

  it('only shows the latest analysis when two overlap', async () => {
    await start();

    page.onSubmitted({ metric: 'demandes_count', qualite: 'statut', chartType: 'bar', datasets: [dataset()] });
    const first = http.expectOne(url('/reporting/analyze'));
    page.onSubmitted({ metric: 'demandes_count', qualite: 'site_id', chartType: 'bar', datasets: [dataset()] });
    const second = http.expectOne(url('/reporting/analyze'));
    second.flush([{ ...ANSWER[0], libelle: 'récente' }]);
    first.flush([{ ...ANSWER[0], libelle: 'ancienne' }]);
    await settle();

    expect(root.textContent).toContain('récente');
    expect(root.textContent).not.toContain('ancienne');
  });

  it('asks for the name of a report in the app\'s own dialog, never in the browser\'s prompt, then saves it with the columns of the table', async () => {
    const prompt = vi.spyOn(window, 'prompt');
    await start();
    page.onRunReport(report({ columns: ['matricule'] }));
    http.expectOne(url('/saved-reports/7/run')).flush(ANSWER);
    await settle();

    page.onSaveReport();
    await settle();
    expect(prompt).not.toHaveBeenCalled();
    expect(page.saveDialogOpen()).toBe(true);
    const input = root.querySelector<HTMLInputElement>('#save-report-name')!;
    expect(input.value).toBe('Dépense validée par site');

    input.value = '   ';
    input.dispatchEvent(new Event('input'));
    root.querySelector<HTMLFormElement>('.save-report')!.dispatchEvent(new Event('submit'));
    await settle();
    expect(root.querySelector('.save-report .field-error')).not.toBeNull();
    http.expectNone((r) => r.url.endsWith('/reporting/saved-reports') && r.method === 'POST');

    input.value = 'Ma dépense';
    input.dispatchEvent(new Event('input'));
    root.querySelector<HTMLFormElement>('.save-report')!.dispatchEvent(new Event('submit'));
    const save = http.expectOne((r) => r.url.endsWith('/reporting/saved-reports') && r.method === 'POST');
    expect(save.request.body).toMatchObject({ name: 'Ma dépense', metric: 'demandes_montant_total', dimension: 'site_id', columns: ['matricule'] });
    save.flush(report({ id: 99, name: 'Ma dépense', isDefault: false }));
    await settle();

    expect(page.saveDialogOpen()).toBe(false);
    expect(notifications.success).toHaveBeenCalledWith('Rapport enregistré dans « Mes rapports ».');
  });

  it('keeps the naming dialog open, with the name typed, when the save fails', async () => {
    await start();
    page.onRunReport(report());
    http.expectOne(url('/saved-reports/7/run')).flush(ANSWER);
    await settle();

    page.onSaveReport();
    await settle();
    root.querySelector<HTMLFormElement>('.save-report')!.dispatchEvent(new Event('submit'));
    http.expectOne((r) => r.url.endsWith('/reporting/saved-reports') && r.method === 'POST').flush({ message: 'x' }, { status: 500, statusText: 'Server Error' });
    await settle();

    expect(page.saveDialogOpen()).toBe(true);
  });

  it('warns when a saved report carries a filter the server no longer applies', async () => {
    await start();

    page.onRunReport(report());
    http.expectOne(url('/saved-reports/7/run')).flush([{ ...ANSWER[0], ignoredFilters: ['domaine_id'] }]);
    await settle();

    expect(root.querySelector('.analytics-notice')!.textContent).toContain('domaine_id');
  });

  it('explains an empty spend by the validated-only rule', async () => {
    await start();

    page.onRunReport(report());
    http.expectOne(url('/saved-reports/7/run')).flush([{ ...ANSWER[0], data: [] }]);
    await settle();

    expect(root.textContent).toContain('seules les demandes validées comptent');
  });
});

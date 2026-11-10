import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { DashboardReportWidgetComponent } from './dashboard-report-widget.component';
import { SKIP_ERROR_HANDLING } from '../../core/services/http/api-error.util';

const REPORT = {
  id: 4,
  name: 'Dépense validée par mois',
  description: null,
  category: null,
  ownerId: null,
  isDefault: true,
  metric: 'demandes_montant_total',
  dimension: 'mois',
  chartType: 'bar',
  datasets: [],
  columns: null,
  tableFilters: null,
  createdAt: '',
};

describe('DashboardReportWidgetComponent', () => {
  let fixture: ComponentFixture<DashboardReportWidgetComponent>;
  let http: HttpTestingController;
  let root: HTMLElement;

  const settle = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  // A request cancelled by the failure of its sibling (forkJoin) stays listed: only the live one can be answered.
  const live = (suffix: string) => http.match((r) => r.url.endsWith(suffix)).filter((r) => !r.cancelled);
  const reportCall = () => live('/saved-reports/4')[0];
  const runCall = () => live('/saved-reports/4/run')[0];

  beforeEach(async () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(DashboardReportWidgetComponent);
    root = fixture.nativeElement;
    fixture.componentRef.setInput('reportId', 4);
    await settle();
  });

  afterEach(() => http.match(() => true));

  it('reads its report silently: its own failures are shown inline, never as a global toast', () => {
    expect(reportCall().request.headers.has(SKIP_ERROR_HANDLING)).toBe(true);
    expect(runCall().request.headers.has(SKIP_ERROR_HANDLING)).toBe(true);
  });

  it('says the report is no longer accessible on a 403 or a 404, and lets the user remove it', async () => {
    // The first failure cancels the other request (forkJoin): only one answer is left to give.
    reportCall().flush({ message: 'Forbidden' }, { status: 403, statusText: 'Forbidden' });
    await settle();

    expect(root.textContent).toContain("Ce rapport n'est plus accessible.");
    expect(root.querySelector('.dashboard-widget__error button')!.textContent).toContain('Retirer');
  });

  it('says it could not be loaded on a server failure, and loads again on retry', async () => {
    reportCall().flush('boom', { status: 500, statusText: 'Server Error' });
    await settle();

    expect(root.textContent).toContain("n'a pas pu être chargé");
    root.querySelector<HTMLButtonElement>('.dashboard-widget__error button')!.click();
    await settle();

    reportCall().flush(REPORT);
    runCall().flush([{ libelle: 'S', couleur: '#000', type: 'bar', unit: 'FCFA', additive: true, ignoredFilters: [], data: [{ libelle: '3', data: 10 }] }]);
    await settle();

    expect(root.querySelector('.dashboard-widget__error')).toBeNull();
    expect(root.querySelector('app-chart-renderer')).not.toBeNull();
  });

  it('offers no « Retirer » for the fixed spend section when its report is unavailable (it has its own toggle)', async () => {
    fixture.componentRef.setInput('pinned', false);
    reportCall().flush({}, { status: 404, statusText: 'Not Found' });
    await settle();

    expect(root.querySelector('.dashboard-widget__error button')).toBeNull();
  });
});

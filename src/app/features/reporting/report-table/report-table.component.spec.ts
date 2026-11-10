import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ReportTableComponent, ReportTableConfig } from './report-table.component';
import { ReportScope } from '../../../core/models/reporting/reporting.model';

const SCOPE: ReportScope = { metric: 'demandes_montant_total', filters: [{ type: 'periode', value: ['2026-01-01', '2026-12-31'] }] };
const RESULT = { scoped: true, data: [{ id: 1, matricule: 'DK 1' }], columns: [], meta: { current_page: 1, last_page: 1, per_page: 15, total: 1 } };

describe('ReportTableComponent', () => {
  let fixture: ComponentFixture<ReportTableComponent>;
  let http: HttpTestingController;
  let root: HTMLElement;
  let configs: ReportTableConfig[];

  const tableRequests = () => http.match((r) => r.url.endsWith('/reporting/table'));
  const settle = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };

  beforeEach(async () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ReportTableComponent);
    root = fixture.nativeElement;
    configs = [];
    fixture.componentInstance.configChange.subscribe((config) => configs.push(config));
    fixture.componentRef.setInput('entity', 'demandes-carburant');
    fixture.componentRef.setInput('scope', SCOPE);
    fixture.componentRef.setInput('initialColumns', ['matricule', 'montant']);
    await settle();
  });

  afterEach(() => http.match(() => true));

  it('asks for the rows of the report (its scope) with the report\'s own columns, and says what it emits', async () => {
    const [request] = tableRequests();

    expect(JSON.parse(request.request.params.get('scope')!)).toEqual(SCOPE);
    expect(request.request.params.getAll('columns[]')).toEqual(['matricule', 'montant']);
    request.flush(RESULT);
    await settle();

    expect(configs.at(-1)).toMatchObject({ entity: 'demandes-carburant', columns: ['matricule', 'montant'], scope: SCOPE });
  });

  it('starts from the columns of a new report rather than the previous one\'s, and ignores a column the entity does not have', async () => {
    tableRequests()[0].flush(RESULT);
    await settle();

    fixture.componentRef.setInput('initialColumns', ['site', 'inconnue']);
    await settle();

    const [request] = tableRequests();
    expect(request.request.params.getAll('columns[]')).toEqual(['site']);
    request.flush(RESULT);
  });

  it('shows what the table is about when it is not the whole report', async () => {
    tableRequests()[0].flush(RESULT);
    fixture.componentRef.setInput('caption', 'Le tableau suit la première série : « 2026 ».');
    await settle();

    expect(root.querySelector('.report-table-card__caption')!.textContent).toContain('première série');
  });

  it('keeps an inline way to try again when the rows cannot be loaded, and loads them on retry', async () => {
    tableRequests()[0].flush('boom', { status: 500, statusText: 'Server Error' });
    await settle();

    expect(root.querySelector('.report-table-card__error')).not.toBeNull();

    root.querySelector<HTMLButtonElement>('.report-table-card__error button')!.click();
    await settle();
    tableRequests()[0].flush(RESULT);
    await settle();

    expect(root.querySelector('.report-table-card__error')).toBeNull();
  });

  it('names the state of the column picker for assistive technology', async () => {
    tableRequests()[0].flush(RESULT);
    await settle();
    const button = root.querySelector<HTMLButtonElement>('.column-picker button')!;

    expect(button.getAttribute('aria-expanded')).toBe('false');
    button.click();
    await settle();
    expect(button.getAttribute('aria-expanded')).toBe('true');
  });

  it('labels the odometer column by what it holds', () => {
    fixture.componentRef.setInput('initialColumns', null);
    fixture.componentRef.setInput('entity', 'demandes-carburant');
    fixture.detectChanges();
    root.querySelector<HTMLButtonElement>('.column-picker button')!.click();
    fixture.detectChanges();

    expect(root.querySelector('.column-picker__panel')!.textContent).toContain('Km au compteur');
    expect(root.querySelector('.column-picker__panel')!.textContent).not.toContain('Kilométrage avant');
  });
});

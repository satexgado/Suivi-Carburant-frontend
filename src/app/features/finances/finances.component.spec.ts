import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { FinancesComponent } from './finances.component';
import { FinanceSummary } from '../../core/models/finances/finances.model';

const SUMMARY: FinanceSummary = {
  period: { from: '2025-11-03', to: '2026-11-03' },
  kpis: {
    depenseValidee: 37144,
    variationPct: null,
    litres: 8160,
    prixMoyen: 4.55,
    kmParcourus: 92834,
    coutKm: 0.4,
    demandes: 278,
    auDessusPlafond: 7,
    plafond: 300,
    enAttenteMontant: 18768,
    enAttenteCount: 92,
  },
  mois: [{ mois: '2026-11', valide: 1000, enAttente: 500, dansPeriode: true }],
};

describe('FinancesComponent', () => {
  let fixture: ComponentFixture<FinancesComponent>;
  let http: HttpTestingController;
  let root: HTMLElement;

  const summaryRequests = () => http.match((r) => r.url.endsWith('/finances/summary'));
  const one = (suffix: string): TestRequest => http.expectOne((r) => r.url.endsWith(suffix));
  const settle = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const choose = async (id: string, value: string) => {
    const select = root.querySelector<HTMLSelectElement>(`#${id}`)!;
    select.value = value;
    select.dispatchEvent(new Event('change', { bubbles: true }));
    await settle();
  };
  const openPeriod = async () => {
    root.querySelector<HTMLButtonElement>('ds-filter-pill button')!.click();
    await settle();
  };
  /** Answers the three data requests the page sends whenever its period, filters or sort change. */
  const answerAll = async () => {
    summaryRequests().forEach((r) => r.flush(SUMMARY));
    http.match((r) => r.url.endsWith('/finances/repartition')).forEach((r) => r.flush({ dimension: 'projet', groups: [] }));
    http.match((r) => r.url.endsWith('/finances/lignes')).forEach((r) => r.flush({ data: [], meta: { current_page: 1, last_page: 1, per_page: 25, total: 0 }, totals: { count: 0, montant: 0, litres: 0 } }));
    await settle();
  };

  beforeEach(async () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(FinancesComponent);
    root = fixture.nativeElement;
    await settle();
    http.match((r) => r.url.endsWith('/ravitaillement/reference-data')).forEach((r) => r.flush({ regions: [], sitesByRegion: {}, motifs: [], projets: [] }));
  });

  // Each test answers what it is about; the other requests of the page (breakdown, table) are simply dropped.
  afterEach(() => http.match(() => true));

  it('opens on « Toutes les dates »: no lower bound is sent', () => {
    const [summary] = summaryRequests();

    expect(summary.request.params.has('date_from')).toBe(false);
    expect(summary.request.params.has('prev_from')).toBe(false);
    expect(root.querySelector('.page-header__subtitle')!.textContent).toContain('Toutes les dates');
    expect(root.querySelector('ds-filter-pill button')!.textContent).toContain('Période');
    summary.flush(SUMMARY);
  });

  it('shows shimmering bars in the tiles until the figures arrive, then the figures', async () => {
    expect(root.querySelectorAll('.kpi-tile__skeleton--value')).toHaveLength(5);
    expect(root.querySelector('.progress__bar')).not.toBeNull();

    await answerAll();

    expect(root.querySelectorAll('.kpi-tile__skeleton--value')).toHaveLength(0);
    expect(root.querySelector('.kpi-tile__value')!.textContent).toContain('37');
    expect(root.querySelector('.progress__bar')).toBeNull();
  });

  it('keeps the figures on screen, dimmed, while a new filter loads', async () => {
    await answerAll();

    root.querySelector<HTMLButtonElement>('ds-filter-popover button')!.click();
    await settle();
    await choose('finances-statut', 'validé');

    expect(root.querySelector('.kpis')!.classList.contains('kpis--refreshing')).toBe(true);
    expect(root.querySelector('.kpis')!.getAttribute('aria-busy')).toBe('true');
    expect(root.querySelectorAll('.kpi-tile__skeleton--value')).toHaveLength(0);
    expect(root.querySelector('.progress__bar')).not.toBeNull();
    await answerAll();
    expect(root.querySelector('.kpis')!.classList.contains('kpis--refreshing')).toBe(false);
  });

  it('drops the figures of the previous period when the next ones cannot be loaded', async () => {
    await answerAll();
    expect(root.querySelector('.kpi-tile__value')).not.toBeNull();

    root.querySelector<HTMLButtonElement>('ds-filter-popover button')!.click();
    await settle();
    await choose('finances-statut', 'validé');
    summaryRequests()[0].flush('boom', { status: 500, statusText: 'Server Error' });
    await settle();

    expect(root.querySelector('.kpi-tile__value')!.textContent).toContain('—');
    expect(root.querySelector('.kpi-tile__value')!.textContent).not.toContain('37');
    expect(root.querySelector('.kpi-tile__sub')!.textContent).toContain('indisponible');
  });

  it('says so, and offers a retry, when the figures cannot be loaded', async () => {
    summaryRequests()[0].flush('boom', { status: 500, statusText: 'Server Error' });
    await settle();

    expect(root.querySelectorAll('.kpi-tile__skeleton--value')).toHaveLength(0);
    expect(root.querySelector('.kpi-tile__sub')!.textContent).toContain('indisponible');
    const failed = root.querySelector('.failed')!;
    expect(failed.textContent).toContain('Impossible de charger les chiffres');

    failed.querySelector('button')!.click();
    await settle();

    expect(summaryRequests()).toHaveLength(1);
    expect(root.querySelector('.failed')).toBeNull();
    await answerAll();
  });

  describe('search', () => {
    const typeInSearch = (value: string) => {
      const input = root.querySelector<HTMLInputElement>('.finances-search input')!;
      input.value = value;
      return input;
    };
    const emptyPage = (didYouMean?: { label: string; search: string }) => ({
      data: [],
      meta: { current_page: 1, last_page: 1, per_page: 25, total: 0, ...(didYouMean ? { didYouMean } : {}) },
      totals: { count: 0, montant: 0, litres: 0 },
    });

    it('is worded like the Historique\'s', () => {
      const input = root.querySelector<HTMLInputElement>('.finances-search input')!;

      expect(input.placeholder).toBe('Matricule, chauffeur, site…');
      expect(input.getAttribute('aria-label')).toBe('Rechercher');
    });

    it('waits for a pause in the typing, but Enter applies at once', async () => {
      await answerAll();

      const input = typeInSearch('ab992');
      input.dispatchEvent(new Event('input', { bubbles: true }));
      await settle();
      expect(summaryRequests()).toHaveLength(0);

      root.querySelector('.finances-search')!.dispatchEvent(new Event('submit', { cancelable: true }));
      await settle();
      const [applied] = summaryRequests();
      expect(applied.request.params.get('search')).toBe('ab992');
    });

    it('offers the closest plate when nothing is found, and applies it on a click', async () => {
      http.match((r) => r.url.endsWith('/finances/lignes')).forEach((r) => r.flush(emptyPage()));
      await answerAll();

      typeInSearch('ab993kh');
      root.querySelector('.finances-search')!.dispatchEvent(new Event('submit', { cancelable: true }));
      await settle();
      http.match((r) => r.url.endsWith('/finances/lignes'))[0].flush(emptyPage({ label: 'AB 992 KH', search: 'AB 992 KH' }));
      await settle();

      const empty = root.querySelector('app-empty-state')!;
      expect(empty.textContent).toContain('Aucune demande ne correspond à « ab993kh ».');
      const action = empty.querySelector<HTMLButtonElement>('.empty-state__action')!;
      expect(action.textContent).toContain('Vouliez-vous dire « AB 992 KH » ?');

      action.click();
      await settle();
      const [lines] = http.match((r) => r.url.endsWith('/finances/lignes'));
      expect(lines.request.params.get('search')).toBe('AB 992 KH');
      expect(root.querySelector<HTMLInputElement>('.finances-search input')!.value).toBe('AB 992 KH');
    });

    it('offers to clear the search when nothing is found and nothing is close', async () => {
      await answerAll();

      typeInSearch('zz555');
      root.querySelector('.finances-search')!.dispatchEvent(new Event('submit', { cancelable: true }));
      await settle();
      http.match((r) => r.url.endsWith('/finances/lignes'))[0].flush(emptyPage());
      await settle();

      const action = root.querySelector('app-empty-state .empty-state__action')!;
      expect(action.textContent).toContain('Tout effacer');
    });
  });

  describe('« Mois précis »', () => {
    const year = new Date().getFullYear();

    it('puts the year first, with « Année » as its empty choice and, with it, no month', async () => {
      await answerAll();
      await openPeriod();

      const yearSelect = root.querySelector<HTMLSelectElement>('#finances-year')!;
      const monthSelect = root.querySelector<HTMLSelectElement>('#finances-month')!;
      // Year before month in the panel.
      expect(yearSelect.compareDocumentPosition(monthSelect) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect([...yearSelect.options].map((o) => o.text)).toEqual(['Année', String(year), String(year - 1)]);
      expect(monthSelect.options[0].text).toBe('Mois');
      expect(yearSelect.value).toBe('');
      expect(root.querySelector<HTMLSelectElement>('#finances-month')!.disabled).toBe(true);
    });

    it('shows « Année » whatever other period is applied, never a year that is not', async () => {
      await answerAll();
      await openPeriod();
      [...root.querySelectorAll<HTMLButtonElement>('.pill-option')].find((b) => b.textContent!.includes('30 derniers jours'))!.click();
      await answerAll();
      await openPeriod();

      expect(root.querySelector<HTMLSelectElement>('#finances-year')!.value).toBe('');
    });

    it('choosing a year applies that year and enables the month; « Année » goes back to every date', async () => {
      await answerAll();
      await openPeriod();

      await choose('finances-year', String(year));
      const [applied] = summaryRequests();
      expect(applied.request.params.get('date_from')).toBe(`${year}-01-01`);
      await answerAll();
      // (the panel stays open after a choice in it)
      expect(root.querySelector<HTMLSelectElement>('#finances-year')!.value).toBe(String(year));
      expect(root.querySelector<HTMLSelectElement>('#finances-month')!.disabled).toBe(false);

      await choose('finances-year', '');
      const [back] = summaryRequests();
      expect(back.request.params.has('date_from')).toBe(false);
      await answerAll();
    });
  });
});

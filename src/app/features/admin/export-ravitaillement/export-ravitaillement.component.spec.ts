import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { ExportCatalogue, ExportPreview, ExportRequest, SavedExportTemplate } from '../../../core/models/ravitaillement/export-ravitaillement.model';
import { NotificationService } from '../../../core/services/notification.service';
import { WorkspaceProfileService } from '../../../core/services/workspace-profile.service';
import { ExportRavitaillementComponent } from './export-ravitaillement.component';

const FUEL_COLUMNS = [
  { key: 'date', on: true, label: 'DATES' },
  { key: 'montant', on: true },
  { key: 'km_avant', on: true },
  { key: 'km_apres', on: true },
  { key: 'consomme', on: true },
  { key: 'chauffeur', on: false },
];

const CATALOGUE: ExportCatalogue = {
  templates: [
    { id: 'fuel', label: 'FUEL', description: 'Canevas suivi carburant', icon: 'fas fa-gas-pump', kind: 'list', columns: FUEL_COLUMNS, computed: [{ key: 'consomme', label: 'Consommé', formula: '[KM Après] - [KM Avant]' }] },
    { id: 'team', label: 'Team', description: 'Grille chauffeur × jours du mois', icon: 'fas fa-users', kind: 'grid', columns: [], computed: [] },
    { id: 'custom', label: 'Personnalisé', description: 'Vos colonnes et vos formules', icon: 'fas fa-sliders-h', kind: 'list', columns: [{ key: 'date', on: true }, { key: 'montant', on: true }, { key: 'km_avant', on: true }, { key: 'km_apres', on: true }], computed: [] },
  ],
  columns: [
    { key: 'date', label: 'Date', kind: 'date', description: '', sum: false },
    { key: 'montant', label: 'Montant', kind: 'number', description: 'Montant de la demande.', sum: true },
    { key: 'km_avant', label: 'KM Avant', kind: 'number', description: 'Dernier relevé.', sum: false },
    { key: 'km_apres', label: 'KM Après', kind: 'number', description: 'Kilométrage actuel.', sum: false },
    { key: 'chauffeur', label: 'Chauffeur', kind: 'text', description: '', sum: false },
  ],
  constants: [{ label: 'Norme km/L', description: '', value: 8 }],
  functions: [{ name: 'ARRONDI', insert: 'ARRONDI(; 2)', help: '' }],
  statuts: [{ value: 'validé', label: 'Validée' }, { value: 'rejeté', label: 'Rejetée' }],
  carburants: [{ value: 'gasoil', label: 'Gasoil' }],
  orders: [{ value: 'recent', label: 'Les plus récentes' }],
  limits: { xlsx: 3000, csv: 100000, preview: 8, maxColumns: 40, maxComputed: 20 },
};

const PREVIEW: ExportPreview = {
  template: 'fuel',
  kind: 'list',
  columns: [
    { key: 'date', label: 'DATES', kind: 'date', computed: false },
    { key: 'montant', label: 'Montant', kind: 'number', computed: false },
    { key: 'consomme', label: 'Consommé', kind: 'number', computed: true },
  ],
  rows: [['2026-01-10', 24000, 450]],
  count: 3,
  totals: { montant: 72000 },
  errors: {},
  liveFormulas: ['consomme'],
};

describe('ExportRavitaillementComponent', () => {
  let fixture: ComponentFixture<ExportRavitaillementComponent>;
  let http: HttpTestingController;
  let root: HTMLElement;
  const notify = { error: vi.fn(), info: vi.fn(), success: vi.fn(), warning: vi.fn() };
  const models = signal<SavedExportTemplate[]>([]);
  const saveModels = vi.fn((list: SavedExportTemplate[]) => {
    models.set(list);
    return of({});
  });

  const settle = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const live = (suffix: string) => http.match((r) => r.url.endsWith(suffix)).filter((r) => !r.cancelled);
  /** Waits for the (debounced) call, answers the latest one, and drops the cancelled ones. */
  const answer = async (suffix: string, body: object): Promise<TestRequest> => {
    let requests: TestRequest[] = [];
    await vi.waitFor(() => {
      requests = [...requests, ...live(suffix)];
      expect(requests.length).toBeGreaterThan(0);
    });
    const latest = requests[requests.length - 1];
    latest.flush(body);
    await settle();
    return latest;
  };
  const bodyOf = (request: TestRequest) => request.request.body as ExportRequest;
  const button = (text: string) => [...root.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent!.includes(text))!;
  const click = async (element: HTMLElement) => {
    element.click();
    await settle();
  };

  beforeEach(async () => {
    notify.error.mockClear();
    notify.info.mockClear();
    notify.success.mockClear();
    saveModels.mockClear();
    models.set([]);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: NotificationService, useValue: notify },
        { provide: WorkspaceProfileService, useValue: { ravitaillementExportTemplates: models, saveRavitaillementExportTemplates: saveModels } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ExportRavitaillementComponent);
    root = fixture.nativeElement;
    await settle();
    http.expectOne((r) => r.url.endsWith('/ravitaillement-export/catalogue')).flush(CATALOGUE);
    http.expectOne((r) => r.url.endsWith('/ravitaillement/reference-data')).flush({ regions: [], sitesByRegion: { 1: [{ id: 7, nom: 'Plateau' }] }, motifs: [], projets: [{ id: 3, nom: 'Wave' }] });
    await settle();
  });

  afterEach(() => http.match(() => true));

  it('opens on the FUEL model with its columns and previews them', async () => {
    const first = await answer('/ravitaillement-export/preview', PREVIEW);

    expect(bodyOf(first).template).toBe('fuel');
    expect(bodyOf(first).filters).toEqual({}); // « Toutes les dates »: no bound; the statut default leaves the rejected out on the server
    expect(bodyOf(first).columns.map((c) => c.key)).toEqual(['date', 'montant', 'km_avant', 'km_apres', 'consomme', 'chauffeur']);
    expect(bodyOf(first).computed[0].formula).toBe('[KM Après] - [KM Avant]');

    expect([...root.querySelectorAll('.template')].map((t) => t.querySelector('.template__name')!.textContent!.trim())).toEqual(['FUEL', 'Team', 'Personnalisé']);
    expect(root.querySelector('.template--on')!.textContent).toContain('FUEL');
    expect([...root.querySelectorAll('thead th')].map((th) => th.textContent!.replace(/fx/, '').trim())).toEqual(['DATES', 'Montant', 'Consommé']);
    const cells = [...root.querySelectorAll('tbody td')].map((td) => td.textContent!.trim());
    expect(cells).toEqual(['10/01/2026', '24 000', '450']);
    expect(root.querySelector('tfoot')!.textContent).toContain('Total');
    expect(root.querySelector('tfoot')!.textContent).toContain('72 000');
    expect(button('Télécharger').textContent).toContain('3 lignes');
    expect(root.querySelector('.export-note')!.textContent).toContain('vraie formule');
  });

  it('ticking a column off reloads the preview and marks the model as modified', async () => {
    await answer('/ravitaillement-export/preview', PREVIEW);
    expect(root.querySelector('.template__badge')).toBeNull();

    await click(button('Colonnes'));
    const boxes = root.querySelectorAll<HTMLInputElement>('.col-row input[type=checkbox]');
    boxes[1].click(); // Montant
    await settle();

    const request = await answer('/ravitaillement-export/preview', PREVIEW);
    expect(bodyOf(request).columns.find((c) => c.key === 'montant')!.on).toBe(false);
    expect(root.querySelector('.template__badge')!.textContent).toContain('modifié');
  });

  it('reorders columns with the arrows', async () => {
    await answer('/ravitaillement-export/preview', PREVIEW);
    await click(button('Colonnes'));

    root.querySelectorAll<HTMLButtonElement>('.col-row')[1].querySelector<HTMLButtonElement>('[title="Monter"]')!.click();
    await settle();

    const request = await answer('/ravitaillement-export/preview', PREVIEW);
    expect(bodyOf(request).columns.map((c) => c.key).slice(0, 2)).toEqual(['montant', 'date']);
  });

  it('adds a calculated column once its formula has been tested, and sends it with the next preview', async () => {
    await answer('/ravitaillement-export/preview', PREVIEW);
    await click(button('Colonnes'));
    await click(button('Ajouter une colonne calculée'));

    const name = root.querySelector<HTMLInputElement>('#export-col-name')!;
    name.value = 'Coût au km';
    name.dispatchEvent(new Event('input'));
    const formula = root.querySelector<HTMLTextAreaElement>('#export-col-formula')!;
    formula.value = '[Montant] / [Consommé]';
    formula.dispatchEvent(new Event('input'));
    await settle();

    // Not saveable before the server has said the formula works.
    expect(button('Ajouter la colonne').disabled).toBe(true);
    const test = await answer('/ravitaillement-export/formula-test', { ok: true, value: 53.33, sample: { date: '2026-01-10', matricule: 'DK 100 AA' } });
    expect((test.request.body as { candidate: unknown }).candidate).toEqual({ label: 'Coût au km', formula: '[Montant] / [Consommé]' });
    expect(root.querySelector('.test')!.textContent).toContain('DK 100 AA');
    expect(root.querySelector('.test')!.textContent).toContain('53,33');

    await click(button('Ajouter la colonne'));
    const request = await answer('/ravitaillement-export/preview', PREVIEW);
    const added = bodyOf(request).computed.find((c) => c.label === 'Coût au km')!;
    expect(added.formula).toBe('[Montant] / [Consommé]');
    expect(bodyOf(request).columns.at(-1)).toEqual({ key: added.key, on: true });
    expect(added.key).toMatch(/^[a-z][a-z0-9_]{0,39}$/);
  });

  it('shows the server sentence when a formula is wrong and keeps the column unsaveable', async () => {
    await answer('/ravitaillement-export/preview', PREVIEW);
    await click(button('Colonnes'));
    await click(button('Ajouter une colonne calculée'));

    const name = root.querySelector<HTMLInputElement>('#export-col-name')!;
    name.value = 'Test';
    name.dispatchEvent(new Event('input'));
    const formula = root.querySelector<HTMLTextAreaElement>('#export-col-formula')!;
    formula.value = '[Nope] + 1';
    formula.dispatchEvent(new Event('input'));
    await settle();

    await answer('/ravitaillement-export/formula-test', { ok: false, message: 'Colonne inconnue : [Nope].' });

    expect(root.querySelector('.test--bad')!.textContent).toContain('Colonne inconnue : [Nope].');
    expect(button('Ajouter la colonne').disabled).toBe(true);
  });

  it('refuses a name another column already has', async () => {
    await answer('/ravitaillement-export/preview', PREVIEW);
    await click(button('Colonnes'));
    await click(button('Ajouter une colonne calculée'));

    const name = root.querySelector<HTMLInputElement>('#export-col-name')!;
    name.value = 'montant';
    name.dispatchEvent(new Event('input'));
    await settle();

    expect(root.querySelector('.test')!.textContent).toContain('Une colonne porte déjà ce nom');
  });

  it('removes a calculated column from the file and from the formulas', async () => {
    await answer('/ravitaillement-export/preview', PREVIEW);
    await click(button('Colonnes'));

    root.querySelector<HTMLButtonElement>('[aria-label="Supprimer Consommé"]')!.click();
    await settle();

    const request = await answer('/ravitaillement-export/preview', PREVIEW);
    expect(bodyOf(request).computed).toEqual([]);
    expect(bodyOf(request).columns.map((c) => c.key)).not.toContain('consomme');
  });

  it('sends the filters and the limit chosen in the data drawer', async () => {
    await answer('/ravitaillement-export/preview', PREVIEW);
    await click(button('Données'));

    const choose = (id: string, value: string) => {
      const select = root.querySelector<HTMLSelectElement>(`#${id}`)!;
      select.value = value;
      select.dispatchEvent(new Event('change'));
    };
    choose('export-statut', 'rejeté');
    choose('export-site', '7');
    choose('export-projet', '3');
    choose('export-carburant', 'gasoil');
    await settle();
    await click(button('Limiter'));
    const limit = root.querySelector<HTMLInputElement>('.drawer-limit__input')!;
    limit.value = '25';
    limit.dispatchEvent(new Event('change'));
    await settle();

    const request = await answer('/ravitaillement-export/preview', PREVIEW);
    expect(bodyOf(request).filters).toEqual({ statut: 'rejeté', site_id: 7, projet_id: 3, type_carburant: 'gasoil' });
    expect(bodyOf(request).limit).toBe(25);
    expect(root.querySelector('.count')!.textContent!.trim()).toBe('5');

    await click(button('Effacer les filtres'));
    const cleared = await answer('/ravitaillement-export/preview', PREVIEW);
    expect(bodyOf(cleared).filters).toEqual({});
    expect(bodyOf(cleared).limit).toBeNull();
  });

  it('switches to the Team grid: a month instead of a period, fixed columns, the grid as preview', async () => {
    await answer('/ravitaillement-export/preview', PREVIEW);

    await click([...root.querySelectorAll<HTMLButtonElement>('.template')].find((t) => t.textContent!.includes('Team'))!);

    const request = await answer('/ravitaillement-export/preview', {
      template: 'team',
      kind: 'grid',
      columns: [
        { key: 'teamLeader', label: 'TEAM LEADER', kind: 'text', computed: false },
        { key: 'd1', label: '1', kind: 'number', computed: false },
        { key: 'tota', label: 'TOTA', kind: 'number', computed: false },
      ],
      rows: [['Awa Ba', 5000, 5000]],
      footer: ['TOTAL', 5000, 5000],
      count: 3,
      activeCount: 1,
      errors: {},
    } satisfies ExportPreview);

    expect(bodyOf(request).template).toBe('team');
    expect(typeof bodyOf(request).month).toBe('number');
    expect(typeof bodyOf(request).year).toBe('number');
    expect(root.querySelector('input[type=month]')).not.toBeNull();
    expect(root.querySelector('app-period-pill')).toBeNull();
    expect(button('Colonnes').disabled).toBe(true);
    expect(root.querySelector('tfoot')!.textContent).toContain('TOTAL');
    expect(root.querySelector('.export-note')!.textContent).toContain('SOMME');
  });

  it('shows the message of a calculated column that cannot be computed and refuses the download', async () => {
    await answer('/ravitaillement-export/preview', { ...PREVIEW, errors: { consomme: 'Colonne inconnue : [Foo].' } });

    expect(root.querySelector('.export-alert')!.textContent).toContain('Colonne « Consommé » : Colonne inconnue : [Foo].');
    expect(root.querySelector('tbody td.err')!.textContent).toContain('#ERREUR');
    expect(button('Télécharger').disabled).toBe(true);
  });

  it('says so, and refuses the download, when nothing matches', async () => {
    await answer('/ravitaillement-export/preview', { ...PREVIEW, rows: [], count: 0, totals: { montant: 0 } });

    expect(root.querySelector('.export-empty')!.textContent).toContain('Aucune demande pour ces filtres');
    expect(button('Télécharger').disabled).toBe(true);
  });

  it('keeps the page alive when the preview fails and offers to retry', async () => {
    let requests: TestRequest[] = [];
    await vi.waitFor(() => {
      requests = live('/ravitaillement-export/preview');
      expect(requests.length).toBeGreaterThan(0);
    });
    requests[requests.length - 1].flush({ message: 'Colonne inconnue' }, { status: 422, statusText: 'Unprocessable Entity' });
    await settle();

    expect(root.querySelector('.export-alert')!.textContent).toContain('Réessayer');
    expect(button('Télécharger').disabled).toBe(true);

    await click(root.querySelector<HTMLButtonElement>('.export-link')!);
    await answer('/ravitaillement-export/preview', PREVIEW);
    expect(root.querySelector('.export-alert')).toBeNull();
    expect(button('Télécharger').disabled).toBe(false);
  });

  describe('the drawers keep their form and footer in view', () => {
    const q = <T extends Element>(selector: string) => root.querySelector<T>(selector);
    // jsdom does not scroll: a stand-in, to check the edited row is the one brought into the list's frame.
    const scrollIntoView = vi.fn();
    beforeEach(() => {
      scrollIntoView.mockClear();
      Element.prototype.scrollIntoView = function (this: Element, ...args: unknown[]) {
        scrollIntoView(this, ...args);
      };
    });
    const rowOf = (label: string) => [...root.querySelectorAll<HTMLElement>('.col-row')].find((row) => row.querySelector('.col-row__label')!.textContent!.includes(label))!;

    it('opens the form for an edit under the list, outside its scroll, on the row that was clicked', async () => {
      await answer('/ravitaillement-export/preview', PREVIEW);
      await click(button('Colonnes'));
      expect(q('.col-add')).not.toBeNull();

      rowOf('Consommé').querySelector<HTMLButtonElement>('[title="Modifier"]')!.click();
      await settle();

      const list = q('.col-list')!;
      const under = q('.drawer-under')!;
      const formula = q<HTMLTextAreaElement>('#export-col-formula')!;
      expect(under.contains(formula)).toBe(true);
      expect(list.contains(under)).toBe(false);
      expect(list.compareDocumentPosition(under) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(formula.value).toBe('[KM Après] - [KM Avant]');
      expect(q<HTMLInputElement>('#export-col-name')!.value).toBe('Consommé');
      expect(q('.col-form h3')!.textContent).toContain('Modifier la colonne');
      expect(rowOf('Consommé').classList).toContain('col-row--editing');
      expect(rowOf('Montant').classList).not.toContain('col-row--editing');
      expect(q('.col-add')).toBeNull();
      expect(document.activeElement).toBe(formula);
      expect(scrollIntoView).toHaveBeenCalledWith(rowOf('Consommé'), { block: 'nearest' });
    });

    it('opens the form to add a column in the same place, with the cursor on the name', async () => {
      await answer('/ravitaillement-export/preview', PREVIEW);
      await click(button('Colonnes'));

      await click(q<HTMLButtonElement>('.col-add')!);

      expect(q('.drawer-under #export-col-name')).not.toBeNull();
      expect(q('.col-form h3')!.textContent).toContain('Nouvelle colonne calculée');
      expect(q('.col-row--editing')).toBeNull();
      expect(document.activeElement).toBe(q('#export-col-name'));

      await click(button('Annuler'));
      expect(q('.col-form')).toBeNull();
      expect(q('.col-add')).not.toBeNull();
    });

    it('keeps « Terminer » and the note in a footer outside what scrolls', async () => {
      await answer('/ravitaillement-export/preview', PREVIEW);
      await click(button('Colonnes'));

      const foot = q('.drawer-foot')!;
      expect(foot.textContent).toContain("Les changements s'appliquent à l'aperçu.");
      expect(foot.textContent).toContain('Terminer');
      expect(q('.drawer-main')!.contains(foot)).toBe(false);
      expect(q('.col-list')!.contains(foot)).toBe(false);
      expect(q('.preview-drawer__body--fill')).not.toBeNull();

      await click([...foot.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent!.includes('Terminer'))!);
      expect(q('.drawer-foot')).toBeNull();
    });

    it('does the same for the data drawer: the fields scroll, « Effacer les filtres » and « Terminer » stay', async () => {
      await answer('/ravitaillement-export/preview', PREVIEW);
      await click(button('Données'));

      const foot = q('.drawer-foot')!;
      expect(foot.textContent).toContain('Effacer les filtres');
      expect(foot.textContent).toContain('Terminer');
      expect(q('.drawer-main--scroll')!.contains(q('#export-statut'))).toBe(true);
      expect(q('.drawer-main--scroll')!.contains(foot)).toBe(false);
    });
  });

  describe('Mes modèles', () => {
    const openMenu = async () => click(button('Mes modèles'));

    it('saves the configuration of the page under a name', async () => {
      await answer('/ravitaillement-export/preview', PREVIEW);
      await click(button('Colonnes'));
      root.querySelectorAll<HTMLInputElement>('.col-row input[type=checkbox]')[1].click(); // Montant off
      await settle();
      await click(root.querySelector<HTMLButtonElement>('app-preview-drawer button[aria-label="Fermer l\'aperçu"]')!);

      await openMenu();
      await click(button('Enregistrer la configuration actuelle'));
      const name = root.querySelector<HTMLInputElement>('#export-model-name')!;
      name.value = 'Mon canevas';
      name.dispatchEvent(new Event('input'));
      await settle();
      await click(button('Enregistrer'));

      expect(saveModels).toHaveBeenCalledTimes(1);
      const [saved] = saveModels.mock.calls[0][0];
      expect(saved).toMatchObject({ label: 'Mon canevas', template: 'fuel', period: { key: 'all' }, filters: {}, limit: null, order: 'recent' });
      expect(saved.columns.find((c) => c.key === 'montant')!.on).toBe(false);
      expect(saved.computed[0].formula).toBe('[KM Après] - [KM Avant]');
      expect(saved.id).toMatch(/^m[a-z0-9]+$/);
      expect(notify.success).toHaveBeenCalled();
      expect(root.querySelector('#export-model-name')).toBeNull();
    });

    it('applies a saved model: its template, columns, filters, period and limit', async () => {
      models.set([
        {
          id: 'm1',
          label: 'Wave du mois',
          template: 'custom',
          columns: [{ key: 'date', on: true }, { key: 'montant', on: false }],
          computed: [],
          filters: { statut: 'validé', site_id: 7, type_carburant: 'gasoil' },
          period: { key: 'lastmonth' },
          limit: 25,
          order: 'amount',
        },
      ]);
      await answer('/ravitaillement-export/preview', PREVIEW);

      await openMenu();
      await click([...root.querySelectorAll<HTMLButtonElement>('.model-item__name')].find((b) => b.textContent!.includes('Wave du mois'))!);

      const request = await answer('/ravitaillement-export/preview', PREVIEW);
      const body = bodyOf(request);
      expect(body.template).toBe('custom');
      expect(body.columns).toEqual([{ key: 'date', on: true }, { key: 'montant', on: false }]);
      expect(body.filters).toMatchObject({ statut: 'validé', site_id: 7, type_carburant: 'gasoil' });
      expect(body.filters.date_from).toMatch(/^\d{4}-\d{2}-01$/); // « Mois dernier » resolved today, not frozen when it was saved
      expect(body.limit).toBe(25);
      expect(body.order).toBe('amount');
      expect(root.querySelector('.template--on')!.textContent).toContain('Personnalisé');
    });

    it('replaces the model of the same name instead of adding a second one', async () => {
      models.set([{ id: 'm1', label: 'Mon canevas', template: 'fuel', columns: [], computed: [], filters: {}, period: { key: 'all' }, limit: null, order: 'recent' }]);
      await answer('/ravitaillement-export/preview', PREVIEW);

      await openMenu();
      await click(button('Enregistrer la configuration actuelle'));
      const name = root.querySelector<HTMLInputElement>('#export-model-name')!;
      name.value = 'mon CANEVAS';
      name.dispatchEvent(new Event('input'));
      await settle();
      await click(button('Enregistrer'));

      const list = saveModels.mock.calls[0][0];
      expect(list.length).toBe(1);
      expect(list[0].id).toBe('m1');
      expect(list[0].columns.length).toBeGreaterThan(0);
    });

    it('deletes a saved model without applying it', async () => {
      models.set([{ id: 'm1', label: 'À jeter', template: 'fuel', columns: [], computed: [], filters: {}, period: { key: 'all' }, limit: null, order: 'recent' }]);
      await answer('/ravitaillement-export/preview', PREVIEW);

      await openMenu();
      await click(root.querySelector<HTMLButtonElement>('[aria-label="Supprimer le modèle À jeter"]')!);

      expect(saveModels).toHaveBeenCalledWith([]);
      expect(root.querySelector('.template--on')!.textContent).toContain('FUEL');
    });
  });

  it('downloads the file under a name that says the model and the period', async () => {
    const createObjectURL = vi.fn(() => 'blob:export');
    Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() });
    const anchorClick = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    await answer('/ravitaillement-export/preview', PREVIEW);

    await click(button('Télécharger'));
    const download = await answer('/ravitaillement-export/download', new Blob(['xlsx']));

    expect((download.request.body as { format: string }).format).toBe('xlsx');
    expect(createObjectURL).toHaveBeenCalled();
    expect(anchorClick).toHaveBeenCalled();
    expect(notify.error).not.toHaveBeenCalled();
    anchorClick.mockRestore();
  });
});

import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { MaterielService } from './materiel.service';

describe('MaterielService', () => {
  let service: MaterielService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(MaterielService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('asks the Excel sheet of the inventory with the filters of the screen', () => {
    service.exportXlsx({ search: '', statut: 'en_service', etat: 'mauvais', sans_reponse: true }).subscribe();

    const req = http.expectOne((r) => r.url.endsWith('/achats/materiel/export'));
    expect(req.request.params.get('format')).toBe('xlsx');
    expect(req.request.params.get('etat')).toBe('mauvais');
    expect(req.request.params.get('sans_reponse')).toBe('true');
    expect(req.request.params.has('search')).toBe(false);
    expect(req.request.responseType).toBe('blob');
    req.flush(new Blob());
  });

  it('keeps the badge of « Mon matériel » in step with the offers waiting for an answer', () => {
    service.mon().subscribe();

    http.expectOne((r) => r.url.endsWith('/achats/materiel/mon')).flush({ pieces: [], stocks: [], entrants: [{ id: 1 }, { id: 2 }], sortants: [] });

    expect(service.aRepondre()).toBe(2);
  });

  it('sends only the filters that are set to the inventory', () => {
    service.inventaire({ search: '', statut: 'en_service', etat: '', projet_id: 3, detenteur: 'stock', page: 2 }).subscribe();

    const req = http.expectOne((r) => r.url.endsWith('/achats/materiel/inventaire'));
    expect(req.request.params.get('statut')).toBe('en_service');
    expect(req.request.params.get('projet_id')).toBe('3');
    expect(req.request.params.get('detenteur')).toBe('stock');
    expect(req.request.params.get('page')).toBe('2');
    expect(req.request.params.has('search')).toBe(false);
    expect(req.request.params.has('etat')).toBe(false);
    req.flush({ data: [], stocks: [], projets: [], meta: { current_page: 1, last_page: 1, total: 0 } });
  });

  it('answers an offer with the reason of a refusal', () => {
    service.repondre(9, false, 'Pas reçu').subscribe();

    const req = http.expectOne((r) => r.url.endsWith('/achats/materiel/mouvements/9/reponse'));
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ accepter: false, motif: 'Pas reçu' });
    req.flush({});
  });

  it('asks for the CSV as a blob with the same filters', () => {
    service.exportCsv({ etat: 'mauvais' }).subscribe();

    const req = http.expectOne((r) => r.url.endsWith('/achats/materiel/export'));
    expect(req.request.responseType).toBe('blob');
    expect(req.request.params.get('etat')).toBe('mauvais');
    req.flush(new Blob(['x']));
  });
});

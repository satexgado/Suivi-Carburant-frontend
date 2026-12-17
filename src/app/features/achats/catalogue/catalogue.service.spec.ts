import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { CatalogueService } from './catalogue.service';

describe('CatalogueService — free-typed names', () => {
  let service: CatalogueService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(CatalogueService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists the names waiting for a link', () => {
    let result: unknown;
    service.aRattacher().subscribe((r) => (result = r));
    const req = http.expectOne((r) => r.url.endsWith('/achats/articles/a-rattacher'));
    expect(req.request.method).toBe('GET');
    req.flush({ data: [{ libelle: 'Soudeuse fibre', modeSuivi: 'unite', unite: 'pièce', lignes: 2, demandes: 2 }] });
    expect(result).toEqual([{ libelle: 'Soudeuse fibre', modeSuivi: 'unite', unite: 'pièce', lignes: 2, demandes: 2 }]);
  });

  it('links a name to an article of the catalogue', () => {
    service.rattacher('Soudeuse fibre', 7).subscribe();
    const req = http.expectOne((r) => r.url.endsWith('/achats/articles/rattacher'));
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ libelle: 'Soudeuse fibre', articleId: 7 });
    req.flush({ rattachees: 2, ignorees: 0 });
  });
});

import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { DemandesService } from './demandes.service';
import { statutBadge } from './statut.util';

describe('DemandesService', () => {
  let service: DemandesService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(DemandesService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('sends only the filters that are set', () => {
    service.list({ statut: 'rejetee', search: '', projet_id: '', mine: true, from: '2026-01-01', page: 2 }).subscribe();

    const req = http.expectOne((r) => r.url.endsWith('/achats/demandes'));
    expect(req.request.params.get('statut')).toBe('rejetee');
    expect(req.request.params.get('mine')).toBe('1');
    expect(req.request.params.get('from')).toBe('2026-01-01');
    expect(req.request.params.get('page')).toBe('2');
    expect(req.request.params.has('search')).toBe(false);
    expect(req.request.params.has('projet_id')).toBe(false);
    req.flush({ data: [], meta: {}, counts: {}, projets: [] });
  });

  it('sends a decision with its comment and refreshes the « Traitement » badge', () => {
    service.decideBesoin(5, 'rejeter', 'Déjà en stock').subscribe();

    const req = http.expectOne((r) => r.url.endsWith('/achats/demandes/5/besoin'));
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ decision: 'rejeter', commentaire: 'Déjà en stock' });
    req.flush({});

    http.expectOne((r) => r.url.endsWith('/achats/demandes/compteurs')).flush({ files: { a_valider: 3 }, total: 3 });
    expect(service.traitementCount()).toBe(3);
  });

  it('sends a validation without comment as null', () => {
    service.decidePrix(5, 'valider', '').subscribe();

    const req = http.expectOne((r) => r.url.endsWith('/achats/demandes/5/prix'));
    expect(req.request.body).toEqual({ decision: 'valider', commentaire: null });
    req.flush({});
    http.expectOne((r) => r.url.endsWith('/achats/demandes/compteurs')).flush({ files: {}, total: 0 });
  });

  it('keeps the badge untouched when the count cannot be read', () => {
    service.traitementCount.set(4);
    service.refreshCounts();

    http.expectOne((r) => r.url.endsWith('/achats/demandes/compteurs')).flush({}, { status: 403, statusText: 'Forbidden' });
    expect(service.traitementCount()).toBe(4);
  });
});

describe('statutBadge', () => {
  const base = { statutLabel: 'x', etape: null, etapeLabel: null } as const;

  it('colours each status', () => {
    expect(statutBadge({ ...base, statut: 'validee' }).variant).toBe('success');
    expect(statutBadge({ ...base, statut: 'rejetee' }).variant).toBe('danger');
    expect(statutBadge({ ...base, statut: 'cloturee' }).variant).toBe('neutral');
    expect(statutBadge({ ...base, statut: 'en_approvisionnement' }).variant).toBe('info');
    expect(statutBadge({ ...base, statut: 'en_attente', etape: 'prix_a_valider' }).variant).toBe('warning');
  });

  it('shows a request sent back to the buyer in red', () => {
    expect(statutBadge({ ...base, statut: 'en_attente', etape: 'renvoyee' }).variant).toBe('danger');
  });
});

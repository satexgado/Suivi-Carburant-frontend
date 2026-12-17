import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject, of } from 'rxjs';
import { DemandePageComponent } from './demande-page.component';
import { DemandesService } from '../demandes.service';
import { DemandeMateriel } from '../../../../core/models/achats/demande-materiel.model';

describe('DemandePageComponent', () => {
  function build(state: unknown, ids = { ids: [11, 10, 9], total: 11, limit: 500 }) {
    history.replaceState(state, '');
    const params = new BehaviorSubject(convertToParamMap({ id: '10' }));
    const service = {
      get: vi.fn((id: string) => of({ id: Number(id), numero: `DM-${id}`, lignes: [], can: {}, livraison: { livrees: 0, total: 0 }, statut: 'en_attente' } as unknown as DemandeMateriel)),
      ids: vi.fn(() => of(ids)),
    };
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: DemandesService, useValue: service }, { provide: ActivatedRoute, useValue: { paramMap: params } }],
    });
    const fixture = TestBed.createComponent(DemandePageComponent);
    const c = fixture.componentInstance as unknown as Record<string, any>;
    c['ngOnInit']();
    return { c, service, params, navigate: vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true) };
  }

  it('opened from the list: counter, neighbours and the origin view in the breadcrumb', () => {
    const { c, service } = build({ from: 'achats-demandes', label: 'En attente', query: { statut: 'en_attente' } });
    expect(service.ids).toHaveBeenCalledWith({ statut: 'en_attente' });
    expect(c['originLabel']()).toBe('En attente');
    expect(c['hasNavigation']()).toBe(true);
    expect(c['positionLabel']()).toBe('2 sur 11');
    expect(c['previousId']()).toBe(11);
    expect(c['nextId']()).toBe(9);
  });

  it('the counter says « + » when the list is longer than what the server walks through', () => {
    const { c } = build({ from: 'achats-demandes', label: 'Toutes', query: {} }, { ids: [11, 10, 9], total: 1159, limit: 500 });
    expect(c['positionLabel']()).toBe('2 sur 1159+');
  });

  it('opened directly (no list context): no counter, no arrows, nothing asked to the server', () => {
    const { c, service } = build(null);
    expect(service.ids).not.toHaveBeenCalled();
    expect(c['hasNavigation']()).toBe(false);
  });

  it('the arrows keep the list context when moving to the neighbour', () => {
    const state = { from: 'achats-demandes', label: 'Toutes', query: {} };
    const { c, navigate } = build(state);
    c['open'](c['nextId']());
    expect(navigate).toHaveBeenCalledWith(['/achats/demandes', 9], { state });
    c['open'](null);
    expect(navigate).toHaveBeenCalledTimes(1);
  });
});

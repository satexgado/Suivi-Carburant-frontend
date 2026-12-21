import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { DetiensListComponent } from './detiens-list.component';
import { Materiel } from '../../../../../core/models/achats/materiel.model';

function piece(over: Partial<Materiel>): Materiel {
  return {
    id: 1, code: 'MAT-1', libelle: 'Perceuse', categorie: 'Outillage', serie: null, etat: 'bon', etatLabel: 'Bon', statut: 'en_service',
    projet: { id: 1, nom: 'Wave' }, mouvementEnAttente: null, reparation: null, garantie: null, dernierMouvement: null,
    can: { transferer: true, remettre: false, signalerEtat: true, sortir: false, demanderRemplacement: false },
    ...over,
  } as unknown as Materiel;
}

describe('DetiensListComponent', () => {
  function build(pieces: Materiel[], annulables: number[] = []) {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(DetiensListComponent);
    fixture.componentRef.setInput('pieces', pieces);
    fixture.componentRef.setInput('annulables', annulables);
    fixture.detectChanges();
    return { fixture, c: fixture.componentInstance as unknown as Record<string, any>, el: fixture.nativeElement as HTMLElement };
  }

  const MAUVAISE = piece({ id: 2, code: 'MAT-2', libelle: 'OTDR', etat: 'mauvais', etatLabel: 'Mauvais', can: { transferer: true, remettre: false, signalerEtat: true, sortir: false, demanderRemplacement: true } });
  const REPARATION = piece({ id: 3, code: 'MAT-3', libelle: 'Perforateur', statut: 'reparation', projet: { id: 2, nom: 'Expresso' }, reparation: { prestataire: 'Bosch', retourPrevu: '2026-12-20', depuis: '2026-12-09T08:00:00Z', enRetard: false } as never });
  const ATTENTE = piece({ id: 4, code: 'MAT-4', libelle: 'Échelle', mouvementEnAttente: { id: 9, type: 'transfert', de: null, vers: 'Ibrahima Fall', depuis: new Date().toISOString(), enRetard: false } });

  it('counts the pieces by situation and lists what needs the holder first', () => {
    const { c } = build([piece({}), MAUVAISE, REPARATION, ATTENTE], [9]);
    expect(c['compteurs']()).toEqual({ toutes: 4, mauvais: 1, reparation: 1, attente: 1 });
    expect(c['points']().map((p: { kind: string }) => p.kind)).toEqual(['mauvais', 'transfert']);
  });

  it('gives one main action per row: replace a bad piece, transfer a good one, none at the repairer or while an offer waits', () => {
    const { c } = build([]);
    expect(c['principale'](MAUVAISE)).toBe('remplacer');
    expect(c['principale'](piece({}))).toBe('transferer');
    expect(c['principale'](REPARATION)).toBeNull();
    expect(c['principale'](ATTENTE)).toBeNull();
  });

  it('lets the author cancel a proposal', () => {
    expect(build([ATTENTE], [9]).c['peutAnnuler'](ATTENTE)).toBe(true);
  });

  it('does not let anybody else cancel it', () => {
    expect(build([ATTENTE], []).c['peutAnnuler'](ATTENTE)).toBe(false);
  });

  it('filters by counter and by search (name, code or serial)', () => {
    const { c } = build([piece({ serie: 'FJ-77' }), MAUVAISE]);
    c['setFiltre']('mauvais');
    expect(c['filtrees']().map((p: Materiel) => p.id)).toEqual([2]);
    c['setFiltre']('mauvais'); // a second click clears it
    c['recherche'].set('fj-77');
    expect(c['filtrees']().map((p: Materiel) => p.id)).toEqual([1]);
  });

  it('names who the piece came from, or the store', () => {
    const { c } = build([]);
    const at = '2026-09-12T08:00:00Z';
    expect(c['origine'](piece({ dernierMouvement: { type: 'remise', typeLabel: 'Remise', at, de: 'Awa Ndiaye' } }))).toContain('Remise de Awa Ndiaye');
    expect(c['origine'](piece({ dernierMouvement: { type: 'remise', typeLabel: 'Remise', at, de: null } }))).toContain('Remise du magasin');
  });

  it('lists the consumables with the pieces, under their project', () => {
    const { fixture, c, el } = build([piece({})]);
    fixture.componentRef.setInput('stocks', [{ id: 1, code: 'CON-0004', libelle: 'Ruban adhésif', unite: 'rouleau', quantite: 8, projet: { id: 1, nom: 'Wave' }, detenteur: null, enStock: false }]);
    fixture.detectChanges();

    expect(c['compteurs']().toutes).toBe(2);
    expect(el.querySelector('.dl-group__n')?.textContent).toContain('1 consommable');
    expect(el.querySelector('.dl-row--stock')?.textContent).toContain('il vous reste 8 rouleaux');

    c['setFiltre']('mauvais'); // a consumable has no state
    expect(c['stocksFiltres']()).toEqual([]);
  });

  it('shows the calm line when nothing needs attention', () => {
    const { el } = build([piece({})]);
    expect(el.textContent).toContain('Rien à signaler');
    expect(el.querySelector('.dl-points')).toBeNull();
  });
});

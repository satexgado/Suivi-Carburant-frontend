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

  it('counts the pieces by situation', () => {
    const { c } = build([piece({}), MAUVAISE, REPARATION, ATTENTE], [9]);
    expect(c['compteurs']()).toEqual({ toutes: 4, mauvais: 1, reparation: 1, attente: 1 });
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

  it('filters by situation and by search (name, code or serial)', () => {
    const { c } = build([piece({ serie: 'FJ-77' }), MAUVAISE]);
    c['filtre'].set('mauvais');
    expect(c['filtrees']().map((p: Materiel) => p.id)).toEqual([2]);
    c['filtre'].set('toutes');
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

    c['filtre'].set('mauvais'); // a consumable has no state
    expect(c['stocksFiltres']()).toEqual([]);
  });

  it('offers the cancel button on the row of a proposal of mine, and only then', () => {
    const boutons = (annulables: number[]) => [...build([ATTENTE], annulables).el.querySelectorAll('.dl-row__actions button')].map((b) => b.textContent?.trim());
    expect(boutons([9])).toEqual(['Annuler la proposition']);
    TestBed.resetTestingModule();
    expect(boutons([])).toEqual([]);
  });

  it('says when a bad piece is still under warranty', () => {
    const { el } = build([{ ...MAUVAISE, garantie: { statut: 'sous_garantie', joursRestants: 12, bientot: true } as never }]);
    expect(el.querySelector('.dl-warranty')?.textContent).toContain('sous garantie 12 jours');
  });
});

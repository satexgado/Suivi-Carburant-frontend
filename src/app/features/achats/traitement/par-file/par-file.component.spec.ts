import { TestBed } from '@angular/core/testing';
import { registerLocaleData } from '@angular/common';
import localeFr from '@angular/common/locales/fr';
import { of } from 'rxjs';
import { ParFileComponent } from './par-file.component';
import { DemandesService } from '../../demandes/demandes.service';
import { DemandeMateriel } from '../../../../core/models/achats/demande-materiel.model';
import { Permission } from '../../../../core/models/auth/permission.enum';
import { QUEUES } from '../traitement.component';

registerLocaleData(localeFr);

const demande = (id: number, over: Partial<DemandeMateriel> = {}): DemandeMateriel =>
  ({
    id,
    numero: `DM-${id}`,
    objet: `Objet ${id}`,
    projet: { id: 1, nom: 'Expresso' },
    site: null,
    urgence: 'normale',
    justification: 'Besoin',
    statut: 'en_attente',
    statutLabel: 'En attente',
    etape: 'prix_a_estimer',
    etapeLabel: null,
    demandeur: 'Awa',
    createdAt: new Date().toISOString(),
    nbLignes: 1,
    livraison: { livrees: 0, partielles: 0, total: 1 },
    lignes: [{ id: id * 10, libelle: 'Casque', quantite: 2, unite: 'pièce', livraison: 'en_attente', resteOuvert: false, nouvelArticle: false }],
    can: { decideBesoin: false, estimer: true, decidePrix: false, approvisionner: false, cloturer: false },
    ...over,
  }) as unknown as DemandeMateriel;

describe('ParFileComponent', () => {
  function build(lists: DemandeMateriel[][], focus: { queue: 'a_estimer'; id: number } | null = null) {
    const list = vi.fn();
    lists.forEach((rows) => list.mockReturnValueOnce(of({ data: rows, meta: { total: rows.length }, counts: {}, projets: [] })));
    TestBed.configureTestingModule({ providers: [{ provide: DemandesService, useValue: { list } }] });
    const fixture = TestBed.createComponent(ParFileComponent);
    fixture.componentRef.setInput('queues', QUEUES.filter((q) => q.permission === Permission.MaterielEstimer));
    fixture.componentRef.setInput('counts', { files: { a_estimer: 3 }, total: 3 });
    fixture.componentRef.setInput('focus', focus);
    fixture.detectChanges();
    return { fixture, c: fixture.componentInstance as unknown as Record<string, any>, list };
  }

  it('opens the first queue, as the server orders it (urgent first, then oldest), on its first request', () => {
    const { c, list } = build([[demande(1), demande(2), demande(3)]]);
    expect(list).toHaveBeenCalledWith(expect.objectContaining({ file: 'a_estimer' }));
    expect(c['selectedId']()).toBe(1);
    expect(c['sessionTotal']()).toBe(3);
    expect(c['processed']()).toBe(0);
  });

  it('opens on the request asked for by « Par demande »', () => {
    const { c } = build([[demande(1), demande(2), demande(3)]], { queue: 'a_estimer', id: 3 });
    expect(c['current']().key).toBe('a_estimer');
    expect(c['selectedId']()).toBe(3);
  });

  it('« … et suivante »: counts the request that left the queue and moves to the one that followed', () => {
    const { c } = build([[demande(1), demande(2), demande(3)], [demande(2), demande(3)]]);
    c['onDone'](demande(1));
    expect(c['processed']()).toBe(1);
    expect(c['selectedId']()).toBe(2);
    expect(c['sessionTotal']()).toBe(3);
    expect(c['progress']()).toBeCloseTo(33.3, 0);
  });

  it('a request that stays in the queue after the action (a half delivery) is not counted as treated', () => {
    const { c } = build([[demande(1), demande(2)], [demande(1), demande(2)]]);
    c['onDone'](demande(1));
    expect(c['processed']()).toBe(0);
    expect(c['selectedId']()).toBe(2);
  });

  it('« Passer » puts the request at the end and selects the next one; ↑/↓ walk through the queue', () => {
    const { c } = build([[demande(1), demande(2), demande(3)]]);
    c['skip']();
    expect(c['rows']().map((r: DemandeMateriel) => r.id)).toEqual([2, 3, 1]);
    expect(c['selectedId']()).toBe(2);
    c['step'](1);
    expect(c['selectedId']()).toBe(3);
    c['step'](1);
    c['step'](1);
    expect(c['selectedId']()).toBe(1);
    c['step'](-1);
    c['step'](-1);
    c['step'](-1);
    expect(c['selectedId']()).toBe(2);
  });

  it('writes the line under the number from the step of the queue', () => {
    const { c } = build([[demande(1)]]);
    expect(c['info'](demande(1, { nbLignes: 2 }))).toBe('2 articles');
    expect(c['info'](demande(1, { nbLignes: 1 }))).toBe('1 article');
  });
});

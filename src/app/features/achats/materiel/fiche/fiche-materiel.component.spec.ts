import { TestBed } from '@angular/core/testing';
import { registerLocaleData } from '@angular/common';
import localeFr from '@angular/common/locales/fr';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { FicheMaterielComponent } from './fiche-materiel.component';
import { MaterielService } from '../materiel.service';
import { AuthService } from '../../../../core/services/auth.service';
import { Materiel, Mouvement } from '../../../../core/models/achats/materiel.model';

registerLocaleData(localeFr);

const mvt = (over: Partial<Mouvement>): Mouvement =>
  ({ id: 1, type: 'reception', typeLabel: 'Réception', statut: 'accepte', etat: null, motif: null, note: null, auteur: 'Ibrahima Sarr', auteurRole: 'Responsable achat', de: null, vers: null, fichiers: [], createdAt: '2026-10-03T10:00:00Z', reponduLe: null, ...over }) as Mouvement;

const noRights = { transferer: false, remettre: false, signalerEtat: false, sortir: false, demanderRemplacement: false };

const piece = (mouvements: Mouvement[], can = { ...noRights, signalerEtat: true }): Materiel =>
  ({
    id: 7,
    code: 'MAT-1',
    libelle: 'Soudeuse',
    recuLe: '2026-10-03',
    etat: 'moyen',
    etatLabel: 'Moyen',
    statut: 'en_service',
    detenteur: { id: 2, name: 'Moussa' },
    projet: { id: 1, nom: 'Expresso' },
    demande: { id: 9, numero: 'DM-9' },
    can,
    mouvements,
  }) as unknown as Materiel;

const history = [
  mvt({ id: 1, type: 'reception' }),
  mvt({ id: 2, type: 'remise', typeLabel: 'Remise', vers: 'Cheikh Ba', createdAt: '2026-10-03T11:00:00Z', reponduLe: '2026-10-04T09:00:00Z' }),
  mvt({ id: 4, type: 'etat', typeLabel: 'État signalé', etat: 'moyen', note: 'Écran fissuré', createdAt: '2026-11-18T10:00:00Z' }),
  mvt({ id: 3, type: 'transfert', typeLabel: 'Transfert', statut: 'refuse', de: 'Cheikh Ba', vers: 'Fatou Sow', motif: 'Je n’en ai plus besoin', createdAt: '2026-11-28T10:00:00Z', reponduLe: '2026-11-28T12:00:00Z' }),
];

describe('FicheMaterielComponent', () => {
  function build(m: Materiel) {
    const service = { get: vi.fn(() => of(m)), signalerEtat: vi.fn(() => of({})), sortir: vi.fn(() => of({})) };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: MaterielService, useValue: service },
        { provide: AuthService, useValue: { hasPermission: () => false } },
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: () => '7' } } } },
      ],
    });
    const fixture = TestBed.createComponent(FicheMaterielComponent);
    fixture.detectChanges();
    return { fixture, c: fixture.componentInstance as unknown as Record<string, any>, service };
  }

  it('tells the history newest first, in plain words, with the role of who wrote it', () => {
    const { c } = build(piece(history));
    const etapes = c['etapes']();
    expect(etapes.map((e: { titre: string }) => e.titre)).toEqual(['Transfert refusé', 'État signalé : moyen', 'Remis à Cheikh Ba', 'Reçu']);
    expect(etapes[1].sousTitre).toBe('Par Ibrahima Sarr, responsable achat');
    expect(etapes[0].citation).toBe('Je n’en ai plus besoin');
    expect(etapes[0].sousTitre).toContain('refusé par Fatou Sow');
    expect(etapes[3].sousTitre).toBe('Demande DM-9');
  });

  it('draws the time spent in each state, « bon » on arrival', () => {
    const { c } = build(piece(history));
    expect(c['periodes']().map((p: { etat: string }) => p.etat)).toEqual(['bon', 'moyen']);
  });

  it('writes the write-off reason as the cause then the comment, and needs a comment', () => {
    const { c, service } = build(piece(history, { ...noRights, sortir: true }));
    c['sortieCause'].set('Réformée');
    c['sortir']();
    expect(service.sortir).not.toHaveBeenCalled();
    c['sortieCommentaire'].set('Écran irréparable');
    c['sortir']();
    expect(service.sortir).toHaveBeenCalledWith(7, 'Réformée — Écran irréparable');
  });
});

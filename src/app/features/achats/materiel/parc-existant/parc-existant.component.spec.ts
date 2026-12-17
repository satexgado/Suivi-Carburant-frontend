import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { ParcExistantComponent } from './parc-existant.component';
import { MaterielService } from '../materiel.service';
import { AuthService } from '../../../../core/services/auth.service';
import { NotificationService } from '../../../../core/services/notification.service';
import { LigneParc } from '../../../../core/models/achats/materiel.model';

const base = {
  libelle: 'Détecteur', articleId: 6, articleCode: 'OUT-0006', nouvelArticle: false, categorieId: null, modeSuivi: 'unite', unite: 'pièce', quantite: 1,
  projetId: 1, projetNom: 'Wave', detenteurId: null, detenteurNom: null, etat: 'bon', acquisition: null, acquisitionPrecision: null, garantie: null, prix: null, series: [], message: null,
} as const;
const ligne = (o: Partial<LigneParc>): LigneParc => ({ ...base, ligne: 2, statut: 'pret', ...o }) as LigneParc;

describe('ParcExistantComponent', () => {
  let service: Record<string, ReturnType<typeof vi.fn>>;
  let prix = true;

  function build() {
    service = {
      optionsParc: vi.fn(() => of({ articles: [{ id: 4, code: 'OUT-0004', nom: 'Casque', unite: 'pièce', modeSuivi: 'unite' }, { id: 5, code: 'CON-0001', nom: 'Câble FTP', unite: 'bobine', modeSuivi: 'quantite' }], categories: [], projets: [{ id: 1, nom: 'Wave' }], detenteurs: [] })),
      ajoutsDuJour: vi.fn(() => of({ data: [] })),
      verifierParc: vi.fn(),
      importerParc: vi.fn(() => of({ pieces: 1, stocks: 0, ajouts: [] })),
    };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: MaterielService, useValue: service },
        { provide: AuthService, useValue: { hasPermission: () => prix } },
        { provide: NotificationService, useValue: { success: vi.fn(), error: vi.fn() } },
      ],
    });
    const fixture = TestBed.createComponent(ParcExistantComponent);
    fixture.detectChanges();
    return fixture.componentInstance as unknown as Record<string, any>;
  }

  beforeEach(() => {
    prix = true;
    TestBed.resetTestingModule();
  });

  it('only imports the ready lines, and a new article once its category is chosen', () => {
    const c = build();
    c['lignes'].set([
      ligne({ ligne: 2 }),
      ligne({ ligne: 3, statut: 'a_rattacher', nouvelArticle: true, articleId: null, categorieId: null }),
      ligne({ ligne: 4, statut: 'a_corriger', message: 'Projet inconnu.' }),
    ]);
    expect(c['importables']().map((l: LigneParc) => l.ligne)).toEqual([2]);
    expect(c['aCorriger']()).toBe(1);
    c['choisirCategorie'](c['lignes']()[1], '7');
    expect(c['importables']().map((l: LigneParc) => l.ligne)).toEqual([2, 3]);
    c['importer']();
    const sent = service['importerParc'].mock.calls[0][0];
    expect(sent).toHaveLength(2);
    expect(sent[1].categorieId).toBe(7);
    expect(sent[0]).not.toHaveProperty('message');
  });

  it('counts the pieces typed by hand and refuses a fractional quantity for a unit tool', () => {
    const c = build();
    c['article'].set('Casque — OUT-0004');
    c['projetId'].set(1);
    c['quantite'].set(2);
    expect(c['modeSaisie']()).toBe('unite');
    expect(c['aideQuantite']()).toBe('2 pièces → 2 codes MAT');
    expect(c['peutAjouter']()).toBe(true);
    c['quantite'].set(1.5);
    expect(c['peutAjouter']()).toBe(false);
  });

  it('sends a consumable by hand as a quantity, without serial numbers, and drops the price without the right', () => {
    prix = false;
    const c = build();
    c['article'].set('Câble FTP');
    c['projetId'].set(1);
    c['quantite'].set(12);
    c['prix'].set(500);
    c['series'].set(['x']);
    c['ajouter']('autre');
    const sent = service['importerParc'].mock.calls[0][0][0];
    expect(sent).toMatchObject({ articleId: 5, modeSuivi: 'quantite', quantite: 12, prix: null, series: [], etat: null });
  });

  it('turns a month into a first-of-month acquisition with month precision', () => {
    const c = build();
    c['article'].set('Casque');
    c['projetId'].set(1);
    c['acquisition'].set('2025-03');
    c['garantie'].set('2026-02');
    c['ajouter']('autre');
    expect(service['importerParc'].mock.calls[0][0][0]).toMatchObject({ acquisition: '2025-03-01', acquisitionPrecision: 'mois', garantie: '2026-02-28' });
  });
});

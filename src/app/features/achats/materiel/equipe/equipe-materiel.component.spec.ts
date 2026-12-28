import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { EquipeMaterielComponent } from './equipe-materiel.component';
import { MaterielService } from '../materiel.service';
import { NotificationService } from '../../../../core/services/notification.service';
import { AuthService } from '../../../../core/services/auth.service';
import { EquipeMateriel, PieceEquipe } from '../../../../core/models/achats/equipe-materiel.model';

function piece(id: number, over: Partial<PieceEquipe> = {}): PieceEquipe {
  return {
    id,
    code: `MAT-${id}`,
    libelle: 'Perceuse',
    articleCode: null,
    projet: { id: 1, nom: 'Expresso' },
    detenteurId: 10,
    detenteur: { id: 10, name: 'Awa' },
    recuLe: '2026-03-01',
    garantieJusquAu: null,
    etat: 'bon',
    etatLabel: 'Bon',
    statut: 'en_service',
    garantie: null,
    mouvementEnAttente: null,
    can: { signalerEtat: true, envoyerEnReparation: false, modifierGarantie: false, reaffecter: true, recuperer: true, voirFiche: true },
    ...over,
  };
}

const DATA: EquipeMateriel = {
  equipes: [{ id: 1, nom: 'Chantier', membreIds: [10, 11] }],
  personnes: [
    { id: 10, name: 'Awa', role: 'Technicien', equipeIds: [1] },
    { id: 11, name: 'Moussa', role: 'Technicien', equipeIds: [1] },
  ],
  projets: [{ id: 1, nom: 'Expresso' }],
  sites: [],
  pieces: [piece(1), piece(2, { etat: 'mauvais', etatLabel: 'Mauvais' })],
  consommables: [{ id: 1, personneId: 11, libelle: 'Gants', unite: 'paire', quantite: 4, projet: null, can: { declarer: true } }],
  proposes: [],
};

describe('EquipeMaterielComponent', () => {
  let service: Record<string, ReturnType<typeof vi.fn>>;
  let notifications: { success: ReturnType<typeof vi.fn> };

  function build(data: EquipeMateriel = DATA) {
    service = {
      equipe: vi.fn(() => of(data)),
      equipePdf: vi.fn(() => of(new Blob(['%PDF']))),
      destinataires: vi.fn(() => of({ data: [{ id: 10, name: 'Awa' }, { id: 12, name: 'Fatou' }] })),
      recuperer: vi.fn(() => of({})),
      repondre: vi.fn(() => of({})),
      reaffecter: vi.fn(() => of({})),
      mon: vi.fn(() => of({ pieces: [], stocks: [], entrants: [], sortants: [] })),
    };
    notifications = { success: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: MaterielService, useValue: service },
        { provide: NotificationService, useValue: notifications },
        { provide: AuthService, useValue: { hasPermission: () => true, hasAnyPermission: () => true } },
      ],
    });
    const fixture = TestBed.createComponent(EquipeMaterielComponent);
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement, c: fixture.componentInstance as unknown as Record<string, any> };
  }

  beforeEach(() => TestBed.resetTestingModule());

  it('groups the pieces and the consumables by default, one column each', () => {
    const { el } = build();
    const heads = [...el.querySelectorAll('.eq-table thead th')].map((th) => th.textContent?.trim());
    expect(heads.some((h) => h?.includes('Pièces'))).toBe(true);
    expect(heads.some((h) => h?.includes('Consommables'))).toBe(true);
    expect(heads).not.toContain('Perceuse');
    const awa = el.querySelector('.eq-table tbody tr')!;
    expect(awa.querySelector('.eq-case__btn')?.getAttribute('aria-label')).toBe('Pièces chez Awa : 2 pièces dont 1 mauvaise');
    expect(el.querySelectorAll('.eq-table tbody tr')[1].textContent).toContain('1 article');
    expect(el.querySelector('.eq-table tfoot')?.textContent).toContain('Toute l’équipe');
  });

  it('opens the grouped cell on everything the person holds, consumables included', () => {
    const { c, fixture } = build();
    c['ouvrir'](11, null, 'Matériel');
    fixture.detectChanges();
    expect(c['titrePanneau']()).toBe('Matériel chez Moussa');
    expect(c['consommablesCellule']()).toHaveLength(1);
    // A consumable is a card, with the action offered by the server.
    expect(document.querySelector('.eq-pieces .eq-piece')?.textContent).toContain('Gants');
    c['declarer'](c['consommablesCellule']()[0]);
    expect(c['utilisationPour']()).toMatchObject({ id: 1, libelle: 'Gants', detenteur: { id: 11, name: 'Moussa' }, enStock: false });
    expect(document.body.textContent).toContain('Gants');
    // Everything of Awa: each card names its article, since the panel is not about one article.
    c['ouvrir'](10, null, 'Matériel');
    fixture.detectChanges();
    expect(document.querySelector('.eq-piece__tete .text-sm')?.textContent).toContain('Perceuse');
  });

  it('draws a column per article once both groups are opened, with the team total', () => {
    const { c, el, fixture } = build();
    c['piecesDepliees'].set(true);
    c['consoDepliees'].set(true);
    fixture.detectChanges();
    const heads = [...el.querySelectorAll('.eq-table thead th')].map((th) => th.textContent?.trim());
    expect(heads).toContain('Perceuse');
    expect(heads.some((h) => h?.startsWith('Gants'))).toBe(true);
    expect(el.querySelector('.eq-table tfoot')?.textContent).toContain('Toute l’équipe');
    expect(el.querySelectorAll('.eq-table tbody tr')).toHaveLength(2);
    expect(el.querySelectorAll('.eq-dot--bon').length).toBeGreaterThan(0);
    expect(el.querySelectorAll('.eq-table .eq-dot--mauvais').length).toBe(1);
  });

  it('explains when the person leads no team and offers no export', () => {
    const { el } = build({ ...DATA, equipes: [], personnes: [], pieces: [], consommables: [], proposes: [] });
    expect(el.textContent).toContain('Vous ne dirigez aucune équipe');
    expect(el.querySelector('.eq-confier')).toBeNull();
  });

  it('keeps only what is to be watched when the box is ticked, and says so when nothing is', () => {
    const { c, el, fixture } = build();
    c['surveiller'].set(true);
    fixture.detectChanges();
    expect(el.querySelectorAll('.eq-table .eq-dot--bon').length).toBe(0);
    expect(el.querySelectorAll('.eq-table .eq-dot--mauvais').length).toBe(1);
    c['projetId'].set(null);
    c['data'].set({ ...DATA, pieces: [piece(1)], consommables: [] });
    fixture.detectChanges();
    expect(el.textContent).toContain('Rien à surveiller');
  });

  it('opens the panel of a cell and asks the holder to give a piece back', () => {
    const { c, fixture } = build();
    c['ouvrir'](10, 'perceuse', 'Perceuse');
    fixture.detectChanges();
    expect(c['piecesCellule']()).toHaveLength(2);
    expect(c['titrePanneau']()).toBe('Perceuses chez Awa');
    c['demanderRecuperation'](DATA.pieces[0]);
    c['recuperationMotif'].set('  Besoin sur site  ');
    c['envoyerRecuperation'](DATA.pieces[0]);
    expect(service['recuperer']).toHaveBeenCalledWith(1, 'Besoin sur site');
    expect(notifications.success).toHaveBeenCalled();
  });

  it('proposes a re-assignment only once somebody is chosen', () => {
    const { c, fixture } = build();
    c['ouvrir'](10, 'perceuse', 'Perceuse');
    fixture.detectChanges();
    c['proposerReaffectation']();
    expect(service['reaffecter']).not.toHaveBeenCalled();
    c['reaffecterVers'].set(12);
    c['proposerReaffectation']();
    expect(service['reaffecter']).toHaveBeenCalledWith(1, 12, null);
    // The holder is never offered as the new holder.
    expect(c['cibles']().map((d: { id: number }) => d.id)).toEqual([12]);
  });

  it('folds the phone cards of a long list by default and unfolds one on a tap', () => {
    const { c } = build();
    expect(c['ouverte']('p10', 3)).toBe(true);
    expect(c['ouverte']('p10', 30)).toBe(false);
    c['basculer']('p10', 30);
    expect(c['ouverte']('p10', 30)).toBe(true);
    c['basculer']('p10', 3);
    expect(c['ouverte']('p10', 3)).toBe(false);
  });

  it('counts what is to be watched per person and per article, and caps the dots of a cell', () => {
    const { c } = build();
    expect(c['aSurveillerDe'](10, null)).toBe(1);
    expect(c['aSurveillerDe'](null, 'perceuse')).toBe(1);
    expect(c['aSurveillerDe'](11, null)).toBe(0);
    expect(c['pointsMax']).toBe(4);
  });

  it('downloads the list with the filters on screen', () => {
    const { c } = build();
    c['projetId'].set(1);
    c['surveiller'].set(true);
    c['telecharger']();
    expect(service['equipePdf']).toHaveBeenCalledWith({ equipeId: null, projetId: 1, surveiller: true });
  });

  it('shows the active filters, removes one at a time and clears them all', () => {
    const { c } = build();
    c['projetId'].set(1);
    c['surveiller'].set(true);
    c['recherche'].set(' awa ');
    expect(c['filtresActifs']().map((f: { cle: string }) => f.cle)).toEqual(['projet', 'surveiller', 'recherche']);
    expect(c['nbFiltres']()).toBe(1);
    c['retirerFiltre']('surveiller');
    expect(c['surveiller']()).toBe(false);
    c['toutEffacer']();
    expect(c['filtresActifs']()).toEqual([]);
  });

  it('gives the red « à surveiller » figure whether or not the button is on, and the result line', () => {
    const { c } = build();
    const avant = c['nbSurveiller']();
    c['surveiller'].set(true);
    expect(c['nbSurveiller']()).toBe(avant);
    expect(c['resultat']()).toMatch(/^\d+ personnes? · \d+ pièces?$/);
  });

  it('only offers the warranty claim to who may send a piece to repair, under warranty', () => {
    const { c } = build();
    const sous = { statut: 'sous_garantie', joursRestants: 30, bientot: false } as never;
    expect(c['garantieJouable'](piece(1, { garantie: sous }))).toBe(false);
    expect(c['garantieJouable'](piece(1, { garantie: sous, can: { ...piece(1).can, envoyerEnReparation: true } }))).toBe(true);
  });

  describe('answering in the place of the holder', () => {
    const propose = (peutRepondre: boolean) => ({ id: 7, type: 'transfert' as const, libelle: 'Perceuse', quantite: null, versId: 10, depuis: '2026-12-20', enRetard: false, peutRepondre, projet: null });

    it('accepts in one tap and confirms', () => {
      const { c, fixture } = build({ ...DATA, proposes: [propose(true)] });
      c['ouvrir'](10, 'perceuse', 'Perceuse');
      fixture.detectChanges();
      c['repondre'](7, true);
      expect(service['repondre']).toHaveBeenCalledWith(7, true, null);
      expect(notifications.success).toHaveBeenCalledWith('Accepté à sa place.');
    });

    it('refuses only with a reason', () => {
      const { c, fixture } = build({ ...DATA, proposes: [propose(true)] });
      c['ouvrir'](10, 'perceuse', 'Perceuse');
      fixture.detectChanges();
      c['ouvrirRefus'](7);
      c['repondre'](7, false);
      expect(service['repondre']).not.toHaveBeenCalled();
      c['motifRefus'].set('  Déjà reparti  ');
      c['repondre'](7, false);
      expect(service['repondre']).toHaveBeenCalledWith(7, false, 'Déjà reparti');
      expect(notifications.success).toHaveBeenCalledWith('Refusé à sa place.');
    });

    it('shows the buttons only to who may answer', () => {
      for (const [peut, attendu] of [[true, true], [false, false]] as const) {
        TestBed.resetTestingModule();
        const { c, fixture, el } = build({ ...DATA, proposes: [propose(peut)] });
        c['ouvrir'](10, 'perceuse', 'Perceuse');
        fixture.detectChanges();
        expect(el.textContent?.includes('Accepter à sa place')).toBe(attendu);
      }
    });
  });

  it('links a piece to its sheet only when the sheet may be opened', () => {
    const fermee = { ...DATA, pieces: DATA.pieces.map((p) => ({ ...p, can: { ...p.can, voirFiche: false } })) };
    const { c, fixture, el } = build(fermee);
    c['ouvrir'](10, 'perceuse', 'Perceuse');
    fixture.detectChanges();
    expect(el.querySelectorAll('.eq-piece a.code')).toHaveLength(0);
    expect(el.querySelectorAll('.eq-piece span.code').length).toBeGreaterThan(0);
    expect(el.textContent).not.toContain('Voir sa fiche complète');
  });

  it('counts what is to be watched per person and says the states in words (DC-35, DC-37)', () => {
    const { c, el, fixture } = build();
    c['piecesDepliees'].set(true);
    fixture.detectChanges();
    // Awa holds the bad one: the column of her row says 1, Moussa's says nothing; the total of the team is 1.
    const lignes = [...el.querySelectorAll('.eq-table tbody tr')];
    expect(lignes[0].querySelector('.eq-alerte--case')?.textContent?.trim()).toBe('1');
    expect(lignes[1].querySelector('.eq-alerte--case')).toBeNull();
    expect(el.querySelector('.eq-table tfoot .eq-total')?.textContent?.trim()).toBe('1');
    const case1 = el.querySelector('.eq-table .eq-case__btn')?.getAttribute('aria-label');
    expect(case1).toBe('Perceuse chez Awa : 2 pièces dont 1 mauvaise');
  });

  it('filters on one article and offers the jump to the consumables (DC-36)', () => {
    const { c, el, fixture } = build();
    expect(el.querySelector('.eq-aller')).toBeNull();
    c['piecesDepliees'].set(true);
    c['consoDepliees'].set(true);
    fixture.detectChanges();
    expect(el.querySelector('.eq-aller')).not.toBeNull();
    c['piecesDepliees'].set(false);
    c['consoDepliees'].set(false);
    c['articleCle'].set('gants');
    fixture.detectChanges();
    expect(c['filtresActifs']().map((f: { label: string }) => f.label)).toEqual(['Gants']);
    expect(el.querySelectorAll('.eq-table tbody tr')).toHaveLength(1);
    c['reinitialiserFiltres']();
    expect(c['articleCle']()).toBeNull();
  });

  it('keeps the PDF within reach on a phone, and puts « Réaffecter » on each piece instead of a separate card', () => {
    const { c, el, fixture } = build();
    expect(el.querySelector('.eq-pdf')?.getAttribute('aria-label')).toBe('Télécharger la liste (PDF)');
    c['ouvrir'](10, 'perceuse', 'Perceuse');
    fixture.detectChanges();
    expect(document.body.querySelector('.eq-reaffecter')).toBeNull();
    const boutons = [...document.body.querySelectorAll('.eq-piece .eq-actions ds-filter-popover button')].map((b) => b.textContent?.trim());
    expect(boutons).toContain('Réaffecter');
  });

  it('proposes the piece to the person picked in its « Réaffecter » dropdown', () => {
    const { c, fixture } = build();
    c['ouvrir'](10, 'perceuse', 'Perceuse');
    fixture.detectChanges();
    c['reaffecterA'](DATA.pieces[0], 12);
    expect(service['reaffecter']).toHaveBeenCalledWith(1, 12, null);
  });

  it('splits the table by team when several are led, each team can be folded, and a person in two teams is counted once', () => {
    const data: EquipeMateriel = {
      ...DATA,
      equipes: [
        { id: 1, nom: 'Chantier', membreIds: [10, 11] },
        { id: 2, nom: 'Maintenance', membreIds: [11] },
      ],
      personnes: [
        { id: 10, name: 'Awa', role: 'Technicien', equipeIds: [1] },
        { id: 11, name: 'Moussa', role: 'Technicien', equipeIds: [1, 2] },
      ],
      pieces: [piece(1), piece(2, { detenteurId: 11, etat: 'mauvais', etatLabel: 'Mauvais' })],
      consommables: [],
    };
    const { c, el, fixture } = build(data);
    expect(el.querySelectorAll('.eq-table .eq-equipe')).toHaveLength(2);
    expect(el.querySelectorAll('.eq-table tbody tr:not(.eq-equipe)')).toHaveLength(3); // Awa, Moussa, Moussa again
    expect(el.querySelector('.eq-table tfoot')?.textContent).toContain('Toutes mes équipes');
    expect(el.querySelector('.eq-table tfoot .eq-total')?.textContent?.trim()).toBe('1'); // the bad piece, once
    expect(el.textContent).toContain('aussi dans Maintenance');
    c['basculerEquipe'](2);
    fixture.detectChanges();
    expect(el.querySelectorAll('.eq-table tbody tr:not(.eq-equipe)')).toHaveLength(2);
    expect(el.querySelector('.eq-table .eq-equipe button[aria-expanded="false"]')).not.toBeNull();
    c['toutBasculer']();
    fixture.detectChanges();
    expect(el.querySelectorAll('.eq-table tbody tr:not(.eq-equipe)')).toHaveLength(0);
    // A content filter opens every team again: nothing important stays hidden.
    c['surveiller'].set(true);
    fixture.detectChanges();
    expect(el.querySelectorAll('.eq-table tbody tr:not(.eq-equipe)').length).toBeGreaterThan(0);
  });
});

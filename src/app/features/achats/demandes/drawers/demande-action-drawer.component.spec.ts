import { registerLocaleData } from '@angular/common';
import localeFr from '@angular/common/locales/fr';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { DemandeActionDrawerComponent, DemandeAction } from './demande-action-drawer.component';
import { DemandesService } from '../demandes.service';
import { CatalogueService } from '../../catalogue/catalogue.service';
import { NotificationService } from '../../../../core/services/notification.service';
import { DemandeMateriel, LigneDemande } from '../../../../core/models/achats/demande-materiel.model';

registerLocaleData(localeFr);

const ligne = (over: Partial<LigneDemande>): LigneDemande => ({
  id: 1,
  articleId: 1,
  articleCode: 'OUT-1',
  libelle: 'Perceuse',
  quantite: 2,
  unite: 'pièce',
  modeSuivi: 'unite',
  nouvelArticle: false,
  photoFichierId: null,
  livraison: 'en_attente',
  livreLe: null,
  motifNonLivre: null,
  resteOuvert: false,
  quantiteRecue: 0,
  resteAbandonne: false,
  receptions: [],
  prixEstime: null,
  prixReel: null,
  ...over,
});

const demande = (lignes: LigneDemande[]): DemandeMateriel =>
  ({ id: 7, numero: 'DM-2026-0007', objet: 'Outillage', statut: 'en_approvisionnement', lignes, can: {}, totalEstime: 0 }) as unknown as DemandeMateriel;

describe('DemandeActionDrawerComponent', () => {
  const service = {
    decideBesoin: vi.fn(() => of({ id: 7 })),
    decidePrix: vi.fn(() => of({ id: 7 })),
    estimer: vi.fn(() => of({ id: 7 })),
    saisirPrixReels: vi.fn(() => of({ id: 7 })),
    ajouterJustificatif: vi.fn(() => of({ id: 7 })),
    recevoir: vi.fn(() => of({ id: 7 })),
    annulerReception: vi.fn(() => of({ id: 7 })),
    abandonnerReste: vi.fn(() => of({ id: 7 })),
    demanderPrecision: vi.fn(() => of({ id: 7 })),
  };
  const notifications = { success: vi.fn(), error: vi.fn() };

  function build(d: DemandeMateriel, action: DemandeAction) {
    TestBed.configureTestingModule({
      providers: [
        { provide: DemandesService, useValue: service },
        { provide: CatalogueService, useValue: { articles: () => of({ data: [] }) } },
        { provide: NotificationService, useValue: notifications },
      ],
    });
    const fixture = TestBed.createComponent(DemandeActionDrawerComponent);
    fixture.componentRef.setInput('demande', d);
    fixture.componentRef.setInput('action', action);
    fixture.detectChanges();
    const c = fixture.componentInstance as unknown as Record<string, any>;
    const closed = vi.fn();
    const changed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);
    fixture.componentInstance.changed.subscribe(changed);

    return { fixture, c, closed, changed };
  }

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('closes after a decision, unless the host walks a queue', () => {
    const alone = build(demande([ligne({})]), 'besoin');
    alone.c['run'](of({ id: 7 }), 'ok', true);
    expect(alone.closed).toHaveBeenCalledTimes(1);
    TestBed.resetTestingModule();

    const walking = build(demande([ligne({})]), 'besoin');
    walking.fixture.componentRef.setInput('chained', true);
    const decided = vi.fn();
    walking.fixture.componentInstance.decided.subscribe(decided);
    walking.c['run'](of({ id: 7 }), 'ok', true);
    expect(decided).toHaveBeenCalledTimes(1);
    expect(walking.closed).not.toHaveBeenCalled();
    expect(walking.c['busy']()).toBe(true);

    // An action that is not a decision still closes the panel.
    walking.c['run'](of({ id: 7 }), 'ok');
    expect(walking.closed).toHaveBeenCalledTimes(1);
  });

  it('is shut without a request or without an action', () => {
    const { c } = build(demande([ligne({})]), 'besoin');
    expect(c['open']()).toBe(true);
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        { provide: DemandesService, useValue: service },
        { provide: CatalogueService, useValue: { articles: () => of({ data: [] }) } },
        { provide: NotificationService, useValue: notifications },
      ],
    });
    const fixture = TestBed.createComponent(DemandeActionDrawerComponent);
    fixture.detectChanges();
    expect((fixture.componentInstance as unknown as Record<string, any>)['open']()).toBe(false);
  });

  it('rejecting a need needs a reason; validating does not, and the request goes back to the host', () => {
    const { c, closed, changed } = build(demande([ligne({})]), 'besoin');
    c['decideBesoin']('rejeter');
    expect(notifications.error).toHaveBeenCalled();
    expect(service.decideBesoin).not.toHaveBeenCalled();

    c['decideBesoin']('valider');
    expect(service.decideBesoin).toHaveBeenCalledWith(7, 'valider', '');
    expect(changed).toHaveBeenCalledWith({ id: 7 });
    expect(closed).toHaveBeenCalled();
  });

  it('sending back or rejecting a price needs a comment; validating does not', () => {
    const { c } = build(demande([ligne({})]), 'prix');
    c['decidePrix']('renvoyer');
    c['decidePrix']('rejeter');
    expect(service.decidePrix).not.toHaveBeenCalled();
    c['decidePrix']('valider');
    expect(service.decidePrix).toHaveBeenCalledWith(7, 'valider', '');
  });

  it('the estimate needs a price on every line and totals quantity × unit price', () => {
    const { c } = build(demande([ligne({ id: 1, quantite: 2 }), ligne({ id: 2, quantite: 3 })]), 'estimation');
    expect(c['canSendEstimate']()).toBe(false);
    c['setDraft'](1, { prix: '1000' });
    expect(c['totalEstimeDraft']()).toBeNull();
    c['setDraft'](2, { prix: '500' });
    expect(c['canSendEstimate']()).toBe(true);
    expect(c['totalEstimeDraft']()).toBe(3500);
  });

  it('a free consumable cannot be sent to the DG until it is tied to a catalogue article', () => {
    const { c } = build(demande([ligne({ id: 1, articleId: null, nouvelArticle: true, modeSuivi: 'quantite', unite: 'rouleau' })]), 'estimation');
    c['setDraft'](1, { prix: '500' });
    expect(c['needsArticle'](c['demande']().lignes[0])).toBe(true);
    expect(c['canSendEstimate']()).toBe(false);
    c['setDraft'](1, { articleId: 12 });
    expect(c['canSendEstimate']()).toBe(true);
  });

  it('real prices may be entered for some lines only', () => {
    const { c } = build(demande([ligne({ id: 1 }), ligne({ id: 2 })]), 'prix-reels');
    expect(c['canSendReels']()).toBe(false);
    c['setReel'](2, '750');
    expect(c['canSendReels']()).toBe(true);
    c['saveReels']();
    expect(service.saisirPrixReels).toHaveBeenCalledWith(7, [{ id: 2, prixReel: 750 }], { numero: null, fournisseur: null, date: null, bonCommande: null });
  });

  it('the order number, supplier, date and purchase order go with the real prices', () => {
    const { c } = build(demande([ligne({ id: 1 })]), 'prix-reels');
    const bon = new File(['%PDF'], 'bc.pdf', { type: 'application/pdf' });
    c['setReel'](1, '900');
    c['cmdNumero'].set(' BC-2026-042 ');
    c['cmdFournisseur'].set('Sénégal Outillage');
    c['bonCommande'].set(bon);
    c['saveReels']();
    expect(service.saisirPrixReels).toHaveBeenCalledWith(7, [{ id: 1, prixReel: 900 }], { numero: 'BC-2026-042', fournisseur: 'Sénégal Outillage', date: null, bonCommande: bon });
  });

  it('a document is joined only once a file is chosen', () => {
    const { c } = build(demande([ligne({ id: 1 })]), 'justificatif');
    c['saveJustificatif']();
    expect(service.ajouterJustificatif).not.toHaveBeenCalled();
    const facture = new File(['%PDF'], 'f.pdf', { type: 'application/pdf' });
    c['docFichier'].set(facture);
    c['docNumero'].set('F-100');
    c['saveJustificatif']();
    expect(service.ajouterJustificatif).toHaveBeenCalledWith(7, { type: 'facture', fichier: facture, numero: 'F-100', date: null });
  });

  it('the delivery opens on the first line still to receive and the state breakdown must add up to the quantity', () => {
    const { c } = build(demande([ligne({ id: 1, livraison: 'livre', livreLe: '2026-12-01', quantiteRecue: 2 }), ligne({ id: 2, quantite: 10, livraison: 'partiel', quantiteRecue: 3 })]), 'livraison');
    expect(c['livraisonLigne']()).toBe(2);
    expect(c['reste'](c['ligneActive']()!)).toBe(7);
    expect(c['recQuantite']()).toBe('7');
    expect(c['recBon']()).toBe('7');
    expect(c['canSaveLivraison']()).toBe(true);

    c['recBon'].set('4');
    c['recMauvais'].set('2');
    expect(c['receptionProbleme']()).toContain('totaliser 7');
    c['recMauvais'].set('3');
    expect(c['receptionProbleme']()).toContain('mauvais état'); // a bad one needs a note
    expect(c['canSaveLivraison']()).toBe(false);
    c['recNote'].set('Cassés au transport');
    expect(c['canSaveLivraison']()).toBe(true);
    c['saveLivraison']();
    expect(service.recevoir).toHaveBeenCalledWith(7, 2, { date: c['today'], quantite: 7, bon: 4, moyen: 0, mauvais: 3, note: 'Cassés au transport', garantie_mois: null });
    c['recGarantie'].set('12');
    c['saveLivraison']();
    expect(service.recevoir).toHaveBeenLastCalledWith(7, 2, expect.objectContaining({ garantie_mois: 12 }));
  });

  it('number fields give numbers (or null when emptied), and the breakdown still adds up', () => {
    const { c } = build(demande([ligne({ id: 1, quantite: 5 })]), 'livraison');
    c['setQuantite'](4);
    c['recBon'].set(3);
    c['recMoyen'].set(1);
    c['recMauvais'].set(null);
    expect(c['totalEtats']()).toBe(4);
    expect(c['canSaveLivraison']()).toBe(true);
    c['recMoyen'].set(null);
    expect(c['receptionProbleme']()).toContain('totaliser 4');
  });

  it('a quantity above what remains, or a fractional piece, is refused before sending', () => {
    const { c } = build(demande([ligne({ id: 1, quantite: 2 })]), 'livraison');
    c['setQuantite']('3');
    expect(c['receptionProbleme']()).toContain('Il ne reste que 2');
    c['setQuantite']('1.5');
    expect(c['receptionProbleme']()).toContain('nombre entier');
    expect(c['canSaveLivraison']()).toBe(false);
  });

  it('giving up the remainder needs a reason', () => {
    const { c } = build(demande([ligne({ id: 1, quantite: 5, livraison: 'partiel', quantiteRecue: 2 })]), 'livraison');
    c['livraisonMode'].set('abandon');
    expect(c['canSaveLivraison']()).toBe(false);
    c['livraisonMotif'].set('Plus fabriquée');
    c['saveLivraison']();
    expect(service.abandonnerReste).toHaveBeenCalledWith(7, 1, 'Plus fabriquée');
  });

  it('a reception can be cancelled from the panel without closing it', () => {
    const { c } = build(demande([ligne({ id: 1, quantiteRecue: 1, livraison: 'partiel', receptions: [{ id: 9, date: '2026-12-01', quantite: 1, bon: 1, moyen: 0, mauvais: 0, note: null, auteur: 'A', annulee: false }] })]), 'livraison');
    c['annulerReception'](c['ligneActive']()!, 9);
    expect(service.annulerReception).toHaveBeenCalledWith(7, 1, 9);
  });
});

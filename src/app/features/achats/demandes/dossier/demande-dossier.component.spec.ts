import { registerLocaleData } from '@angular/common';
import localeFr from '@angular/common/locales/fr';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { DemandeDossierComponent } from './demande-dossier.component';
import { DemandesService } from '../demandes.service';
import { CatalogueService } from '../../catalogue/catalogue.service';
import { FichierService } from '../../../fichiers/data/fichier.service';
import { NotificationService } from '../../../../core/services/notification.service';
import { ConfirmDialogService } from '../../../../shared/ui/confirm-dialog/confirm-dialog.service';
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
  prixEstime: 85000,
  prixReel: 79500,
  ...over,
});

const demande = (over: Partial<DemandeMateriel> = {}): DemandeMateriel =>
  ({
    id: 42,
    numero: 'DM-2026-0042',
    objet: 'Déploiement fibre',
    projet: { id: 1, nom: 'Expresso' },
    site: { id: 1, nom: 'Dakar Plateau' },
    dateSouhaitee: '2026-12-22',
    urgence: 'urgente',
    justification: 'Besoin',
    statut: 'en_approvisionnement',
    statutLabel: 'En approvisionnement',
    etape: null,
    etapeLabel: null,
    demandeur: 'Awa Diallo',
    demandeurId: 3,
    demandeurRole: 'Chef de projet',
    createdAt: '2026-12-09T08:00:00Z',
    updatedAt: '2026-12-09T08:00:00Z',
    decisionCommentaire: null,
    precisionDemandee: null,
    commandeLe: null,
    clotureeLe: null,
    enRetard: false,
    nbLignes: 3,
    livraison: { livrees: 2, partielles: 0, total: 3 },
    lignes: [
      ligne({ id: 1, livraison: 'livre', livreLe: '2026-12-18' }),
      ligne({ id: 2, libelle: 'Câble', quantite: 4, prixEstime: 62000, prixReel: 65000, livraison: 'livre', livreLe: '2026-12-18' }),
      ligne({ id: 3, libelle: 'Échelle', quantite: 1, prixEstime: 120000, prixReel: null, livraison: 'non_livre', motifNonLivre: 'Rupture' }),
    ],
    can: { decideBesoin: false, estimer: false, decidePrix: false, approvisionner: true, cloturer: true },
    totalEstime: 538000,
    totalReel: 419000,
    evenements: [
      { id: 1, type: 'soumise', label: 'Demande soumise', auteur: 'Awa Diallo', auteurRole: 'Chef de projet', commentaire: null, donnees: null, createdAt: '2026-12-09T08:00:00Z' },
      { id: 2, type: 'prix_valide', label: 'Prix validé', auteur: 'Mamadou Fall', auteurRole: 'DG', commentaire: 'Budget Q4', donnees: null, createdAt: '2026-12-11T08:15:00Z' },
      { id: 3, type: 'livraison', label: 'Livraison enregistrée', auteur: 'Ibrahima Sarr', auteurRole: 'Achat', commentaire: null, donnees: { ligne: 'Échelle', statut: 'non_livre', motif: 'Rupture' }, createdAt: '2026-12-18T11:05:00Z' },
    ],
    ...over,
  }) as DemandeMateriel;

describe('DemandeDossierComponent', () => {
  function build(d: DemandeMateriel): { fixture: ComponentFixture<DemandeDossierComponent>; c: Record<string, any> } {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: DemandesService, useValue: {} },
        { provide: CatalogueService, useValue: { articles: vi.fn() } },
        { provide: FichierService, useValue: {} },
        { provide: NotificationService, useValue: { success: vi.fn(), error: vi.fn() } },
        { provide: ConfirmDialogService, useValue: { confirm: vi.fn() } },
      ],
    });
    const fixture = TestBed.createComponent(DemandeDossierComponent);
    fixture.componentRef.setInput('demande', d);
    fixture.detectChanges();
    return { fixture, c: fixture.componentInstance as unknown as Record<string, any> };
  }

  it('procurement and delivery are both running until the closing, with their sub-labels', () => {
    const { c } = build(demande());
    const steps = c['steps']() as { label: string; state: string; sub: string }[];
    expect(steps.map((s) => s.state)).toEqual(['done', 'done', 'done', 'done', 'current', 'current', 'todo']);
    expect(steps[1].sub).toContain('direction');
    expect(steps[4].sub).toBe('en cours');
    expect(steps[5].sub).toBe('2 / 3 articles');
  });

  it('the total only covers the purchased lines and the missing estimate is isolated', () => {
    const { c } = build(demande());
    const t = c['totals']();
    expect(t.estime).toBe(2 * 85000 + 4 * 62000);
    expect(t.reel).toBe(2 * 79500 + 4 * 65000);
    expect(t.ecart).toBe(t.reel - t.estime);
    expect(t.missing).toBe(1);
    expect(t.missingEstime).toBe(120000);
  });

  it('the history reads « name (role) did … » newest first, without amounts', () => {
    const { c } = build(demande());
    const h = c['history']() as { auteur: string; role: string | null; action: string; comment: string | null }[];
    expect(h.map((e) => e.action)).toEqual(['a déclaré non livré « Échelle » — Rupture', 'a validé le prix', 'a soumis la demande']);
    expect(h[1].role).toBe('DG');
    expect(h[1].comment).toBe('Budget Q4');
  });

  it('closing is offered only when every line is settled: a line to deliver, an awaited delivery or a delivered line without a real price blocks it', () => {
    const base = demande();
    const settled = demande({ lignes: base.lignes.map((l) => (l.id === 3 ? { ...l, resteOuvert: false } : l)) });
    expect(build(settled).c['canClose']()).toBe(true);
    TestBed.resetTestingModule();
    const waiting = demande({ lignes: base.lignes.map((l) => (l.id === 3 ? { ...l, resteOuvert: true } : l)) });
    expect(build(waiting).c['canClose']()).toBe(false);
    TestBed.resetTestingModule();
    const noPrice = demande({ lignes: base.lignes.map((l) => (l.id === 1 ? { ...l, prixReel: null } : l)) });
    expect(build(noPrice).c['canClose']()).toBe(false);
    TestBed.resetTestingModule();
    const toDeliver = demande({ lignes: base.lignes.map((l) => (l.id === 3 ? { ...l, livraison: 'en_attente' as const } : l)) });
    expect(build(toDeliver).c['canClose']()).toBe(false);
  });

  it('each action of the approvisionnement opens its own side panel on the file, and a new copy of the request closes it', () => {
    const { fixture, c } = build(demande());
    c['drawer'].set('livraison');
    fixture.detectChanges();
    expect(c['drawer']()).toBe('livraison');
    c['drawer'].set('prix-reels');
    expect(c['drawer']()).toBe('prix-reels');
    fixture.componentRef.setInput('demande', demande({ id: 43 }));
    fixture.detectChanges();
    expect(c['drawer']()).toBeNull();
  });

  it('shows no price column and no price total without the price permission', () => {
    const d = demande();
    const { fixture } = build({
      ...d,
      totalEstime: undefined,
      totalReel: undefined,
      lignes: d.lignes.map((l) => ({ ...l, prixEstime: undefined, prixReel: undefined })),
    });
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).not.toContain('Estimé');
    expect(text).not.toContain('FCFA');
  });
});

import { TestBed } from '@angular/core/testing';
import { registerLocaleData } from '@angular/common';
import localeFr from '@angular/common/locales/fr';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { ParDemandeComponent } from './par-demande.component';
import { DemandesService } from '../../demandes/demandes.service';
import { DemandeMateriel } from '../../../../core/models/achats/demande-materiel.model';
import { QUEUES } from '../traitement.component';
import { CatalogueService } from '../../catalogue/catalogue.service';
import { NotificationService } from '../../../../core/services/notification.service';
import { ConfirmDialogService } from '../../../../shared/ui/confirm-dialog/confirm-dialog.service';

registerLocaleData(localeFr);

const demande = (over: Partial<DemandeMateriel> = {}): DemandeMateriel =>
  ({
    id: 5,
    numero: 'DM-5',
    objet: 'Ciment',
    projet: null,
    site: null,
    urgence: 'normale',
    statut: 'en_attente',
    statutLabel: 'En attente',
    etape: 'prix_a_valider',
    demandeur: 'Awa',
    createdAt: new Date().toISOString(),
    nbLignes: 1,
    livraison: { livrees: 1, partielles: 0, total: 3 },
    lignes: [],
    evenements: [],
    totalEstime: 432500,
    can: { decideBesoin: false, estimer: false, decidePrix: true, approvisionner: false, cloturer: false },
    ...over,
  }) as unknown as DemandeMateriel;

describe('ParDemandeComponent', () => {
  function build(row = demande()) {
    const service = {
      list: vi.fn(() => of({ data: [row], meta: { total: 1 }, counts: {}, projets: [{ id: 1, nom: 'Expresso' }] })),
      get: vi.fn(() => of(row)),
      decidePrix: vi.fn(() => of(row)),
      decideBesoin: vi.fn(() => of(row)),
      demanderPrecision: vi.fn(() => of(row)),
      cloturer: vi.fn(() => of(row)),
    };
    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: DemandesService, useValue: service }, { provide: CatalogueService, useValue: { articles: () => of({ data: [] }) } }, { provide: NotificationService, useValue: { success: vi.fn(), error: vi.fn() } }, { provide: ConfirmDialogService, useValue: { confirm: () => of(true) } }] });
    const fixture = TestBed.createComponent(ParDemandeComponent);
    fixture.componentRef.setInput('queues', QUEUES);
    fixture.componentRef.setInput('counts', { files: { a_estimer: 2, a_valider: 4, a_approvisionner: 2, a_livrer: 2 }, total: 10 });
    fixture.detectChanges();
    return { fixture, c: fixture.componentInstance as unknown as Record<string, any>, service };
  }

  it('lists « Toutes » first with the total, then one tab per queue', () => {
    const { c } = build();
    expect(c['tabs']().map((t: { label: string; count: number }) => `${t.label} ${t.count}`)).toEqual(['Toutes 10', 'À estimer 2', 'À valider 4', 'À approvisionner 2', 'À livrer 2']);
  });

  it('asks the server for the union of the caller’s queues and selects the first request', () => {
    const { c, service } = build();
    expect(service.list).toHaveBeenCalledWith(expect.objectContaining({ file: 'toutes', sort: 'created_at', direction: 'asc' }));
    expect(c['selectedId']()).toBe(5);
    expect(c['detail']().id).toBe(5);
  });

  const flags = (over: Partial<DemandeMateriel['can']>): DemandeMateriel['can'] => ({ decideBesoin: false, estimer: false, decidePrix: false, approvisionner: false, cloturer: false, ...over });

  it('proposes « Décider du prix » to who decides it and opens the price panel', () => {
    expect(build().c['primary']()).toMatchObject({ label: 'Décider du prix', action: 'prix' });
  });

  it('proposes « Passer la commande » for a validated request', () => {
    expect(build(demande({ can: flags({ approvisionner: true }), statut: 'validee', etape: null })).c['primary']()).toMatchObject({ label: 'Passer la commande', action: 'prix-reels' });
  });

  it('proposes « Enregistrer une livraison » while the request is in procurement, with what is delivered so far', () => {
    expect(build(demande({ can: flags({ approvisionner: true }), statut: 'en_approvisionnement', etape: null })).c['primary']()).toMatchObject({ label: 'Enregistrer une livraison', action: 'livraison', hint: '1 livré sur 3.' });
  });

  it('proposes « Clôturer la demande » once every line is handled and the server allows it', () => {
    const lignes = [{ livraison: 'livre', prixReel: 10 }, { livraison: 'non_livre', resteOuvert: false }] as unknown as DemandeMateriel['lignes'];
    const row = demande({ can: flags({ approvisionner: true, cloturer: true }), statut: 'en_approvisionnement', etape: null, lignes });
    expect(build(row).c['primary']()).toMatchObject({ label: 'Clôturer la demande', action: 'cloturer' });
  });

  it('« Renvoyer à l’achat » belongs to who decides the price and opens the price panel, no page change', () => {
    const { c } = build();
    expect(c['canSendBack']()).toBe(true);
    c['drawer'].set('prix');
    expect(c['drawer']()).toBe('prix');
  });

  it('« Renvoyer à l’achat » is not offered to who estimates', () => {
    expect(build(demande({ can: flags({ estimer: true }) })).c['canSendBack']()).toBe(false);
  });

  it('proposes nothing when the server says the caller has nothing to do on it', () => {
    expect(build(demande({ can: flags({}) })).c['primary']()).toBeNull();
  });

  it('the main button opens the panel of the step instead of leaving for « Par file »', () => {
    const { c } = build();
    c['doAct']();
    expect(c['drawer']()).toBe('prix');
  });

  it('the main button of an estimation opens the estimation panel', () => {
    const { c } = build(demande({ can: flags({ estimer: true }), etape: 'prix_a_estimer' }));
    c['doAct']();
    expect(c['drawer']()).toBe('estimation');
  });

  it('rejecting opens the need panel for who decides the need, the price panel otherwise', () => {
    expect(build(demande({ can: flags({ decideBesoin: true }), etape: 'besoin_a_valider' })).c['rejectAction']()).toBe('besoin');
  });

  it('rejecting opens the price panel for who decides the price', () => {
    expect(build().c['rejectAction']()).toBe('prix');
  });

  it('shows « Rejeter » to who decides, not « Précision » (that one belongs to the estimation)', () => {
    const { c } = build();
    expect(c['canReject']()).toBe(true);
    expect(c['canAskPrecision']()).toBe(false);
  });

  it('shows « Précision » to who estimates, not « Rejeter »', () => {
    const { c } = build(demande({ can: flags({ estimer: true }) }));
    expect(c['canAskPrecision']()).toBe(true);
    expect(c['canReject']()).toBe(false);
  });

  it('draws the stepper: what is behind is done, the step is « en cours », the rest « À venir »', () => {
    const steps = build().c['steps']() as { label: string; state: string; note: string }[];
    expect(steps.map((s) => s.state)).toEqual(['done', 'done', 'done', 'current', 'todo', 'todo', 'todo']);
    expect(steps[0].note).toBe('Fait');
    expect(steps[3].note).toBe('En cours depuis aujourd’hui');
    expect(steps[6].note).toBe('À venir');
  });
});

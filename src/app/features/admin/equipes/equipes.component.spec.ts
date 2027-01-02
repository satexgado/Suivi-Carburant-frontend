import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { EquipesComponent } from './equipes.component';
import { UndoToastService } from '../../../shared/ui/undo-toast/undo-toast.service';
import { EquipeService } from './equipe.service';
import { NotificationService } from '../../../core/services/notification.service';
import { WorkspaceProfileService } from '../../../core/services/workspace-profile.service';
import { ConfirmDialogService } from '../../../shared/ui/confirm-dialog/confirm-dialog.service';
import { EquipesVue, VuePersonne, VueSuivi } from '../../../core/models/admin/equipe.model';

const p = (id: number, name: string, role = 'Technicien', pieces = 0): VuePersonne => ({ id, name, role, pieces });
const suivi = (base: VuePersonne, equipes: VueSuivi['equipes'], masque = false): VueSuivi => ({ ...base, equipes, masque });

const CHEF = p(10, 'Chef', 'Chef de projet', 5);
const AWA = p(11, 'Awa');
const MOUSSA = p(12, 'Moussa');
const MARIAMA = p(20, 'Mariama', 'Chef de projet');
const SEUL = p(30, 'Seul');
const INUTILE = p(40, 'Compte inutile', 'Comptable');

const VUE: EquipesVue = {
  equipes: [
    { id: 3, nom: 'Chantier Dakar', responsable: CHEF, membres: [AWA, MOUSSA], piecesASuivre: 0 },
    { id: 4, nom: 'Thiès', responsable: MARIAMA, membres: [AWA], piecesASuivre: 0 },
  ],
  personnes: [
    suivi(CHEF, [{ id: 3, nom: 'Chantier Dakar', responsable: true }]),
    suivi(AWA, [
      { id: 3, nom: 'Chantier Dakar', responsable: false },
      { id: 4, nom: 'Thiès', responsable: false },
    ]),
    suivi(MOUSSA, [{ id: 3, nom: 'Chantier Dakar', responsable: false }]),
    suivi(MARIAMA, [{ id: 4, nom: 'Thiès', responsable: true }]),
    suivi(SEUL, []),
    suivi(INUTILE, [], true),
  ],
  masques: 1,
};

describe('EquipesComponent', () => {
  let service: Record<string, ReturnType<typeof vi.fn>>;
  let profile: Record<string, unknown>;
  let confirmation = true;

  function build(mode: 'simple' | 'tableau' | 'liste' = 'simple') {
    service = {
      vue: vi.fn(() => of(VUE)),
      personnes: vi.fn(() => of([{ id: 10, name: 'Chef', role: 'Chef de projet' }, { id: 11, name: 'Awa', role: 'Technicien' }, { id: 12, name: 'Moussa', role: 'Technicien' }])),
      createOne: vi.fn(() => of({})),
      updateOne: vi.fn(() => of({})),
      delete: vi.fn(() => of(undefined)),
      equipesDe: vi.fn(() => of({ ok: true })),
      membresLot: vi.fn(() => of({ ok: true, ignores: 0 })),
    };
    profile = { equipesViewMode: () => mode, updateEquipesViewMode: vi.fn(() => of({})) };
    TestBed.configureTestingModule({
      providers: [
        { provide: EquipeService, useValue: service },
        { provide: NotificationService, useValue: { success: vi.fn(), error: vi.fn() } },
        { provide: WorkspaceProfileService, useValue: profile },
        { provide: ConfirmDialogService, useValue: { confirm: () => of(confirmation) } },
      ],
    });
    const fixture = TestBed.createComponent(EquipesComponent);
    fixture.detectChanges();
    return { fixture, c: fixture.componentInstance as unknown as Record<string, any> };
  }

  beforeEach(() => {
    confirmation = true;
    TestBed.resetTestingModule();
  });

  it('opens a person card with Space only when the card itself has the focus (not from its checkbox)', () => {
    const { c } = build('tableau');
    const ouvrir = vi.spyOn(c as any, 'ouvrirPersonne').mockImplementation(() => undefined);
    const carte = document.createElement('div');
    const case_ = document.createElement('input');
    carte.appendChild(case_);
    const depuisCarte = new KeyboardEvent('keydown', { key: ' ' });
    Object.defineProperty(depuisCarte, 'target', { value: carte });
    Object.defineProperty(depuisCarte, 'currentTarget', { value: carte });
    c['surEspace'](depuisCarte, VUE.personnes[1]);
    expect(ouvrir).toHaveBeenCalledTimes(1);
    const depuisCase = new KeyboardEvent('keydown', { key: ' ', cancelable: true });
    Object.defineProperty(depuisCase, 'target', { value: case_ });
    Object.defineProperty(depuisCase, 'currentTarget', { value: carte });
    c['surEspace'](depuisCase, VUE.personnes[1]);
    expect(ouvrir).toHaveBeenCalledTimes(1);
    expect(depuisCase.defaultPrevented).toBe(false);
  });

  it('keeps the original card screen as the « simple » view', () => {
    const { fixture } = build('simple');
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Chantier Dakar');
    expect(text).toContain('Chef d’équipe : Chef');
    expect(text).toContain('2 membres');
    expect(text).toContain('Awa, Moussa');
    expect(text).toContain('aucune pièce à suivre');
  });

  it('remembers the chosen view for the user', () => {
    const { c } = build('simple');
    c['changerMode']('liste');
    expect(c['mode']()).toBe('liste');
    expect(profile['updateEquipesViewMode']).toHaveBeenCalledWith('liste');
  });

  it('shows one column per team plus the people in no team, hiding the idle accounts until asked', () => {
    const { fixture, c } = build('tableau');
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelectorAll('.eq-col').length).toBe(3);
    expect(c['listeSansEquipe']().map((x: VueSuivi) => x.name)).toEqual(['Seul']);
    expect(host.textContent).toContain('Afficher les 1 autres comptes actifs');
    c['avecMasques'].set(true);
    expect(c['listeSansEquipe']().map((x: VueSuivi) => x.name)).toEqual(['Seul', 'Compte inutile']);
  });

  it('adds someone dropped from « aucune équipe » at once, without asking', () => {
    const { c } = build('tableau');
    c['deposer']({ previousContainer: { data: 0 }, item: { data: VUE.personnes[4] } }, 3);
    expect(service['equipesDe']).toHaveBeenCalledWith(30, [3]);
    expect(c['depot']()).toBeNull();
  });

  it('asks « Déplacer » or « Ajouter aussi » when a member is dropped on another team', () => {
    const { c } = build('tableau');
    c['deposer']({ previousContainer: { data: 3 }, item: { data: VUE.personnes[2] } }, 4);
    expect(c['depot']()?.mode).toBe('deplacer');
    expect(service['equipesDe']).not.toHaveBeenCalled();
    c['confirmerDepot']();
    expect(service['equipesDe']).toHaveBeenCalledWith(12, [4]);
  });

  it('keeps the first team with « Ajouter aussi »', () => {
    const { c } = build('tableau');
    c['deposer']({ previousContainer: { data: 3 }, item: { data: VUE.personnes[2] } }, 4);
    c['choisirMode']('ajouter');
    c['confirmerDepot']();
    expect(service['equipesDe']).toHaveBeenCalledWith(12, [3, 4]);
  });

  it('refuses to make a leader a member of their own team', () => {
    const { c } = build('tableau');
    c['deposer']({ previousContainer: { data: 0 }, item: { data: VUE.personnes[0] } }, 3);
    expect(service['equipesDe']).not.toHaveBeenCalled();
  });

  it('leaves a team when dropped on « aucune équipe »', () => {
    const { c } = build('tableau');
    c['deposer']({ previousContainer: { data: 3 }, item: { data: VUE.personnes[2] } }, 0);
    expect(service['equipesDe']).toHaveBeenCalledWith(12, []);
  });

  it('offers to put someone back right after removing them from a team (DC-55)', () => {
    const { c } = build('tableau');
    const undo = TestBed.inject(UndoToastService);
    const showUndo = vi.spyOn(undo, 'showUndo');
    c['retirerDe'](VUE.personnes[2], 3);
    // The removal is applied at once…
    expect(service['equipesDe']).toHaveBeenCalledWith(12, []);
    expect(showUndo).toHaveBeenCalledTimes(1);
    expect(showUndo.mock.calls[0][0].message).toContain('Chantier Dakar');
    // …and « Annuler » restores exactly the teams the person was in.
    showUndo.mock.calls[0][0].onUndo!();
    expect(service['equipesDe']).toHaveBeenLastCalledWith(12, [3]);
  });

  it('sets a person’s teams from « Ses équipes »', () => {
    const { c } = build('tableau');
    c['ouvrirPersonne'](VUE.personnes[2]);
    expect(c['equipesChangees'](VUE.personnes[2])).toBe(false);
    c['cocher'](4, true);
    expect(c['equipesChangees'](VUE.personnes[2])).toBe(true);
    c['enregistrerPersonne']();
    expect(service['equipesDe']).toHaveBeenCalledWith(12, [3, 4]);
  });

  it('filters the list by team and adds or removes several people at once', () => {
    const { c } = build('liste');
    expect(c['lignes']().length).toBe(5);
    c['filtreListe'].set(0);
    expect(c['lignes']().map((x: VueSuivi) => x.name)).toEqual(['Seul']);
    c['filtreListe'].set(null);
    c['basculerSelection'](11, true);
    c['basculerSelection'](12, true);
    c['equipeLot'].set(4);
    c['lot']('ajouter');
    expect(service['membresLot']).toHaveBeenCalledWith([11, 12], 4, 'ajouter');
  });

  it('does not offer to remove a leader from their own team', () => {
    const { fixture } = build('liste');
    const host = fixture.nativeElement as HTMLElement;
    const ligneChef = [...host.querySelectorAll('tbody tr')].find((tr) => tr.textContent?.includes('Chef'))!;
    expect(ligneChef.textContent).toContain('chef d’équipe');
    expect(ligneChef.querySelector('.eq-chip__x')).toBeNull();
  });

  it('searches a person or a team name', () => {
    const { c } = build('tableau');
    c['recherchePersonne'].set('thi');
    expect(c['equipes']().map((e: { nom: string }) => e.nom)).toEqual(['Thiès']);
    c['recherchePersonne'].set('moussa');
    expect(c['equipes']().map((e: { nom: string }) => e.nom)).toEqual(['Chantier Dakar']);
    expect(c['equipes']()[0].membres.map((m: VuePersonne) => m.name)).toEqual(['Moussa']);
  });

  it('shortens the member names of a big team', () => {
    const { c } = build();
    const grande = { ...VUE.equipes[0], membres: Array.from({ length: 30 }, (_, i) => p(100 + i, `P${i + 1}`)) };
    expect(c['noms'](grande)).toBe('P1, P2, P3, P4, P5 et 25 autres');
    expect(c['noms'](VUE.equipes[0])).toBe('Awa, Moussa');
  });

  it('needs a name and a leader before it can save, then sends the chosen members', () => {
    const { c } = build();
    c['nouvelle']();
    expect(c['valide']()).toBe(false);
    c['nom'].set('  Nouvelle équipe ');
    expect(c['valide']()).toBe(false);
    c['responsableId'].set(10);
    expect(c['valide']()).toBe(true);
    c['basculer'](11, true);
    c['basculer'](12, true);
    c['basculer'](12, false);
    c['enregistrer']();
    expect(service['createOne']).toHaveBeenCalledWith({ nom: 'Nouvelle équipe', responsableId: 10, membreIds: [11] });
    expect(c['edition']()).toBeNull();
  });

  it('opens an existing team pre-filled and updates it rather than creating another', () => {
    const { c } = build();
    c['modifier'](VUE.equipes[0]);
    expect(c['nom']()).toBe('Chantier Dakar');
    expect(c['responsableId']()).toBe(10);
    expect([...c['membreIds']()]).toEqual([11, 12]);
    c['enregistrer']();
    expect(service['updateOne']).toHaveBeenCalledWith(3, { nom: 'Chantier Dakar', responsableId: 10, membreIds: [11, 12] });
    expect(service['createOne']).not.toHaveBeenCalled();
  });

  it('filters the people of the team form by name and keeps the ticked ones', () => {
    const { c } = build();
    c['nouvelle']();
    c['basculer'](11, true);
    c['recherche'].set('mou');
    expect(c['personnesVisiblesForm']().map((x: { name: string }) => x.name)).toEqual(['Moussa']);
    expect(c['estMembre'](11)).toBe(true);
  });

  it('deletes only after a confirmation', () => {
    confirmation = false;
    const { c } = build();
    c['supprimer'](VUE.equipes[0]);
    expect(service['delete']).not.toHaveBeenCalled();
    TestBed.resetTestingModule();
    confirmation = true;
    const second = build();
    second.c['supprimer'](VUE.equipes[0]);
    expect(service['delete']).toHaveBeenCalledWith(3);
  });
});

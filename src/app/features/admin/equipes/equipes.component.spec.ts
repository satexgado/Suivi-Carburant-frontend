import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { EquipesComponent } from './equipes.component';
import { EquipeService } from './equipe.service';
import { NotificationService } from '../../../core/services/notification.service';
import { ConfirmDialogService } from '../../../shared/ui/confirm-dialog/confirm-dialog.service';
import { Equipe } from '../../../core/models/admin/equipe.model';

const EQUIPE: Equipe = {
  id: 3,
  nom: 'Chantier Dakar',
  responsable: { id: 10, name: 'Chef' },
  membres: [
    { id: 11, name: 'Awa' },
    { id: 12, name: 'Moussa' },
  ],
};

describe('EquipesComponent', () => {
  let service: Record<string, ReturnType<typeof vi.fn>>;
  let confirmation = true;

  function build() {
    service = {
      list: vi.fn(() => of([EQUIPE])),
      personnes: vi.fn(() => of([{ id: 10, name: 'Chef', role: 'Chef de projet' }, { id: 11, name: 'Awa', role: 'Technicien' }, { id: 12, name: 'Moussa', role: 'Technicien' }])),
      createOne: vi.fn(() => of(EQUIPE)),
      updateOne: vi.fn(() => of(EQUIPE)),
      delete: vi.fn(() => of(undefined)),
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: EquipeService, useValue: service },
        { provide: NotificationService, useValue: { success: vi.fn(), error: vi.fn() } },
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

  it('lists the teams with their leader and members', () => {
    const { fixture } = build();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Chantier Dakar');
    expect(text).toContain('Responsable : Chef');
    expect(text).toContain('2 membres');
    expect(text).toContain('Awa, Moussa');
  });

  it('shortens the member names of a big team', () => {
    const { c } = build();
    const grande = { ...EQUIPE, membres: Array.from({ length: 30 }, (_, i) => ({ id: 100 + i, name: `P${i + 1}` })) };
    expect(c['noms'](grande)).toBe('P1, P2, P3, P4, P5 et 25 autres');
    expect(c['noms'](EQUIPE)).toBe('Awa, Moussa');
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
    c['modifier'](EQUIPE);
    expect(c['nom']()).toBe('Chantier Dakar');
    expect(c['responsableId']()).toBe(10);
    expect([...c['membreIds']()]).toEqual([11, 12]);
    c['enregistrer']();
    expect(service['updateOne']).toHaveBeenCalledWith(3, { nom: 'Chantier Dakar', responsableId: 10, membreIds: [11, 12] });
    expect(service['createOne']).not.toHaveBeenCalled();
  });

  it('filters the people by name and keeps the ticked ones when the search changes', () => {
    const { c } = build();
    c['nouvelle']();
    c['basculer'](11, true);
    c['recherche'].set('mou');
    expect(c['personnesVisibles']().map((p: { name: string }) => p.name)).toEqual(['Moussa']);
    expect(c['estMembre'](11)).toBe(true);
  });

  it('deletes only after a confirmation', () => {
    confirmation = false;
    const { c } = build();
    c['supprimer'](EQUIPE);
    expect(service['delete']).not.toHaveBeenCalled();
    TestBed.resetTestingModule();
    confirmation = true;
    const second = build();
    second.c['supprimer'](EQUIPE);
    expect(service['delete']).toHaveBeenCalledWith(3);
  });
});

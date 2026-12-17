import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { ReparationDrawerComponent, ReparationMode } from './reparation-drawer.component';
import { MaterielService } from '../materiel.service';
import { AuthService } from '../../../../core/services/auth.service';
import { NotificationService } from '../../../../core/services/notification.service';
import { Materiel } from '../../../../core/models/achats/materiel.model';

const PIECE = {
  id: 4,
  code: 'MAT-4',
  libelle: 'Perceuse',
  recuLe: '2026-01-10',
  etat: 'moyen',
  detenteur: null,
  garantieJusquAu: '2027-01-10',
  garantie: { statut: 'sous_garantie', joursRestants: 300, bientot: false },
} as unknown as Materiel;

describe('ReparationDrawerComponent', () => {
  let service: Record<string, ReturnType<typeof vi.fn>>;
  let prix = true;

  function build(mode: ReparationMode, piece: Materiel = PIECE) {
    service = {
      envoyerEnReparation: vi.fn(() => of({})),
      retourReparation: vi.fn(() => of({})),
      modifierGarantie: vi.fn(() => of({})),
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: MaterielService, useValue: service },
        { provide: AuthService, useValue: { hasPermission: () => prix } },
        { provide: NotificationService, useValue: { success: vi.fn(), error: vi.fn() } },
      ],
    });
    const fixture = TestBed.createComponent(ReparationDrawerComponent);
    fixture.componentRef.setInput('materiel', piece);
    fixture.componentRef.setInput('mode', mode);
    fixture.detectChanges();
    return fixture.componentInstance as unknown as Record<string, any>;
  }

  beforeEach(() => {
    prix = true;
    TestBed.resetTestingModule();
  });

  it('asks for a reason before sending to repair and starts « sous garantie » when the warranty runs', () => {
    const c = build('envoi');
    expect(c['sousGarantie']()).toBe(true);
    expect(c['canSend']()).toBe(false);
    c['motif'].set('ab');
    expect(c['canSend']()).toBe(false);
    c['motif'].set('Mandrin bloqué');
    c['prestataire'].set(' Atelier Diop ');
    c['send']();
    expect(service['envoyerEnReparation']).toHaveBeenCalledWith(4, { motif: 'Mandrin bloqué', prestataire: 'Atelier Diop', retourPrevu: null, sousGarantie: true });
  });

  it('does not tick « sous garantie » for an expired warranty', () => {
    const c = build('envoi', { ...PIECE, garantie: { statut: 'expiree', joursRestants: 0, bientot: false } } as Materiel);
    expect(c['sousGarantie']()).toBe(false);
  });

  it('sends the state and the cost on return, and an irreparable piece needs its explanation', () => {
    const c = build('retour');
    c['etat'].set('moyen');
    c['cout'].set(15000);
    c['send']();
    expect(service['retourReparation']).toHaveBeenCalledWith(4, expect.objectContaining({ irreparable: false, etat: 'moyen', cout: 15000 }));

    c['issue'].set('irreparable');
    expect(c['canSend']()).toBe(false);
    c['note'].set('Plus chère que le neuf');
    c['send']();
    expect(service['retourReparation']).toHaveBeenLastCalledWith(4, expect.objectContaining({ irreparable: true, etat: null, note: 'Plus chère que le neuf' }));
  });

  it('never sends a cost when the account does not hold the price right', () => {
    prix = false;
    const c = build('retour');
    c['cout'].set(15000);
    c['send']();
    expect(service['retourReparation']).toHaveBeenCalledWith(4, expect.objectContaining({ cout: null }));
  });

  it('sets or clears the end of the warranty', () => {
    const c = build('garantie');
    expect(c['garantieDate']()).toBe('2027-01-10');
    c['garantieDate'].set('');
    c['send']();
    expect(service['modifierGarantie']).toHaveBeenCalledWith(4, null);
  });
});

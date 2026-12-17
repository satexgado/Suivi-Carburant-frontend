import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { EtatDrawerComponent } from './etat-drawer.component';
import { MaterielService } from '../materiel.service';
import { AuthService } from '../../../../core/services/auth.service';
import { NotificationService } from '../../../../core/services/notification.service';
import { Materiel } from '../../../../core/models/achats/materiel.model';

const PIECE = { id: 4, code: 'MAT-4', libelle: 'Perceuse', etat: 'moyen', detenteur: null } as unknown as Materiel;

describe('EtatDrawerComponent', () => {
  let service: Record<string, ReturnType<typeof vi.fn>>;

  function build() {
    service = { signalerEtat: vi.fn(() => of({})) };
    TestBed.configureTestingModule({
      providers: [
        { provide: MaterielService, useValue: service },
        { provide: AuthService, useValue: { hasPermission: () => true } },
        { provide: NotificationService, useValue: { success: vi.fn(), error: vi.fn() } },
      ],
    });
    const fixture = TestBed.createComponent(EtatDrawerComponent);
    fixture.componentRef.setInput('materiel', PIECE);
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();
    return fixture.componentInstance as unknown as Record<string, any>;
  }

  it('starts on the current state of the piece', () => {
    expect(build()['choisi']()).toBe('moyen');
  });

  it('asks for a photo and a description before a « Mauvais » state is sent, nothing more for « Moyen »', () => {
    const c = build();
    c['choisi'].set('bon');
    expect(c['canSend']()).toBe(true);
    c['choisi'].set('moyen');
    expect(c['canSend']()).toBe(true);
    c['choisi'].set('mauvais');
    expect(c['canSend']()).toBe(false);
    c['note'].set('Usé');
    expect(c['canSend']()).toBe(false);
    c['photos'].set([{ file: new File(['x'], 'a.png'), url: 'blob:x' }]);
    expect(c['canSend']()).toBe(true);
  });

  it('sends the state and tells the page whether a replacement was asked for', () => {
    const c = build();
    const saved = vi.fn();
    (c['saved'] as { subscribe: (f: (v: boolean) => void) => void }).subscribe(saved);
    c['choisi'].set('moyen');

    c['send'](true);

    const body = service['signalerEtat']!.mock.calls[0]![1] as FormData;
    expect(service['signalerEtat']).toHaveBeenCalledWith(4, expect.any(FormData));
    expect(body.get('etat')).toBe('moyen');
    expect(saved).toHaveBeenCalledWith(true);
  });
});

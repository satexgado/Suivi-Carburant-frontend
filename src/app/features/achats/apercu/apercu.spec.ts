import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { ConfirmDialogService } from '../../../shared/ui/confirm-dialog/confirm-dialog.service';
import { ApercuLinkDirective } from './apercu-link.directive';
import { ApercuService } from './apercu.service';

@Component({ imports: [ApercuLinkDirective], template: '<a [appApercuPiece]="7">MAT-0007</a>' })
class Hote {}

function build() {
  history.replaceState(null, '');
  TestBed.configureTestingModule({ providers: [provideRouter([])] });
  const fixture = TestBed.createComponent(Hote);
  fixture.detectChanges();
  return { lien: fixture.nativeElement.querySelector('a') as HTMLAnchorElement, apercu: TestBed.inject(ApercuService) };
}

describe('codes opening the side panel', () => {
  it('opens the panel on a plain click and keeps a real address', () => {
    const { lien, apercu } = build();
    expect(lien.getAttribute('href')).toBe('/achats/inventaire/7');

    const clic = new MouseEvent('click', { button: 0, cancelable: true });
    lien.dispatchEvent(clic);

    expect(clic.defaultPrevented).toBe(true);
    expect(apercu.courant()).toEqual({ type: 'piece', id: 7 });
  });

  it('leaves Ctrl+click to the browser', () => {
    const { lien, apercu } = build();
    const clic = new MouseEvent('click', { button: 0, ctrlKey: true, cancelable: true });
    lien.addEventListener('click', (e) => e.preventDefault(), { once: true }); // jsdom cannot navigate
    lien.dispatchEvent(clic);

    expect(apercu.courant()).toBeNull();
  });

  it('goes back through the codes, tells the screen behind of a change once closed, and opens the page', () => {
    const { apercu } = build();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const changes = vi.fn();
    apercu.changed$.subscribe(changes);

    apercu.ouvrir({ type: 'piece', id: 7 });
    apercu.ouvrir({ type: 'demande', id: 3 });
    apercu.ouvrirPage();
    expect(navigate).toHaveBeenCalledWith(['/achats', 'demandes', 3], { state: undefined, replaceUrl: true });

    apercu.signalerChangement();
    apercu.retour();
    expect(apercu.courant()?.id).toBe(7);
    expect(changes).not.toHaveBeenCalled();
    apercu.retour();
    expect(apercu.courant()).toBeNull();
    expect(changes).toHaveBeenCalledOnce();
  });

  it('asks before « back » throws away what is typed, and only then goes back', () => {
    const { apercu } = build();
    const confirm = vi.spyOn(TestBed.inject(ConfirmDialogService), 'confirm');
    const go = vi.spyOn(history, 'go').mockImplementation(() => {});
    const oublier = vi.fn();
    apercu.saisie = { aSaisie: () => true, oublier };
    apercu.ouvrir({ type: 'piece', id: 7 });
    const reculer = () => {
      history.replaceState(null, '');
      window.dispatchEvent(new PopStateEvent('popstate'));
    };

    confirm.mockReturnValue(of(false));
    reculer();
    expect(apercu.courant()?.id).toBe(7);
    expect(history.state.apercu).toBe(1);
    expect(go).not.toHaveBeenCalled();

    confirm.mockReturnValue(of(true));
    reculer();
    expect(oublier).toHaveBeenCalledOnce();
    expect(go).toHaveBeenCalledWith(-1);
    go.mockRestore();
    apercu.saisie = null; // this instance still hears the window in the next tests
  });

  it('adds a history entry per code, and « back » closes one level', () => {
    const { apercu } = build();
    apercu.ouvrir({ type: 'piece', id: 7 });
    apercu.ouvrir({ type: 'demande', id: 3 });
    expect(history.state.apercu).toBe(2);

    history.replaceState({ apercu: 1 }, '');
    window.dispatchEvent(new PopStateEvent('popstate'));
    expect(apercu.courant()?.id).toBe(7);

    history.replaceState(null, '');
    window.dispatchEvent(new PopStateEvent('popstate'));
    expect(apercu.courant()).toBeNull();
  });
});

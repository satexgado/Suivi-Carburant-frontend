import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { describe, expect, it, vi } from 'vitest';
import { ApercuLinkDirective } from './apercu-link.directive';
import { ApercuService } from './apercu.service';

@Component({ imports: [ApercuLinkDirective], template: '<a [appApercuPiece]="7">MAT-0007</a>' })
class Hote {}

function build() {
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
    expect(navigate).toHaveBeenCalledWith(['/achats', 'demandes', 3], { state: undefined });

    apercu.signalerChangement();
    apercu.retour();
    expect(apercu.courant()?.id).toBe(7);
    expect(changes).not.toHaveBeenCalled();
    apercu.retour();
    expect(apercu.courant()).toBeNull();
    expect(changes).toHaveBeenCalledOnce();
  });
});

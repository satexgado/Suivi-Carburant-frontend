import { DOCUMENT } from '@angular/common';
import { Injectable, inject } from '@angular/core';
import { CanDeactivateFn } from '@angular/router';
import { Observable, of, tap } from 'rxjs';
import { ConfirmDialogService } from '../../shared/ui/confirm-dialog/confirm-dialog.service';

export interface UnsavedSource {
  isDirty(): boolean;
  markSaved(): void;
}

/** What is typed and not saved yet on the screen: asked about before leaving it, or closing the tab. */
@Injectable({ providedIn: 'root' })
export class UnsavedChangesService {
  private readonly confirmation = inject(ConfirmDialogService);
  private readonly sources = new Set<UnsavedSource>();

  constructor() {
    inject(DOCUMENT).defaultView!.addEventListener('beforeunload', (event) => {
      if (this.isDirty()) event.preventDefault();
    });
  }

  register(source: UnsavedSource): () => void {
    this.sources.add(source);
    return () => this.sources.delete(source);
  }

  /** To call when a save has succeeded, before leaving the screen. */
  markSaved(): void {
    this.sources.forEach((s) => s.markSaved());
  }

  isDirty(): boolean {
    return [...this.sources].some((s) => s.isDirty());
  }

  /** Closing one form (not the page): same words as the side panels. */
  askDiscard(): Observable<boolean> {
    return this.confirmation.confirm({ title: 'Abandonner la saisie ?', message: 'Ce que vous avez saisi dans ce formulaire sera perdu.', confirmLabel: 'Abandonner', cancelLabel: 'Continuer la saisie', danger: true });
  }

  mayLeave(): Observable<boolean> {
    if (!this.isDirty()) return of(true);
    return this.confirmation
      .confirm({ title: 'Quitter sans enregistrer ?', message: 'Ce que vous avez saisi sur cette page sera perdu.', confirmLabel: 'Quitter', cancelLabel: 'Rester sur la page', danger: true })
      .pipe(tap((leave) => leave && this.markSaved()));
  }
}

/** For every route that holds a form. The way to the sign-in page is never blocked: the session is already over. */
export const unsavedChangesGuard: CanDeactivateFn<unknown> = (_component, _route, _state, next) => {
  const unsaved = inject(UnsavedChangesService);
  return next?.url.startsWith('/login') ? true : unsaved.mayLeave();
};

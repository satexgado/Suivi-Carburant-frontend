import { Injectable, computed, inject, signal } from '@angular/core';
import { NavigationStart, Router } from '@angular/router';
import { Subject, filter } from 'rxjs';

export interface Apercu {
  type: 'demande' | 'piece';
  id: number;
  /** Router state for « Ouvrir la page » (the list context the request page walks through). */
  state?: object;
}

export function apercuCommands(a: Pick<Apercu, 'type' | 'id'>): (string | number)[] {
  return ['/achats', a.type === 'demande' ? 'demandes' : 'inventaire', a.id];
}

/** The side panel opened from a request or piece code: what it shows, and the way back when one code leads to another. */
@Injectable({ providedIn: 'root' })
export class ApercuService {
  private readonly router = inject(Router);
  private readonly pile = signal<Apercu[]>([]);
  private dirty = false;

  readonly courant = computed(() => this.pile().at(-1) ?? null);
  readonly retourPossible = computed(() => this.pile().length > 1);

  private readonly changes = new Subject<void>();
  /** Fires when the panel closes after something was changed in it: the screen behind reloads. */
  readonly changed$ = this.changes.asObservable();

  constructor() {
    this.router.events.pipe(filter((e) => e instanceof NavigationStart)).subscribe(() => this.fermer());
  }

  ouvrir(a: Apercu): void {
    this.pile.update((p) => [...p, a]);
  }

  retour(): void {
    if (this.pile().length > 1) this.pile.update((p) => p.slice(0, -1));
    else this.fermer();
  }

  fermer(): void {
    if (this.pile().length === 0) return;
    this.pile.set([]);
    if (this.dirty) {
      this.dirty = false;
      this.changes.next();
    }
  }

  signalerChangement(): void {
    this.dirty = true;
  }

  ouvrirPage(): void {
    const a = this.courant();
    if (a) void this.router.navigate(apercuCommands(a), { state: a.state as Record<string, unknown> | undefined });
  }
}

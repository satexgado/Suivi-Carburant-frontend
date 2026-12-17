import { DOCUMENT } from '@angular/common';
import { Injectable, computed, inject, signal } from '@angular/core';
import { NavigationStart, Router } from '@angular/router';
import { Subject, filter } from 'rxjs';
import { UnsavedChangesService } from '../../../core/unsaved/unsaved-changes.service';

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
  private readonly unsaved = inject(UnsavedChangesService);
  private question = false;
  /** Set by the panel: what is typed in it. */
  saisie: { aSaisie(): boolean; oublier(): void } | null = null;

  readonly courant = computed(() => this.pile().at(-1) ?? null);
  readonly retourPossible = computed(() => this.pile().length > 1);

  private readonly changes = new Subject<void>();
  /** Fires when the panel closes after something was changed in it: the screen behind reloads. */
  readonly changed$ = this.changes.asObservable();

  private readonly window = inject(DOCUMENT).defaultView!;

  constructor() {
    // Another screen: the panel goes away. (A « back » to the same address is the panel's own business, below.)
    this.router.events.pipe(filter((e) => e instanceof NavigationStart)).subscribe((e) => {
      if (!(e.navigationTrigger === 'popstate' && e.url === this.router.url)) this.vider(0);
    });
    // Each code opened adds one history entry, so « back » closes one level instead of leaving the screen.
    this.window.addEventListener('popstate', () => {
      const niveau = this.niveau();
      if (niveau < this.pile().length && this.saisie?.aSaisie()) this.demanderAvantDeReculer(niveau);
      else this.vider(niveau);
    });
  }

  /** « Back » with something typed: the panel's history entry is put back, and the question asked. */
  private demanderAvantDeReculer(niveau: number): void {
    const history = this.window.history;
    history.pushState({ ...history.state, apercu: this.pile().length }, '');
    if (this.question) return;
    this.question = true;
    this.unsaved.askDiscard().subscribe((oui) => {
      this.question = false;
      if (!oui) return;
      this.saisie?.oublier();
      history.go(niveau - this.pile().length);
    });
  }

  ouvrir(a: Apercu): void {
    this.pile.update((p) => [...p, a]);
    const history = this.window.history;
    history.pushState({ ...history.state, apercu: this.pile().length }, '');
  }

  retour(): void {
    if (this.pile().length <= 1) return this.fermer();
    this.vider(this.pile().length - 1);
    this.window.history.back();
  }

  fermer(): void {
    if (this.pile().length === 0) return;
    const niveau = this.niveau();
    this.vider(0);
    if (niveau > 0) this.window.history.go(-niveau);
  }

  signalerChangement(): void {
    this.dirty = true;
  }

  ouvrirPage(): void {
    const a = this.courant();
    // The page takes the place of the panel's history entry: « back » then returns to the screen behind.
    if (a) void this.router.navigate(apercuCommands(a), { state: a.state as Record<string, unknown> | undefined, replaceUrl: this.niveau() > 0 });
  }

  private niveau(): number {
    return (this.window.history.state as { apercu?: number } | null)?.apercu ?? 0;
  }

  private vider(niveau: number): void {
    if (niveau >= this.pile().length) return;
    this.pile.update((p) => p.slice(0, niveau));
    if (niveau === 0 && this.dirty) {
      this.dirty = false;
      this.changes.next();
    }
  }
}

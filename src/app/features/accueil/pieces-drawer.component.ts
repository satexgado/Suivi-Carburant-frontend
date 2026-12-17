import { Component, effect, inject, input, output, signal, untracked } from '@angular/core';
import { MaterielService } from '../achats/materiel/materiel.service';
import { EntrantsListComponent } from '../achats/materiel/mon/entrants-list/entrants-list.component';
import { Mouvement } from '../../core/models/achats/materiel.model';
import { PreviewDrawerComponent } from '../../shared/ui/preview-drawer/preview-drawer.component';

/** The pieces offered to me, answered in a side panel from the Accueil (the same cards as « Mon matériel » › À accepter). */
@Component({
  selector: 'app-pieces-drawer',
  imports: [PreviewDrawerComponent, EntrantsListComponent],
  template: `
    <app-preview-drawer [open]="open()" title="Pièces à accepter" [fill]="true" (closed)="closed.emit()">
      <div class="pd">
        <div class="pd__body">
          @if (loading()) {
            <p class="text-sm">Chargement…</p>
          } @else if (failed()) {
            <p class="text-sm">Impossible de charger les pièces. <button type="button" class="btn btn--secondary" (click)="load()">Réessayer</button></p>
          } @else if (entrants().length === 0) {
            <p class="text-sm pd__done"><i class="fas fa-check-circle" aria-hidden="true"></i> Tout a reçu une réponse.</p>
          } @else {
            <app-entrants-list [entrants]="entrants()" (answered)="answered()" />
          }
        </div>
        <footer class="pd__foot">
          <button type="button" class="btn btn--secondary" (click)="closed.emit()">Fermer</button>
        </footer>
      </div>
    </app-preview-drawer>
  `,
  styles: `
    .pd {
      display: flex;
      flex-direction: column;
      flex: 1;
      min-height: 0;
    }
    .pd__body {
      flex: 1;
      min-height: 0;
      overflow-y: auto;
      padding: var(--space-4) var(--space-5);
    }
    .pd__foot {
      display: flex;
      justify-content: flex-end;
      padding: var(--space-3) var(--space-5) var(--space-4);
      border-top: 1px solid var(--color-border);
      background: var(--color-surface);
    }
    .pd__done {
      color: var(--color-text-secondary);
    }
  `,
})
export class PiecesDrawerComponent {
  private readonly service = inject(MaterielService);

  readonly open = input(false);
  readonly closed = output<void>();
  /** An offer was answered: the queue behind is out of date. */
  readonly changed = output<void>();

  protected readonly entrants = signal<Mouvement[]>([]);
  protected readonly loading = signal(false);
  protected readonly failed = signal(false);

  constructor() {
    effect(() => {
      if (this.open()) untracked(() => this.load());
    });
  }

  protected load(): void {
    this.loading.set(true);
    this.failed.set(false);
    this.service.mon().subscribe({
      next: (d) => {
        this.entrants.set(d.entrants);
        this.loading.set(false);
      },
      error: () => {
        this.failed.set(true);
        this.loading.set(false);
      },
    });
  }

  protected answered(): void {
    this.changed.emit();
    this.load();
  }
}

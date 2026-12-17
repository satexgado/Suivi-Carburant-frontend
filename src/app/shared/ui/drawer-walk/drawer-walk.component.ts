import { Component, input, output } from '@angular/core';

/**
 * Previous / next through a queue, for the title bar of a side panel (project it with `drawerHeader`): « ‹ 9 / 14 › ».
 * Hidden when the queue holds one item or none. Presentational: the host loads the neighbour.
 */
@Component({
  selector: 'app-drawer-walk',
  host: { role: 'group', 'aria-label': 'Éléments de la file', '[hidden]': '(position()?.total ?? 0) < 2' },
  template: `
    @if (position(); as p) {
      <button type="button" class="icon-btn" [disabled]="p.index === 0 || busy()" (click)="previous.emit()" aria-label="Précédent" title="Précédent">
        <i class="fas fa-chevron-left" aria-hidden="true"></i>
      </button>
      <span class="text-sm walk__pos" aria-live="polite">{{ p.index + 1 }} / {{ p.total }}</span>
      <button type="button" class="icon-btn" [disabled]="p.index >= p.total - 1 || busy()" (click)="next.emit()" aria-label="Suivant" title="Suivant">
        <i class="fas fa-chevron-right" aria-hidden="true"></i>
      </button>
    }
  `,
  styles: `
    :host {
      display: flex;
      align-items: center;
      gap: var(--space-1);
      margin-left: auto;
    }

    :host([hidden]) {
      display: none;
    }

    .walk__pos {
      min-width: 3.5rem;
      text-align: center;
      font-variant-numeric: tabular-nums;
      color: var(--color-text-secondary);
    }
  `,
})
export class DrawerWalkComponent {
  readonly position = input<{ index: number; total: number } | null>(null);
  /** An action is running: the walk waits. */
  readonly busy = input(false);

  readonly previous = output<void>();
  readonly next = output<void>();
}

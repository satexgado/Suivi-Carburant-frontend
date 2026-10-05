import { Component, input, output } from '@angular/core';

export type ListViewMode = 'grid' | 'table';

/**
 * « Cartes / Tableau » toggle of the list pages (Véhicules, Chauffeurs): the same two buttons everywhere. The page owns
 * the mode (and remembers it per user through WorkspaceProfileService); this only shows it and reports a click.
 */
@Component({
  selector: 'app-view-toggle',
  template: `
    <div class="segmented-control" role="group" aria-label="Mode d'affichage">
      <button
        type="button"
        class="segmented-control__btn"
        [class.segmented-control__btn--active]="mode() === 'grid'"
        [attr.aria-pressed]="mode() === 'grid'"
        title="Vue cartes"
        aria-label="Vue cartes"
        (click)="modeChange.emit('grid')"
      >
        <i class="fas fa-th-large"></i>
      </button>
      <button
        type="button"
        class="segmented-control__btn"
        [class.segmented-control__btn--active]="mode() === 'table'"
        [attr.aria-pressed]="mode() === 'table'"
        title="Vue tableau"
        aria-label="Vue tableau"
        (click)="modeChange.emit('table')"
      >
        <i class="fas fa-list"></i>
      </button>
    </div>
  `,
})
export class ViewToggleComponent {
  readonly mode = input.required<ListViewMode>();
  readonly modeChange = output<ListViewMode>();
}

import { Component, input, output } from '@angular/core';

export interface SortOption {
  value: string;
  label: string;
}

/**
 * « Trier par… » select + ascending/descending button of the list pages (Véhicules, Chauffeurs). The page owns the sort
 * state and the server request; this only shows it and reports a new field or a direction flip.
 */
@Component({
  selector: 'app-sort-control',
  template: `
    <div class="sort-control">
      <select [value]="field() ?? ''" (change)="fieldChange.emit($any($event.target).value)" aria-label="Trier par">
        <option value="">Trier par…</option>
        @for (option of options(); track option.value) {
          <option [value]="option.value">{{ option.label }}</option>
        }
      </select>
      @if (field()) {
        <button
          type="button"
          class="icon-btn"
          (click)="directionToggle.emit()"
          [title]="direction() === 'asc' ? 'Ordre croissant' : 'Ordre décroissant'"
          [attr.aria-label]="direction() === 'asc' ? 'Ordre croissant' : 'Ordre décroissant'"
        >
          <i class="fas" [class.fa-sort-amount-up]="direction() === 'asc'" [class.fa-sort-amount-down]="direction() === 'desc'"></i>
        </button>
      }
    </div>
  `,
})
export class SortControlComponent {
  readonly options = input.required<SortOption[]>();
  readonly field = input<string | null>(null);
  readonly direction = input<'asc' | 'desc'>('asc');
  readonly fieldChange = output<string>();
  readonly directionToggle = output<void>();
}

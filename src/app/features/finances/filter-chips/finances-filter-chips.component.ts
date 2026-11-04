import { Component, input, output } from '@angular/core';

export interface FilterChip {
  key: string;
  label: string;
}

/** The active filters of the Finances page as removable chips, with « Tout effacer ». Renders nothing when there is none. */
@Component({
  selector: 'app-finances-filter-chips',
  template: `
    @if (chips().length > 0) {
      <div class="chips">
        @for (chip of chips(); track chip.key) {
          <span class="chip-tag">
            {{ chip.label }}
            <button type="button" class="chip-remove" [attr.aria-label]="'Retirer le filtre ' + chip.label" (click)="removed.emit(chip.key)">
              <i class="fas fa-times" aria-hidden="true"></i>
            </button>
          </span>
        }
        <button type="button" class="chips-clear" (click)="cleared.emit()">Tout effacer</button>
      </div>
    }
  `,
  styles: `
    .chips {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px;
    }

    .chip-tag {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      height: 26px;
      padding: 0 6px 0 10px;
      border-radius: var(--radius-full);
      background: var(--color-accent-tint);
      color: var(--color-accent);
      font-size: var(--text-xs);
      font-weight: var(--font-weight-semibold);
      white-space: nowrap;
    }

    .chip-remove {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 18px;
      height: 18px;
      padding: 0;
      border: none;
      border-radius: var(--radius-full);
      background: none;
      color: inherit;
      cursor: pointer;

      i {
        font-size: 9px;
      }

      &:hover {
        background: var(--color-accent-tint);
        filter: brightness(0.9);
      }

      &:focus-visible {
        outline: none;
        box-shadow: var(--shadow-focus);
      }
    }

    .chips-clear {
      margin-left: 4px;
      padding: 0;
      border: none;
      background: none;
      color: var(--color-text-secondary);
      font: inherit;
      font-size: var(--text-xs);
      font-weight: var(--font-weight-semibold);
      cursor: pointer;

      &:hover {
        text-decoration: underline;
      }
    }
  `,
})
export class FinancesFilterChipsComponent {
  readonly chips = input.required<FilterChip[]>();

  readonly removed = output<string>();
  readonly cleared = output<void>();
}

import { Component, input } from '@angular/core';

export type DsBadgeVariant = 'neutral' | 'info' | 'success' | 'warning' | 'danger';

@Component({
  selector: 'ds-badge',
  standalone: true,
  template: `<span class="ds-badge" [class]="'ds-badge--' + variant()" [class.ds-badge--wrap]="wrap()"><ng-content /></span>`,
  styleUrl: './ds-badge.component.scss',
})
export class DsBadgeComponent {
  readonly variant = input<DsBadgeVariant>('neutral');
  /** Default nowrap suits every existing short label ("Validée"/"En attente"). Set true
   * for a badge whose content can run long (e.g. severity + anomaly type) and should wrap
   * onto a second line instead of forcing its container to scroll horizontally. */
  readonly wrap = input(false);
}

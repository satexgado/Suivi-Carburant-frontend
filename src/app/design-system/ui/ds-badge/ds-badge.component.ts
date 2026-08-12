import { Component, input } from '@angular/core';

export type DsBadgeVariant = 'neutral' | 'info' | 'success' | 'warning' | 'danger';

@Component({
  selector: 'ds-badge',
  standalone: true,
  template: `<span class="ds-badge" [class]="'ds-badge--' + variant()"><ng-content /></span>`,
  styleUrl: './ds-badge.component.scss',
})
export class DsBadgeComponent {
  readonly variant = input<DsBadgeVariant>('neutral');
}

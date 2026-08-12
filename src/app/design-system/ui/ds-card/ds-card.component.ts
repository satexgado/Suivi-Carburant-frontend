import { Component, input } from '@angular/core';

export type DsCardVariant = 'default' | 'danger' | 'warning';

@Component({
  selector: 'ds-card',
  standalone: true,
  template: `<div class="ds-card" [class.ds-card--danger]="variant() === 'danger'" [class.ds-card--warning]="variant() === 'warning'"><ng-content /></div>`,
  styleUrl: './ds-card.component.scss',
})
export class DsCardComponent {
  readonly variant = input<DsCardVariant>('default');
}

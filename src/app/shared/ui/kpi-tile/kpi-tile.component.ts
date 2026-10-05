import { Component, input } from '@angular/core';

export type KpiTone = 'neutral' | 'warning' | 'danger';

/**
 * Key figure of a detail page: label, big value (+ unit), a sub-line, and a tone that tints the tile when the figure
 * deserves attention. The optional second line of the sub-text (`note`) takes the tone's colour.
 */
@Component({
  selector: 'app-kpi-tile',
  template: `
    <div class="kpi-tile" [class.kpi-tile--warning]="tone() === 'warning'" [class.kpi-tile--danger]="tone() === 'danger'">
      <span class="kpi-tile__label text-sm">{{ label() }}</span>
      <span class="kpi-tile__value">{{ value() }}@if (unit()) {<span class="kpi-tile__unit mono text-xs">{{ unit() }}</span>}</span>
      @if (sub()) {
        <span class="kpi-tile__sub text-xs">{{ sub() }}</span>
      }
      @if (note()) {
        <span class="kpi-tile__note text-xs">{{ note() }}</span>
      }
    </div>
  `,
})
export class KpiTileComponent {
  readonly label = input.required<string>();
  readonly value = input.required<string>();
  readonly unit = input<string>();
  readonly sub = input<string>();
  readonly note = input<string>();
  readonly tone = input<KpiTone>('neutral');
}

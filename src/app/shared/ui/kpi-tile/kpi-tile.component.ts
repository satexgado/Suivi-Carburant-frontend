import { Component, input } from '@angular/core';

export type KpiTone = 'neutral' | 'warning' | 'danger';

/**
 * Key figure of a detail page: label, big value (+ unit), a sub-line, and a tone that tints the tile when the figure
 * deserves attention. The optional second line of the sub-text (`note`) takes the tone's colour. While `loading`, the
 * value and the sub-line are replaced by shimmering bars of the same size (the label stays), so the tile does not jump
 * when the figure arrives.
 */
@Component({
  selector: 'app-kpi-tile',
  template: `
    <div class="kpi-tile" [class.kpi-tile--warning]="tone() === 'warning'" [class.kpi-tile--danger]="tone() === 'danger'" [class.kpi-tile--compact]="compact()">
      <span class="kpi-tile__label text-sm">{{ label() }}</span>
      @if (loading()) {
        <span class="skeleton kpi-tile__skeleton kpi-tile__skeleton--value" aria-hidden="true"></span>
        <span class="skeleton kpi-tile__skeleton kpi-tile__skeleton--sub" aria-hidden="true"></span>
      } @else {
        <span class="kpi-tile__value">{{ value() }}@if (unit()) {<span class="kpi-tile__unit mono text-xs">{{ unit() }}</span>}</span>
        @if (sub()) {
          <span class="kpi-tile__sub text-xs">{{ sub() }}</span>
        }
        @if (note()) {
          <span class="kpi-tile__note text-xs">{{ note() }}</span>
        }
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
  /** A denser tile for a row of five figures (Finances): the value in the monospace face, at 22 px. */
  readonly compact = input(false);
  /** The figure is not known yet: shimmering bars instead of the value and the sub-line. */
  readonly loading = input(false);
}

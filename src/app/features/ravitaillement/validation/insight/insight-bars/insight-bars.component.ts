import { Component, computed, input } from '@angular/core';

export type InsightBarTone = 'neutral' | 'warning' | 'danger' | 'info';

export interface InsightBarPoint {
  /** Under the bar (a date, bold when `highlight`). */
  label: string;
  /** Second line under the bar (a driver, a km reading, a number of days…). */
  sub?: string;
  /** Null draws no bar (e.g. the first reading has no distance yet). */
  value: number | null;
  /** The figure written above (or below, for a negative value) the bar. */
  display: string;
  /** The demande being examined: bold label and coloured bar. */
  highlight?: boolean;
  tone?: InsightBarTone;
}

export interface InsightBarThreshold {
  value: number;
  label: string;
  tone?: 'warning' | 'danger';
}

/**
 * Small bar chart for the Analyse view (consumption, distance between pleins, amounts): plain CSS bars, a dotted
 * threshold line, bars below the baseline for negative values. The figures are always written out (above the bars),
 * and the whole chart carries an `aria-label`, so nothing depends on the drawing.
 */
@Component({
  selector: 'app-insight-bars',
  templateUrl: './insight-bars.component.html',
  styleUrl: './insight-bars.component.scss',
})
export class InsightBarsComponent {
  readonly points = input.required<InsightBarPoint[]>();
  readonly threshold = input<InsightBarThreshold | null>(null);
  readonly ariaLabel = input('Graphique');

  protected readonly layout = computed(() => {
    const points = this.points();
    const threshold = this.threshold();
    const values = points.map((p) => p.value ?? 0);
    const maxPositive = Math.max(0, ...values, threshold?.value ?? 0);
    const maxNegative = Math.max(0, ...values.map((v) => -v));
    const total = maxPositive + maxNegative || 1;
    const base = (maxNegative / total) * 100;

    return {
      count: points.length,
      zero: base,
      thresholdBottom: threshold ? base + (threshold.value / total) * 100 : null,
      bars: points.map((p) => {
        const value = p.value ?? 0;
        const height = (Math.abs(value) / total) * 100;
        return {
          ...p,
          drawn: p.value !== null,
          height,
          bottom: value >= 0 ? base : base - height,
          // The figure sits just outside the bar's free end.
          valueBottom: value >= 0 ? base + height : base - height,
          negative: value < 0,
        };
      }),
    };
  });
}
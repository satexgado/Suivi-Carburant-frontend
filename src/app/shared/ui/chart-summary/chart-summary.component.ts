import { Component, computed, input } from '@angular/core';
import { ChartSeries } from '../../../core/models/common/chart.model';
import { formatQuantity } from '../../../core/utils/number-format.util';

export interface SummaryTile {
  label: string;
  value: string;
  /** The tile that highlights the biggest value. */
  highlight?: boolean;
}

/** Most series totals shown as tiles: more would push the other figures out of the band. */
const MAX_SERIES_TILES = 4;

/**
 * Thin KPI band for the chart-builder/chart-renderer module. Purely derived from the already-received ChartSeries — no HTTP, no
 * domain knowledge — so any future analysis page can drop it above its own chart-renderer. It says only what is true of the figures:
 * a total only for values that can be added (a count, a sum — not an average), one total per series when several are compared (two
 * years added up would be a number nobody asked for), the unit the series carries, and no rounding of an average to a whole number.
 */
@Component({
  selector: 'app-chart-summary',
  imports: [],
  templateUrl: './chart-summary.component.html',
  styleUrl: './chart-summary.component.scss',
})
export class ChartSummaryComponent {
  series = input.required<ChartSeries[]>();

  protected readonly tiles = computed<SummaryTile[]>(() => {
    const series = this.series();
    const unit = series[0]?.unit ?? '';
    const additive = series.every((s) => s.additive !== false);
    const points = series.flatMap((s) => s.points);
    // A point added only to share the axis (a month with no figure) is drawn as 0 but was never measured: it is no extreme.
    const values = points.filter((p) => !p.filled).map((p) => p.value);
    const categories = new Set(points.map((p) => p.label)).size;
    const format = (value: number) => formatQuantity(value, unit);
    const sum = (s: ChartSeries) => s.points.reduce((total, p) => total + p.value, 0);
    const max = values.length ? Math.max(...values) : 0;
    const min = values.length ? Math.min(...values) : 0;

    if (!additive) {
      return [
        { label: 'Valeur max', value: format(max), highlight: true },
        { label: 'Valeur min', value: format(min) },
        { label: 'Catégories', value: String(categories) },
      ];
    }

    if (series.length > 1) {
      return [
        ...series.slice(0, MAX_SERIES_TILES).map((s) => ({ label: `Total · ${s.label}`, value: format(sum(s)) })),
        { label: 'Valeur max', value: format(max), highlight: true },
        { label: 'Catégories', value: String(categories) },
      ];
    }

    const total = series[0] ? sum(series[0]) : 0;
    return [
      { label: 'Total', value: format(total) },
      { label: 'Valeur max', value: format(max), highlight: true },
      { label: 'Moyenne / catégorie', value: format(categories ? total / categories : 0) },
      { label: 'Catégories', value: String(categories) },
    ];
  });
}

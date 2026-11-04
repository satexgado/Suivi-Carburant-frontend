import { Component, computed, input, output } from '@angular/core';
import { FR_MONTHS_SHORT } from '../../../core/utils/period.util';
import { FinanceMonth } from '../../../core/models/finances/finances.model';

/** Height of the tallest bar, in px (the maquette's chart is 200 px high with its labels). */
const BAR_AREA = 160;

/**
 * « Dépenses par mois »: one stacked bar per month — validated spend below, pending above — over the 6 to 12 months the server
 * sends. The months the selected period covers are drawn in colour, the others greyed; a click on a month asks the page to
 * show that month alone. Plain HTML/CSS (no chart library): the figure on top of each bar is part of the design.
 */
@Component({
  selector: 'app-finances-monthly-chart',
  templateUrl: './finances-monthly-chart.component.html',
  styleUrl: './finances-monthly-chart.component.scss',
  host: { '[class.refreshing]': 'refreshing()', '[attr.aria-busy]': 'loading()' },
})
export class FinancesMonthlyChartComponent {
  readonly months = input.required<FinanceMonth[]>();
  /** The figures are being (re)loaded. */
  readonly loading = input(false);
  /** The request failed: the chart says so instead of staying a skeleton. */
  readonly failed = input(false);

  readonly retry = output<void>();

  /** Heights (px) of the placeholder bars of the first load: uneven, so it reads as a chart. */
  protected readonly skeletonBars = [70, 105, 90, 125, 150, 80];
  /** Nothing to draw yet. */
  protected readonly empty = computed(() => this.months().length === 0);
  /** Data is on screen while newer data loads: it is dimmed, not removed. */
  protected readonly refreshing = computed(() => this.loading() && !this.empty());

  /** `month` is 0-11. */
  readonly monthSelected = output<{ year: number; month: number }>();

  protected readonly columns = computed(() => `repeat(${this.months().length || 6}, minmax(0, 1fr))`);
  protected readonly gap = computed(() => (this.months().length > 6 ? '8px' : '14px'));

  protected readonly bars = computed(() => {
    const months = this.months();
    const max = Math.max(1, ...months.map((m) => m.valide + m.enAttente));

    return months.map((m, index) => {
      const [year, month] = m.mois.split('-').map(Number);
      const total = m.valide + m.enAttente;

      return {
        key: m.mois,
        year,
        month: month - 1,
        on: m.dansPeriode,
        total: total ? this.compact(total) : '0',
        // The year is written on the first month and on every January, as in the maquette.
        label: FR_MONTHS_SHORT[month - 1] + (month === 1 || index === 0 ? ` ’${String(year).slice(2)}` : ''),
        pendingPx: Math.round((m.enAttente / max) * BAR_AREA),
        validPx: Math.round((m.valide / max) * BAR_AREA),
        title: `${FR_MONTHS_SHORT[month - 1]} ${year} : ${this.compact(m.valide)} validés, ${this.compact(m.enAttente)} en attente`,
      };
    });
  });

  protected select(bar: { year: number; month: number }): void {
    this.monthSelected.emit({ year: bar.year, month: bar.month });
  }

  /** « 1,24 M » from a million, « 840 k » below. */
  private compact(amount: number): string {
    return amount >= 1e6 ? `${(amount / 1e6).toFixed(2).replace('.', ',')} M` : `${Math.round(amount / 1000)} k`;
  }
}

import { Component, computed, input } from '@angular/core';
import { ChartSeries } from '../../../core/models/common/chart.model';

/**
 * Thin KPI band for the chart-builder/chart-renderer module. Purely derived
 * from the already-received ChartSeries — no HTTP, no domain knowledge —
 * so any future analysis page can drop it above its own chart-renderer.
 */
@Component({
  selector: 'app-chart-summary',
  imports: [],
  templateUrl: './chart-summary.component.html',
  styleUrl: './chart-summary.component.scss',
})
export class ChartSummaryComponent {
  series = input.required<ChartSeries[]>();

  private readonly allPoints = computed(() => this.series().flatMap((s) => s.points));

  protected readonly total = computed(() => this.allPoints().reduce((sum, p) => sum + p.value, 0));

  protected readonly max = computed(() => this.allPoints().reduce((max, p) => Math.max(max, p.value), 0));

  protected readonly categoryCount = computed(() => new Set(this.allPoints().map((p) => p.label)).size);

  protected readonly average = computed(() => {
    const categories = this.categoryCount();
    return categories ? Math.round(this.total() / categories) : 0;
  });
}

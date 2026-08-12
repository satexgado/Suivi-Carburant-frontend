import { Component, computed, input } from '@angular/core';

export interface SparklinePoint {
  date: string;
  count: number;
}

/**
 * Minimal inline daily-volume sparkline — plain CSS bars, no charting library. Built for
 * small "activity over the last N days" strips (see ActivityLogListComponent) where a
 * full app-chart-renderer would be far too heavy (toolbar, legend, export menu…) for a
 * glance-sized visual.
 */
@Component({
  selector: 'app-sparkline',
  templateUrl: './sparkline.component.html',
  styleUrl: './sparkline.component.scss',
})
export class SparklineComponent {
  readonly points = input.required<SparklinePoint[]>();

  protected readonly maxCount = computed(() => Math.max(1, ...this.points().map((p) => p.count)));

  protected barHeightPercent(count: number): number {
    return Math.max(4, (count / this.maxCount()) * 100);
  }

  protected pointLabel(point: SparklinePoint): string {
    const formatted = new Date(point.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
    return `${formatted} — ${point.count} action${point.count > 1 ? 's' : ''}`;
  }
}

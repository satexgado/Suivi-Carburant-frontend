import { Component, OnInit, inject, input, output, signal } from '@angular/core';
import { ChartSeries, ChartType } from '../../../core/models/common/chart.model';
import { SavedReportsService } from '../../reporting/data/saved-reports.service';
import { ChartRendererComponent } from '../../../shared';
import { DsCardComponent } from '../../../design-system/ui/ds-card/ds-card.component';

/**
 * Renders a pinned report (`report:{id}` dashboard widget key) as a live mini-chart —
 * fetches the report's config then re-runs it, same as "Rapports par défaut"/"Mes
 * rapports" cards on the Statistiques page, but always live (no cached snapshot).
 * If the report was deleted since being pinned, `get()` 404s and this silently tells
 * the dashboard to prune the stale key — no error toast, since this happens on load,
 * not from a user action.
 */
@Component({
  selector: 'app-dashboard-report-widget',
  imports: [ChartRendererComponent, DsCardComponent],
  templateUrl: './dashboard-report-widget.component.html',
  styleUrl: './dashboard-report-widget.component.scss',
})
export class DashboardReportWidgetComponent implements OnInit {
  private readonly savedReportsService = inject(SavedReportsService);

  readonly reportId = input.required<number>();

  /** Emits the report's name once resolved — the dashboard uses it to label this widget in the "Widgets affichés" drawer list. */
  readonly resolved = output<string>();
  /** Emitted once, silently, if the pinned report no longer exists — the dashboard removes the stale `report:{id}` key from the stored layout. */
  readonly orphaned = output<void>();

  protected readonly title = signal<string | null>(null);
  protected readonly series = signal<ChartSeries[]>([]);
  protected readonly chartType = signal<ChartType>('bar');
  protected readonly loading = signal(true);
  protected readonly missing = signal(false);

  ngOnInit(): void {
    this.savedReportsService.get(this.reportId()).subscribe({
      next: (report) => {
        this.title.set(report.name);
        this.chartType.set(report.chartType);
        this.resolved.emit(report.name);
        this.savedReportsService.run(report.id).subscribe({
          next: (series) => {
            this.series.set(series);
            this.loading.set(false);
          },
          error: () => this.loading.set(false),
        });
      },
      error: () => {
        this.missing.set(true);
        this.loading.set(false);
        this.orphaned.emit();
      },
    });
  }
}

import { Component, OnInit, inject, input, output, signal } from '@angular/core';
import { forkJoin } from 'rxjs';
import { ChartRendererComponent } from '../../shared/ui/chart-renderer/chart-renderer.component';
import { DsCardComponent } from '../../design-system/ui/ds-card/ds-card.component';
import { SavedReportsService } from '../reporting/data/saved-reports.service';
import { resolveSeriesLabels } from '../reporting/report-labels.util';
import { SavedReport } from '../../core/models/reporting/reporting.model';
import { ChartSeries } from '../../core/models/common/chart.model';

/**
 * The `report:{id}` half of a dashboard widget — anticipated by ChartRendererComponent's own
 * "compact" mode and StatisticsPageComponent::onToggleDashboardPin(), both written before this
 * component existed (plan §Lot 3/B3). Re-runs the saved report live via the same one-click-rerun
 * endpoint the Statistics page's own cards already use, rather than caching a stale snapshot.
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
  /** false for the fixed "Dépenses carburant" section (its own toggle lives in the widget
   * picker, not the per-report pin/unpin mechanism) — hides the "Retirer" button entirely. */
  readonly pinned = input(true);
  readonly unpin = output<void>();

  protected readonly report = signal<SavedReport | null>(null);
  protected readonly series = signal<ChartSeries[]>([]);
  protected readonly loading = signal(true);
  protected readonly errored = signal(false);

  ngOnInit(): void {
    forkJoin({
      report: this.savedReportsService.get(this.reportId()),
      series: this.savedReportsService.run(this.reportId()),
    }).subscribe({
      next: ({ report, series }) => {
        this.report.set(report);
        this.series.set(resolveSeriesLabels(series, report.dimension, report.metric));
        this.loading.set(false);
      },
      // Report deleted, or the pinning user's permission on its metric/dimension was revoked
      // since pinning — SavedReportController::show()/run() both reject in that case.
      error: () => {
        this.errored.set(true);
        this.loading.set(false);
      },
    });
  }

  protected onUnpin(): void {
    this.unpin.emit();
  }
}

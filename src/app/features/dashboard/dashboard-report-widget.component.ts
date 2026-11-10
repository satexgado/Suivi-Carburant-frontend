import { Component, OnInit, inject, input, output, signal } from '@angular/core';
import { forkJoin } from 'rxjs';
import { ChartRendererComponent } from '../../shared/ui/chart-renderer/chart-renderer.component';
import { DsCardComponent } from '../../design-system/ui/ds-card/ds-card.component';
import { SavedReportsService } from '../reporting/data/saved-reports.service';
import { resolveSeriesLabels } from '../reporting/report-labels.util';
import { SavedReport } from '../../core/models/reporting/reporting.model';
import { ChartSeries } from '../../core/models/common/chart.model';
import { ApiError } from '../../core/models/common/api-response.model';

/**
 * The `report:{id}` half of a dashboard widget — anticipated by ChartRendererComponent's own
 * "compact" mode and StatisticsPageComponent::onToggleDashboardPin(), both written before this
 * component existed (plan §Lot 3/B3). Re-runs the saved report live via the same one-click-rerun
 * endpoint the Statistics page's own cards already use, rather than caching a stale snapshot.
 *
 * It reports its own failures inline (never as a global toast: a widget that is no longer allowed or no longer
 * exists would otherwise raise an « Accès interdit » at every visit of the dashboard):
 *   - 403 / 404 → « n'est plus accessible » (report deleted, or the permission on its metric revoked since pinning), with « Retirer »;
 *   - anything else (network, server) → « n'a pas pu être chargé » with « Réessayer ».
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
  /** `unavailable`: the report is gone or no longer allowed (403/404); `failed`: it could not be loaded now (try again). */
  protected readonly problem = signal<'unavailable' | 'failed' | null>(null);

  ngOnInit(): void {
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.problem.set(null);
    forkJoin({
      report: this.savedReportsService.get(this.reportId(), { silent: true }),
      series: this.savedReportsService.run(this.reportId(), { silent: true }),
    }).subscribe({
      next: ({ report, series }) => {
        this.report.set(report);
        this.series.set(resolveSeriesLabels(series, report.dimension, report.metric));
        this.loading.set(false);
      },
      error: (error: ApiError) => {
        this.problem.set(error?.status === 403 || error?.status === 404 ? 'unavailable' : 'failed');
        this.loading.set(false);
      },
    });
  }

  protected onUnpin(): void {
    this.unpin.emit();
  }
}

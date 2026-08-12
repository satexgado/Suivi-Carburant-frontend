import { Component, computed, input, output } from '@angular/core';
import {
  DEFAULT_REPORT_CATEGORY_LABELS,
  SavedReport,
  UNCATEGORIZED_REPORT_LABEL,
} from '../../../core/models/reporting/reporting.model';
import { DsAccordionComponent } from '../../../design-system/ui/ds-accordion/ds-accordion.component';
import { HelpTooltipComponent } from '../../../shared/ui/help-tooltip/help-tooltip.component';

const DEFAULT_REPORT_ICONS: Record<string, string> = {
  demandes_count: 'fas fa-chart-pie',
  demandes_montant_total: 'fas fa-sack-dollar',
  demandes_litres_total: 'fas fa-gas-pump',
  demandes_delai_validation_moyen: 'fas fa-hourglass-half',
  anomalies_count: 'fas fa-exclamation-triangle',
  vehicles_count: 'fas fa-car',
};

interface ReportCategoryGroup {
  label: string;
  reports: SavedReport[];
}

/** "Rapports par défaut" — read-only cards seeded by DefaultReportsSeeder, see SavedReportController::index({default:1}). Grouped by `category` (backend) so the list stays scannable as it grows. */
@Component({
  selector: 'app-default-reports-section',
  imports: [DsAccordionComponent, HelpTooltipComponent],
  templateUrl: './default-reports-section.component.html',
  styleUrl: './report-cards-section.component.scss',
})
export class DefaultReportsSectionComponent {
  readonly reports = input<SavedReport[]>([]);
  readonly loading = input(false);
  /** Ids of reports currently pinned to the dashboard (`report:{id}` in effectiveWidgets()) — drives the pin button's active state. */
  readonly pinnedReportIds = input<ReadonlySet<number>>(new Set());

  readonly run = output<SavedReport>();
  readonly customize = output<SavedReport>();
  readonly togglePin = output<SavedReport>();

  protected readonly groups = computed<ReportCategoryGroup[]>(() => {
    const byCategory = new Map<string, SavedReport[]>();
    for (const report of this.reports()) {
      const key = report.category ?? '';
      const bucket = byCategory.get(key);
      if (bucket) {
        bucket.push(report);
      } else {
        byCategory.set(key, [report]);
      }
    }

    return [...byCategory.entries()]
      .map(([key, reports]) => ({
        label: DEFAULT_REPORT_CATEGORY_LABELS[key] ?? UNCATEGORIZED_REPORT_LABEL,
        reports,
      }))
      .sort((a, b) => a.label.localeCompare(b.label, 'fr', { sensitivity: 'base' }));
  });

  protected iconFor(report: SavedReport): string {
    return DEFAULT_REPORT_ICONS[report.metric] ?? 'fas fa-chart-bar';
  }
}

import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { CdkDrag, CdkDragDrop, CdkDragHandle, CdkDropList, moveItemInArray } from '@angular/cdk/drag-drop';
import { forkJoin } from 'rxjs';
import { DashboardService } from './data/dashboard.service';
import { DashboardSummary } from '../../core/models/dashboard/dashboard.model';
import { Dossier, FinancialStatus } from '../../core/models/dossier/dossier.model';
import { EntityViewItem } from '../../core/models/entity-view-item.model';
import { DOSSIER_STATUS_LABELS } from '../../core/config/route-data.types';
import { dossierStatusVariant } from '../../core/utils/status-variant.util';
import { FINANCIAL_STATUS_LABELS, financialStatusVariant } from '../../core/utils/financial-status.util';
import { formatFcfa } from '../../core/utils/currency.util';
import { DsCardComponent } from '../../design-system/ui/ds-card/ds-card.component';
import { DsBadgeComponent } from '../../design-system/ui/ds-badge/ds-badge.component';
import { AuthService } from '../../core/services/auth.service';
import {
  DASHBOARD_WIDGET_CATALOG,
  DASHBOARD_WIDGET_GROUP_LABELS,
  DashboardWidgetGroup,
  WorkspaceProfileService,
} from '../../core/services/workspace-profile.service';
import { GettingStartedChecklistComponent } from './getting-started-checklist/getting-started-checklist.component';
import { DashboardReportWidgetComponent } from './dashboard-report-widget/dashboard-report-widget.component';
import { DsAccordionComponent } from '../../design-system/ui/ds-accordion/ds-accordion.component';
import { SavedReportsService } from '../reporting/data/saved-reports.service';
import { DEFAULT_REPORT_CATEGORY_LABELS, SavedReport } from '../../core/models/reporting/reporting.model';
import { PreviewDrawerComponent, SparklineComponent, SparklinePoint, HelpTooltipComponent } from '../../shared';
import { environment } from '../../../environments/environment';

type WidgetGroup = { type: 'kpi-row'; keys: string[] } | { type: 'section'; key: string };

/** One entry in the grouped "Widgets disponibles" drawer list — either a static catalog widget or a not-yet-pinned report. */
interface AvailableWidgetEntry {
  key: string;
  label: string;
  description: string;
}

interface AvailableWidgetGroup {
  label: string;
  entries: AvailableWidgetEntry[];
}

/** Reports without a category (older/uncategorized "Mes rapports" rows) land here — every seeded default report always has one, so this is effectively the "Mes rapports" catch-all. */
const UNCATEGORIZED_REPORTS_LABEL = 'Mes rapports';

@Component({
  selector: 'app-dashboard',
  imports: [
    RouterLink,
    DsCardComponent,
    DsBadgeComponent,
    GettingStartedChecklistComponent,
    DashboardReportWidgetComponent,
    DsAccordionComponent,
    PreviewDrawerComponent,
    SparklineComponent,
    HelpTooltipComponent,
    CdkDropList,
    CdkDrag,
    CdkDragHandle,
  ],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.scss',
})
export class DashboardComponent implements OnInit {
  protected readonly authService = inject(AuthService);
  protected readonly workspaceProfile = inject(WorkspaceProfileService);
  private readonly dashboardService = inject(DashboardService);
  private readonly savedReportsService = inject(SavedReportsService);
  private readonly http = inject(HttpClient);
  private readonly apiUrl = environment.apiUrl;

  protected readonly summary = signal<DashboardSummary | null>(null);
  protected readonly loading = signal(true);
  protected readonly formatFcfa = formatFcfa;

  protected readonly customizeOpen = signal(false);
  protected readonly catalog = DASHBOARD_WIDGET_CATALOG.filter(
    (w) =>
      (!w.requiresFullAccess || this.authService.isFullAccess) &&
      (!w.requiredPermission || this.authService.hasPermission(w.requiredPermission))
  );

  protected readonly visibleWidgets = computed(() => this.workspaceProfile.effectiveWidgets());

  /** Default + owned reports, fetched once on init — merged with the static catalog into groupedAvailableWidgets() below. */
  protected readonly availableReports = signal<SavedReport[]>([]);

  /** "Widgets disponibles" grouped for scannability as the list grows: static catalog widgets first (by their `group`), then not-yet-pinned reports (by their backend `category`) — both exclude whatever's already visible. */
  protected readonly groupedAvailableWidgets = computed<AvailableWidgetGroup[]>(() => {
    const visible = this.visibleWidgets();
    const groups: AvailableWidgetGroup[] = [];

    for (const groupKey of Object.keys(DASHBOARD_WIDGET_GROUP_LABELS) as DashboardWidgetGroup[]) {
      const entries = this.catalog
        .filter((w) => w.group === groupKey && !visible.includes(w.key))
        .map((w) => ({ key: w.key, label: w.label, description: w.description }));
      if (entries.length) {
        groups.push({ label: DASHBOARD_WIDGET_GROUP_LABELS[groupKey], entries });
      }
    }

    const reportsByCategory = new Map<string, SavedReport[]>();
    for (const report of this.availableReports()) {
      if (visible.includes(`report:${report.id}`)) {
        continue;
      }
      const key = report.category ?? '';
      const bucket = reportsByCategory.get(key);
      if (bucket) {
        bucket.push(report);
      } else {
        reportsByCategory.set(key, [report]);
      }
    }

    for (const [categoryKey, reports] of reportsByCategory) {
      groups.push({
        label: DEFAULT_REPORT_CATEGORY_LABELS[categoryKey] ?? UNCATEGORIZED_REPORTS_LABEL,
        entries: reports.map((r) => ({ key: `report:${r.id}`, label: r.name, description: r.description ?? '' })),
      });
    }

    return groups.sort((a, b) => a.label.localeCompare(b.label, 'fr', { sensitivity: 'base' }));
  });

  /** "Volume de dossiers" and "Reprendre où j'en étais" have their own data outside DashboardSummary
   * (a separate sparkline series, a separate per-user recent-items list) — fetched lazily, only
   * once, only when their widget is actually visible, not on every dashboard load. */
  protected readonly dossierVolumePoints = signal<SparklinePoint[]>([]);
  protected readonly recentItems = signal<EntityViewItem[]>([]);
  private dossierVolumeFetched = false;
  private recentItemsFetched = false;

  /** Groups consecutive same-category widgets (without ever changing their relative order) so
   * a lone KPI card can stretch to fill its row instead of leaving an empty CSS grid cell next
   * to it when a full-width section widget immediately follows it. A `report:{id}` key has no
   * catalog entry — always full-width ('section'), never folded into a KPI row. */
  protected readonly widgetGroups = computed<WidgetGroup[]>(() => {
    const groups: WidgetGroup[] = [];
    for (const key of this.visibleWidgets()) {
      const category = this.catalog.find((w) => w.key === key)?.category ?? 'section';
      if (category === 'section') {
        groups.push({ type: 'section', key });
        continue;
      }
      const last = groups[groups.length - 1];
      if (last?.type === 'kpi-row') {
        last.keys.push(key);
      } else {
        groups.push({ type: 'kpi-row', keys: [key] });
      }
    }
    return groups;
  });

  /** Populated by DashboardReportWidgetComponent's `resolved` output once each pinned report's name is fetched — avoids a second GET per report just to label it in the "Widgets affichés" list. */
  protected readonly reportWidgetNames = signal<Record<number, string>>({});

  protected widgetLabel(key: string): string {
    const reportId = this.reportIdFromKey(key);
    if (reportId !== null) {
      return this.reportWidgetNames()[reportId] ?? 'Rapport…';
    }
    return this.catalog.find((w) => w.key === key)?.label ?? key;
  }

  protected reportIdFromKey(key: string): number | null {
    const match = key.match(/^report:(\d+)$/);
    return match ? Number(match[1]) : null;
  }

  /** Takes the whole (union-typed) group rather than `group.key` so the `type !== 'kpi-row'` narrowing happens here, in TS — the Angular template's `@else if` chain doesn't reliably narrow a discriminated union across a member-access condition. */
  protected reportIdForGroup(group: WidgetGroup): number | null {
    return group.type === 'kpi-row' ? null : this.reportIdFromKey(group.key);
  }

  protected onReportWidgetResolved(reportId: number, name: string): void {
    this.reportWidgetNames.update((names) => ({ ...names, [reportId]: name }));
  }

  /** The pinned report was deleted since being added — remove its stale `report:{id}` key from the stored layout, silently (this fires on load, not from a user action). */
  protected pruneOrphanedWidget(key: string): void {
    this.workspaceProfile.updateWidgets(this.visibleWidgets().filter((k) => k !== key)).subscribe();
  }

  protected onWidgetDrop(event: CdkDragDrop<string[]>): void {
    if (event.previousIndex === event.currentIndex) return;
    const widgets = [...this.visibleWidgets()];
    moveItemInArray(widgets, event.previousIndex, event.currentIndex);
    this.workspaceProfile.updateWidgets(widgets).subscribe();
  }

  protected addWidget(key: string): void {
    this.workspaceProfile.updateWidgets([...this.visibleWidgets(), key]).subscribe();
    this.fetchDossierVolumeIfNeeded(key);
    this.fetchRecentItemsIfNeeded(key);
  }

  protected removeWidget(key: string): void {
    this.workspaceProfile.updateWidgets(this.visibleWidgets().filter((w) => w !== key)).subscribe();
  }

  protected resetLayout(): void {
    this.workspaceProfile.resetDashboardLayout().subscribe();
  }

  ngOnInit(): void {
    this.dashboardService.getSummary().subscribe((summary) => {
      this.summary.set(summary);
      this.loading.set(false);
    });
    this.fetchDossierVolumeIfNeeded();
    this.fetchRecentItemsIfNeeded();

    forkJoin([this.savedReportsService.listDefault(), this.savedReportsService.listMine()]).subscribe(([defaults, mine]) => {
      this.availableReports.set([...defaults, ...mine]);
    });
  }

  /** Only fetches once, and only if the widget is (or was just made) visible — no point
   * loading a series/list nobody removed but also nobody added back. */
  private fetchDossierVolumeIfNeeded(justAddedKey?: string): void {
    if (this.dossierVolumeFetched || (justAddedKey ?? this.visibleWidgets().find((k) => k === 'dossierVolume')) !== 'dossierVolume') {
      return;
    }
    this.dossierVolumeFetched = true;
    this.dashboardService.dossiersDailyCounts().subscribe((points) => this.dossierVolumePoints.set(points));
  }

  private fetchRecentItemsIfNeeded(justAddedKey?: string): void {
    if (this.recentItemsFetched || (justAddedKey ?? this.visibleWidgets().find((k) => k === 'recentItems')) !== 'recentItems') {
      return;
    }
    this.recentItemsFetched = true;
    this.http
      .get<{ items: EntityViewItem[] }>(`${this.apiUrl}/command-palette/recent-items`)
      .subscribe((response) => this.recentItems.set(response.items));
  }

  protected statusLabel(status: string): string {
    return DOSSIER_STATUS_LABELS[status as keyof typeof DOSSIER_STATUS_LABELS]?.label ?? status;
  }

  protected financialLabel(status: FinancialStatus): string {
    return FINANCIAL_STATUS_LABELS[status] ?? status;
  }

  protected readonly statusVariant = dossierStatusVariant;
  protected readonly financialVariant = financialStatusVariant;

  protected clientName(dossier: Dossier): string {
    return dossier.client?.displayName ?? `Client #${dossier.clientId}`;
  }

  protected vehiclePlate(dossier: Dossier): string {
    return dossier.vehicle?.immatriculation ?? `Véhicule #${dossier.vehicleId}`;
  }

  protected processTemplateLabel(dossier: Dossier): string {
    return dossier.processTemplate?.label ?? 'Dossier';
  }

  protected daysSince(isoDate: string): number {
    const ms = Date.now() - new Date(isoDate).getTime();
    return Math.max(0, Math.floor(ms / (1000 * 60 * 60 * 24)));
  }

  protected maxCount(summary: DashboardSummary): number {
    return Math.max(1, ...summary.dossiersByStatus.map((s) => s.count));
  }

  protected todaysActionIcon(type: string): string {
    return (
      { 'dossier-bloque': 'fas fa-hourglass-half', 'tarif-a-revoir': 'fas fa-tags', 'document-manquant': 'fas fa-file-exclamation' }[
        type
      ] ?? 'fas fa-exclamation-circle'
    );
  }

  protected maxAgentCount(workload: { count: number }[]): number {
    return Math.max(1, ...workload.map((w) => w.count));
  }

  protected totalCount(summary: DashboardSummary): number {
    return Math.max(1, summary.dossiersByStatus.reduce((sum, s) => sum + s.count, 0));
  }
}

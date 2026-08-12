import { DatePipe } from '@angular/common';
import { Component, DestroyRef, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, interval, switchMap, takeWhile } from 'rxjs';
import { ChartBuilderComponent, ChartRendererComponent, EmptyStateComponent, DataTableComponent, TableColumn, PreviewDrawerComponent } from '../../../shared';
import { DsCardComponent } from '../../../design-system/ui/ds-card/ds-card.component';
import { DsBadgeVariant } from '../../../design-system/ui/ds-badge/ds-badge.component';
import { vibrateTap } from '../../../core/utils/haptics.util';
import {
  ChartFilterTypeConfig,
  ChartFormData,
  ChartOption,
  ChartSeries,
  ChartType,
} from '../../../core/models/common/chart.model';
import { DOSSIER_STATUS_LABELS } from '../../../core/config/route-data.types';
import { DossierStatus, Dossier } from '../../../core/models/dossier/dossier.model';
import { dossierStatusVariant } from '../../../core/utils/status-variant.util';
import { vehicleTypeLabel } from '../../../core/utils/vehicle-type.util';
import { VehicleType } from '../../../core/models/vehicle/vehicle.model';
import { clientDisplayName } from '../../../core/utils/client-display-name.util';
import { NotificationService } from '../../../core/services/notification.service';
import { WorkspaceProfileService } from '../../../core/services/workspace-profile.service';
import { ConfirmDialogService } from '../../../shared/ui/confirm-dialog/confirm-dialog.service';
import { DeferredDeleteService } from '../../../core/services/deferred-delete.service';
import { downloadBlob } from '../../../core/utils/download-blob.util';
import { ProcessTemplateService } from '../../process-templates/data/process-template.service';
import { ClientService } from '../../clients/data/client.service';
import { StatisticsService } from '../data/statistics.service';
import { SavedReportsService } from '../data/saved-reports.service';
import { ReportExportService } from '../data/report-export.service';
import {
  ExportFormat,
  ReportEntity,
  SavedReport,
} from '../../../core/models/reporting/reporting.model';
import { DefaultReportsSectionComponent } from '../report-cards/default-reports-section.component';
import { MyReportsSectionComponent } from '../report-cards/my-reports-section.component';
import { ReportTableComponent, ReportTableConfig } from '../report-table/report-table.component';
import { ExportMenuComponent } from '../export-menu/export-menu.component';

const MONTHS: ChartOption[] = [
  { value: '1', label: 'Janvier' },
  { value: '2', label: 'Février' },
  { value: '3', label: 'Mars' },
  { value: '4', label: 'Avril' },
  { value: '5', label: 'Mai' },
  { value: '6', label: 'Juin' },
  { value: '7', label: 'Juillet' },
  { value: '8', label: 'Août' },
  { value: '9', label: 'Septembre' },
  { value: '10', label: 'Octobre' },
  { value: '11', label: 'Novembre' },
  { value: '12', label: 'Décembre' },
];

const METRICS: ChartOption[] = [
  { value: 'dossiers_count', label: 'Nombre de dossiers' },
  { value: 'dossiers_delai_moyen', label: 'Délai moyen de traitement' },
  { value: 'dossiers_chiffre_affaires', label: "Chiffre d'affaires total" },
  { value: 'dossiers_montant_encaisse', label: 'Montant encaissé' },
  { value: 'dossiers_montant_restant_du', label: 'Montant restant dû' },
  { value: 'dossiers_depenses', label: 'Dépenses' },
  { value: 'dossiers_marge', label: 'Marge (CA - dépenses)' },
  { value: 'vehicles_count', label: 'Nombre de véhicules' },
  { value: 'vehicles_tiers_count', label: 'Nombre de véhicules gérés pour un tiers' },
  { value: 'clients_count', label: 'Nombre de clients' },
  { value: 'clients_actifs_count', label: 'Nombre de clients actifs' },
];

const ENTITY_BY_METRIC: Record<string, ReportEntity> = {
  dossiers_count: 'dossiers',
  dossiers_delai_moyen: 'dossiers',
  dossiers_chiffre_affaires: 'dossiers',
  dossiers_montant_encaisse: 'dossiers',
  dossiers_montant_restant_du: 'dossiers',
  dossiers_depenses: 'dossiers',
  dossiers_marge: 'dossiers',
  vehicles_count: 'vehicles',
  vehicles_tiers_count: 'vehicles',
  clients_count: 'clients',
  clients_actifs_count: 'clients',
};

const PRIORITY_METRIC = 'dossiers_en_retard';
const OVERDUE_PAYMENT_METRIC = 'dossiers_en_retard_paiement';

interface PriorityRow {
  id: number;
  reference: string;
  statut: string;
  client: string;
  vehicle: string;
  createdAt: string;
}

/**
 * Statistiques et Analyse — absorbs the old dossiers/analyses page. Same two-column
 * persistent layout (chart-builder panel fixed left, result cycling 3 states right),
 * plus "Rapports par défaut"/"Mes rapports" card sections above it and an optional
 * Bloc-2 table facet beneath the chart.
 */
@Component({
  selector: 'app-statistics-page',
  imports: [
    ChartBuilderComponent,
    ChartRendererComponent,
    EmptyStateComponent,
    DsCardComponent,
    DataTableComponent,
    DefaultReportsSectionComponent,
    MyReportsSectionComponent,
    ReportTableComponent,
    ExportMenuComponent,
    PreviewDrawerComponent,
  ],
  templateUrl: './statistics-page.component.html',
  styleUrl: './statistics-page.component.scss',
  providers: [DatePipe],
})
export class StatisticsPageComponent implements OnInit {
  private readonly processTemplateService = inject(ProcessTemplateService);
  private readonly clientService = inject(ClientService);
  private readonly statisticsService = inject(StatisticsService);
  private readonly savedReportsService = inject(SavedReportsService);
  private readonly reportExportService = inject(ReportExportService);
  private readonly notifications = inject(NotificationService);
  private readonly workspaceProfile = inject(WorkspaceProfileService);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly deferredDelete = inject(DeferredDeleteService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly datePipe = inject(DatePipe);

  private readonly chartRenderer = viewChild(ChartRendererComponent);

  protected readonly ready = signal(false);
  protected readonly metrics = METRICS;
  protected readonly dimensions = signal<ChartOption[]>([]);
  protected readonly filterTypes = signal<ChartFilterTypeConfig[]>([]);

  /** Re-mounts <app-chart-builder> with a new initialValue — its own initialValue input is only read once in its ngOnInit, so "Personnaliser ce rapport" must force a fresh instance. */
  protected readonly builderVisible = signal(true);
  protected readonly chartBuilderInitial = signal<ChartFormData | null>(null);

  protected readonly hasSubmitted = signal(false);
  protected readonly chartTitle = signal<string | null>(null);
  protected readonly chartType = signal<ChartType>('bar');
  protected readonly series = signal<ChartSeries[]>([]);
  protected readonly loading = signal(false);

  protected readonly isEmptyResult = computed(
    () => this.hasSubmitted() && !this.loading() && !this.isPriorityReport() && this.series().every((s) => s.points.length === 0)
  );

  protected readonly chartSubtitle = computed(() => {
    const series = this.series();
    return series.length ? `${series.length} série${series.length > 1 ? 's' : ''} · ${series.map((s) => s.label).join(', ')}` : '';
  });

  private activeMetric: string | null = null;
  private activeDimension: string | null = null;
  private activeDatasets: ChartFormData['datasets'] = [];

  protected readonly isPriorityReport = signal(false);
  protected readonly priorityRows = signal<PriorityRow[]>([]);
  protected readonly priorityColumns: TableColumn<PriorityRow>[] = [
    { key: 'reference', label: 'Référence', mono: true },
    { key: 'statut', label: 'Statut', badge: (row) => this.statutBadge(row.statut) },
    { key: 'client', label: 'Client' },
    { key: 'vehicle', label: 'Véhicule' },
    { key: 'createdAt', label: 'Créé le' },
  ];

  protected readonly showTableFacet = signal(false);
  protected readonly tableEntity = signal<ReportEntity | null>(null);
  protected readonly currentTableConfig = signal<ReportTableConfig | null>(null);

  protected readonly defaultReports = signal<SavedReport[]>([]);
  protected readonly myReports = signal<SavedReport[]>([]);
  protected readonly reportsLoading = signal(false);
  /** Which of the two report grids is shown — merged into one toggled section so both don't compete for vertical space at once. */
  protected readonly reportsView = signal<'default' | 'mine'>('default');

  /** Report ids currently pinned to the dashboard — parsed from the `report:{id}` keys in effectiveWidgets(). */
  protected readonly pinnedReportIds = computed<ReadonlySet<number>>(() => {
    const ids = this.workspaceProfile
      .effectiveWidgets()
      .map((key) => key.match(/^report:(\d+)$/)?.[1])
      .filter((id): id is string => !!id)
      .map(Number);
    return new Set(ids);
  });

  // Progressive disclosure: both panels used to render permanently inline above/beside
  // the chart. Now tucked behind app-preview-drawer (already used elsewhere for
  // dossier-assignment quick previews) — the report picker starts OPEN (it's the
  // fastest path to a first chart — pick a default report — before any custom config
  // exists to look at), the builder starts closed, and both close once a chart is
  // actually showing.
  protected readonly reportsDrawerOpen = signal(true);
  protected readonly builderDrawerOpen = signal(false);

  protected readonly exportProgress = signal<{ processedRows: number; totalRows: number } | null>(null);

  ngOnInit(): void {
    this.loadReportLists();

    this.processTemplateService.list({ per_page: 100 }).subscribe((templates) => {
      this.clientService.list({ per_page: 100 }).subscribe((clients) => {
        this.buildVocabulary(
          templates.data.map((t) => ({ value: String(t.id), label: t.label })),
          clients.data.map((c) => ({ value: String(c.id), label: clientDisplayName(c) }))
        );
        this.ready.set(true);
      });
    });
  }

  private buildVocabulary(processTemplateOptions: ChartOption[], clientOptions: ChartOption[]): void {
    this.dimensions.set([
      { value: 'statut', label: 'Statut' },
      { value: 'mois', label: 'Mois' },
      { value: 'annee', label: 'Année' },
      { value: 'process_template_id', label: 'Modèle de processus' },
      { value: 'client_id', label: 'Client' },
      { value: 'marque', label: 'Marque' },
      { value: 'type', label: 'Type' },
      { value: 'titulaire_id', label: 'Titulaire' },
    ]);

    this.filterTypes.set([
      { value: 'annee', label: 'Année', kind: 'yearRange' },
      { value: 'mois', label: 'Mois', kind: 'multiselect', options: MONTHS },
      { value: 'statut', label: 'Statut', kind: 'multiselect', options: this.statusOptions() },
      { value: 'process_template_id', label: 'Modèle de processus', kind: 'multiselect', options: processTemplateOptions },
      { value: 'client_id', label: 'Client', kind: 'multiselect', options: clientOptions },
    ]);
  }

  private statusOptions(): ChartOption[] {
    return Object.entries(DOSSIER_STATUS_LABELS).map(([value, meta]) => ({ value, label: meta.label }));
  }

  private loadReportLists(): void {
    this.reportsLoading.set(true);
    this.savedReportsService.listDefault().subscribe({
      next: (reports) => this.defaultReports.set(reports),
      error: () => this.notifications.error('Impossible de charger les rapports par défaut.'),
    });
    this.savedReportsService.listMine().subscribe({
      next: (reports) => {
        this.myReports.set(reports);
        this.reportsLoading.set(false);
      },
      error: () => this.reportsLoading.set(false),
    });
  }

  protected onSubmitted(formData: ChartFormData): void {
    this.isPriorityReport.set(false);
    this.showTableFacet.set(false);
    this.hasSubmitted.set(true);
    this.builderDrawerOpen.set(false);
    this.activeMetric = formData.metric;
    this.activeDimension = formData.qualite;
    this.activeDatasets = formData.datasets;
    this.tableEntity.set(ENTITY_BY_METRIC[formData.metric] ?? null);
    this.chartTitle.set(this.buildTitle(formData.metric, formData.qualite));
    this.chartType.set(formData.chartType);
    this.loading.set(true);

    this.statisticsService.analyze({ metric: formData.metric, dimension: formData.qualite, datasets: formData.datasets }).subscribe({
      next: (series) => {
        this.series.set(this.resolveLabels(series, formData.qualite));
        this.loading.set(false);
      },
      error: () => {
        this.notifications.error("Impossible de générer le graphique — vérifiez que la métrique et la dimension sont compatibles, et que vous avez les autorisations nécessaires.");
        this.loading.set(false);
        this.hasSubmitted.set(false);
      },
    });
  }

  protected onRunReport(report: SavedReport): void {
    this.hasSubmitted.set(true);
    this.reportsDrawerOpen.set(false);
    this.builderDrawerOpen.set(false);
    this.activeMetric = report.metric;
    this.activeDimension = report.dimension;
    this.activeDatasets = report.datasets;
    this.chartTitle.set(report.name);
    this.chartType.set(report.chartType);

    if (report.metric === PRIORITY_METRIC) {
      this.loadPriorityReport(() => this.statisticsService.priorityDossiers(), 'Impossible de charger les dossiers prioritaires.');
      return;
    }

    if (report.metric === OVERDUE_PAYMENT_METRIC) {
      this.loadPriorityReport(() => this.statisticsService.overdueDossiers(), 'Impossible de charger les tranches en retard.');
      return;
    }

    this.isPriorityReport.set(false);
    this.tableEntity.set(ENTITY_BY_METRIC[report.metric] ?? null);
    this.showTableFacet.set(!!report.columns?.length);
    this.loading.set(true);

    // Pre-fill the settings panel to match what's about to render — otherwise
    // "Valider" stays disabled (métrique/dimension still empty) and controls
    // like "Type de graphique" look interactive but can never be applied.
    this.builderVisible.set(false);
    setTimeout(() => {
      this.chartBuilderInitial.set({
        metric: report.metric,
        qualite: report.dimension,
        chartType: report.chartType,
        datasets: report.datasets,
      });
      this.builderVisible.set(true);
    });

    this.savedReportsService.run(report.id).subscribe({
      next: (series) => {
        this.series.set(this.resolveLabels(series, report.dimension));
        this.loading.set(false);
      },
      error: () => {
        this.notifications.error('Impossible de charger ce rapport.');
        this.loading.set(false);
      },
    });
  }

  /** Shared by both table-only sentinel reports (Dossiers en retard / Tranches en retard) — same PriorityRow shape either way. */
  private loadPriorityReport(fetch: () => Observable<Dossier[]>, errorMessage: string): void {
    this.isPriorityReport.set(true);
    this.showTableFacet.set(false);
    this.series.set([]);
    this.loading.set(true);
    fetch().subscribe({
      next: (dossiers) => {
        this.priorityRows.set(dossiers.map((d) => this.toPriorityRow(d)));
        this.loading.set(false);
      },
      error: () => {
        this.notifications.error(errorMessage);
        this.loading.set(false);
      },
    });
  }

  private toPriorityRow(d: Dossier): PriorityRow {
    return {
      id: d.id,
      reference: d.reference,
      statut: d.statut,
      client: d.client?.displayName ?? `#${d.clientId}`,
      vehicle: d.vehicle?.immatriculation ?? `${d.vehicle?.marque ?? ''} ${d.vehicle?.modele ?? ''}`.trim(),
      createdAt: this.datePipe.transform(d.dateCreation, 'd MMM y') ?? d.dateCreation,
    };
  }

  /** Same DOSSIER_STATUS_LABELS + variant mapping resolveLabels() uses for chart labels, and report-table.component.ts uses for its own statut column — keeps every statut display in this module consistent. */
  private statutBadge(status: string): { label: string; variant: DsBadgeVariant } {
    return { label: DOSSIER_STATUS_LABELS[status as DossierStatus]?.label ?? status, variant: dossierStatusVariant(status) };
  }

  /** "Personnaliser ce rapport" — pre-fills the Settings panel; the actual save-as-mine happens via onSaveReport() once the user clicks Valider then Enregistrer. */
  protected onCustomizeReport(report: SavedReport): void {
    const formData: ChartFormData = {
      metric: report.metric,
      qualite: report.dimension,
      chartType: report.chartType,
      datasets: report.datasets,
    };
    this.builderVisible.set(false);
    setTimeout(() => {
      this.chartBuilderInitial.set(formData);
      this.builderVisible.set(true);
    });
    this.reportsDrawerOpen.set(false);
    this.builderDrawerOpen.set(true);
  }

  /** Adds/removes `report:{id}` from the dashboard's stored widget list — the dashboard renders it as a live mini-chart (see DashboardReportWidgetComponent). */
  protected onToggleDashboardPin(report: SavedReport): void {
    const key = `report:${report.id}`;
    const current = this.workspaceProfile.effectiveWidgets();
    const widgets = current.includes(key) ? current.filter((k) => k !== key) : [...current, key];

    this.workspaceProfile.updateWidgets(widgets).subscribe({
      error: () => this.notifications.error('Impossible de mettre à jour le tableau de bord.'),
    });
  }

  protected onDeleteReport(report: SavedReport): void {
    this.confirmDialog
      .confirm({ title: 'Supprimer le rapport', message: `Supprimer le rapport « ${report.name} » ?`, danger: true })
      .subscribe((confirmed) => {
        if (!confirmed) return;
        const svc = this.savedReportsService;
        this.deferredDelete.scheduleListDeletion({
          rows: this.myReports,
          match: (r) => r.id === report.id,
          key: `saved-reports:${report.id}`,
          message: `${report.name} supprimé.`,
          delete$: () => svc.delete(report.id),
        });
      });
  }

  protected onSaveReport(): void {
    if (!this.activeMetric || !this.activeDimension) {
      return;
    }
    const name = window.prompt('Nom du rapport :', this.chartTitle() ?? '');
    if (!name) {
      return;
    }
    this.savedReportsService
      .save({
        name,
        metric: this.activeMetric,
        dimension: this.activeDimension,
        chartType: this.chartType(),
        datasets: this.activeDatasets,
        columns: this.showTableFacet() ? this.currentTableConfig()?.columns ?? null : null,
      })
      .subscribe({
        next: (report) => {
          this.myReports.set([report, ...this.myReports()]);
          this.notifications.success('Rapport enregistré dans « Mes rapports ».');
        },
        error: () => this.notifications.error("Impossible d'enregistrer ce rapport."),
      });
  }

  protected onToggleTableFacet(): void {
    vibrateTap();
    this.showTableFacet.set(!this.showTableFacet());
  }

  protected onTableConfigChange(config: ReportTableConfig): void {
    this.currentTableConfig.set(config);
  }

  protected onExportRequested(format: ExportFormat): void {
    const tableConfig = this.showTableFacet() ? this.currentTableConfig() : null;

    if (tableConfig) {
      this.runExport({ kind: 'table', entity: tableConfig.entity, columns: tableConfig.columns, filters: tableConfig.filters, name: this.exportName() }, format);
      return;
    }

    if (!this.activeMetric || !this.activeDimension) {
      return;
    }

    const send = (chartImage?: string) => {
      this.runExport(
        { kind: 'chart', metric: this.activeMetric!, dimension: this.activeDimension!, datasets: this.activeDatasets, name: this.exportName(), chartImage },
        format
      );
    };

    if (format === 'pdf') {
      this.chartRenderer()
        ?.captureImage()
        .then((image) => send(image ?? undefined));
    } else {
      send();
    }
  }

  private exportName(): string {
    return (this.chartTitle() ?? 'rapport').replace(/[^\w\-À-ÿ ]/g, '').trim() || 'rapport';
  }

  private runExport(payload: Parameters<ReportExportService['export']>[0], format: ExportFormat): void {
    this.reportExportService.export(payload, format).subscribe({
      next: (result) => {
        if (result.kind === 'file') {
          downloadBlob(result.blob, `${payload.name}.${format}`);
          this.notifications.success('Export téléchargé.');
        } else {
          this.pollExport(result.exportLogId, `${payload.name}.${format}`);
        }
      },
      error: () => this.notifications.error("Impossible de générer l'export."),
    });
  }

  /** 40 × 1.5s = 60s — if the queue worker is down, stop polling and surface an explicit error instead of spinning forever. */
  private static readonly POLL_TIMEOUT_ATTEMPTS = 40;

  private pollExport(exportLogId: number, fallbackFilename: string): void {
    let attempts = 0;
    interval(1500)
      .pipe(
        switchMap(() => this.reportExportService.pollExportLog(exportLogId)),
        takeWhile((log) => log.status === 'processing' && ++attempts <= StatisticsPageComponent.POLL_TIMEOUT_ATTEMPTS, true),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe((log) => {
        if (log.status === 'processing') {
          if (attempts > StatisticsPageComponent.POLL_TIMEOUT_ATTEMPTS) {
            this.exportProgress.set(null);
            this.notifications.error("L'export prend plus de temps que prévu. Le service de traitement est peut-être indisponible — réessayez plus tard.");
            return;
          }
          this.exportProgress.set({ processedRows: log.processedRows, totalRows: log.totalRows });
          return;
        }
        this.exportProgress.set(null);
        if (log.status === 'success') {
          this.reportExportService.downloadExport(exportLogId).subscribe((blob) => {
            downloadBlob(blob, log.outputFilename ?? fallbackFilename);
            this.notifications.success('Export téléchargé.');
          });
        } else {
          this.notifications.error("L'export a échoué.");
        }
      });
  }

  /** ChartRendererComponent stays domain-agnostic — only this page knows statut/type values are enum keys needing translation. */
  private resolveLabels(series: ChartSeries[], dimension: string): ChartSeries[] {
    if (dimension === 'statut') {
      return series.map((s) => ({
        ...s,
        points: s.points.map((p) => ({ ...p, label: DOSSIER_STATUS_LABELS[p.label as DossierStatus]?.label ?? p.label })),
      }));
    }
    if (dimension === 'type' && this.activeMetric === 'vehicles_count') {
      return series.map((s) => ({
        ...s,
        points: s.points.map((p) => ({ ...p, label: vehicleTypeLabel(p.label as VehicleType) })),
      }));
    }
    return series;
  }

  private buildTitle(metric: string, dimension: string): string {
    const metricLabel = this.metrics.find((m) => m.value === metric)?.label ?? metric;
    const dimensionLabel = this.dimensions().find((d) => d.value === dimension)?.label ?? dimension;
    return `${metricLabel} par ${dimensionLabel}`;
  }
}

import { Component, DestroyRef, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { interval, switchMap, takeWhile } from 'rxjs';
import { ChartBuilderComponent, ChartRendererComponent, EmptyStateComponent, PreviewDrawerComponent } from '../../../shared';
import { DsCardComponent } from '../../../design-system/ui/ds-card/ds-card.component';
import { vibrateTap } from '../../../core/utils/haptics.util';
import {
  ChartFilterTypeConfig,
  ChartFormData,
  ChartOption,
  ChartSeries,
  ChartType,
} from '../../../core/models/common/chart.model';
import { StatutDemande } from '../../../core/models/ravitaillement/demande-carburant.model';
import { AnomalyType } from '../../../core/models/ravitaillement/anomalie.model';
import { ReferenceData } from '../../../core/models/ravitaillement/reference-data.model';
import { AuthService } from '../../../core/services/auth.service';
import { Permission } from '../../../core/models/auth/permission.enum';
import { NotificationService } from '../../../core/services/notification.service';
import { WorkspaceProfileService } from '../../../core/services/workspace-profile.service';
import { ConfirmDialogService } from '../../../shared/ui/confirm-dialog/confirm-dialog.service';
import { DeferredDeleteService } from '../../../core/services/deferred-delete.service';
import { downloadBlob } from '../../../core/utils/download-blob.util';
import { ReferenceDataService } from '../../ravitaillement/data/reference-data.service';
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

/** Mirrors MetricDefinition::requiredPermissions in MetricCatalog.php. */
const METRIC_PERMISSION: Record<string, Permission> = {
  demandes_count: Permission.RavitaillementRead,
  demandes_montant_total: Permission.RavitaillementRead,
  demandes_litres_total: Permission.RavitaillementRead,
  demandes_delai_validation_moyen: Permission.RavitaillementValidate,
  anomalies_count: Permission.AnomaliesRead,
  vehicles_count: Permission.VehiclesRead,
};

const METRICS: ChartOption[] = [
  { value: 'demandes_count', label: 'Nombre de demandes' },
  { value: 'demandes_montant_total', label: 'Montant total demandé' },
  { value: 'demandes_litres_total', label: 'Litres total demandés' },
  { value: 'demandes_delai_validation_moyen', label: 'Délai moyen de validation' },
  { value: 'anomalies_count', label: "Nombre d'anomalies" },
  { value: 'vehicles_count', label: 'Nombre de véhicules' },
];

/** Only metrics with a Bloc-2 table facet — anomalies_count has no ReportColumnCatalog entity (no dedicated table view). */
const ENTITY_BY_METRIC: Record<string, ReportEntity> = {
  demandes_count: 'demandes-carburant',
  demandes_montant_total: 'demandes-carburant',
  demandes_litres_total: 'demandes-carburant',
  demandes_delai_validation_moyen: 'demandes-carburant',
  vehicles_count: 'vehicles',
};

/** Mirrors MetricCatalog.php's allowedDimensions per metric — kept in sync manually since the backend doesn't expose this catalog over the API (audit finding: the chart-builder used to offer every dimension for every metric, letting a user pick a combo the backend would then reject with a 422). */
const DEMANDE_DIMENSIONS = ['annee', 'mois', 'statut', 'region_id', 'site_id', 'projet_id', 'motif', 'vehicle_id', 'chauffeur_id', 'type_carburant'];
const ANOMALIE_DIMENSIONS = ['type'];
const VEHICLE_DIMENSIONS = ['marque', 'type', 'type_carburant'];

const DIMENSIONS_BY_METRIC: Record<string, string[]> = {
  demandes_count: DEMANDE_DIMENSIONS,
  demandes_montant_total: DEMANDE_DIMENSIONS,
  demandes_litres_total: DEMANDE_DIMENSIONS,
  demandes_delai_validation_moyen: DEMANDE_DIMENSIONS,
  anomalies_count: ANOMALIE_DIMENSIONS,
  vehicles_count: VEHICLE_DIMENSIONS,
};

const STATUT_DEMANDE_LABELS: Record<StatutDemande, string> = {
  [StatutDemande.EnAttente]: 'En attente',
  [StatutDemande.Valide]: 'Validée',
  [StatutDemande.Rejete]: 'Rejetée',
};

const ANOMALY_TYPE_LABELS: Record<AnomalyType, string> = {
  [AnomalyType.KmRegression]: 'Kilométrage en régression',
  [AnomalyType.MissingInvoice]: 'Facture manquante',
  [AnomalyType.MissingOdometerPhoto]: 'Photo du compteur manquante',
  [AnomalyType.AmountOverCeiling]: 'Montant supérieur au plafond',
  [AnomalyType.HighConsumption]: 'Consommation anormale',
  [AnomalyType.ConcurrentZones]: 'Utilisation simultanée dans deux zones',
};

/**
 * Statistiques et Analyse — same two-column persistent layout (chart-builder panel
 * fixed left, result cycling states right), plus "Rapports par défaut"/"Mes rapports"
 * card sections above it and an optional Bloc-2 table facet beneath the chart.
 */
@Component({
  selector: 'app-statistics-page',
  imports: [
    ChartBuilderComponent,
    ChartRendererComponent,
    EmptyStateComponent,
    DsCardComponent,
    DefaultReportsSectionComponent,
    MyReportsSectionComponent,
    ReportTableComponent,
    ExportMenuComponent,
    PreviewDrawerComponent,
  ],
  templateUrl: './statistics-page.component.html',
  styleUrl: './statistics-page.component.scss',
})
export class StatisticsPageComponent implements OnInit {
  private readonly referenceDataService = inject(ReferenceDataService);
  private readonly statisticsService = inject(StatisticsService);
  private readonly savedReportsService = inject(SavedReportsService);
  private readonly reportExportService = inject(ReportExportService);
  private readonly notifications = inject(NotificationService);
  private readonly authService = inject(AuthService);
  private readonly workspaceProfile = inject(WorkspaceProfileService);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly deferredDelete = inject(DeferredDeleteService);
  private readonly destroyRef = inject(DestroyRef);

  private readonly chartRenderer = viewChild(ChartRendererComponent);

  protected readonly ready = signal(false);
  /** Only the metrics the account may run (each needs its own permission server-side — MetricCatalog.php): offering the others 403'd on pick. */
  protected readonly metrics = METRICS.filter((m) => this.authService.hasPermission(METRIC_PERMISSION[m.value]));
  protected readonly dimensions = signal<ChartOption[]>([]);
  protected readonly dimensionsByMetric = DIMENSIONS_BY_METRIC;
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
    () => this.hasSubmitted() && !this.loading() && this.series().every((s) => s.points.length === 0)
  );

  protected readonly chartSubtitle = computed(() => {
    const series = this.series();
    return series.length ? `${series.length} série${series.length > 1 ? 's' : ''} · ${series.map((s) => s.label).join(', ')}` : '';
  });

  private activeMetric: string | null = null;
  private activeDimension: string | null = null;
  private activeDatasets: ChartFormData['datasets'] = [];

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

    this.referenceDataService.get().subscribe((referenceData) => {
      this.buildVocabulary(referenceData);
      this.ready.set(true);
    });
  }

  private buildVocabulary(referenceData: ReferenceData): void {
    this.dimensions.set([
      { value: 'statut', label: 'Statut' },
      { value: 'mois', label: 'Mois' },
      { value: 'annee', label: 'Année' },
      { value: 'region_id', label: 'Région' },
      { value: 'site_id', label: 'Site' },
      { value: 'projet_id', label: 'Projet' },
      { value: 'motif', label: 'Motif' },
      { value: 'vehicle_id', label: 'Véhicule' },
      { value: 'chauffeur_id', label: 'Chauffeur' },
      { value: 'type', label: 'Type' },
      { value: 'marque', label: 'Marque' },
    ]);

    this.filterTypes.set([
      { value: 'annee', label: 'Année', kind: 'yearRange' },
      { value: 'mois', label: 'Mois', kind: 'multiselect', options: MONTHS },
      { value: 'statut', label: 'Statut', kind: 'multiselect', options: this.statusOptions() },
      {
        value: 'region_id',
        label: 'Région',
        kind: 'multiselect',
        options: referenceData.regions.map((r) => ({ value: String(r.id), label: r.nom })),
      },
      {
        value: 'projet_id',
        label: 'Projet',
        kind: 'multiselect',
        options: referenceData.projets.map((d) => ({ value: String(d.id), label: d.nom })),
      },
      {
        value: 'motif',
        label: 'Motif',
        kind: 'multiselect',
        options: referenceData.motifs.map((m) => ({ value: m.nom, label: m.nom })),
      },
    ]);
  }

  private statusOptions(): ChartOption[] {
    return [
      { value: StatutDemande.EnAttente, label: STATUT_DEMANDE_LABELS[StatutDemande.EnAttente] },
      { value: StatutDemande.Valide, label: STATUT_DEMANDE_LABELS[StatutDemande.Valide] },
      { value: StatutDemande.Rejete, label: STATUT_DEMANDE_LABELS[StatutDemande.Rejete] },
    ];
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
          onError: (err) => this.notifications.error((err as { error?: { message?: string } })?.error?.message ?? 'La suppression a échoué.'),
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

  protected onExportRequested(value: string): void {
    // app-export-menu emits a generic string (see its `options` input) — this page never
    // overrides `options`, so it only ever emits its default csv/xlsx/pdf values.
    const format = value as ExportFormat;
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
        points: s.points.map((p) => ({ ...p, label: STATUT_DEMANDE_LABELS[p.label as StatutDemande] ?? p.label })),
      }));
    }
    if (dimension === 'type' && this.activeMetric === 'anomalies_count') {
      return series.map((s) => ({
        ...s,
        points: s.points.map((p) => ({ ...p, label: ANOMALY_TYPE_LABELS[p.label as AnomalyType] ?? p.label })),
      }));
    }
    return series;
  }

  private buildTitle(metric: string, dimension: string): string {
    const metricLabel = METRICS.find((m) => m.value === metric)?.label ?? metric;
    const dimensionLabel = this.dimensions().find((d) => d.value === dimension)?.label ?? dimension;
    return `${metricLabel} par ${dimensionLabel}`;
  }
}

import { Component, DestroyRef, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { interval, switchMap, takeWhile } from 'rxjs';
import { ChartBuilderComponent, ChartRendererComponent, EmptyStateComponent, ModalShellComponent, PreviewDrawerComponent } from '../../../shared';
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
import { TYPE_CARBURANT_LABELS } from '../../../core/models/vehicle/vehicle.model';
import { MONTH_LABELS, STATUT_DEMANDE_LABELS, resolveSeriesLabels } from '../report-labels.util';
import { modernizeFilters } from '../report-filters.util';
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
  ReportScope,
  SavedReport,
} from '../../../core/models/reporting/reporting.model';
import { DefaultReportsSectionComponent } from '../report-cards/default-reports-section.component';
import { MyReportsSectionComponent } from '../report-cards/my-reports-section.component';
import { ReportTableComponent, ReportTableConfig } from '../report-table/report-table.component';
import { ExportMenuComponent } from '../export-menu/export-menu.component';

const MONTHS: ChartOption[] = MONTH_LABELS.map((label, i) => ({ value: String(i + 1), label }));

/**
 * Mirrors MetricDefinition::requiredPermissions in MetricCatalog.php (the backend is the enforcement point — this only keeps the
 * builder from offering what the account cannot run). Metric keys never change: saved reports and dashboard widgets refer to them.
 */
const METRIC_PERMISSION: Record<string, Permission[]> = {
  demandes_count: [Permission.RavitaillementRead],
  demandes_montant_total: [Permission.RavitaillementRead],
  demandes_montant_attente: [Permission.RavitaillementRead],
  demandes_litres_total: [Permission.RavitaillementRead],
  demandes_delai_validation_moyen: [Permission.RavitaillementValidate],
  anomalies_count: [Permission.AnomaliesRead],
  vehicles_count: [Permission.VehiclesRead],
  achats_demandes_count: [Permission.MaterielConsulter],
  achats_delai_besoin: [Permission.MaterielConsulter],
  achats_delai_prix: [Permission.MaterielConsulter],
  achats_delai_commande: [Permission.MaterielConsulter],
  achats_depense_commandee: [Permission.MaterielConsulter, Permission.MaterielPrix],
  achats_ecart_prix: [Permission.MaterielConsulter, Permission.MaterielPrix],
  achats_lignes_non_livrees: [Permission.MaterielConsulter],
  achats_delai_livraison: [Permission.MaterielConsulter],
  achats_recu_quantite: [Permission.MaterielConsulter],
  achats_recu_mauvais: [Permission.MaterielConsulter],
  materiel_pieces_count: [Permission.MaterielConsulter],
  materiel_mauvais_count: [Permission.MaterielConsulter],
  materiel_valeur_parc: [Permission.MaterielConsulter, Permission.MaterielPrix],
  reparations_count: [Permission.MaterielConsulter],
  reparations_duree_moyenne: [Permission.MaterielConsulter],
  reparations_cout_total: [Permission.MaterielConsulter, Permission.MaterielPrix],
  consommables_utilises: [Permission.MaterielConsulter],
  consommables_perdus: [Permission.MaterielConsulter],
};

/** Each label says what the figure covers (MetricDefinition::scope): the spend is the validated demandes, as on the Finances page. */
const METRICS: ChartOption[] = [
  { value: 'demandes_count', label: 'Nombre de demandes (tous statuts)' },
  { value: 'demandes_montant_total', label: 'Dépense validée' },
  { value: 'demandes_montant_attente', label: 'Montant en attente' },
  { value: 'demandes_litres_total', label: 'Litres validés' },
  { value: 'demandes_delai_validation_moyen', label: 'Délai moyen de traitement (validation ou rejet)' },
  { value: 'anomalies_count', label: "Nombre d'anomalies (toutes demandes)" },
  { value: 'vehicles_count', label: 'Nombre de véhicules (actifs et inactifs)' },
  { value: 'achats_demandes_count', label: "Nombre de demandes d'achat (tous statuts)" },
  { value: 'achats_delai_besoin', label: 'Délai moyen de décision sur le besoin' },
  { value: 'achats_delai_prix', label: "Délai moyen jusqu'à la décision sur le prix" },
  { value: 'achats_delai_commande', label: "Délai moyen jusqu'à la commande" },
  { value: 'achats_depense_commandee', label: "Dépense d'achat commandée" },
  { value: 'achats_ecart_prix', label: 'Écart entre prix réel et prix estimé' },
  { value: 'achats_lignes_non_livrees', label: 'Lignes non livrées' },
  { value: 'achats_delai_livraison', label: 'Délai moyen de livraison' },
  { value: 'achats_recu_quantite', label: 'Quantité reçue' },
  { value: 'achats_recu_mauvais', label: 'Quantité reçue en mauvais état' },
  { value: 'materiel_pieces_count', label: 'Nombre de pièces du parc' },
  { value: 'materiel_mauvais_count', label: 'Pièces en mauvais état (en service)' },
  { value: 'materiel_valeur_parc', label: "Valeur du parc (prix d'achat)" },
  { value: 'reparations_count', label: 'Nombre de réparations' },
  { value: 'reparations_duree_moyenne', label: "Durée moyenne d'une réparation" },
  { value: 'reparations_cout_total', label: 'Coût des réparations' },
  { value: 'consommables_utilises', label: 'Consommables utilisés sur chantier' },
  { value: 'consommables_perdus', label: 'Consommables perdus ou abîmés' },
];

/** Mirrors MetricCatalog::STATUS_FIXED — the metrics whose own scope fixes the status, for which a Statut dimension or filter tells nothing. */
const STATUS_FIXED_METRICS = ['demandes_montant_total', 'demandes_litres_total', 'demandes_montant_attente'];

/** Only metrics with a table facet — anomalies_count has no ReportColumnCatalog entity (no table of anomalies). */
const ENTITY_BY_METRIC: Record<string, ReportEntity> = {
  demandes_count: 'demandes-carburant',
  demandes_montant_total: 'demandes-carburant',
  demandes_montant_attente: 'demandes-carburant',
  demandes_litres_total: 'demandes-carburant',
  demandes_delai_validation_moyen: 'demandes-carburant',
  vehicles_count: 'vehicles',
};

/** Mirrors MetricCatalog.php's allowedDimensions per metric — kept in sync by hand since the backend doesn't expose its catalog over the API (the builder used to offer every dimension for every metric, letting a user pick a combination the backend rejected with a 422). */
const DEMANDE_DIMENSIONS = ['annee', 'mois', 'statut', 'region_id', 'site_id', 'projet_id', 'motif', 'vehicle_id', 'chauffeur_id', 'type_carburant'];
const ANOMALIE_DIMENSIONS = ['type'];
const VEHICLE_DIMENSIONS = ['marque', 'type', 'type_carburant'];

// Achats et matériel (MetricCatalog.php): the dimensions of each family of metrics.
const ACHAT_DEMANDE_DIMENSIONS = ['annee', 'mois', 'statut', 'urgence', 'projet_id', 'site_id'];
const ACHAT_LIGNE_DIMENSIONS = ['annee', 'mois', 'projet_id', 'categorie_id', 'article_id', 'fournisseur'];
const MATERIEL_DIMENSIONS = ['annee', 'mois', 'statut', 'etat', 'projet_id', 'categorie_id', 'article_id'];
const REPARATION_DIMENSIONS = ['annee', 'mois', 'prestataire', 'sous_garantie', 'issue', 'projet_id', 'categorie_id', 'article_id'];
const MOUVEMENT_DIMENSIONS = ['annee', 'mois', 'projet_id', 'categorie_id', 'article_id'];

const withoutStatus = (keys: string[]) => keys.filter((key) => key !== 'statut');

const DIMENSIONS_BY_METRIC: Record<string, string[]> = {
  demandes_count: DEMANDE_DIMENSIONS,
  demandes_montant_total: withoutStatus(DEMANDE_DIMENSIONS),
  demandes_montant_attente: withoutStatus(DEMANDE_DIMENSIONS),
  demandes_litres_total: withoutStatus(DEMANDE_DIMENSIONS),
  demandes_delai_validation_moyen: DEMANDE_DIMENSIONS,
  anomalies_count: ANOMALIE_DIMENSIONS,
  vehicles_count: VEHICLE_DIMENSIONS,
  achats_demandes_count: ACHAT_DEMANDE_DIMENSIONS,
  achats_delai_besoin: ACHAT_DEMANDE_DIMENSIONS,
  achats_delai_prix: ACHAT_DEMANDE_DIMENSIONS,
  achats_delai_commande: ACHAT_DEMANDE_DIMENSIONS,
  achats_depense_commandee: [...ACHAT_LIGNE_DIMENSIONS, 'livraison'],
  achats_ecart_prix: [...ACHAT_LIGNE_DIMENSIONS, 'livraison'],
  achats_lignes_non_livrees: ACHAT_LIGNE_DIMENSIONS,
  achats_delai_livraison: ACHAT_LIGNE_DIMENSIONS,
  achats_recu_quantite: ACHAT_LIGNE_DIMENSIONS,
  achats_recu_mauvais: ACHAT_LIGNE_DIMENSIONS,
  materiel_pieces_count: MATERIEL_DIMENSIONS,
  materiel_mauvais_count: MATERIEL_DIMENSIONS.filter((k) => !['statut', 'etat'].includes(k)),
  materiel_valeur_parc: MATERIEL_DIMENSIONS.filter((k) => k !== 'statut'),
  reparations_count: REPARATION_DIMENSIONS,
  reparations_duree_moyenne: REPARATION_DIMENSIONS,
  reparations_cout_total: REPARATION_DIMENSIONS,
  consommables_utilises: MOUVEMENT_DIMENSIONS,
  consommables_perdus: MOUVEMENT_DIMENSIONS,
};

/**
 * Filter types that actually change the result of each metric — mirrors FilterApplier.php (the entity of the metric decides), kept in
 * sync by hand like DIMENSIONS_BY_METRIC. `annee` is no longer offered for a new filter (the period replaces it) but stays listed:
 * a report saved with it still applies it, and the builder must not drop it. The server also knows site, véhicule, chauffeur,
 * marque… — not offered here.
 */
const DEMANDE_FILTERS = ['periode', 'annee', 'mois', 'statut', 'region_id', 'projet_id', 'motif', 'type_carburant'];
const ANOMALIE_FILTERS = ['periode', 'annee', 'mois'];
const VEHICLE_FILTERS = ['periode', 'annee', 'mois', 'type_carburant'];
// Achats et matériel: the period (which date it reads is in FILTER_LABELS_BY_METRIC) and the project; the purchase requests also filter on urgence.
const ACHAT_FILTERS = ['periode', 'annee', 'mois', 'projet_id'];
const ACHAT_DEMANDE_FILTERS = [...ACHAT_FILTERS, 'urgence'];

const FILTERS_BY_METRIC: Record<string, string[]> = {
  demandes_count: DEMANDE_FILTERS,
  demandes_montant_total: withoutStatus(DEMANDE_FILTERS),
  demandes_montant_attente: withoutStatus(DEMANDE_FILTERS),
  demandes_litres_total: withoutStatus(DEMANDE_FILTERS),
  demandes_delai_validation_moyen: DEMANDE_FILTERS,
  anomalies_count: ANOMALIE_FILTERS,
  vehicles_count: VEHICLE_FILTERS,
  achats_demandes_count: ACHAT_DEMANDE_FILTERS,
  achats_delai_besoin: ACHAT_DEMANDE_FILTERS,
  achats_delai_prix: ACHAT_DEMANDE_FILTERS,
  achats_delai_commande: ACHAT_DEMANDE_FILTERS,
  achats_depense_commandee: ACHAT_FILTERS,
  achats_ecart_prix: ACHAT_FILTERS,
  achats_lignes_non_livrees: ACHAT_FILTERS,
  achats_delai_livraison: ACHAT_FILTERS,
  achats_recu_quantite: ACHAT_FILTERS,
  achats_recu_mauvais: ACHAT_FILTERS,
  materiel_pieces_count: ACHAT_FILTERS,
  materiel_mauvais_count: ACHAT_FILTERS,
  materiel_valeur_parc: ACHAT_FILTERS,
  reparations_count: ACHAT_FILTERS,
  reparations_duree_moyenne: ACHAT_FILTERS,
  reparations_cout_total: ACHAT_FILTERS,
  consommables_utilises: ACHAT_FILTERS,
  consommables_perdus: ACHAT_FILTERS,
};

/** « Type » alone means two things here: the kind of anomaly, or the body category of a vehicle. */
const DIMENSION_LABELS_BY_METRIC: Record<string, Record<string, string>> = {
  anomalies_count: { type: "Type d'anomalie" },
  vehicles_count: { type: 'Type de véhicule' },
  materiel_pieces_count: { statut: 'Situation' },
};

/** The date of an anomaly is its demande's, the date of a vehicle is when it was added: the filter says which one it reads. */
const FILTER_LABELS_BY_METRIC: Record<string, Record<string, string>> = {
  anomalies_count: { periode: 'Période (date de la demande)', annee: 'Année (de la demande)', mois: 'Mois (de la demande)' },
  vehicles_count: { periode: "Période d'ajout", annee: "Année d'ajout", mois: "Mois d'ajout" },
  achats_demandes_count: { periode: 'Période (date de la demande)', mois: 'Mois (de la demande)' },
  achats_delai_besoin: { periode: 'Période (date de la demande)', mois: 'Mois (de la demande)' },
  achats_delai_prix: { periode: 'Période (date de la demande)', mois: 'Mois (de la demande)' },
  achats_delai_commande: { periode: 'Période (date de la demande)', mois: 'Mois (de la demande)' },
  achats_depense_commandee: { periode: 'Période (date de la commande)', mois: 'Mois (de la commande)' },
  achats_ecart_prix: { periode: 'Période (date de la commande)', mois: 'Mois (de la commande)' },
  achats_lignes_non_livrees: { periode: 'Période (date de la commande)', mois: 'Mois (de la commande)' },
  achats_delai_livraison: { periode: 'Période (date de la commande)', mois: 'Mois (de la commande)' },
  achats_recu_quantite: { periode: 'Période (date de réception)', mois: 'Mois (de réception)' },
  achats_recu_mauvais: { periode: 'Période (date de réception)', mois: 'Mois (de réception)' },
  materiel_pieces_count: { periode: 'Période (date de réception de la pièce)', mois: 'Mois (de réception)' },
  materiel_mauvais_count: { periode: 'Période (date de réception de la pièce)', mois: 'Mois (de réception)' },
  materiel_valeur_parc: { periode: 'Période (date de réception de la pièce)', mois: 'Mois (de réception)' },
  reparations_count: { periode: 'Période (début de la réparation)', mois: 'Mois (de début)' },
  reparations_duree_moyenne: { periode: 'Période (début de la réparation)', mois: 'Mois (de début)' },
  reparations_cout_total: { periode: 'Période (début de la réparation)', mois: 'Mois (de début)' },
  consommables_utilises: { periode: 'Période (date de l’événement)', mois: 'Mois (de l’événement)' },
  consommables_perdus: { periode: 'Période (date de l’événement)', mois: 'Mois (de l’événement)' },
};

/**
 * Statistiques et Analyse — "Choisir un rapport" and "Paramètres du graphique" drawers beside the result, the result (chart, then
 * the optional table of the rows behind it) in the page. The chart and its table are two views of the same rows: the table is
 * scoped to the metric and filters of the report, so both add up.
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
    ModalShellComponent,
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
  /** The reference data (regions, projets, motifs…) the filters offer could not be loaded: the screen says so and offers to retry instead of staying a skeleton. */
  protected readonly loadFailed = signal(false);
  /** Only the metrics the account may run (each needs its own permission server-side — MetricCatalog.php): offering the others 403'd on pick. */
  protected readonly metrics = METRICS.filter((m) => (METRIC_PERMISSION[m.value] ?? []).every((permission) => this.authService.hasPermission(permission)));
  protected readonly dimensions = signal<ChartOption[]>([]);
  protected readonly dimensionsByMetric = DIMENSIONS_BY_METRIC;
  protected readonly dimensionLabelsByMetric = DIMENSION_LABELS_BY_METRIC;
  protected readonly filterTypesByMetric = FILTERS_BY_METRIC;
  protected readonly filterLabelsByMetric = FILTER_LABELS_BY_METRIC;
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

  /** Filters of a report that the server could no longer apply (a retired type): its figures are NOT filtered by them, and the screen says so. */
  protected readonly ignoredFilterNotice = computed(() => {
    const ignored = [...new Set(this.series().flatMap((s) => s.ignoredFilters ?? []))];
    return ignored.length
      ? `${ignored.length > 1 ? 'Des filtres de ce rapport ne sont plus pris en charge' : 'Un filtre de ce rapport n\'est plus pris en charge'} (${ignored.join(', ')}) : les chiffres ne sont pas filtrés par ${ignored.length > 1 ? 'eux' : 'lui'}.`
      : null;
  });

  /** Why a result is empty — for the spend, the usual reason is that only validated demandes count in it. */
  protected readonly emptyResultMessage = computed(() =>
    STATUS_FIXED_METRICS.includes(this.activeMetric() ?? '')
      ? 'Aucune demande validée ne correspond à ces critères (seules les demandes validées comptent dans cette valeur). Essayez d\'élargir la période ou les filtres.'
      : "Aucune donnée ne correspond à ces critères. Essayez d'élargir la période ou les filtres."
  );

  private readonly activeMetric = signal<string | null>(null);
  private readonly activeDimension = signal<string | null>(null);
  private readonly activeDatasets = signal<ChartFormData['datasets']>([]);
  /** Only the latest analysis is shown: a slow earlier answer must not replace a newer one. */
  private analysisToken = 0;

  protected readonly showTableFacet = signal(false);
  protected readonly tableEntity = signal<ReportEntity | null>(null);
  protected readonly tableInitialColumns = signal<string[] | null>(null);
  protected readonly currentTableConfig = signal<ReportTableConfig | null>(null);

  /** The rows the chart adds up: its metric and the filters of its first series (a table lists one set of rows, not one per series). */
  protected readonly tableScope = computed<ReportScope | null>(() => {
    const metric = this.activeMetric();
    return metric && this.tableEntity() ? { metric, filters: this.activeDatasets()[0]?.filters ?? [] } : null;
  });

  protected readonly tableCaption = computed(() => {
    const datasets = this.activeDatasets();
    return datasets.length > 1 ? `Le tableau suit la première série : « ${datasets[0].libelle || 'Série sans nom'} ».` : null;
  });

  protected readonly defaultReports = signal<SavedReport[]>([]);
  protected readonly myReports = signal<SavedReport[]>([]);
  protected readonly defaultReportsLoading = signal(false);
  protected readonly myReportsLoading = signal(false);
  protected readonly reportsLoadFailed = signal(false);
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

  // Progressive disclosure: both panels sit behind app-preview-drawer (already used for quick previews of a vehicle, a chauffeur or a
  // demande). The report picker starts OPEN on a wide screen — it is the fastest path to a first chart — but closed on a phone, where
  // it would cover the whole page before the user has seen anything; the builder starts closed, and both close once a chart shows.
  protected readonly reportsDrawerOpen = signal(!(typeof window !== 'undefined' && window.matchMedia?.('(max-width: 767px)').matches));
  protected readonly builderDrawerOpen = signal(false);

  protected readonly exportProgress = signal<{ processedRows: number; totalRows: number } | null>(null);

  /** « Enregistrer ce rapport »: the name is asked in the app's own modal (the browser's prompt() looks foreign, can be blocked, and cannot be styled or tested). */
  protected readonly saveDialogOpen = signal(false);
  protected readonly saveName = signal('');
  protected readonly saveNameInvalid = signal(false);
  protected readonly saving = signal(false);

  ngOnInit(): void {
    this.loadReportLists();
    this.loadReferenceData();
  }

  protected loadReferenceData(): void {
    this.loadFailed.set(false);
    // The failure is toasted once by the global error interceptor; the screen keeps an inline way to try again.
    this.referenceDataService.get().subscribe({
      next: (referenceData) => {
        this.buildVocabulary(referenceData);
        this.ready.set(true);
      },
      error: () => this.loadFailed.set(true),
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
      { value: 'type_carburant', label: 'Type de carburant' },
      { value: 'type', label: 'Type' },
      { value: 'marque', label: 'Marque' },
      { value: 'urgence', label: 'Urgence' },
      { value: 'categorie_id', label: 'Catégorie' },
      { value: 'article_id', label: 'Article' },
      { value: 'fournisseur', label: 'Fournisseur' },
      { value: 'livraison', label: 'Livraison' },
      { value: 'etat', label: 'État' },
      { value: 'prestataire', label: 'Réparateur' },
      { value: 'sous_garantie', label: 'Garantie' },
      { value: 'issue', label: 'Issue' },
    ]);

    this.filterTypes.set([
      { value: 'periode', label: 'Période', kind: 'period' },
      { value: 'annee', label: 'Année (ancien format)', kind: 'yearRange', legacy: true },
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
      {
        value: 'type_carburant',
        label: 'Type de carburant',
        kind: 'multiselect',
        options: Object.entries(TYPE_CARBURANT_LABELS).map(([value, label]) => ({ value, label })),
      },
      {
        value: 'urgence',
        label: 'Urgence',
        kind: 'multiselect',
        options: [
          { value: 'normale', label: 'Normale' },
          { value: 'urgente', label: 'Urgente' },
          { value: 'bloquant', label: 'Bloquante' },
        ],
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

  protected loadReportLists(): void {
    this.reportsLoadFailed.set(false);
    this.defaultReportsLoading.set(true);
    this.myReportsLoading.set(true);
    // A failure is toasted once by the global error interceptor; the drawer keeps an inline way to try again.
    this.savedReportsService.listDefault().subscribe({
      next: (reports) => {
        this.defaultReports.set(reports);
        this.defaultReportsLoading.set(false);
      },
      error: () => {
        this.defaultReportsLoading.set(false);
        this.reportsLoadFailed.set(true);
      },
    });
    this.savedReportsService.listMine().subscribe({
      next: (reports) => {
        this.myReports.set(reports);
        this.myReportsLoading.set(false);
      },
      error: () => {
        this.myReportsLoading.set(false);
        this.reportsLoadFailed.set(true);
      },
    });
  }

  protected onSubmitted(formData: ChartFormData): void {
    this.showTableFacet.set(false);
    this.tableInitialColumns.set(null);
    this.hasSubmitted.set(true);
    this.builderDrawerOpen.set(false);
    this.activeMetric.set(formData.metric);
    this.activeDimension.set(formData.qualite);
    this.activeDatasets.set(formData.datasets);
    this.tableEntity.set(ENTITY_BY_METRIC[formData.metric] ?? null);
    this.chartTitle.set(this.buildTitle(formData.metric, formData.qualite));
    this.chartType.set(formData.chartType);
    this.loading.set(true);

    const token = ++this.analysisToken;
    // A failure is toasted once by the global error interceptor (with the server's own explanation).
    this.statisticsService.analyze({ metric: formData.metric, dimension: formData.qualite, datasets: formData.datasets }).subscribe({
      next: (series) => {
        if (token !== this.analysisToken) {
          return;
        }
        this.series.set(resolveSeriesLabels(series, formData.qualite, formData.metric));
        this.loading.set(false);
      },
      error: () => {
        if (token !== this.analysisToken) {
          return;
        }
        this.loading.set(false);
        this.hasSubmitted.set(false);
      },
    });
  }

  protected onRunReport(report: SavedReport): void {
    this.hasSubmitted.set(true);
    this.reportsDrawerOpen.set(false);
    this.builderDrawerOpen.set(false);
    this.activeMetric.set(report.metric);
    this.activeDimension.set(report.dimension);
    this.activeDatasets.set(report.datasets);
    this.chartTitle.set(report.name);
    this.chartType.set(report.chartType);
    this.tableEntity.set(ENTITY_BY_METRIC[report.metric] ?? null);
    this.tableInitialColumns.set(report.columns?.length ? report.columns : null);
    this.showTableFacet.set(!!report.columns?.length && !!ENTITY_BY_METRIC[report.metric]);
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
        datasets: modernizeFilters(report.datasets),
      });
      this.builderVisible.set(true);
    });

    const token = ++this.analysisToken;
    this.savedReportsService.run(report.id).subscribe({
      next: (series) => {
        if (token !== this.analysisToken) {
          return;
        }
        this.series.set(resolveSeriesLabels(series, report.dimension, report.metric));
        this.loading.set(false);
      },
      error: () => {
        if (token !== this.analysisToken) {
          return;
        }
        this.loading.set(false);
        this.hasSubmitted.set(false);
      },
    });
  }

  /** "Personnaliser ce rapport" — pre-fills the Settings panel; the actual save-as-mine happens via onSaveReport() once the user clicks Valider then Enregistrer. */
  protected onCustomizeReport(report: SavedReport): void {
    const formData: ChartFormData = {
      metric: report.metric,
      qualite: report.dimension,
      chartType: report.chartType,
      datasets: modernizeFilters(report.datasets),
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

    // A failure is toasted once by the global error interceptor.
    this.workspaceProfile.updateWidgets(widgets).subscribe({ error: () => {} });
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

  /** Opens the naming modal, pre-filled with the title of the chart on screen. */
  protected onSaveReport(): void {
    if (!this.activeMetric() || !this.activeDimension()) {
      return;
    }
    this.saveName.set(this.chartTitle() ?? '');
    this.saveNameInvalid.set(false);
    this.saveDialogOpen.set(true);
  }

  protected closeSaveDialog(): void {
    this.saveDialogOpen.set(false);
  }

  protected confirmSaveReport(): void {
    const name = this.saveName().trim();
    const metric = this.activeMetric();
    const dimension = this.activeDimension();
    if (!name || name.length > 150) {
      this.saveNameInvalid.set(true);
      return;
    }
    if (!metric || !dimension || this.saving()) {
      return;
    }

    this.saving.set(true);
    this.savedReportsService
      .save({
        name,
        metric,
        dimension,
        chartType: this.chartType(),
        datasets: this.activeDatasets(),
        columns: this.showTableFacet() ? this.currentTableConfig()?.columns ?? null : null,
      })
      .subscribe({
        next: (report) => {
          this.myReports.set([report, ...this.myReports()]);
          this.saving.set(false);
          this.saveDialogOpen.set(false);
          this.notifications.success('Rapport enregistré dans « Mes rapports ».');
        },
        // The failure itself is toasted by the global error interceptor; the modal stays open so the name is not lost.
        error: () => this.saving.set(false),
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
      this.runExport(
        {
          kind: 'table',
          entity: tableConfig.entity,
          columns: tableConfig.columns,
          filters: tableConfig.filters,
          scope: tableConfig.scope ?? undefined,
          name: this.exportName(),
        },
        format
      );
      return;
    }

    const metric = this.activeMetric();
    const dimension = this.activeDimension();
    if (!metric || !dimension) {
      return;
    }

    const send = (chartImage?: string) => {
      this.runExport({ kind: 'chart', metric, dimension, datasets: this.activeDatasets(), name: this.exportName(), chartImage }, format);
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
      // The failure is toasted once by the global error interceptor, which reads the server's explanation out of the blob.
      error: () => {},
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

  private buildTitle(metric: string, dimension: string): string {
    const metricLabel = METRICS.find((m) => m.value === metric)?.label ?? metric;
    const dimensionLabel = DIMENSION_LABELS_BY_METRIC[metric]?.[dimension] ?? this.dimensions().find((d) => d.value === dimension)?.label ?? dimension;
    return `${metricLabel} par ${dimensionLabel}`.replace(/ \((tous statuts|toutes demandes|actifs et inactifs|validation ou rejet)\)(?= par)/, '');
  }
}

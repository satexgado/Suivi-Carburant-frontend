import { ChartFormDataset, ChartFormFilter, ChartType } from '../common/chart.model';

export type ReportEntity = 'vehicles' | 'demandes-carburant';

/** Backed by StatisticsController::analyze() — same payload shape ChartBuilderComponent already emits, plus `metric` now actually used server-side. */
export interface StatisticsAnalyzeRequest {
  metric: string;
  dimension: string;
  datasets: ChartFormDataset[];
}

export interface ReportTableColumn {
  key: string;
  label: string;
  isDate: boolean;
}

export interface ReportTableRow {
  /** Always present (server includes it regardless of selected columns) — required for stable row tracking. */
  id: number;
  [columnKey: string]: unknown;
}

/** The rows a report's chart adds up: the metric it measures and the filters of its first series — what its table and its table export list. */
export interface ReportScope {
  metric: string;
  filters: ChartFormFilter[];
}

export interface ReportTableResult {
  /** True when the rows follow a report's scope (metric + filters), false for the free list of the entity. */
  scoped?: boolean;
  data: ReportTableRow[];
  columns: ReportTableColumn[];
  meta: {
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
    from?: number;
    to?: number;
  };
}

/** Mirrors SavedReportResource — a row in `saved_reports`, either is_default (seeded, read-only) or owned by the current user ("Mes rapports"). */
export interface SavedReport {
  id: number;
  name: string;
  description: string | null;
  /** Thematic grouping slug (see DEFAULT_REPORT_CATEGORY_LABELS) — null for older/uncategorized "Mes rapports" rows. */
  category: string | null;
  ownerId: number | null;
  isDefault: boolean;
  metric: string;
  dimension: string;
  chartType: ChartType;
  datasets: ChartFormDataset[];
  columns: string[] | null;
  tableFilters: Record<string, unknown> | null;
  createdAt: string;
}

/** Display label per DefaultReportsSeeder `category` slug — order here drives the display order of grouped sections. */
export const DEFAULT_REPORT_CATEGORY_LABELS: Record<string, string> = {
  volume_statut: 'Volume & statut',
  delais_traitement: 'Délais de traitement',
  consommation_couts: 'Consommation & coûts',
  alertes_anomalies: 'Alertes / Anomalies',
  vehicules: 'Véhicules',
  achats_demandes: "Demandes d'achat",
  achats_depenses: "Dépenses d'achat",
  achats_livraisons: 'Livraisons',
  materiel_parc: 'Parc de matériel',
  materiel_reparations: 'Réparations et pertes',
};

/** Fallback label for a category slug the frontend map doesn't (yet) know — keeps grouping resilient to new backend categories. */
export const UNCATEGORIZED_REPORT_LABEL = 'Autres';

export interface SavedReportPayload {
  name: string;
  description?: string | null;
  category?: string | null;
  metric: string;
  dimension: string;
  chartType: ChartType;
  datasets: ChartFormDataset[];
  columns?: string[] | null;
  tableFilters?: Record<string, unknown> | null;
}

export type ExportKind = 'chart' | 'table';
export type ExportFormat = 'csv' | 'xlsx' | 'pdf';

export interface ChartExportPayload {
  kind: 'chart';
  metric: string;
  dimension: string;
  datasets: ChartFormDataset[];
  name?: string;
  /** base64 PNG data URI from chart-renderer's own html2canvas capture — PDF only, embeds the on-screen chart image. */
  chartImage?: string;
}

export interface TableExportPayload {
  kind: 'table';
  entity: ReportEntity;
  columns: string[];
  filters?: Record<string, unknown>;
  /** The report the table belongs to — the file then lists what the chart adds up. */
  scope?: ReportScope;
  name?: string;
}

export interface AsyncExportResponse {
  async: true;
  exportLogId: number;
}

/** Mirrors ReportColumnCatalog::for() — the backend is the enforcement point (Gate/permission checks per column), this is only used to render the column-picker checklist before the first fetch. */
export const REPORT_COLUMNS_BY_ENTITY: Record<ReportEntity, { key: string; label: string }[]> = {
  vehicles: [
    { key: 'immatriculation', label: 'Immatriculation' },
    { key: 'marque', label: 'Marque' },
    { key: 'modele', label: 'Modèle' },
    { key: 'type', label: 'Type' },
    { key: 'type_carburant', label: 'Type de carburant' },
    { key: 'date_mise_en_circulation', label: 'Mise en circulation' },
  ],
  'demandes-carburant': [
    { key: 'matricule', label: 'Matricule' },
    { key: 'date', label: 'Date' },
    { key: 'chauffeur', label: 'Chauffeur' },
    { key: 'region', label: 'Région' },
    { key: 'site', label: 'Site' },
    { key: 'projet', label: 'Projet' },
    { key: 'motif', label: 'Motif' },
    { key: 'type_carburant', label: 'Type de carburant' },
    { key: 'km_avant', label: 'Km au compteur' },
    { key: 'montant', label: 'Montant (FCFA)' },
    { key: 'litres', label: 'Litres' },
    { key: 'statut', label: 'Statut' },
    { key: 'decided_at', label: 'Décidée le' },
  ],
};

import { ChartFormDataset, ChartType } from '../common/chart.model';

export type ReportEntity = 'clients' | 'vehicles' | 'dossiers';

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

export interface ReportTableResult {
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
  facturation_finances: 'Facturation / Finances',
  alertes_retards: 'Alertes / Retards',
  vehicules: 'Véhicules',
  clients: 'Clients',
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
  name?: string;
}

export interface AsyncExportResponse {
  async: true;
  exportLogId: number;
}

/** Mirrors ReportColumnCatalog::for() — the backend is the enforcement point (Gate/permission checks per column), this is only used to render the column-picker checklist before the first fetch. */
export const REPORT_COLUMNS_BY_ENTITY: Record<ReportEntity, { key: string; label: string }[]> = {
  clients: [
    { key: 'nom', label: 'Client' },
    { key: 'email', label: 'Email' },
    { key: 'telephone', label: 'Téléphone' },
    { key: 'type', label: 'Type' },
    { key: 'created_at', label: 'Créé le' },
  ],
  vehicles: [
    { key: 'immatriculation', label: 'Immatriculation' },
    { key: 'marque', label: 'Marque' },
    { key: 'modele', label: 'Modèle' },
    { key: 'type', label: 'Type' },
    { key: 'client', label: 'Client' },
    { key: 'date_mise_en_circulation', label: 'Mise en circulation' },
    { key: 'titulaire', label: 'Titulaire' },
  ],
  dossiers: [
    { key: 'reference', label: 'Référence' },
    { key: 'statut', label: 'Statut' },
    { key: 'client', label: 'Client' },
    { key: 'vehicle', label: 'Véhicule' },
    { key: 'process_template', label: 'Procédure' },
    { key: 'created_at', label: 'Date de création' },
    { key: 'delai_traitement', label: 'Délai de traitement (jours)' },
  ],
};

import { PeriodSelection } from '../../utils/period.util';

/** « Export ravitaillement » — what GET /ravitaillement-export/catalogue describes and POST …/preview, …/formula-test, …/download exchange. */

export type ExportTemplateId = 'fuel' | 'team' | 'custom';
export type ExportColumnKind = 'text' | 'number' | 'date';
export type ExportOrder = 'recent' | 'old' | 'amount' | 'litres';
export type ExportFormat = 'xlsx' | 'csv';

/** A column the data itself provides. Only a `number` can be cited in a formula. */
export interface ExportCatalogColumn {
  key: string;
  label: string;
  kind: ExportColumnKind;
  description: string;
  sum: boolean;
}

/** One line of the picker: a column of the file, ticked or not, in the file's order; `label` renames its heading. */
export interface ExportColumnChoice {
  key: string;
  on: boolean;
  label?: string;
}

/** A calculated column: `formula` cites other columns as [Label] (« [KM Après] - [KM Avant] »). */
export interface ExportComputedDefinition {
  key: string;
  label: string;
  formula: string;
}

export interface ExportTemplate {
  id: ExportTemplateId;
  label: string;
  description: string;
  icon: string;
  /** `list`: one row per demande; `grid`: the Team canevas (chauffeur × days of a month), whose columns are fixed. */
  kind: 'list' | 'grid';
  columns: ExportColumnChoice[];
  computed: ExportComputedDefinition[];
}

export interface ExportCatalogue {
  templates: ExportTemplate[];
  columns: ExportCatalogColumn[];
  /** Values a formula may cite without being a column of the file ([Norme km/L]). */
  constants: { label: string; description: string; value: number }[];
  functions: { name: string; insert: string; help: string }[];
  statuts: { value: string; label: string }[];
  carburants: { value: string; label: string }[];
  orders: { value: ExportOrder; label: string }[];
  limits: { xlsx: number; csv: number; preview: number; maxColumns: number; maxComputed: number };
}

/** The API's own filter names. */
export interface ExportFilters {
  date_from?: string;
  date_to?: string;
  statut?: string;
  region_id?: number;
  site_id?: number;
  projet_id?: number;
  type_carburant?: string;
}

/** The body of the preview / formula-test / download calls. */
export interface ExportRequest {
  template: ExportTemplateId;
  filters: ExportFilters;
  limit: number | null;
  order: ExportOrder;
  /** Team only: the month of the grid (1-12) and its year. */
  month?: number;
  year?: number;
  columns: ExportColumnChoice[];
  computed: ExportComputedDefinition[];
}

export type ExportCell = string | number | null;

export interface ExportPreviewColumn {
  key: string;
  label: string;
  kind: ExportColumnKind;
  computed: boolean;
}

export interface ExportPreview {
  template: ExportTemplateId;
  kind: 'list' | 'grid';
  columns: ExportPreviewColumn[];
  rows: ExportCell[][];
  /** Rows of the whole file (the preview only shows the first ones). */
  count: number;
  /** List: sums of the columns that add up (by key), over every row of the file. */
  totals?: Record<string, number>;
  /** Grid: the TOTAL row. */
  footer?: ExportCell[];
  /** Grid: chauffeurs with some spend that month. */
  activeCount?: number;
  /** The message of each calculated column whose formula cannot be used, by column key. */
  errors: Record<string, string>;
  /** Calculated columns the spreadsheet will hold as live formulas (the others are written as values). */
  liveFormulas?: string[];
}

export interface FormulaTestResult {
  ok: boolean;
  value?: number | null;
  message?: string | null;
  sample?: { date: string; matricule: string } | null;
}

/** The file to save, and whether the server had to switch it to CSV (too many rows for a workbook). */
export interface ExportFile {
  blob: Blob;
  filename: string;
  switchedToCsv: boolean;
}

/** A model saved by the user (« Mes modèles »): their columns, formulas, filters and period (relative, « Mois dernier » stays « Mois dernier »). */
export interface SavedExportTemplate {
  id: string;
  label: string;
  template: ExportTemplateId;
  columns: ExportColumnChoice[];
  computed: ExportComputedDefinition[];
  filters: Pick<ExportFilters, 'statut' | 'site_id' | 'projet_id' | 'type_carburant'>;
  period: PeriodSelection;
  limit: number | null;
  order: ExportOrder;
}

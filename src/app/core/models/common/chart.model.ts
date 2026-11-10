export type ChartType = 'bar' | 'line' | 'scatter';

export type ChartSortDirection = 'asc' | 'desc';

export const CHART_TYPE_LABELS: Record<ChartType, string> = {
  bar: 'Barres',
  line: 'Ligne',
  scatter: 'Nuage',
};

export const CHART_TYPE_ICONS: Record<ChartType, string> = {
  bar: 'fas fa-chart-bar',
  line: 'fas fa-chart-line',
  scatter: 'fas fa-braille',
};

export interface ChartOption {
  value: string;
  label: string;
}

export interface ChartFilterTypeConfig {
  /** Matches a ChartOption.value from the consumer's `dimensions` input. */
  value: string;
  label: string;
  /** `period`: two days (from / to, either may stay empty) picked in the shared period pill; `yearRange`: the former free-text years. */
  kind: 'yearRange' | 'multiselect' | 'period';
  /** Required when kind === 'multiselect' — fully pre-resolved by the caller, never fetched by the builder itself. */
  options?: ChartOption[];
  /** A filter kept so that a report saved with it still opens, but no longer offered for a new one. */
  legacy?: boolean;
}

/** Always string[] on the wire, regardless of the originating filter kind (yearRange text is parsed before emission; a period is [from, to]). */
export interface ChartFormFilter {
  type: string;
  value: string[];
}

export interface ChartFormDataset {
  libelle: string;
  couleur: string;
  chartType: ChartType;
  filters: ChartFormFilter[];
  sort: ChartSortDirection | null;
  limit: number | null;
}

export interface ChartFormData {
  metric: string;
  qualite: string;
  chartType: ChartType;
  datasets: ChartFormDataset[];
}

export interface ChartSeriesPoint {
  label: string;
  value: number;
  /** A point added only so every series shares the same axis (a month this series has no figure for): drawn as 0, but not a measured value. */
  filled?: boolean;
}

export interface ChartSeries {
  label: string;
  color: string;
  type: ChartType;
  points: ChartSeriesPoint[];
  /** What the values measure (« FCFA », « L », « jours »), empty for a count. */
  unit?: string;
  /** Whether the values of the categories can be added up — false for an average, whose « total » means nothing. */
  additive?: boolean;
  /** Filters of a saved report the server could not apply any more: the figures are NOT filtered by them. */
  ignoredFilters?: string[];
}

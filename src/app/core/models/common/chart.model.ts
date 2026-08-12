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
  kind: 'yearRange' | 'multiselect';
  /** Required when kind === 'multiselect' — fully pre-resolved by the caller, never fetched by the builder itself. */
  options?: ChartOption[];
}

/** Always string[] on the wire, regardless of the originating filter kind (yearRange text is parsed before emission). */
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
}

export interface ChartSeries {
  label: string;
  color: string;
  type: ChartType;
  points: ChartSeriesPoint[];
}

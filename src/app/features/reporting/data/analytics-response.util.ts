import { ChartSeries } from '../../../core/models/common/chart.model';

/** One dataset of the answer of /reporting/analyze and /saved-reports/{id}/run. */
export interface AnalyticsResponseEntry {
  libelle: string;
  couleur: string;
  type: ChartSeries['type'];
  unit?: string;
  additive?: boolean;
  ignoredFilters?: string[];
  data: { libelle: string; data: number }[];
}

/** The server's answer as the chart renderer reads it — one mapping for the analysis and for the re-run of a saved report. */
export function toChartSeries(entries: AnalyticsResponseEntry[]): ChartSeries[] {
  return entries.map((entry) => ({
    label: entry.libelle,
    color: entry.couleur,
    type: entry.type,
    unit: entry.unit ?? '',
    additive: entry.additive ?? true,
    ignoredFilters: entry.ignoredFilters ?? [],
    points: entry.data.map((d) => ({ label: d.libelle, value: d.data })),
  }));
}

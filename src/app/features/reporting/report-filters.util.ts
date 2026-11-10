import { ChartFormDataset } from '../../core/models/common/chart.model';

/**
 * A report saved before the period filter existed carries « Année » filters (free-text years). When the builder is pre-filled from
 * such a report (« Personnaliser », or the settings that go with a report that was just run), a contiguous set of years reads as the
 * period it is — « 2026 » is 1 janvier – 31 décembre 2026 — instead of an input the user has to decode. A set with a gap
 * (2020, 2022) stays an « Année » filter: no single period stands for it. The report itself keeps running with its stored filters.
 */
export function modernizeFilters(datasets: ChartFormDataset[]): ChartFormDataset[] {
  return datasets.map((dataset) => ({
    ...dataset,
    filters: dataset.filters.map((filter) => {
      if (filter.type !== 'annee') {
        return filter;
      }
      const years = filter.value.map(Number).sort((a, b) => a - b);
      const contiguous = years.length > 0 && years.every((year, i) => Number.isInteger(year) && (i === 0 || year === years[i - 1] + 1));

      return contiguous ? { type: 'periode', value: [`${years[0]}-01-01`, `${years[years.length - 1]}-12-31`] } : filter;
    }),
  }));
}

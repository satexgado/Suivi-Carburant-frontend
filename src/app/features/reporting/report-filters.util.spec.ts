import { ChartFormDataset } from '../../core/models/common/chart.model';
import { modernizeFilters } from './report-filters.util';

const dataset = (...filters: { type: string; value: string[] }[]): ChartFormDataset => ({ libelle: 'S', couleur: '#000', chartType: 'bar', filters, sort: null, limit: null });

describe('modernizeFilters', () => {
  it('reads a year, or a run of years, as the period it stands for', () => {
    const [result] = modernizeFilters([dataset({ type: 'annee', value: ['2026'] }), ]);
    const [range] = modernizeFilters([dataset({ type: 'annee', value: ['2025', '2027', '2026'] })]);

    expect(result.filters).toEqual([{ type: 'periode', value: ['2026-01-01', '2026-12-31'] }]);
    expect(range.filters).toEqual([{ type: 'periode', value: ['2025-01-01', '2027-12-31'] }]);
  });

  it('keeps a set of years with a gap, and every other filter, as they are', () => {
    const gap = { type: 'annee', value: ['2020', '2022'] };
    const statut = { type: 'statut', value: ['validé'] };

    expect(modernizeFilters([dataset(gap, statut)])[0].filters).toEqual([gap, statut]);
  });

  it('does not mutate what it is given', () => {
    const input = [dataset({ type: 'annee', value: ['2026'] })];
    modernizeFilters(input);

    expect(input[0].filters[0].type).toBe('annee');
  });
});

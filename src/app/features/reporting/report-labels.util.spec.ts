import { ChartSeries } from '../../core/models/common/chart.model';
import { resolveSeriesLabels } from './report-labels.util';

const series = (...labels: string[]): ChartSeries[] => [
  { label: 'Série', color: '#000', type: 'bar', points: labels.map((label, i) => ({ label, value: i + 1 })) } as ChartSeries,
];

const labelsOf = (result: ChartSeries[], index = 0) => result[index].points.map((p) => p.label);

describe('resolveSeriesLabels', () => {
  it('translates the raw statut keys into French labels', () => {
    const result = resolveSeriesLabels(series('en_attente', 'validé', 'rejeté'), 'statut', 'demandes_count');

    expect(labelsOf(result)).toEqual(['En attente', 'Validée', 'Rejetée']);
  });

  it('translates the fuel type on any metric', () => {
    const result = resolveSeriesLabels(series('essence', 'gasoil'), 'type_carburant', 'vehicles_count');

    expect(labelsOf(result)).toEqual(['Essence', 'Gasoil']);
  });

  it('translates anomaly types only for the anomalies metric', () => {
    expect(labelsOf(resolveSeriesLabels(series('km_regression'), 'type', 'anomalies_count'))).toEqual(['Kilométrage en régression']);

    expect(labelsOf(resolveSeriesLabels(series('same_day_same_place'), 'type', 'anomalies_count'))).toEqual(['Utilisé deux fois le même jour au même endroit']);

    // On the vehicles metric "type" is the body category (Camion, Berline…): left untouched.
    const vehicles = series('Camion');
    expect(resolveSeriesLabels(vehicles, 'type', 'vehicles_count')).toBe(vehicles);
  });

  it('keeps an unknown key as it is rather than hiding it', () => {
    expect(labelsOf(resolveSeriesLabels(series('inconnu'), 'statut', 'demandes_count'))).toEqual(['inconnu']);
  });

  it('does not mutate its input and leaves the other dimensions alone', () => {
    const input = series('en_attente');
    resolveSeriesLabels(input, 'statut', 'demandes_count');

    expect(labelsOf(input)).toEqual(['en_attente']);
    expect(resolveSeriesLabels(input, 'site_id', 'demandes_count')).toBe(input);
  });

  it('writes the months as words', () => {
    expect(labelsOf(resolveSeriesLabels(series('1', '3', '12'), 'mois', 'demandes_count'))).toEqual(['Janvier', 'Mars', 'Décembre']);
  });

  it('puts the months of every series in calendar order, a missing figure reading 0', () => {
    const twoYears: ChartSeries[] = [
      { label: '2026', color: '#000', type: 'bar', points: [{ label: '1', value: 10 }, { label: '3', value: 30 }] },
      { label: '2027', color: '#111', type: 'bar', points: [{ label: '2', value: 20 }] },
    ];

    const result = resolveSeriesLabels(twoYears, 'mois', 'demandes_count');

    expect(labelsOf(result, 0)).toEqual(['Janvier', 'Février', 'Mars']);
    expect(labelsOf(result, 1)).toEqual(['Janvier', 'Février', 'Mars']);
    expect(result[0].points.map((p) => p.value)).toEqual([10, 0, 30]);
    expect(result[1].points.map((p) => p.value)).toEqual([0, 20, 0]);
    expect(result[1].points.map((p) => !!p.filled)).toEqual([true, false, true]);
  });

  it('leaves a month dimension it does not understand untouched', () => {
    const odd = series('janvier');

    expect(resolveSeriesLabels(odd, 'mois', 'demandes_count')).toBe(odd);
  });
});

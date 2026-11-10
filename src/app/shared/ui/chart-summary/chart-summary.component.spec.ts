import { TestBed } from '@angular/core/testing';
import { ChartSeries } from '../../../core/models/common/chart.model';
import { ChartSummaryComponent } from './chart-summary.component';

const plain = (text: string) => text.replace(/\s/g, ' ');

function tilesOf(series: ChartSeries[]): { label: string; value: string }[] {
  const fixture = TestBed.createComponent(ChartSummaryComponent);
  fixture.componentRef.setInput('series', series);
  fixture.detectChanges();
  return [...(fixture.nativeElement as HTMLElement).querySelectorAll('.chart-summary__tile')].map((tile) => ({
    label: tile.querySelector('.chart-summary__label')!.textContent!.trim(),
    value: plain(tile.querySelector('.chart-summary__value')!.textContent!.trim()),
  }));
}

const series = (label: string, values: number[], extra: Partial<ChartSeries> = {}): ChartSeries => ({
  label,
  color: '#000',
  type: 'bar',
  points: values.map((value, i) => ({ label: `C${i + 1}`, value })),
  ...extra,
});

describe('ChartSummaryComponent', () => {
  it('adds up a sum, with its unit, and does not round the average to a whole number', () => {
    expect(tilesOf([series('Dépense', [100, 250, 5], { unit: 'FCFA' })])).toEqual([
      { label: 'Total', value: '355 FCFA' },
      { label: 'Valeur max', value: '250 FCFA' },
      { label: 'Moyenne / catégorie', value: '118,3 FCFA' },
      { label: 'Catégories', value: '3' },
    ]);
  });

  it('gives an average its extremes, never a total', () => {
    const tiles = tilesOf([series('Délai', [1.5, 3], { unit: 'jours', additive: false })]);

    expect(tiles.map((t) => t.label)).toEqual(['Valeur max', 'Valeur min', 'Catégories']);
    expect(tiles[0].value).toBe('3 jours');
    expect(tiles[1].value).toBe('1,5 jours');
  });

  it('gives one total per series when several are compared, not the sum of the years', () => {
    const tiles = tilesOf([series('2026', [10, 20]), series('2027', [5, 5])]);

    expect(tiles.map((t) => t.label)).toEqual(['Total · 2026', 'Total · 2027', 'Valeur max', 'Catégories']);
    expect(tiles.slice(0, 2).map((t) => t.value)).toEqual(['30', '10']);
  });

  it('does not take a point added only to share the axis for a measured extreme', () => {
    const tiles = tilesOf([
      series('Délai', [], { unit: 'jours', additive: false, points: [{ label: 'Janvier', value: 0, filled: true }, { label: 'Février', value: 2 }, { label: 'Mars', value: 4 }] }),
    ]);

    expect(tiles.find((t) => t.label === 'Valeur min')!.value).toBe('2 jours');
    expect(tiles.find((t) => t.label === 'Catégories')!.value).toBe('3');
  });

  it('copes with an empty result', () => {
    expect(tilesOf([series('Vide', [])]).map((t) => t.value)).toEqual(['0', '0', '0', '0']);
  });
});

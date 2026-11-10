import { localIso, parseIso, periodSelectionToRange, rangeToPeriodSelection, resolvePeriod } from './period.util';

// Tuesday 3 November 2026.
const TODAY = new Date(2026, 10, 3);

describe('period.util', () => {
  it('formats a local date without shifting it to UTC', () => {
    expect(localIso(new Date(2026, 0, 5, 0, 30))).toBe('2026-01-05');
    expect(parseIso('2026-11-03')?.getMonth()).toBe(10);
    expect(parseIso('hier')).toBeNull();
    expect(parseIso('')).toBeNull();
  });

  it('« Toutes les dates » has no lower bound and nothing to compare with', () => {
    const period = resolvePeriod({ key: 'all' }, TODAY);

    expect(period).toMatchObject({ from: null, to: '2026-11-03', prevFrom: null, prevTo: null, label: 'Toutes les dates', buttonLabel: 'Période' });
  });

  it('the 7 and 30 last days end today and are compared with the span of the same length just before', () => {
    expect(resolvePeriod({ key: '7d' }, TODAY)).toMatchObject({ from: '2026-10-28', to: '2026-11-03', prevFrom: '2026-10-21', prevTo: '2026-10-27', prevLabel: '7 jours précédents' });
    expect(resolvePeriod({ key: '30d' }, TODAY)).toMatchObject({ from: '2026-10-05', to: '2026-11-03', prevFrom: '2026-09-05', prevTo: '2026-10-04', prevLabel: '30 jours précédents' });
    expect(resolvePeriod({ key: '30d' }, TODAY).label).toBe('30 derniers jours · 5 oct. – 3 nov. 2026');
  });

  it('today is compared with yesterday', () => {
    expect(resolvePeriod({ key: 'today' }, TODAY)).toMatchObject({ from: '2026-11-03', to: '2026-11-03', prevFrom: '2026-11-02', prevTo: '2026-11-02', prevLabel: 'hier', label: "Aujourd'hui · 3 nov. 2026" });
  });

  it('this month runs up to today and is compared with the same days of the previous month', () => {
    expect(resolvePeriod({ key: 'month' }, TODAY)).toMatchObject({ from: '2026-11-01', to: '2026-11-03', prevFrom: '2026-10-01', prevTo: '2026-10-03', prevLabel: 'même période en octobre' });
  });

  it('the same days of the previous month never spill over its end', () => {
    // 31 March against February (28 days in 2026).
    expect(resolvePeriod({ key: 'month' }, new Date(2026, 2, 31))).toMatchObject({ prevFrom: '2026-02-01', prevTo: '2026-02-28' });
  });

  it('last month is the whole month, compared with the one before — across a year change', () => {
    expect(resolvePeriod({ key: 'lastmonth' }, TODAY)).toMatchObject({ from: '2026-10-01', to: '2026-10-31', prevFrom: '2026-09-01', prevTo: '2026-09-30', prevLabel: 'septembre' });
    expect(resolvePeriod({ key: 'lastmonth' }, new Date(2026, 0, 15))).toMatchObject({ from: '2025-12-01', to: '2025-12-31', prevFrom: '2025-11-01', prevTo: '2025-11-30', prevLabel: 'novembre' });
  });

  it('a precise month is capped at today when it is the current one', () => {
    expect(resolvePeriod({ key: 'ym', year: 2026, month: 10 }, TODAY)).toMatchObject({ from: '2026-11-01', to: '2026-11-03', prevFrom: '2026-10-01', prevTo: '2026-10-31', buttonLabel: 'Novembre 2026' });
    expect(resolvePeriod({ key: 'ym', year: 2026, month: 1 }, TODAY)).toMatchObject({ from: '2026-02-01', to: '2026-02-28', prevFrom: '2026-01-01', prevTo: '2026-01-31', prevLabel: 'janvier' });
    expect(resolvePeriod({ key: 'ym', year: 2026, month: 0 }, TODAY)).toMatchObject({ prevFrom: '2025-12-01', prevTo: '2025-12-31', prevLabel: 'décembre' });
  });

  it('a whole year is compared with the previous year over the same days', () => {
    expect(resolvePeriod({ key: 'ym', year: 2026, month: null }, TODAY)).toMatchObject({ from: '2026-01-01', to: '2026-11-03', prevFrom: '2025-01-01', prevTo: '2025-11-03', prevLabel: '2025', buttonLabel: 'Année 2026' });
    expect(resolvePeriod({ key: 'ym', year: 2025, month: null }, TODAY)).toMatchObject({ from: '2025-01-01', to: '2025-12-31', prevFrom: '2024-01-01', prevTo: '2024-12-31' });
  });

  it('a custom range is put in order, defaults its end to today and is compared with the span just before', () => {
    expect(resolvePeriod({ key: 'custom', from: '2026-10-20', to: '2026-10-10' }, TODAY)).toMatchObject({ from: '2026-10-10', to: '2026-10-20', prevFrom: '2026-09-29', prevTo: '2026-10-09', buttonLabel: 'Personnalisée' });
    expect(resolvePeriod({ key: 'custom', from: '2026-10-20' }, TODAY).to).toBe('2026-11-03');
    expect(resolvePeriod({ key: 'custom', to: '2026-10-20' }, TODAY)).toMatchObject({ from: null, prevFrom: null, label: "Personnalisée · jusqu'au 20 oct. 2026" });
  });

  it('shows the year of the start only when the range crosses a year', () => {
    expect(resolvePeriod({ key: 'custom', from: '2025-12-20', to: '2026-01-10' }, TODAY).label).toBe('Personnalisée · 20 déc. 2025 – 10 janv. 2026');
  });
});

describe('period.util — the range a report keeps', () => {
  it('keeps a whole year to 31 December and a month to its last day, not clipped at today', () => {
    expect(periodSelectionToRange({ key: 'ym', year: 2026, month: null }, TODAY)).toEqual(['2026-01-01', '2026-12-31']);
    expect(periodSelectionToRange({ key: 'ym', year: 2026, month: 1 }, TODAY)).toEqual(['2026-02-01', '2026-02-28']);
    expect(periodSelectionToRange({ key: 'ym', year: 2028, month: 1 }, TODAY)).toEqual(['2028-02-01', '2028-02-29']);
  });

  it('keeps free dates as typed (an empty end stays open) and « Toutes les dates » as no bound', () => {
    expect(periodSelectionToRange({ key: 'custom', from: '2026-03-01', to: '' }, TODAY)).toEqual(['2026-03-01', '']);
    expect(periodSelectionToRange({ key: 'all' }, TODAY)).toEqual(['', '']);
  });

  it('keeps a preset as the dates it stands for today', () => {
    expect(periodSelectionToRange({ key: '7d' }, TODAY)).toEqual(['2026-10-28', '2026-11-03']);
  });

  it('shows a stored range as a year, a month or two dates', () => {
    expect(rangeToPeriodSelection('2026-01-01', '2026-12-31')).toEqual({ key: 'ym', year: 2026, month: null });
    expect(rangeToPeriodSelection('2026-02-01', '2026-02-28')).toEqual({ key: 'ym', year: 2026, month: 1 });
    expect(rangeToPeriodSelection('2026-02-01', '2026-02-27')).toEqual({ key: 'custom', from: '2026-02-01', to: '2026-02-27' });
    expect(rangeToPeriodSelection('2026-03-01', '')).toEqual({ key: 'custom', from: '2026-03-01', to: '' });
    expect(rangeToPeriodSelection('', '')).toEqual({ key: 'all' });
  });

  it('round-trips a year and a month', () => {
    const year = { key: 'ym' as const, year: 2025, month: null };
    const month = { key: 'ym' as const, year: 2025, month: 10 };

    expect(rangeToPeriodSelection(...periodSelectionToRange(year, TODAY))).toEqual(year);
    expect(rangeToPeriodSelection(...periodSelectionToRange(month, TODAY))).toEqual(month);
  });
});

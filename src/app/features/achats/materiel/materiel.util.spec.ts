import { dernierMouvementLabel, relativeDate, sansReponseLabel, shortDate } from './materiel.util';

describe('materiel.util', () => {
  const now = new Date('2026-12-14T12:00:00Z').getTime();
  const ago = (ms: number) => new Date(now - ms).toISOString();
  const MIN = 60_000;
  const HOUR = 60 * MIN;
  const DAY = 24 * HOUR;

  it('says how long ago in the words of the inventory, then gives a date', () => {
    expect(relativeDate(ago(10_000), now)).toBe('à l’instant');
    expect(relativeDate(ago(25 * MIN), now)).toBe('il y a 25 min');
    expect(relativeDate(ago(5 * HOUR), now)).toBe('il y a 5 h');
    expect(relativeDate(ago(1 * DAY + HOUR), now)).toBe('il y a 1 jour');
    expect(relativeDate(ago(3 * DAY + HOUR), now)).toBe('il y a 3 jours');
    expect(relativeDate('2026-11-12T10:00:00Z', now)).toBe('12 nov.');
  });

  it('adds the year to a date of another year', () => {
    expect(shortDate('2025-11-18T10:00:00Z', now)).toBe('18 nov. 2025');
  });

  it('writes the « Dernier mouvement » cell', () => {
    expect(dernierMouvementLabel({ type: 'transfert', typeLabel: 'Transfert', at: ago(25 * MIN) }, now)).toBe('Transfert · il y a 25 min');
    expect(dernierMouvementLabel(null, now)).toBe('—');
  });

  it('counts the days without an answer, at least one', () => {
    expect(sansReponseLabel(ago(3 * DAY + HOUR), now)).toBe('sans réponse depuis 3 j');
    expect(sansReponseLabel(ago(HOUR), now)).toBe('sans réponse depuis 1 j');
  });
});

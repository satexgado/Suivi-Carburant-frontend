import { relativeTime } from './relative-time.util';

const NOW = new Date('2026-11-10T10:00:00Z');
const ago = (seconds: number) => new Date(NOW.getTime() - seconds * 1000).toISOString();

describe('relativeTime', () => {
  it('says « à l\'instant » for the last seconds, and for a clock slightly ahead', () => {
    expect(relativeTime(ago(0), NOW)).toBe("à l'instant");
    expect(relativeTime(ago(44), NOW)).toBe("à l'instant");
    expect(relativeTime(ago(-20), NOW)).toBe("à l'instant");
  });

  it('counts the minutes, rounded', () => {
    expect(relativeTime(ago(50), NOW)).toBe('il y a 1 min');
    expect(relativeTime(ago(119), NOW)).toBe('il y a 2 min');
    expect(relativeTime(ago(12 * 60), NOW)).toBe('il y a 12 min');
  });

  it('switches to hours after an hour', () => {
    expect(relativeTime(ago(2 * 3600), NOW)).toBe('il y a 2 h');
  });

  it('is empty when there is no moment to describe', () => {
    expect(relativeTime(null, NOW)).toBe('');
    expect(relativeTime('pas une date', NOW)).toBe('');
  });
});

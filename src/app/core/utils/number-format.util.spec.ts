import { formatQuantity } from './number-format.util';

const plain = (text: string) => text.replace(/\s/g, ' ');

describe('formatQuantity', () => {
  it('groups thousands the French way and appends the unit', () => {
    expect(plain(formatQuantity(12500, 'FCFA'))).toBe('12 500 FCFA');
    expect(formatQuantity(7)).toBe('7');
  });

  it('keeps the decimals a small figure needs, and none for a big one', () => {
    expect(formatQuantity(2.4, 'jours')).toBe('2,4 jours');
    expect(formatQuantity(18.456, 'L')).toBe('18,46 L');
    expect(plain(formatQuantity(1234.56, 'L'))).toBe('1 235 L');
  });
});

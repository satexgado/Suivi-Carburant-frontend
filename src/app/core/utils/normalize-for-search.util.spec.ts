import { compactForSearch, matchesSearch, normalizeForSearch, searchRank } from './normalize-for-search.util';

describe('normalize-for-search.util', () => {
  it('ignores case and accents', () => {
    expect(normalizeForSearch('  Éléphant ')).toBe('elephant');
    expect(compactForSearch('AB 992-KH')).toBe('ab992kh');
    expect(compactForSearch('Fatou N’Diaye')).toBe('fatoundiaye');
  });

  it('finds a plate however it is typed', () => {
    const label = 'Isuzu Symbol · AB 992 KH';

    for (const typed of ['ab992', 'AB992KH', 'ab-992', 'ab.992.kh', 'ab 992kh', '992kh', 'b99', 'AB 992', 'isuzu 992', 'SYMBOL ab992']) {
      expect(matchesSearch(label, typed), typed).toBe(true);
    }
  });

  it('does not match what is not there', () => {
    const label = 'Isuzu Symbol · AB 992 KH';

    expect(matchesSearch(label, 'ab993')).toBe(false);
    expect(matchesSearch(label, 'toyota')).toBe(false);
    expect(matchesSearch(label, 'isuzu 555')).toBe(false);
  });

  it('only ignores separators for words that hold a digit (letters stay literal)', () => {
    // "kh9" would match "AB 992 KH" through "…kh992…" only if separators were ignored for letter words too — it is not in the text either way.
    expect(matchesSearch('Fatou Dieng', 'fatoudieng')).toBe(false);
    expect(matchesSearch('Fatou Dieng', 'dieng fatou')).toBe(true);
  });

  it('an empty query matches everything', () => {
    expect(matchesSearch('anything', '   ')).toBe(true);
  });

  it('ranks the exact answer first, then those starting with the query, then those containing it', () => {
    const labels = ['XX 9921 AA', '992 KH', '9 92', 'AB 992'];
    const ordered = [...labels].sort((a, b) => searchRank(a, '992') - searchRank(b, '992'));

    expect(ordered).toEqual(['9 92', '992 KH', 'XX 9921 AA', 'AB 992']);
  });
});

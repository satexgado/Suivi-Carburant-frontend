/** Case/accent-insensitive normalization for client-side text filtering (e.g. "Depont" matching "Dupont"). */
export function normalizeForSearch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();
}

/** Letters and digits only, lower-cased and unaccented: "AB 992-KH" → "ab992kh". */
export function compactForSearch(value: string): string {
  return normalizeForSearch(value).replace(/[^a-z0-9]/g, '');
}

/** True for a word that holds a digit and at least 3 letters/digits — a plate or a number, worth ignoring separators for. */
function isPlateLike(compactWord: string): boolean {
  return compactWord.length >= 3 && /\d/.test(compactWord);
}

/**
 * Tolerant match of a typed query against a label, word by word (every word must be found): a word matches the label as typed
 * (case and accents ignored) or — when it holds a digit — once separators are ignored on both sides, so "ab992", "AB-992" and
 * "992kh" all match "Isuzu · AB 992 KH". Same rule as the server (SearchQueryBuilder), so a picker and a list agree.
 */
export function matchesSearch(label: string, query: string): boolean {
  const words = normalizeForSearch(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) {
    return true;
  }
  const text = normalizeForSearch(label);
  const compact = compactForSearch(label);
  return words.every((word) => {
    if (text.includes(word)) {
      return true;
    }
    const compactWord = compactForSearch(word);
    return isPlateLike(compactWord) && compact.includes(compactWord);
  });
}

/**
 * Order of the best answers: 0 = the label IS the query (separators ignored), 1 = it starts with it, 2 = it contains it,
 * 3 = every word is found but not as one block. Lower first; ties keep their original order (stable sort).
 */
export function searchRank(label: string, query: string): number {
  const needle = compactForSearch(query);
  if (!needle) {
    return 3;
  }
  const compact = compactForSearch(label);
  if (compact === needle) return 0;
  if (compact.startsWith(needle)) return 1;
  if (compact.includes(needle)) return 2;
  return 3;
}

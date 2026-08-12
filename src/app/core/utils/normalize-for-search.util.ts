/** Case/accent-insensitive normalization for client-side text filtering (e.g. "Depont" matching "Dupont"). */
export function normalizeForSearch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();
}

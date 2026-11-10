/**
 * A quantity as people read it on the statistics screens: French thousands separators, as many decimals as the size of the figure
 * deserves (an average of 2,4 jours needs one, a 12 500 FCFA spend none), then its unit. The unit is optional (a count has none).
 */
export function formatQuantity(value: number, unit = ''): string {
  const abs = Math.abs(value);
  const maximumFractionDigits = Number.isInteger(value) || abs >= 1000 ? 0 : abs >= 100 ? 1 : 2;
  const text = new Intl.NumberFormat('fr-FR', { maximumFractionDigits }).format(value);

  return unit ? `${text} ${unit}` : text;
}

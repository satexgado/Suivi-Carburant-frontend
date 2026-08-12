/** FCFA is a zero-decimal currency — grouped thousands, no decimal places (e.g. "12 345 FCFA"). */
export function formatFcfa(value: number | null | undefined): string {
  if (value === null || value === undefined) {
    return '—';
  }
  return `${Math.round(value).toLocaleString('fr-FR')} FCFA`;
}

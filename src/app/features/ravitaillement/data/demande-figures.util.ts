import { DemandeCarburant } from '../../../core/models/ravitaillement/demande-carburant.model';

/**
 * The figures compared on a demande's dossier (Validation folder, detail page): distance since the previous
 * reading, days since it, and the share of the plafond. Each is null rather than computed against a missing
 * reference — the templates then omit the cell instead of showing a half-populated one.
 */

/** Km driven since the previous reading (negative = the odometer went backwards). */
export function distanceParcourue(demande: Pick<DemandeCarburant, 'kmAvant'> | null, previousKm: number | null | undefined): number | null {
  return previousKm != null && demande ? demande.kmAvant - previousKm : null;
}

/** Whole days between the previous reading and the demande. */
export function joursDepuis(demande: Pick<DemandeCarburant, 'date'> | null, previousDate: string | null | undefined): number | null {
  if (!previousDate || !demande) return null;
  const days = Math.round((Date.parse(demande.date) - Date.parse(previousDate)) / 86_400_000);
  return Number.isFinite(days) && days >= 0 ? days : null;
}

/** The demande's montant as a percentage of the global plafond. */
export function plafondPercent(demande: Pick<DemandeCarburant, 'montant'> | null, plafond: number | null | undefined): number | null {
  return plafond && demande ? (demande.montant / plafond) * 100 : null;
}

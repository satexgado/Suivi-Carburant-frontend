import { DemandeCarburant } from '../../../../core/models/ravitaillement/demande-carburant.model';
import { Anomalie } from '../../../../core/models/ravitaillement/anomalie.model';

/** 0 = a haute anomaly, 1 = only moyenne, 2 = none — the grouping of the Tableau and Analyse views. */
export function severityRank(row: DemandeCarburant): 0 | 1 | 2 {
  const anomalies = row.anomalies ?? [];
  if (anomalies.length === 0) return 2;
  return anomalies.some((a) => a.severite === 'haute') ? 0 : 1;
}

/**
 * The order the Tableau and Analyse views list the queue in: haute first, then moyenne, then the demandes without
 * anomaly; within a group the oldest first. The shell uses the same order for J / K and "next after a decision".
 */
export function orderByGravity(rows: readonly DemandeCarburant[]): DemandeCarburant[] {
  return [...rows].sort((a, b) => {
    const rank = severityRank(a) - severityRank(b);
    if (rank !== 0) return rank;
    const date = Date.parse(a.date) - Date.parse(b.date);
    return date !== 0 ? date : a.id - b.id;
  });
}

/** The anomaly a row is summed up by: the haute one if any, else the first. */
export function topAnomaly(row: DemandeCarburant): Anomalie | null {
  const anomalies = row.anomalies ?? [];
  return anomalies.find((a) => a.severite === 'haute') ?? anomalies[0] ?? null;
}

export function hasHaute(row: DemandeCarburant): boolean {
  return (row.anomalies ?? []).some((a) => a.severite === 'haute');
}

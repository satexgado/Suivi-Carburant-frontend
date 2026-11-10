import { ChartSeries } from '../../core/models/common/chart.model';
import { AnomalyType } from '../../core/models/ravitaillement/anomalie.model';
import { StatutDemande } from '../../core/models/ravitaillement/demande-carburant.model';
import { typeCarburantLabel } from '../../core/models/vehicle/vehicle.model';

export const STATUT_DEMANDE_LABELS: Record<StatutDemande, string> = {
  [StatutDemande.EnAttente]: 'En attente',
  [StatutDemande.Valide]: 'Validée',
  [StatutDemande.Rejete]: 'Rejetée',
};

export const ANOMALY_TYPE_LABELS: Record<AnomalyType, string> = {
  [AnomalyType.KmRegression]: 'Kilométrage en régression',
  [AnomalyType.MissingInvoice]: 'Facture manquante',
  [AnomalyType.MissingOdometerPhoto]: 'Photo du compteur manquante',
  [AnomalyType.AmountOverCeiling]: 'Montant supérieur au plafond',
  [AnomalyType.HighConsumption]: 'Consommation anormale',
  [AnomalyType.SameDaySamePlace]: 'Utilisé deux fois le même jour au même endroit',
};

export const MONTH_LABELS = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];

/**
 * The analysis endpoint answers with raw keys (en_attente, km_regression, essence, 3…) for the statut / anomaly type / fuel type /
 * month dimensions: this turns them into their French labels. Shared by the Statistiques page and the dashboard's pinned reports —
 * ChartRendererComponent itself stays domain-agnostic.
 */
export function resolveSeriesLabels(series: ChartSeries[], dimension: string, metric: string): ChartSeries[] {
  const relabel = (translate: (label: string) => string): ChartSeries[] =>
    series.map((s) => ({ ...s, points: s.points.map((p) => ({ ...p, label: translate(p.label) })) }));

  if (dimension === 'statut') {
    return relabel((label) => STATUT_DEMANDE_LABELS[label as StatutDemande] ?? label);
  }
  if (dimension === 'type_carburant') {
    return relabel(typeCarburantLabel);
  }
  if (dimension === 'type' && metric === 'anomalies_count') {
    return relabel((label) => ANOMALY_TYPE_LABELS[label as AnomalyType] ?? label);
  }
  if (dimension === 'mois') {
    return withMonthNames(series);
  }
  return series;
}

/**
 * Months as words, in calendar order and the same for every series: a series that has no figure for a month the other one has
 * (two years compared) shows 0 there — which is what the chart draws for a missing point anyway, flagged `filled` so that nothing
 * mistakes it for a measured value — so the axis never comes out
 * as « Janvier, Mars, Février ».
 */
function withMonthNames(series: ChartSeries[]): ChartSeries[] {
  const months = [...new Set(series.flatMap((s) => s.points.map((p) => Number(p.label))))].sort((a, b) => a - b);
  if (months.some((m) => !Number.isInteger(m) || m < 1 || m > 12)) {
    return series;
  }

  return series.map((s) => ({
    ...s,
    points: months.map((month) => {
      const found = s.points.find((p) => Number(p.label) === month);
      return found ? { ...found, label: MONTH_LABELS[month - 1] } : { label: MONTH_LABELS[month - 1], value: 0, filled: true };
    }),
  }));
}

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

/**
 * The analysis endpoint answers with raw enum keys (en_attente, km_regression, essence…) for the
 * statut / anomaly type / fuel type dimensions: this turns them into their French labels. Shared by the
 * Statistiques page and the dashboard's pinned reports — ChartRendererComponent itself stays domain-agnostic.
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
  return series;
}

/** Global anomaly-detection thresholds — see SettingsController. */
export interface RavitaillementSettings {
  plafondMontant: number;
  seuilConsommationMultiplicateur: number;
  consumptionHistoryWindow: number;
  consoMaxFallback: number;
  normeKmParLitre: number;
  prixLitre: number;
}

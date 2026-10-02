export enum AnomalyType {
  KmRegression = 'km_regression',
  MissingInvoice = 'missing_invoice',
  MissingOdometerPhoto = 'missing_odometer_photo',
  AmountOverCeiling = 'amount_over_ceiling',
  HighConsumption = 'high_consumption',
  ConcurrentZones = 'concurrent_zones',
}

export interface Anomalie {
  type: AnomalyType;
  label: string;
  description: string;
  severite: 'haute' | 'moyenne';
  /** The real figures behind the flag ("62 500 FCFA pour un plafond de 50 000") — only on GET /anomalies. */
  detail?: string | null;
}

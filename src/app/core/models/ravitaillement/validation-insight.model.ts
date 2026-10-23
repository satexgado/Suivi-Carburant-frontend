import { AnomalyType } from './anomalie.model';

/** One plein of the vehicle in the analysis series, with the distance / days / consumption since the reading before it. */
export interface InsightFill {
  id: number;
  date: string;
  km: number;
  montant: number;
  litres: number;
  chauffeur: string;
  site: string | null;
  distance: number | null;
  jours: number | null;
  consommation: number | null;
  /** The demande being examined (the last bar, highlighted). */
  current: boolean;
}

export interface InsightZoneEntry {
  id: number;
  /** "HH:mm" of the entry. */
  time: string | null;
  minutes: number | null;
  site: string | null;
  region: string | null;
  chauffeur: string;
  km: number;
  litres: number;
  montant: number;
  statut: string | null;
  current: boolean;
}

export interface InsightInvoiceEntry {
  id: number;
  date: string;
  facture: boolean;
  compteur: boolean;
  current: boolean;
}

export interface InsightExpectedRange {
  lastKm: number;
  lastDate: string;
  /** Average km per day. */
  rhythm: number;
  min: number;
  max: number;
  entered: number;
  inside: boolean;
}

/** One anomaly's analysis: its interpretation sentence plus the series its chart needs (only the keys of its type are set). */
export interface InsightItem {
  type: AnomalyType;
  label: string;
  severite: 'haute' | 'moyenne';
  sentence: string;
  /** Same-day anomaly only: the verdict of the banner ("Oui : ce véhicule a déjà été ravitaillé le même jour à …, 2 h 35 plus tôt."). */
  headline?: string | null;
  typicalDistance?: number | null;
  plafond?: number;
  usualDays?: number | null;
  entries?: (InsightZoneEntry | InsightInvoiceEntry)[];
  deltaKm?: number;
  durationMinutes?: number | null;
  missingThisMonth?: number;
  expected?: InsightExpectedRange | null;
}

/** GET /demandes-carburant/{id}/insight — the analysis behind the Validation screen's Analyse view. */
export interface ValidationInsight {
  plafond: number;
  seuilConsommation: number | null;
  /** The vehicle's last pleins, ending with the demande itself. */
  recent: InsightFill[];
  items: InsightItem[];
}

import { SentenceSegment } from '../common/sentence.model';

/** GET /vehicles/:id/overview — the figures of the vehicle detail page (see VehicleOverviewBuilder). */
export interface VehicleOverview {
  /** Every demande of the plate, whatever its status — the number the Historique shows. */
  totalDemandes: number;
  lastReading: { km: number; date: string; deltaKm: number | null; chauffeur: string | null } | null;
  consumption: {
    /** L/100 km over the last 3 months (null: not enough readings). */
    value: number | null;
    /** The threshold the next plein would face. */
    threshold: number;
    thresholdSource: 'baseline' | 'fallback';
    months: number;
  };
  /** The last six calendar months, oldest first; `value` null when no interval closed that month. */
  byMonth: { month: string; value: number | null }[];
  spend: { thisMonth: number; previousMonth: number; deltaPercent: number | null };
  anomalies: { thisMonth: number; last3Months: number; dominant: { type: string; label: string } | null };
  recent: {
    id: number;
    date: string;
    chauffeurId: number | null;
    chauffeur: string;
    km: number;
    litres: number;
    montant: number;
    consommation: number | null;
    anomalies: string[];
  }[];
  drivers: { chauffeurId: number | null; nom: string; pleins: number; consommation: number | null }[];
  sentence: SentenceSegment[];
}

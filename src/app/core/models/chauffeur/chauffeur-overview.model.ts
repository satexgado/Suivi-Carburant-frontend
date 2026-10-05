import { SentenceSegment } from '../common/sentence.model';

export type JustificatifsState = 'complets' | 'facture_manquante' | 'compteur_manquant';

/** GET /chauffeurs/:id/overview — the figures of the chauffeur detail page (see ChauffeurOverviewBuilder). */
export interface ChauffeurOverview {
  totalDemandes: number;
  pleins3m: number;
  /** Distinct vehicles driven over those 3 months. */
  vehicles3m: number;
  /** Average days between two pleins of the window (null below two pleins). */
  frequencyDays: number | null;
  spend: { thisMonth: number; pleinsThisMonth: number };
  consumption: { value: number | null; status: 'norme' | 'elevee'; highCount: number };
  missingInvoices: { last3Months: number; pleinsLast3Months: number; total: number };
  vehicles: { vehicleId: number | null; matricule: string; pleins: number; consommation: number | null; othersConsommation: number | null }[];
  recent: {
    id: number;
    date: string;
    vehicleId: number | null;
    matricule: string;
    litres: number;
    montant: number;
    consommation: number | null;
    justificatifs: JustificatifsState;
    anomalies: string[];
  }[];
  sentence: SentenceSegment[];
}

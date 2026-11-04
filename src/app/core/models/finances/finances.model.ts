/** What the Finances page counts: a validated demande is spend, a pending one is money still to be decided. Rejected ones never reach the page. */
export type FinanceStatut = 'validé' | 'en_attente';

/** The ways the validated spend is broken down. */
export type FinanceDimension = 'projet' | 'site' | 'vehicule' | 'chauffeur' | 'motif';

/** The page's filters, as ids/values the API understands (empty = no filter). */
export interface FinanceFilters {
  search: string;
  regionId: string;
  siteId: string;
  projetId: string;
  motif: string;
  typeCarburant: string;
  statut: FinanceStatut | '';
}

/** Filters + the period (Y-m-d; `from` null = since the first demande) and the one it is compared with. */
export interface FinanceQuery extends FinanceFilters {
  dateFrom: string | null;
  dateTo: string;
  prevFrom: string | null;
  prevTo: string | null;
}

export interface FinanceKpis {
  depenseValidee: number;
  /** Percent vs the previous period; null when there is none or it spent nothing. */
  variationPct: number | null;
  litres: number;
  prixMoyen: number | null;
  /** Km covered by the validated pleins (distance between readings). 0 = not computable. */
  kmParcourus: number;
  coutKm: number | null;
  /** Validated + pending. */
  demandes: number;
  auDessusPlafond: number;
  plafond: number;
  enAttenteMontant: number;
  enAttenteCount: number;
}

export interface FinanceMonth {
  /** Y-m. */
  mois: string;
  valide: number;
  enAttente: number;
  /** The month is part of the selected period (drawn in colour). */
  dansPeriode: boolean;
}

export interface FinanceSummary {
  period: { from: string; to: string };
  kpis: FinanceKpis;
  mois: FinanceMonth[];
}

export interface FinanceGroup {
  /** The id of a projet/site, the plate, the driver's name or the motif. */
  key: string | number | null;
  name: string;
  /** Site only: lets a click on the row also set the region filter. */
  regionId: number | null;
  montant: number;
  pct: number;
  pleins: number;
  litres: number;
}

export interface FinanceLine {
  id: number;
  /** Y-m-d. */
  date: string;
  matricule: string;
  chauffeur: string;
  region: string | null;
  site: string | null;
  projet: string | null;
  litres: number;
  prixLitre: number | null;
  montant: number;
  statut: FinanceStatut;
}

export interface FinanceLinesPage {
  data: FinanceLine[];
  /** `didYouMean`: a search that found nothing, and the closest plate / name that exists (the Historique's suggestion). */
  meta: { current_page: number; last_page: number; per_page: number; total: number; didYouMean?: { label: string; search: string } };
  /** The whole filtered period (validated + pending), not just the loaded pages. */
  totals: { count: number; montant: number; litres: number };
}

export type FinanceSortField = 'date' | 'montant';

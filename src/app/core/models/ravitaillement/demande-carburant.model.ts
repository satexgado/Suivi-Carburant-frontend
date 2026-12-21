import { BaseFilter } from '../common/base-filter.model';
import { Anomalie } from './anomalie.model';
import { TypeCarburant } from '../vehicle/vehicle.model';

export enum StatutDemande {
  EnAttente = 'en_attente',
  Valide = 'validé',
  Rejete = 'rejeté',
}

export interface DemandeCarburantDocument {
  documentTypeId: number;
  label: string;
  fichierId: number;
}

/** The Validation table's per-row figures — only on pending rows fetched with `metrics=1`. */
export interface DemandeRowMetrics {
  /** Km since the previous reading (negative = the odometer went backwards); null without a previous reading. */
  parcouru: number | null;
  /** L/100 km and the threshold it is judged against; null when nothing can be compared. */
  consommation: number | null;
  seuilConsommation: number | null;
  /** Montant as a % of the global plafond. */
  plafondPercent: number | null;
}

/** "Fiches proches" of an unlinked demande — only on the show() response, only for whoever may link (see NearMatchFinder). */
export interface DemandeSuggestions {
  chauffeurs?: { id: number; nom: string; region: string | null }[];
  vehicles?: { id: number; immatriculation: string; marque: string | null; modele: string | null }[];
}

export interface DemandeCarburant {
  id: number;
  date: string;
  vehicleId?: number;
  matricule: string;
  /** What was typed, only when the demande was later linked to a record spelled differently (the link replaces the text by the record's). */
  matriculeSaisi?: string | null;
  chauffeurId?: number;
  chauffeur: string;
  chauffeurSaisi?: string | null;
  regionId: number;
  region?: string;
  siteId: number;
  site?: string;
  projetId: number;
  projet?: string;
  motif: string;
  kmAvant: number;
  montant: number;
  litres: number;
  prixLitre: number;
  typeCarburant: TypeCarburant | null;
  photoCompteurFichierId?: number;
  photoFactureFichierId?: number;
  statut: StatutDemande;
  motifRejet?: string;
  motifRejetLabel?: string;
  motifRejetPrecision?: string;
  /** What the requester told the responsable (« montant à justifier »…). */
  justification?: string | null;
  motifValidation?: string;
  motifValidationLabel?: string;
  motifValidationPrecision?: string;
  responsableId?: number;
  responsableName?: string;
  decidedAt?: string;
  createdBy: number;
  /** Only on the show() response. */
  createdByName?: string;
  createdAt: string;
  updatedAt: string;
  /** Present when eager-loaded (index/show) — see DemandeCarburantResource. */
  anomalies?: Anomalie[];
  /** Dynamic document attachments (non-locked DocumentType entries) — see plan addendum 9, part B. */
  documents?: DemandeCarburantDocument[];
  /** Only present on the show() response — the prior km_avant reading for this matricule, if any. See DemandeCarburantController::show(). */
  previousKm?: number | null;
  /** Only present on the show() response — date (Y-m-d) of that prior reading. */
  previousDate?: string | null;
  /** Only present on the show() response — the real threshold AnomalyChecker used to
   * judge consumption (rolling per-vehicle baseline × multiplier, or the absolute
   * fallback), not an invented number. Null when there's nothing to compare (no prior
   * reading, or a non-positive delta). See AnomalyChecker::consumptionContext(). */
  consumptionContext?: { consumption: number; threshold: number; source: 'baseline' | 'fallback'; deltaKm: number } | null;
  /** Only present on the show() response — the global plafond_montant setting, bundled
   * here so the validation dossier's comparison line doesn't need a second fetch. */
  plafondMontant?: number;
  /** Only present on the show() response, when something is unlinked and the user may link it. */
  suggestions?: DemandeSuggestions;
  /** Only on pending rows requested with `metrics=1` (Validation table). */
  metrics?: DemandeRowMetrics | null;
  /** Whether the current user may modify it (DemandeCarburantPolicy::update): an administrator always, the author while it is pending. The screens show « Modifier » only when true. */
  canEdit?: boolean;
  /** Only on the show() response — who changed what, newest first (see DemandeRevisionRecorder). */
  modifications?: DemandeModification[];
  /** Only on the show() response — the moment and the author of the last modification, for the badge near the statut. */
  lastModifiedAt?: string | null;
  lastModifiedBy?: string | null;
}

/** One field of a modification, written in plain words (a site's name, not its id). */
export interface DemandeFieldChange {
  field: string;
  label: string;
  from: string | number | null;
  to: string | number | null;
}

/** One save of a modification: who, when, and each field before/after. */
export interface DemandeModification {
  id: number;
  at: string;
  userId: number | null;
  userName: string;
  changes: DemandeFieldChange[];
}

export interface DemandeCarburantPayload {
  date: string;
  matricule: string;
  chauffeur: string;
  regionId: number;
  /** Exactly one of siteId (picked site) / siteNom (typed name) is set. */
  siteId?: number;
  siteNom?: string;
  projetId: number;
  motif: string;
  kmAvant: number;
  montant: number;
  justification?: string;
  typeCarburant?: TypeCarburant;
  photoCompteur?: File;
  photoFacture?: File;
  documents?: { documentTypeId: number; file: File }[];
}

export interface RejectDemandePayload {
  motifRejet: string;
  precision?: string;
}

export interface ValidateDemandePayload {
  /** One of VALIDATION_REASONS — required by the server when the demande carries a haute anomaly. */
  motifValidation?: string;
  precision?: string;
}

export type BatchValidateSkipReason = 'has_anomalies' | 'already_traitee' | 'not_found';

export interface BatchValidateResult {
  validated: DemandeCarburant[];
  skipped: { id: number; reason: BatchValidateSkipReason }[];
}

/** Mirrors backend App\Enums\RejectionReason — kept in sync manually, same caveat as AnomalyType. */
export const REJECTION_REASONS: { value: string; label: string }[] = [
  { value: 'piece_manquante', label: 'Pièce manquante ou illisible' },
  { value: 'kilometrage_incorrect', label: 'Kilométrage incorrect' },
  { value: 'montant_hors_plafond', label: 'Montant hors plafond' },
  { value: 'motif_non_justifie', label: 'Motif non justifié' },
  { value: 'doublon', label: 'Doublon' },
];

/** Mirrors backend App\Enums\ValidationReason — kept in sync manually, same caveat as REJECTION_REASONS. */
export const VALIDATION_REASONS: { value: string; label: string }[] = [
  { value: 'erreur_saisie_corrigee', label: 'Erreur de saisie corrigée' },
  { value: 'plafond_exceptionnel', label: 'Plafond exceptionnel autorisé' },
  { value: 'mission_urgente', label: 'Mission urgente justifiée' },
  { value: 'piece_hors_appli', label: 'Pièce justificative reçue hors appli' },
  { value: 'cas_deja_traite', label: 'Cas déjà traité / connu' },
  { value: 'autre', label: 'Autre' },
];

export interface DemandeCarburantFilter extends BaseFilter {
  /** One statut or a comma-separated list ("en_attente,validé" — the Historique's multi-select). */
  statut?: string;
  region_id?: number;
  site_id?: number;
  projet_id?: number;
  motif?: string;
  vehicle_id?: number;
  chauffeur_id?: number;
  created_by?: number;
  sans_vehicule?: boolean;
  sans_chauffeur?: boolean;
  /** Missing EITHER link — unlike sans_vehicule/sans_chauffeur above, which AND together when both set. Backs the "Demandes à régulariser" dashboard widget. */
  non_lie?: boolean;
  /** Historique "Anomalies du mois" built-in view (plan Vague 2, T3). */
  has_anomalies?: boolean;
  /** Historique anomaly menu, "Sans anomalie" choice. */
  sans_anomalies?: boolean;
  /** Validation queue chips — server-side (GET /demandes-carburant/pending only). */
  anomalie?: 'sans' | 'avec';
  /** Validation table: also return each pending row's `metrics` (parcouru, conso., plafond %). */
  metrics?: boolean;
  date_from?: string;
  date_to?: string;
}

/** A user-created Historique filter/sort preset (plan Vague 2, T3), persisted in
 * user.workspacePreferences.historiqueSavedViews — see WorkspaceProfileService. Distinct
 * from the 4 built-in views (Toutes/Mes demandes/À régulariser/Anomalies du mois), which
 * are a hardcoded frontend constant, not persisted or user-editable. */
export interface HistoriqueSavedView {
  id: string;
  label: string;
  filters: Partial<DemandeCarburantFilter>;
}

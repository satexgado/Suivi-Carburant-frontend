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

export interface DemandeCarburant {
  id: number;
  date: string;
  vehicleId?: number;
  matricule: string;
  chauffeurId?: number;
  chauffeur: string;
  regionId: number;
  region?: string;
  siteId: number;
  site?: string;
  projetId: number;
  projet?: string;
  motif: string;
  kmAvant: number;
  kmAParcourir: number | null;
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
  responsableId?: number;
  responsableName?: string;
  decidedAt?: string;
  createdBy: number;
  createdAt: string;
  updatedAt: string;
  /** Present when eager-loaded (index/show) — see DemandeCarburantResource. */
  anomalies?: Anomalie[];
  /** Dynamic document attachments (non-locked DocumentType entries) — see plan addendum 9, part B. */
  documents?: DemandeCarburantDocument[];
  /** Only present on the show() response — the prior km_avant reading for this matricule, if any. See DemandeCarburantController::show(). */
  previousKm?: number | null;
}

export interface DemandeCarburantPayload {
  date: string;
  matricule: string;
  chauffeur: string;
  regionId: number;
  siteId: number;
  projetId: number;
  motif: string;
  kmAvant: number;
  kmAParcourir: number;
  montant: number;
  typeCarburant?: TypeCarburant;
  photoCompteur?: File;
  photoFacture?: File;
  documents?: { documentTypeId: number; file: File }[];
}

export interface RejectDemandePayload {
  motifRejet: string;
  precision?: string;
}

/** Mirrors backend App\Enums\RejectionReason — kept in sync manually, same caveat as AnomalyType. */
export const REJECTION_REASONS: { value: string; label: string }[] = [
  { value: 'piece_manquante', label: 'Pièce manquante ou illisible' },
  { value: 'kilometrage_incorrect', label: 'Kilométrage incorrect' },
  { value: 'montant_hors_plafond', label: 'Montant hors plafond' },
  { value: 'motif_non_justifie', label: 'Motif non justifié' },
  { value: 'doublon', label: 'Doublon' },
];

export interface DemandeCarburantFilter extends BaseFilter {
  statut?: StatutDemande;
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
  date_from?: string;
  date_to?: string;
}

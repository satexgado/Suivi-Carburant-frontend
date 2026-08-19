import { BaseFilter } from '../common/base-filter.model';
import { Anomalie } from './anomalie.model';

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
  domaineActiviteId: number;
  domaineActivite?: string;
  motif: string;
  kmAvant: number;
  montant: number;
  litres: number;
  photoCompteurFichierId?: number;
  photoFactureFichierId?: number;
  statut: StatutDemande;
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
  domaineActiviteId: number;
  motif: string;
  kmAvant: number;
  montant: number;
  litres: number;
  photoCompteur?: File;
  photoFacture?: File;
  documents?: { documentTypeId: number; file: File }[];
}

export interface DemandeCarburantFilter extends BaseFilter {
  statut?: StatutDemande;
  region_id?: number;
  site_id?: number;
  domaine_activite_id?: number;
  motif?: string;
  vehicle_id?: number;
  chauffeur_id?: number;
  sans_vehicule?: boolean;
  sans_chauffeur?: boolean;
  date_from?: string;
  date_to?: string;
}

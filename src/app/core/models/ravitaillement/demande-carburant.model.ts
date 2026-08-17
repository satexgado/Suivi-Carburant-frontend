import { BaseFilter } from '../common/base-filter.model';
import { Anomalie } from './anomalie.model';

export enum StatutDemande {
  EnAttente = 'en_attente',
  Valide = 'validé',
  Rejete = 'rejeté',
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
  /** Only present on the show() response — the prior km_avant reading for this matricule, if any. See DemandeCarburantController::show(). */
  previousKm?: number | null;
}

export interface DemandeCarburantPayload {
  date: string;
  matricule: string;
  chauffeur: string;
  regionId: number;
  siteId: number;
  motif: string;
  kmAvant: number;
  montant: number;
  litres: number;
  photoCompteur?: File;
  photoFacture?: File;
}

export interface DemandeCarburantFilter extends BaseFilter {
  statut?: StatutDemande;
  region_id?: number;
  site_id?: number;
  motif?: string;
  vehicle_id?: number;
  date_from?: string;
  date_to?: string;
}

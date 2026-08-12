import { BaseFilter } from '../common/base-filter.model';

/**
 * Where a file is used — either a piece on a dossier (dossierDocumentId/dossierId/
 * dossierReference/statut present) or attached directly to a vehicle from the
 * Portail client (vehicleId/vehicleLabel present, no dossier at all — see
 * VehicleDocument server-side).
 */
export interface FichierUsage {
  dossierDocumentId?: number;
  dossierId?: number;
  dossierReference?: string;
  documentTypeId?: number;
  documentTypeLabel?: string;
  statut?: string;
  vehicleId?: number;
  vehicleLabel?: string;
  /** Just the plate — vehicleLabel already bundles marque+modele+plate. */
  vehiclePlate?: string;
  /** Present only when the vehicle's titulaire differs from its managing client (see Vehicle.titulaire). */
  titulaireId?: number;
  titulaireLabel?: string;
  dateExpiration?: string | null;
}

/** A client-scoped library entry — one physical file, possibly attached to several dossiers (see Fichier::dossierDocuments server-side). */
export interface Fichier {
  id: number;
  clientId: number;
  /** Present when the client relation is eager-loaded (staff library list/detail — absent on the portal, which is already scoped to one client). */
  clientNom?: string;
  nomOriginal: string;
  mimeType: string;
  taille: number;
  createdAt: string;
  usagesCount: number;
  /** Present on the staff detail view (FichierController::show) and on the portal list (PortalFichierController::index) — absent on the staff list, which only needs the count badge. */
  usages?: FichierUsage[];
}

export interface FichierFilter extends BaseFilter {
  client_id?: number;
  mime_family?: 'image' | 'pdf' | 'autre';
  document_type_id?: number;
  vehicle_id?: number;
}

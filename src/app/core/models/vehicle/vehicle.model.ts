export enum VehicleType {
  Vp = 'vp',
  Utilitaire = 'utilitaire',
  Moto = 'moto',
}

/**
 * One of the 3 "verrouillé" (échéance) document types for this vehicle —
 * carte grise, contrôle technique, assurance. `dateExpiration`/`source` are
 * both null when nothing is on record yet. See
 * PortalVehicleController::attachEcheances() server-side.
 */
export interface VehicleEcheance {
  documentTypeId: number;
  documentTypeLabel: string;
  dateExpiration: string | null;
  /** 'dossier' = derived from a validated démarche document; 'direct' = attached straight to the vehicle from the Portail. */
  source: 'dossier' | 'direct' | null;
  /** Only set when source === 'dossier' — lets "Renouveler" prefill /portal/demande with the dossier that produced this date. */
  dossierId: number | null;
  processTemplateId: number | null;
}

export interface Vehicle {
  id: number;
  clientId: number;
  /** The vehicle's legal owner — distinct from clientId, the managing client (see Titulaire). */
  titulaireId?: number;
  immatriculation?: string;
  vin?: string;
  marque: string;
  modele: string;
  dateMiseEnCirculation?: string;
  type: VehicleType;
  createdAt: string;
  updatedAt: string;
  /** Present only on list responses (see VehicleController@index). */
  dossiersCount?: number;
  /** Present only on list responses, eager-loaded server-side (see VehicleController@index). */
  client?: { id: number; displayName: string };
  /** Present only when eager-loaded (show/store) — see VehicleResource. */
  titulaire?: { id: number; clientId?: number; displayName: string };
  /** Present only on Portail client responses (see PortalVehicleController). */
  echeances?: VehicleEcheance[];
}

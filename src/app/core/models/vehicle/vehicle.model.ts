export interface Vehicle {
  id: number;
  immatriculation?: string;
  vin?: string;
  marque: string;
  modele: string;
  dateMiseEnCirculation?: string;
  type: string;
  actif: boolean;
  createdAt: string;
  updatedAt: string;
  /** Present only on list/detail responses (see VehicleController@index/@show). */
  demandesCarburantCount?: number;
}

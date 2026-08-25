export enum TypeCarburant {
  Essence = 'essence',
  Gasoil = 'gasoil',
}

export interface Vehicle {
  id: number;
  immatriculation?: string;
  vin?: string;
  marque: string;
  modele: string;
  dateMiseEnCirculation?: string;
  type: string;
  typeCarburant: TypeCarburant;
  actif: boolean;
  createdAt: string;
  updatedAt: string;
  /** Present only on list/detail responses (see VehicleController@index/@show). */
  demandesCarburantCount?: number;
}

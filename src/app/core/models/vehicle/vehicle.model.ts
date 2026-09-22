export enum TypeCarburant {
  Essence = 'essence',
  Gasoil = 'gasoil',
}

export interface Vehicle {
  id: number;
  immatriculation?: string;
  puissance?: number;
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

/** "Fiche de consommation" aggregate — see VehicleController::consumption(). */
export interface VehicleConsumptionMonth {
  month: string;
  litres: number;
  montant: number;
  demandesCount: number;
}

export interface VehicleConsumption {
  totalLitres: number;
  totalMontant: number;
  demandesCount: number;
  anomaliesCount: number;
  byMonth: VehicleConsumptionMonth[];
}

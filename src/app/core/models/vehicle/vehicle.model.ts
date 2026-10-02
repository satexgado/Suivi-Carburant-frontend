export enum TypeCarburant {
  Essence = 'essence',
  Gasoil = 'gasoil',
}

export const TYPE_CARBURANT_LABELS: Record<TypeCarburant, string> = {
  [TypeCarburant.Essence]: 'Essence',
  [TypeCarburant.Gasoil]: 'Gasoil',
};

/** « Essence » / « Gasoil » for the raw enum value; any other value (e.g. the server's « Non renseigné ») is returned as is. */
export function typeCarburantLabel(value: string): string {
  return TYPE_CARBURANT_LABELS[value as TypeCarburant] ?? value;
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
  /** Present only when the list was requested with with_usage=1 (table view, T8). */
  derniereDemandeDate?: string | null;
  consommationMoyenne?: number | null;
  anomalies30j?: number;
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

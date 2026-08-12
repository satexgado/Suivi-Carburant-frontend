export interface TarifResolutionSpecifique {
  id: number;
  montant: number;
  dateEffet: string;
}

export interface TarifResolution {
  montantBase: number | null;
  tarifSpecifique: TarifResolutionSpecifique | null;
}

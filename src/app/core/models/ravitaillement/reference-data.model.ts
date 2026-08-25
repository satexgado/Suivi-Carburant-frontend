export interface ReferenceDataOption {
  id: number;
  nom: string;
}

/** Non-locked, active DocumentType — the Saisie form renders one optional upload field per entry. See ReferenceDataController::index(). */
export interface DocumentTypeDynamique {
  id: number;
  code: string;
  label: string;
  obligatoire: boolean;
  extensionsAutorisees: string[];
  tailleMaxMo: number;
}

export interface ReferenceData {
  regions: ReferenceDataOption[];
  sitesByRegion: Record<number, ReferenceDataOption[]>;
  motifs: ReferenceDataOption[];
  projets: ReferenceDataOption[];
  documentTypesDynamiques: DocumentTypeDynamique[];
  plafondMontant: number;
  consoMaxFallback: number;
  prixLitreEssence: number;
  prixLitreGasoil: number;
}

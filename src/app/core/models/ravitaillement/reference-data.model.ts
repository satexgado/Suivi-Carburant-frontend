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

/** Admin setting of one of the 2 fixed photo slots (compteur, facture) — whether the Saisie asks for it, and whether it is required. */
export interface PhotoFixeSetting {
  obligatoire: boolean;
  actif: boolean;
}

export interface ReferenceData {
  regions: ReferenceDataOption[];
  sitesByRegion: Record<number, ReferenceDataOption[]>;
  motifs: ReferenceDataOption[];
  projets: ReferenceDataOption[];
  documentTypesDynamiques: DocumentTypeDynamique[];
  /** Absent from an older server answer: the form then keeps its historical behaviour (both photos asked and required). */
  photosFixes?: { photo_compteur: PhotoFixeSetting; photo_facture: PhotoFixeSetting };
  plafondMontant: number;
  consoMaxFallback: number;
  prixLitreEssence: number;
  prixLitreGasoil: number;
}

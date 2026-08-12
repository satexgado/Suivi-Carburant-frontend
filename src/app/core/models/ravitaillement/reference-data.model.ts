export interface ReferenceDataOption {
  id: number;
  nom: string;
}

export interface ReferenceData {
  regions: ReferenceDataOption[];
  sitesByRegion: Record<number, ReferenceDataOption[]>;
  motifs: ReferenceDataOption[];
  plafondMontant: number;
  consoMaxFallback: number;
}

/** A vehicle / chauffeur record a free-text matricule / name could be linked to. `detail` = marque + modèle, or the chauffeur's site. */
export interface RegularisationTarget {
  id: number;
  label: string;
  detail: string | null;
}

export type RegularisationKind = 'vehicle' | 'chauffeur';

/** One typed value (shared by `demandeCount` unlinked demandes) with the single record that clearly matches it. */
export interface RegularisationSure {
  kind: RegularisationKind;
  value: string;
  demandeCount: number;
  target: RegularisationTarget;
  reason: string;
}

/** One typed value several records could fit: the user picks. */
export interface RegularisationAmbiguous {
  kind: RegularisationKind;
  value: string;
  demandeCount: number;
  candidates: (RegularisationTarget & { reason: string; vehicles?: string[] })[];
}

/** GET /demandes-carburant/regularisation. */
export interface RegularisationProposals {
  sure: RegularisationSure[];
  ambiguous: RegularisationAmbiguous[];
  /** Typed values with no plausible record at all. */
  unmatched: number;
}

export interface RegularisationLink {
  kind: RegularisationKind;
  value: string;
  targetId: number;
  /** The demandes kept on the confirmation screen; absent = every unlinked demande typed this way. */
  demandeIds?: number[];
}

export interface RegularisationPreviewDemande {
  id: number;
  date: string;
  matricule: string;
  site: string | null;
  montant: number | null;
}

/** POST /demandes-carburant/regularisation/preview. */
export interface RegularisationPreview {
  groups: { kind: RegularisationKind; value: string; demandes: RegularisationPreviewDemande[] }[];
}

/** POST /demandes-carburant/regularisation/apply. */
export interface RegularisationResult {
  linkedGroups: number;
  updatedDemandes: number;
}

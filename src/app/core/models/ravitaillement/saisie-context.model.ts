/** A value the Saisie form may pre-select, with how clearly it stands out in the history (see SaisieContextBuilder). */
export interface SaisieSuggestion<T> {
  value: T;
  confidence: 'high' | 'medium';
}

interface Ranked {
  count: number;
  lastDate: string | null;
  /** Part of the recency-weighted total (0..1). */
  share: number;
}

/** GET /demandes-carburant/context — what history says about a matricule or a chauffeur, plus the user's own last demande. */
export interface SaisieContext {
  vehicle: { matricule: string; total: number; lastDate: string | null; lastKm: number; lastMontant: number; typicalMontant: number | null } | null;
  chauffeur: { nom: string; total: number } | null;
  /** Who drove this vehicle, most probable first (matricule lookups). */
  chauffeurs: (Ranked & { id: number | null; nom: string })[];
  /** A chauffeur's usual vehicles (chauffeur lookups). */
  vehicles: (Ranked & { matricule: string })[];
  sites: (Ranked & { id: number; nom: string | null; regionId: number; regionNom: string | null })[];
  regions: (Ranked & { id: number })[];
  projets: (Ranked & { id: number })[];
  motifs: (Ranked & { nom: string })[];
  suggested: {
    chauffeur?: SaisieSuggestion<string> & { id: number | null };
    siteId?: SaisieSuggestion<number>;
    regionId?: SaisieSuggestion<number>;
    projetId?: SaisieSuggestion<number>;
    motif?: SaisieSuggestion<string>;
  };
  /** The current user's own last demande. */
  mine: { siteId: number; siteNom: string | null; regionId: number; regionNom: string | null; projetId: number; motif: string; chauffeur: string; duJour: boolean } | null;
}

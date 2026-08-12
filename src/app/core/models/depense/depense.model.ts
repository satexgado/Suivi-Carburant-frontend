export interface Depense {
  id: number;
  dossierId: number;
  montant: number;
  dateDepense: string;
  libelle: string;
  createdAt: string;
}

export interface DepensePayload {
  montant: number;
  dateDepense: string;
  libelle: string;
}

/** One suggestion option — montant is an extension the shared ds-searchable-select
 * component ignores (it only reads id/label), used here for the amount pre-fill. */
export interface DepenseSuggestionOption {
  id: string;
  label: string;
  montant: number;
}

export interface DepenseSuggestions {
  recents: DepenseSuggestionOption[];
  frequents: DepenseSuggestionOption[];
  teamRecents: DepenseSuggestionOption[];
}

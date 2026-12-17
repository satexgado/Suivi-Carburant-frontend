export type ModeSuivi = 'unite' | 'quantite';

/** An article of the catalogue of the module « Achats et matériel » (label-only: no price here). */
export interface AchatArticle {
  id: number;
  code: string;
  nom: string;
  categorieId: number;
  categorie?: string;
  unite: string;
  modeSuivi: ModeSuivi;
  actif: boolean;
  /** Number of requests that name this article (the catalogue list). */
  utiliseDans?: number;
}

/** A name typed freely in requests, waiting to be linked to an article of the catalogue. */
export interface NomARattacher {
  libelle: string;
  /** Null for a new article: the requester no longer chooses it, the administrator sets it when linking / creating. */
  modeSuivi: ModeSuivi | null;
  unite: string;
  lignes: number;
  demandes: number;
}

export interface AchatCategorie {
  id: number;
  nom: string;
  articlesCount: number;
}

export interface AchatArticleOptions {
  categories: { id: number; nom: string }[];
  unites: string[];
  modesSuivi: { value: ModeSuivi; label: string }[];
}

export interface AchatArticleInput {
  nom: string;
  categorieId: number;
  unite: string;
  modeSuivi?: ModeSuivi;
  actif?: boolean;
}

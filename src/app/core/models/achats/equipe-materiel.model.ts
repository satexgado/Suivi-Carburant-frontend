import { GarantieMateriel, MouvementType, SiteOption } from './materiel.model';

/** « Matériel par équipe »: what the members of the teams I lead hold. Names, states, quantities, projects — nothing internal. */
export interface EquipeFilters {
  equipeId?: number | null;
  projetId?: number | null;
  surveiller?: boolean;
  /** Screen only (a name typed in the search box, an article picked): the PDF follows the three filters above. */
  recherche?: string;
  articleCle?: string | null;
}

export interface EquipeRef {
  id: number;
  nom: string;
  membreIds: number[];
}

export interface EquipePersonneMateriel {
  id: number;
  name: string;
  role: string;
  equipeIds: number[];
}

export interface PieceEquipe {
  id: number;
  code: string;
  libelle: string;
  articleCode: string | null;
  projet: { id: number; nom: string } | null;
  detenteurId: number;
  detenteur: { id: number; name: string } | null;
  recuLe: string | null;
  garantieJusquAu: string | null;
  etat: 'bon' | 'moyen' | 'mauvais';
  etatLabel: string;
  statut: 'en_service' | 'reparation' | string;
  garantie: GarantieMateriel | null;
  mouvementEnAttente: { id: number; type: MouvementType; vers: string | null; enRetard: boolean } | null;
  can: {
    signalerEtat: boolean;
    envoyerEnReparation: boolean;
    modifierGarantie: boolean;
    reaffecter: boolean;
    recuperer: boolean;
    /** La fiche complète n'est lisible qu'avec une permission de vue générale. */
    voirFiche: boolean;
  };
}

export interface ConsommableEquipe {
  id: number;
  personneId: number;
  libelle: string;
  unite: string;
  quantite: number;
  projet: { id: number; nom: string } | null;
  can: { declarer: boolean };
}

export interface ProposeEquipe {
  id: number;
  type: MouvementType;
  libelle: string;
  quantite: number | null;
  versId: number;
  depuis: string;
  enRetard: boolean;
  /** `materiel:gerer` (or full access) may answer in the place of the person. */
  peutRepondre: boolean;
  projet: string | null;
}

export interface EquipeMateriel {
  equipes: EquipeRef[];
  personnes: EquipePersonneMateriel[];
  projets: { id: number; nom: string }[];
  /** The list offered by « Déclarer une utilisation ». */
  sites: SiteOption[];
  pieces: PieceEquipe[];
  consommables: ConsommableEquipe[];
  proposes: ProposeEquipe[];
}

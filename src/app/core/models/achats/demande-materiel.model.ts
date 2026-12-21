export type DemandeStatut = 'en_attente' | 'validee' | 'rejetee' | 'en_approvisionnement' | 'cloturee';
export type DemandeEtape = 'besoin_a_valider' | 'prix_a_estimer' | 'prix_a_valider' | 'renvoyee';
export type Urgence = 'normale' | 'urgente' | 'bloquant';
export type LivraisonStatut = 'en_attente' | 'partiel' | 'livre' | 'non_livre';

/** One go of a (partial) delivery: what arrived, in which state. A cancelled one stays in the list, flagged. */
export interface ReceptionLigne {
  id: number;
  date: string;
  quantite: number;
  bon: number;
  moyen: number;
  mauvais: number;
  note: string | null;
  auteur: string | null;
  annulee: boolean;
}

export const URGENCE_LABELS: Record<Urgence, string> = { normale: 'Normale', urgente: 'Urgente', bloquant: 'Bloquante' };

export interface LigneDemande {
  id: number;
  articleId: number | null;
  articleCode: string | null;
  libelle: string;
  quantite: number;
  unite: string;
  /** Null for a new (free-typed) article until an administrator links it to the catalogue. */
  modeSuivi: 'unite' | 'quantite' | null;
  nouvelArticle: boolean;
  photoFichierId: number | null;
  livraison: LivraisonStatut;
  livreLe: string | null;
  motifNonLivre: string | null;
  resteOuvert: boolean;
  /** Sum of the receptions that are not cancelled. */
  quantiteRecue: number;
  /** « livré » with less than ordered: the remainder was given up (the reason is `motifNonLivre`). */
  resteAbandonne: boolean;
  receptions: ReceptionLigne[];
  /** Present only for who holds `materiel:prix`. */
  prixEstime?: number | null;
  /** While the request waits for its estimate: the last real price paid for this article. */
  prixReference?: { prix: number; date: string; fournisseur: string | null } | null;
  fournisseur?: string | null;
  prixReel?: number | null;
}

export type JustificatifType = 'bon_commande' | 'facture';

/** The purchase order or a supplier invoice. A replaced purchase order stays listed, archived. */
export interface JustificatifDemande {
  id: number;
  type: JustificatifType;
  typeLabel: string;
  fichierId: number;
  nom: string | null;
  mimeType: string | null;
  taille: number | null;
  ajouteLe: string | null;
  archive: boolean;
}

export interface EvenementDemande {
  id: number;
  type: string;
  label: string;
  auteur: string | null;
  /** Role label of the author (« Achat »), read live — context only. */
  auteurRole?: string | null;
  commentaire: string | null;
  donnees: Record<string, unknown> | null;
  createdAt: string;
}

export interface PieceJointeDemande {
  id: number;
  fichierId: number;
  nom: string | null;
  mimeType: string | null;
  taille: number | null;
}

/** What the caller may do now on this request — computed by the server (policy + state), never re-derived here. */
export interface DemandeActions {
  decideBesoin: boolean;
  estimer: boolean;
  decidePrix: boolean;
  approvisionner: boolean;
  cloturer: boolean;
}

export interface DemandeMateriel {
  id: number;
  numero: string;
  objet: string;
  projet: { id: number; nom: string } | null;
  site: { id: number; nom: string } | null;
  dateSouhaitee: string | null;
  urgence: Urgence;
  justification: string;
  statut: DemandeStatut;
  statutLabel: string;
  etape: DemandeEtape | null;
  etapeLabel: string | null;
  demandeur: string | null;
  demandeurId: number | null;
  demandeurRole?: string | null;
  createdAt: string;
  updatedAt: string;
  /** When the request last moved (last history entry): how long it has been at its current step. */
  derniereActionAt?: string;
  decisionCommentaire: string | null;
  precisionDemandee: string | null;
  commandeLe: string | null;
  clotureeLe: string | null;
  enRetard: boolean;
  nbLignes: number;
  livraison: { livrees: number; partielles: number; total: number };
  lignes: LigneDemande[];
  can: DemandeActions;
  totalEstime?: number | null;
  totalReel?: number | null;
  /** Money side, only for who holds `materiel:prix`. */
  commande?: { numero: string | null; fournisseur: string | null; date: string | null };
  facture?: { numero: string | null; date: string | null };
  /** In progress or closed with no supplier invoice attached: a warning, never a block. */
  factureManquante?: boolean;
  justificatifs?: JustificatifDemande[];
  ecartPourcent?: number | null;
  piecesJointes?: PieceJointeDemande[];
  evenements?: EvenementDemande[];
}

export interface DemandeOptions {
  projets: { id: number; nom: string }[];
  sites: { id: number; nom: string; region: string }[];
  articles: { id: number; code: string; nom: string; categorie: string | null; unite: string; modeSuivi: 'unite' | 'quantite' }[];
  unites: string[];
  urgences: Urgence[];
}

export type FileTraitement = 'a_estimer' | 'a_valider' | 'a_approvisionner' | 'a_livrer';

export interface DemandeFilters {
  search?: string;
  statut?: string;
  etape?: string;
  projet_id?: number | '';
  mine?: boolean;
  from?: string;
  to?: string;
  /** One queue of « Traitement », or `toutes` = every queue the caller may act on. */
  file?: FileTraitement | 'toutes';
  urgence?: Urgence | '';
  sort?: string;
  direction?: 'asc' | 'desc';
  page?: number;
  per_page?: number;
}

export interface DemandeListResponse {
  data: DemandeMateriel[];
  meta: { current_page: number; last_page: number; per_page: number; total: number };
  counts: Partial<Record<DemandeStatut, number>>;
  projets: { id: number; nom: string }[];
}

export interface TraitementCompteurs {
  files: Partial<Record<FileTraitement, number>>;
  total: number;
}

/** A named set of filters of « Demandes de matériel », saved by the user (workspacePreferences.achatsDemandesSavedViews).
 * Same idea as the Historique's saved views; the built-in tabs (Toutes, Mes demandes, one per status) are not persisted. */
export interface DemandeMaterielSavedView {
  id: string;
  label: string;
  filters: { statut?: string; search?: string; projet_id?: number; mine?: boolean; from?: string; to?: string };
}

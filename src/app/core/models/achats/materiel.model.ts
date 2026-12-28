import { PaginationMeta } from '../common/pagination.model';
export type MaterielEtat = 'bon' | 'moyen' | 'mauvais';
export type MaterielStatut = 'en_service' | 'reparation' | 'hors_service';
export type MouvementType = 'reception' | 'remise' | 'transfert' | 'retour_stock' | 'etat' | 'sortie' | 'annulation' | 'reparation_debut' | 'reparation_fin' | 'entree_parc' | 'utilisation' | 'perte' | 'recuperation';
export type MouvementStatut = 'en_attente' | 'accepte' | 'refuse' | 'annule';

export interface Mouvement {
  id: number;
  type: MouvementType;
  typeLabel: string;
  materielId: number | null;
  materielCode: string | null;
  stockId: number | null;
  libelle: string;
  quantite: number | null;
  de: string | null;
  deId: number | null;
  vers: string | null;
  versId: number | null;
  statut: MouvementStatut;
  etat: MaterielEtat | null;
  motif: string | null;
  note: string | null;
  auteur: string | null;
  auteurId: number | null;
  /** Role label of the author (« Chef de projet »), a context line of the journal. */
  auteurRole?: string | null;
  /** A transfer left unanswered for 48 hours — computed by the server. */
  enRetard: boolean;
  sansAccord?: boolean;
  createdAt: string;
  reponduLe: string | null;
  fichiers: { id: number }[];
  /** Only on the offers I made and nobody answered: the label of the receiver's role. */
  versRole?: string | null;
  /** Only on the offers waiting for me: the state and the project of what is offered. */
  etatPiece?: MaterielEtat | null;
  etatPieceLabel?: string | null;
  projet?: string | null;
}

/** The warranty of a piece (absent when no end date is known). `bientot` = ends within 30 days. */
export interface GarantieMateriel {
  statut: 'sous_garantie' | 'expiree';
  joursRestants: number;
  bientot: boolean;
}

/** The stay at the repairer in progress. */
export interface ReparationEnCours {
  motif: string;
  prestataire: string | null;
  retourPrevu: string | null;
  sousGarantie: boolean;
  depuis: string;
  enRetard: boolean;
}

/** One stay at the repairer, finished or not (the history of a piece). `cout` only comes with `materiel:prix`. */
export interface ReparationHistorique {
  id: number;
  motif: string;
  prestataire?: string | null;
  sousGarantie: boolean;
  depuis: string;
  retourPrevu?: string | null;
  retourLe?: string | null;
  issue?: 'reparee' | 'irreparable' | null;
  etatRetour?: MaterielEtat | null;
  note?: string | null;
  auteur?: string | null;
  cout?: number | null;
}

export interface Materiel {
  id: number;
  code: string;
  libelle: string;
  articleCode: string | null;
  categorie: string | null;
  serie: string | null;
  recuLe: string;
  projet: { id: number; nom: string } | null;
  detenteur: { id: number; name: string } | null;
  enStock: boolean;
  etat: MaterielEtat;
  etatLabel: string;
  statut: MaterielStatut;
  statutLabel?: string;
  garantieJusquAu?: string | null;
  garantie?: GarantieMateriel | null;
  reparation?: ReparationEnCours | null;
  /** Only on the file of a piece. */
  reparations?: ReparationHistorique[];
  sortieMotif: string | null;
  sortieLe: string | null;
  demande: { id: number; numero: string } | null;
  mouvementEnAttente: { id: number; type: MouvementType; de: string | null; vers: string | null; depuis: string; enRetard: boolean } | null;
  /** The latest line of the journal. */
  dernierMouvement: { type: MouvementType; typeLabel: string; at: string; /** Who the piece came from (only in « Mon matériel »). */ de?: string | null } | null;
  /** Only present with `materiel:prix`. */
  prixAchat?: number | null;
  can: { transferer: boolean; remettre: boolean; signalerEtat: boolean; sortir: boolean; demanderRemplacement: boolean; envoyerEnReparation?: boolean; retirer?: boolean; retourReparation?: boolean; modifierGarantie?: boolean; repondre?: boolean };
  /** Only on the file of a piece. */
  mouvements?: Mouvement[];
}

export interface StockLigne {
  id: number;
  libelle: string;
  unite: string;
  quantite: number;
  projet: { id: number; nom: string } | null;
  detenteur: { id: number; name: string } | null;
  enStock: boolean;
  /** Catalogue article code; null for a line typed freely. */
  code: string | null;
  can?: { remettre: boolean; transferer: boolean; retourner: boolean; utiliser: boolean };
}

export interface MonMateriel {
  pieces: Materiel[];
  /** Pieces I handed over and that are still with the person who got them (only for who may report a state). */
  stocks: StockLigne[];
  /** The sites offered by « Déclarer une utilisation ». */
  sites?: SiteOption[];
  entrants: Mouvement[];
  sortants: Mouvement[];
}

export interface InventaireResponse {
  data: Materiel[];
  stocks: StockLigne[];
  projets: { id: number; nom: string }[];
  /** Who holds something right now (options of the holder filter). */
  detenteurs: Destinataire[];
  /** Every movement nobody answered, and the sites of a use: only for who manages the equipment. */
  enAttente?: (Mouvement & { projet: string | null })[];
  sites?: SiteOption[];
  meta: PaginationMeta;
}

export interface InventaireFilters {
  search?: string;
  statut?: '' | 'actif' | MaterielStatut;
  /** Warranty still running, ending within 30 days, or over. */
  garantie?: '' | 'sous_garantie' | 'bientot' | 'expiree';
  etat?: '' | MaterielEtat;
  projet_id?: number | '';
  article_id?: number;
  region_id?: number | '';
  categorie_id?: number | '';
  /** `stock` or a user id. */
  detenteur?: string;
  /** Only the pieces whose hand-over has been unanswered for 48 hours. */
  sans_reponse?: boolean | '';
  page?: number;
  per_page?: number;
}

export interface TableauMateriel {
  parc: { enService: number; horsService: number; enStock: number; chezDesPersonnes: number; mauvaisEtat: number; enReparation?: number; garantieBientotFinie?: number };
  mouvements: { enAttente: number; enRetard: number };
  demandes: { enAttente: number; validees: number; enApprovisionnement: number; cloturees: number; rejetees: number };
  parProjet: { id: number; nom: string; pieces: number }[];
  /** Only with `materiel:prix`. */
  valeurParc?: number;
}

export interface Destinataire {
  id: number;
  name: string;
  /** Label of the person's role (« Technicien »…), only on the recipients list. */
  role?: string;
}

/** « Matériel par projet »: the summary of one project (left list) and the detail of the chosen one. */
export interface ProjetMaterielResume {
  id: number;
  nom: string;
  pieces: number;
  sites: number;
  detenteurs: number;
  etats: { bon: number; moyen: number; mauvais: number };
  mauvais: number;
  transferts: number;
  /** Only with `materiel:prix`. */
  valeur: number | null;
}

export interface PersonneMateriel {
  id: number;
  name: string;
  role: string | null;
}

export interface PieceParProjet {
  id: number;
  code: string;
  libelle: string;
  etat: MaterielEtat;
  enAttente: boolean;
  /** Who the pending transfer is offered to. */
  transfertVers: string | null;
  site: { id: number; nom: string; region: string | null } | null;
  detenteur: PersonneMateriel | null;
}

export interface StockParProjet {
  id: number;
  libelle: string;
  unite: string;
  quantite: number;
  enAttente: boolean;
  detenteur: PersonneMateriel | null;
}

export interface MaterielParProjet {
  projets: ProjetMaterielResume[];
  detail: { projet: ProjetMaterielResume; pieces: PieceParProjet[]; stocks: StockParProjet[] } | null;
  prixVisibles: boolean;
}

/** « Matériel par article »: the left list, then the detail of the chosen article. */
export interface ArticleStock {
  id: number;
  code: string;
  nom: string;
  categorie: string | null;
  unite: string;
  modeSuivi: 'unite' | 'quantite';
  /** Pieces for a per-unit article, total quantity for a consumable. */
  quantite: number;
  mauvais: number;
}

export interface RepartitionProjet {
  projetId: number | null;
  projet: string | null;
  total: number;
  bon: number;
  moyen: number;
  mauvais: number;
  enStock: number;
}

export interface PieceArticle {
  id: number;
  code: string;
  etat: MaterielEtat;
  enStock: boolean;
  detenteur: { id: number; name: string } | null;
  projet: { id: number; nom: string } | null;
  site: string | null;
  transfertVers: string | null;
  enAttente: boolean;
  dernierMouvement: { typeLabel: string; at: string } | null;
}

export interface StockArticle {
  id: number;
  quantite: number;
  unite: string;
  projet: { id: number; nom: string } | null;
  detenteur: { id: number; name: string } | null;
}

export interface ReceptionArticle {
  date: string | null;
  quantite: number;
  projet: string | null;
  demande: { id: number; numero: string } | null;
  montant: number | null;
}

export interface DetailArticle {
  id: number;
  code: string;
  nom: string;
  categorie: string | null;
  unite: string;
  modeSuivi: 'unite' | 'quantite';
  dejaDemande: { id: number; numero: string; quantite: number; projet: string | null; etape: string | null } | null;
  resume: { pieces: number; chezTechnicien: number; enStock: number; transferts: number; mauvais: number; valeur: number | null; perdu?: number };
  repartition: RepartitionProjet[];
  pieces: PieceArticle[];
  stocks: StockArticle[];
  receptions: ReceptionArticle[];
}

export interface MaterielParArticle {
  articles: ArticleStock[];
  detail: DetailArticle | null;
  prixVisibles: boolean;
}

/** « Projets × catégories »: the heat map of the pieces followed one by one. */
export interface ArticleCellule {
  /** The catalogue article; null for a piece typed freely (then listed by its name). */
  id: number | null;
  nom: string;
  total: number;
  bon: number;
  moyen: number;
  mauvais: number;
  enStock: number;
}

export interface Cellule {
  pieces: number;
  /** Only with `materiel:prix`. */
  valeur: number | null;
  mauvais: number;
  articles: ArticleCellule[];
}

export interface LigneProjetCategorie {
  id: number;
  nom: string | null;
  sites: number;
  detenteurs: number;
  cells: Record<string, Cellule>;
  total: Cellule;
}

export interface ProjetsCategories {
  regions: { id: number; nom: string }[];
  categories: { nom: string; id: number | null }[];
  projets: LigneProjetCategorie[];
  totalCategories: Record<string, Cellule>;
  total: Cellule;
  remarques: { ton: 'info' | 'danger' | 'warning'; texte: string }[];
  prixVisibles: boolean;
}

/** « Tableau de bord achats » (`materiel:prix` + sight of every request). */
export interface LigneCommandee {
  ligneId: number;
  demandeId: number;
  numero: string;
  date: string;
  projet: string | null;
  article: string;
  quantite: number;
  unite: string;
  prixUnitaire: number | null;
  total: number | null;
}

export interface DashboardAchats {
  /** « Détail des achats commandés »: `lignes` add up to `total`, `horsTotal` are orders missing a price. */
  detail: { total: number; lignes: LigneCommandee[]; horsTotal: LigneCommandee[] };
  periode: { from: string | null; to: string | null };
  projets: { id: number; nom: string }[];
  kpis: {
    achatsReels: { montant: number; demandes: number; ecartPct: number | null; ecartMontant: number };
    besoinAValider: { demandes: number; plusAncienneJours: number | null };
    prixAValider: { demandes: number; estime: number };
    valideNonAchete: { montant: number; demandes: number };
    nonLivres: { articles: number; commandes: number; pct: number | null };
    valeurParc: { montant: number; pieces: number };
  };
  mois: { mois: string; label: string; reel: number; valide: number }[];
  parProjet: { projet: string | null; montant: number; part: number; demandes: number; ecartPct: number | null }[];
  delais: {
    etapes: { cle: string; label: string; jours: number | null }[];
    total: number;
    renvoyees: { demandes: number; sur: number; pct: number | null };
  };
  enRetard: { total: number; demandes: { id: number; numero: string; objet: string; projet: string | null; statut: string; retardJours: number }[] };
}

// ---- « Ajouter du matériel existant » ----

export type LigneParcStatut = 'pret' | 'a_rattacher' | 'a_corriger';

/** One checked line of the file (the server resolved the ids; the screen only chooses a category for a new article). */
export interface LigneParc {
  ligne: number;
  libelle: string | null;
  articleId: number | null;
  articleCode: string | null;
  nouvelArticle: boolean;
  categorieId: number | null;
  modeSuivi: 'unite' | 'quantite';
  unite: string;
  quantite: number | null;
  projetId: number | null;
  projetNom: string | null;
  detenteurId: number | null;
  detenteurNom: string | null;
  etat: MaterielEtat | null;
  acquisition: string | null;
  acquisitionPrecision: 'mois' | 'jour' | null;
  garantie: string | null;
  prix: number | null;
  series: string[];
  statut: LigneParcStatut;
  message: string | null;
  codeSaisi?: string | null;
  projetSaisi?: string | null;
  detenteurSaisi?: string | null;
}

export interface VerificationParc {
  lignes: LigneParc[];
  categories: { id: number; nom: string }[];
}

/** What is sent to create the lines (a checked line, or one typed by hand). */
export type LigneParcEnvoi = Partial<Omit<LigneParc, 'ligne' | 'statut' | 'message' | 'articleCode' | 'projetNom' | 'detenteurNom'>>;

export interface OptionsParc {
  articles: { id: number; code: string; nom: string; unite: string; modeSuivi: 'unite' | 'quantite' }[];
  categories: { id: number; nom: string }[];
  projets: { id: number; nom: string }[];
  detenteurs: { id: number; name: string }[];
}

export interface ResultatParc {
  pieces: number;
  stocks: number;
  ajouts: { libelle: string; quantite: number; projet: string; detenteur: string | null; codes: string[] }[];
}

export interface AjoutDuJour {
  libelle: string;
  quantite: number;
  premier: string | null;
  dernier: string | null;
  lieu: string;
}

/** A site offered by « Déclarer une utilisation » (a name and its region: nothing else). */
export interface SiteOption {
  id: number;
  nom: string;
  region: string;
}

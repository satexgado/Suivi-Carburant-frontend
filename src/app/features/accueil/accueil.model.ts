/** What `GET /api/accueil` returns — see AccueilController. Business fields only: a reference, a plate, a name, a date, an age. */

export interface AccueilPieces {
  key: 'pieces_a_accepter';
  count: number;
  depuis: string;
  ageJours: number;
  enRetard: boolean;
  premiere: string | null;
  de: string[];
}

export interface AccueilQuestionAchat {
  key: 'question_achat';
  count: number;
  id: number;
  numero: string;
  message: string;
  depuis: string;
  ageJours: number;
  enRetard: boolean;
}

export interface AccueilDemandeRejetee {
  key: 'demande_rejetee';
  count: number;
  id: number;
  matricule: string;
  date: string | null;
  montant: number;
  motifRejetLabel: string | null;
  motifRejetPrecision: string | null;
  depuis: string | null;
  ageJours: number;
  enRetard: boolean;
}

export type AccueilPourVous = AccueilPieces | AccueilQuestionAchat | AccueilDemandeRejetee;

export type FileKey =
  | 'carburant_a_valider'
  | 'anomalies_hautes'
  | 'achats_a_valider'
  | 'achats_a_estimer'
  | 'achats_a_commander'
  | 'achats_a_receptionner'
  | 'achats_a_cloturer'
  | 'articles_a_rattacher'
  | 'a_regulariser';

export interface AccueilFile {
  key: FileKey;
  count: number;
  plusAncienne: { /** A purchase request the screen can open in place (null for the other queues). */ id: number | null; reference: string; detail: string | null; depuis: string | null } | null;
  ageJours: number;
  enRetard: boolean;
  /** carburant_a_valider: how many of them carry a high anomaly. */
  avecAnomalieHaute?: number;
  /** The queues of requests (purchases or fuel): the ids of the requests in the queue, oldest first (at most 50), for the previous / next walk of the side panel. */
  ids?: number[];
  /** achats_a_receptionner: the articles still awaited (moves on a partial delivery, unlike the number of orders). */
  articlesAttendus?: number;
  /** achats_a_estimer: how many were sent back to the purchasing. */
  renvoyees?: number;
}

export interface AccueilMaDemandeCarburant {
  id: number;
  date: string | null;
  matricule: string;
  montant: number;
  statut: string;
  decidedAt: string | null;
  createdAt: string | null;
  canEdit: boolean;
}

export interface AccueilMaDemandeAchat {
  id: number;
  numero: string;
  objet: string;
  statut: string;
  statutLabel: string;
  createdAt: string | null;
}

export interface Accueil {
  pourVous: AccueilPourVous[];
  files: AccueilFile[];
  mesDemandes: { carburant: AccueilMaDemandeCarburant[]; achats: AccueilMaDemandeAchat[] };
  enRetardApresJours: number;
}

/** `aide` = a person's questions to the administrators, asked from the help centre. */
export type ConversationType = 'direct' | 'equipe' | 'sujet' | 'aide';
export type OngletMessagerie = 'tout' | 'personnes' | 'equipes' | 'sujets';
export type SujetType = 'demande_carburant' | 'demande_achat' | 'materiel' | 'vehicule';
export type BadgeVariant = 'neutral' | 'info' | 'success' | 'warning' | 'danger';

export const SUJET_LABELS: Record<SujetType, string> = {
  demande_carburant: 'Demande de carburant',
  demande_achat: 'Demande d’achat',
  materiel: 'Pièce de matériel',
  vehicule: 'Véhicule',
};

export interface ConversationEnTete {
  id: number;
  type: ConversationType;
  titre: string;
  sousTitre: string;
  sousTitreEntete: string;
  initiales: string | null;
  nbPersonnes: number | null;
  sujetType?: SujetType;
  sujetId?: number;
}

export interface ConversationListItem extends ConversationEnTete {
  nonLus: number;
  muet: boolean;
  apercu: { auteur: string; texte: string; estMoi: boolean } | null;
  at: string | null;
}

export interface Personne {
  id: number;
  name: string;
  role: string;
  initiales: string;
  estMoi: boolean;
  responsable?: boolean;
  mention?: string;
}

export interface Carte {
  type: SujetType;
  id: number;
  accessible: boolean;
  titre?: string;
  sousTitre?: string;
  statut?: { label: string; variant: BadgeVariant } | null;
  route?: string | null;
  lignes?: { label: string; valeur: string }[];
  detail?: string;
}

export interface MessageFichier {
  id: number;
  nom: string;
  taille: number;
  image: boolean;
}

export interface FilMessage {
  kind: 'message';
  id: number;
  auteur: Personne | null;
  estMoi: boolean;
  corps: string;
  mentions: { id: number; name: string }[];
  cite: Carte | null;
  fichiers: MessageFichier[];
  at: string;
  lu: boolean | null;
  question?: boolean;
}

export interface FilEvenement {
  kind: 'evenement';
  id: number;
  texte: string;
  at: string;
  icone?: 'envoi' | 'ok' | 'non';
}

export type FilItem = FilMessage | FilEvenement;

export type PanneauPersonne = { genre: 'personne'; personne: Personne | null; equipesCommun: { id: number; nom: string }[]; peutVoirMateriel: boolean };
export type PanneauEquipe = { genre: 'equipe'; membres: Personne[]; peutVoirMateriel: boolean; cites: Carte[] };
export type PanneauSujet = { genre: 'sujet'; element: Carte | null; participants: Personne[] };
export type Panneau = PanneauPersonne | PanneauEquipe | PanneauSujet;

export interface Epingle {
  texte: string;
  statut: { label: string; variant: BadgeVariant } | null;
  route: string | null;
  type: SujetType;
  id: number;
}

export interface ConversationDetail {
  conversation: ConversationEnTete & { muet: boolean };
  panneau: Panneau;
  epingle: Epingle | null;
  fil: FilItem[];
  aPrecedents: boolean;
}

export interface EtatSujet {
  id: number | null;
  total: number;
  nonLus: number;
}

export interface NouvelleDiscussion {
  type: 'personne' | 'equipe' | 'sujet' | 'aide';
  userId?: number;
  equipeId?: number;
  sujetType?: SujetType;
  sujetId?: number;
  corps?: string;
}

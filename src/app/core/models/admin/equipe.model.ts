/** A team: a named group with a leader and members (names only — nothing else about a person travels here). */
export interface EquipeMembre {
  id: number;
  name: string;
}

export interface Equipe {
  id: number;
  nom: string;
  responsable: EquipeMembre;
  membres: EquipeMembre[];
}

/** A person who may lead or join a team: name and role label. */
export interface EquipePersonne {
  id: number;
  name: string;
  role: string;
}

/** What the administration screen shows: counts of pieces held and the teams each person is in (still names and counts only). */
export interface VuePersonne {
  id: number;
  name: string;
  role: string;
  pieces: number;
}

export interface VueEquipe {
  id: number;
  nom: string;
  responsable: VuePersonne;
  membres: VuePersonne[];
  piecesASuivre: number;
}

export interface VueAppartenance {
  id: number;
  nom: string;
  responsable: boolean;
}

export interface VueSuivi extends VuePersonne {
  equipes: VueAppartenance[];
  /** An account that holds nothing, follows nobody and cannot hold equipment: hidden until asked for. */
  masque: boolean;
}

export interface EquipesVue {
  equipes: VueEquipe[];
  personnes: VueSuivi[];
  masques: number;
}

export type EquipesAffichage = 'simple' | 'tableau' | 'liste';

export interface EquipeInput {
  nom: string;
  responsableId: number;
  membreIds: number[];
}

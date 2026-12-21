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

export interface EquipeInput {
  nom: string;
  responsableId: number;
  membreIds: number[];
}

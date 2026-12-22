import { ConsommableEquipe, EquipeFilters, EquipeMateriel, EquipePersonneMateriel, PieceEquipe, ProposeEquipe } from '../../../../core/models/achats/equipe-materiel.model';

/** The dot of a piece: its state, or « en réparation » (which wins: the piece is not usable whatever state it was in). */
export type Pastille = 'bon' | 'moyen' | 'mauvais' | 'reparation' | 'propose';

export function pastille(p: PieceEquipe): Pastille {
  return p.statut === 'reparation' ? 'reparation' : p.etat;
}

export const PASTILLE_LABEL: Record<Pastille, string> = {
  bon: 'Bon',
  moyen: 'Moyen',
  mauvais: 'Mauvais',
  reparation: 'En réparation',
  propose: 'Proposé, sans réponse',
};

/** « À surveiller »: in a bad state, being repaired, or waiting for somebody's answer (same rule as the PDF, on the server). */
export function aSurveiller(p: PieceEquipe): boolean {
  return p.etat === 'mauvais' || p.statut === 'reparation' || p.mouvementEnAttente !== null;
}

/** An article column is identified by its label, whatever the casing or accents. */
export function cleArticle(libelle: string): string {
  return libelle.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
}

export interface Colonne {
  cle: string;
  libelle: string;
}

function colonnes(libelles: string[]): Colonne[] {
  const vues = new Map<string, Colonne>();
  for (const libelle of libelles) {
    const cle = cleArticle(libelle);
    if (!vues.has(cle)) vues.set(cle, { cle, libelle });
  }
  return [...vues.values()].sort((a, b) => a.libelle.localeCompare(b.libelle, 'fr'));
}

/** What the screen shows once the filters are on: the people, and what they hold. */
export interface VueEquipe {
  personnes: EquipePersonneMateriel[];
  pieces: PieceEquipe[];
  consommables: ConsommableEquipe[];
  proposes: ProposeEquipe[];
  colonnesPieces: Colonne[];
  colonnesConsommables: Colonne[];
}

export function filtrer(data: EquipeMateriel, f: EquipeFilters): VueEquipe {
  const equipe = f.equipeId ? data.equipes.find((e) => e.id === f.equipeId) : null;
  const parEquipe = equipe ? data.personnes.filter((p) => equipe.membreIds.includes(p.id)) : data.personnes;
  const q = cleArticle(f.recherche ?? '');
  const personnes = q ? parEquipe.filter((p) => cleArticle(p.name).includes(q)) : parEquipe;
  const ids = new Set(personnes.map((p) => p.id));
  const projet = f.projetId ?? null;
  const nomProjet = projet ? (data.projets.find((p) => p.id === projet)?.nom ?? null) : null;

  const pieces = data.pieces.filter((p) => ids.has(p.detenteurId) && (!projet || p.projet?.id === projet) && (!f.surveiller || aSurveiller(p)));
  const consommables = f.surveiller ? [] : data.consommables.filter((c) => ids.has(c.personneId) && (!projet || c.projet?.id === projet));
  const proposes = data.proposes.filter((m) => ids.has(m.versId) && (!nomProjet || m.projet === nomProjet));

  return {
    personnes,
    pieces,
    consommables,
    proposes,
    colonnesPieces: colonnes([...pieces.map((p) => p.libelle), ...proposes.filter((m) => m.quantite === null).map((m) => m.libelle)]),
    colonnesConsommables: colonnes(consommables.map((c) => c.libelle)),
  };
}

export function piecesDe(vue: VueEquipe, personneId: number, cle: string): PieceEquipe[] {
  return vue.pieces.filter((p) => p.detenteurId === personneId && cleArticle(p.libelle) === cle);
}

export function proposesDe(vue: VueEquipe, personneId: number, cle: string): ProposeEquipe[] {
  return vue.proposes.filter((m) => m.versId === personneId && m.quantite === null && cleArticle(m.libelle) === cle);
}

export function consommableDe(vue: VueEquipe, personneId: number, cle: string): ConsommableEquipe[] {
  return vue.consommables.filter((c) => c.personneId === personneId && cleArticle(c.libelle) === cle);
}

/** Total of a column over the whole team (« Toute l'équipe »). */
export function totalPieces(vue: VueEquipe, cle: string): number {
  return vue.pieces.filter((p) => cleArticle(p.libelle) === cle).length;
}

export function totalConsommable(vue: VueEquipe, cle: string): { quantite: number; unite: string } {
  const lignes = vue.consommables.filter((c) => cleArticle(c.libelle) === cle);
  return { quantite: lignes.reduce((s, c) => s + c.quantite, 0), unite: lignes[0]?.unite ?? '' };
}

/** Dots drawn in a cell before the count takes over (a cell never grows taller than one line). */
export const POINTS_MAX = 4;

/** The dots of a cell: one per piece, then one per offer nobody answered. */
export function pastillesDe(pieces: PieceEquipe[], proposes: ProposeEquipe[]): Pastille[] {
  return [...pieces.map(pastille), ...proposes.map((): Pastille => 'propose')];
}

/** « Perceuse » → « Perceuses » (a regular plural is enough for a one-word title; a longer label is left as it is: « Multimètre numérique »). */
export function pluriel(libelle: string, n: number): string {
  return n > 1 && !/\s/.test(libelle.trim()) && !/[sxz]$/i.test(libelle) ? `${libelle}s` : libelle;
}

/** Everything one person holds, for the « Par personne » cards of a phone. */
export function resumePersonne(vue: VueEquipe, personneId: number): { cle: string; libelle: string; pieces: PieceEquipe[]; proposes: ProposeEquipe[] }[] {
  return vue.colonnesPieces
    .map((c) => ({ cle: c.cle, libelle: c.libelle, pieces: piecesDe(vue, personneId, c.cle), proposes: proposesDe(vue, personneId, c.cle) }))
    .filter((g) => g.pieces.length > 0 || g.proposes.length > 0);
}

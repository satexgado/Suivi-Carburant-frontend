import { ConsommableEquipe, EquipeFilters, EquipeMateriel, EquipePersonneMateriel, EquipeRef, PieceEquipe, ProposeEquipe } from '../../../../core/models/achats/equipe-materiel.model';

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

/** Every article of the list (the choices of the « Article » filter). */
export function articlesDe(data: EquipeMateriel): Colonne[] {
  return colonnes([...data.pieces.map((p) => p.libelle), ...data.consommables.map((c) => c.libelle), ...data.proposes.map((m) => m.libelle)]);
}

/** What a screen reader hears for the dots of a cell: « 3 pièces dont 1 mauvaise, 1 en réparation » (colour is never the only clue). */
export function descriptionPastilles(dots: Pastille[]): string {
  const n = (k: Pastille) => dots.filter((d) => d === k).length;
  const parts: string[] = [];
  const mauvais = n('mauvais');
  if (mauvais) parts.push(`${mauvais} ${mauvais > 1 ? 'mauvaises' : 'mauvaise'}`);
  if (n('reparation')) parts.push(`${n('reparation')} en réparation`);
  const propose = n('propose');
  if (propose) parts.push(`${propose} ${propose > 1 ? 'proposées' : 'proposée'} sans réponse`);
  return `${dots.length} ${dots.length > 1 ? 'pièces' : 'pièce'}${parts.length ? ` dont ${parts.join(', ')}` : ''}`;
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

  const article = f.articleCle ?? null;
  const pieces = data.pieces.filter((p) => ids.has(p.detenteurId) && (!projet || p.projet?.id === projet) && (!f.surveiller || aSurveiller(p)) && (!article || cleArticle(p.libelle) === article));
  const consommables = f.surveiller ? [] : data.consommables.filter((c) => ids.has(c.personneId) && (!projet || c.projet?.id === projet) && (!article || cleArticle(c.libelle) === article));
  const proposes = data.proposes.filter((m) => ids.has(m.versId) && (!nomProjet || m.projet === nomProjet) && (!article || cleArticle(m.libelle) === article));

  // « À surveiller » or one article: only the people concerned stay; under « À surveiller » the most concerned come first.
  let gens = personnes;
  if (f.surveiller || article) {
    const retenus = new Set([...pieces.map((p) => p.detenteurId), ...consommables.map((c) => c.personneId), ...proposes.map((m) => m.versId)]);
    gens = personnes.filter((p) => retenus.has(p.id));
    if (f.surveiller) {
      const n = (id: number) => pieces.filter((p) => p.detenteurId === id).length + proposes.filter((m) => m.versId === id).length;
      gens = [...gens].sort((a, b) => n(b.id) - n(a.id));
    }
  }

  return {
    personnes: gens,
    pieces,
    consommables,
    proposes,
    colonnesPieces: colonnes([...pieces.map((p) => p.libelle), ...proposes.filter((m) => m.quantite === null).map((m) => m.libelle)]),
    colonnesConsommables: colonnes(consommables.map((c) => c.libelle)),
  };
}

/** The pieces of a person for one article, or all of them (`cle` null: the grouped « Pièces » column). */
export function piecesDe(vue: VueEquipe, personneId: number, cle: string | null): PieceEquipe[] {
  return vue.pieces.filter((p) => p.detenteurId === personneId && (cle === null || cleArticle(p.libelle) === cle));
}

export function proposesDe(vue: VueEquipe, personneId: number, cle: string | null): ProposeEquipe[] {
  return vue.proposes.filter((m) => m.versId === personneId && m.quantite === null && (cle === null || cleArticle(m.libelle) === cle));
}

/** How many different consumables a person holds (the grouped « Consommables » column). */
export function nbConsommables(vue: VueEquipe, personneId: number): number {
  return new Set(vue.consommables.filter((c) => c.personneId === personneId).map((c) => cleArticle(c.libelle))).size;
}

/** A team of the list, or the whole list when only one team is led (no header). */
export interface SectionEquipe {
  cle: string;
  equipe: EquipeRef | null;
  personnes: EquipePersonneMateriel[];
  nbPieces: number;
  nbSurveiller: number;
}

/**
 * The people of the screen grouped by team (several teams led, none picked); otherwise one section without a header.
 * A person who belongs to two teams is listed in both; the totals of the screen count her pieces once.
 */
export function sections(data: EquipeMateriel, vue: VueEquipe, parEquipe: boolean): SectionEquipe[] {
  const chiffres = (personnes: EquipePersonneMateriel[]) => {
    const ids = new Set(personnes.map((p) => p.id));
    const pieces = vue.pieces.filter((p) => ids.has(p.detenteurId));
    return { nbPieces: pieces.length, nbSurveiller: pieces.filter(aSurveiller).length };
  };
  if (!parEquipe) return vue.personnes.length ? [{ cle: 'tous', equipe: null, personnes: vue.personnes, ...chiffres(vue.personnes) }] : [];
  return data.equipes
    .map((e) => ({ cle: `e${e.id}`, equipe: e, personnes: vue.personnes.filter((p) => e.membreIds.includes(p.id)) }))
    .filter((s) => s.personnes.length > 0)
    .map((s) => ({ ...s, ...chiffres(s.personnes) }));
}

/** The dots of all the pieces of a person (and the offers nobody answered): the grouped « Pièces » cell. */
export function pastillesPersonne(vue: VueEquipe, personneId: number): Pastille[] {
  return pastillesDe(piecesDe(vue, personneId, null), proposesDe(vue, personneId, null));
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

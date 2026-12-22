import { EquipesVue, VueEquipe, VueSuivi } from '../../../core/models/admin/equipe.model';

/** « aucune pièce », « 1 pièce », « 5 pièces ». */
export function libellePieces(n: number): string {
  return n === 0 ? 'aucune pièce' : n === 1 ? '1 pièce' : `${n} pièces`;
}

function cle(texte: string): string {
  return texte.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
}

/** Ids of the teams a person is a member of (the ones they lead are not part of it). */
export function equipesMembre(p: VueSuivi): number[] {
  return p.equipes.filter((e) => !e.responsable).map((e) => e.id);
}

/** « aussi : Projet Expresso » — the other teams of a person, seen from one team. */
export function autresEquipes(p: VueSuivi, equipeId: number): string[] {
  return p.equipes.filter((e) => e.id !== equipeId).map((e) => e.nom);
}

export function estResponsableDe(p: VueSuivi, equipeId: number): boolean {
  return p.equipes.some((e) => e.id === equipeId && e.responsable);
}

export function estMembreDe(p: VueSuivi, equipeId: number): boolean {
  return p.equipes.some((e) => e.id === equipeId && !e.responsable);
}

/** The people who are in no team at all (neither as leader nor as member). */
export function sansEquipe(vue: EquipesVue, avecMasques: boolean): VueSuivi[] {
  return vue.personnes.filter((p) => p.equipes.length === 0 && (avecMasques || !p.masque));
}

/** Who is listed: the people that are not hidden, or everybody when asked. */
export function personnesVisibles(vue: EquipesVue, avecMasques: boolean): VueSuivi[] {
  return vue.personnes.filter((p) => avecMasques || !p.masque);
}

/**
 * What a search keeps. A word matching a team name keeps the whole team; otherwise a team keeps only the members whose name matches
 * (and is dropped when nobody does). A person is kept when their name matches or one of their teams does.
 */
export function filtrerVue(vue: EquipesVue, recherche: string): { equipes: VueEquipe[]; personnes: VueSuivi[] } {
  const q = cle(recherche);
  if (!q) return { equipes: vue.equipes, personnes: vue.personnes };
  const equipes = vue.equipes
    .map((e) => (cle(e.nom).includes(q) ? e : { ...e, membres: e.membres.filter((m) => cle(m.name).includes(q)) }))
    .filter((e) => cle(e.nom).includes(q) || e.membres.length > 0 || cle(e.responsable.name).includes(q));
  const personnes = vue.personnes.filter((p) => cle(p.name).includes(q) || p.equipes.some((e) => cle(e.nom).includes(q)));
  return { equipes, personnes };
}

export type ModeDeplacement = 'deplacer' | 'ajouter';

/** The member teams of a person once dropped on `vers`: moved out of `depuis`, or simply added. */
export function equipesApresDepot(p: VueSuivi, depuis: number | null, vers: number, mode: ModeDeplacement): number[] {
  const actuelles = equipesMembre(p).filter((id) => !(mode === 'deplacer' && depuis !== null && id === depuis));
  return actuelles.includes(vers) ? actuelles : [...actuelles, vers];
}

/** « Quitte A. Seule Mariama suivra son matériel. » / « Reste dans A. X et Y suivront son matériel. » (one sentence when both lead the same). */
export function phraseDeplacement(mode: ModeDeplacement, depuis: VueEquipe, vers: VueEquipe): string {
  const memeResponsable = depuis.responsable.id === vers.responsable.id;
  if (mode === 'deplacer') {
    return memeResponsable
      ? `Quitte ${depuis.nom}. ${vers.responsable.name} suit déjà son matériel dans ${vers.nom}.`
      : `Quitte ${depuis.nom}. Seule ${vers.responsable.name} suivra son matériel.`;
  }
  return memeResponsable
    ? `Reste dans ${depuis.nom}. ${vers.responsable.name} suit son matériel dans les deux équipes.`
    : `Reste dans ${depuis.nom}. ${depuis.responsable.name} et ${vers.responsable.name} suivront son matériel.`;
}

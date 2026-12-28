import { HelpArticle, HelpModuleKey } from '../config/help-articles';
import { HelpSection } from './help-markdown.util';

export interface HelpDocument {
  article: HelpArticle;
  sections: HelpSection[];
}

/** A piece of an excerpt; `marque` = matches what was typed. */
export interface HelpFragment {
  texte: string;
  marque: boolean;
}

export interface HelpPassage {
  article: HelpArticle;
  section: HelpSection;
  extrait: HelpFragment[];
  score: number;
}

/** Lower case, no accents, one kind of apostrophe — and exactly as many characters as the original, so positions carry over. */
export function plier(texte: string): string {
  let r = '';
  for (let i = 0; i < texte.length; i++) {
    const c = texte[i] === '’' ? "'" : texte[i];
    r += c.normalize('NFD')[0].toLowerCase()[0] ?? c;
  }
  return r;
}

/** Words that say nothing about the subject: « comment refaire une demande » looks for « refaire » and « demande ». */
const MOTS_VIDES = new Set(['a', 'au', 'aux', 'avec', 'ce', 'comment', 'dans', 'de', 'des', 'du', 'en', 'est', 'et', 'faire', 'je', 'la', 'le', 'les', 'ma', 'mes', 'mon', 'on', 'ou', 'par', 'pour', 'que', 'qui', 'quoi', 'sa', 'ses', 'son', 'sur', 'un', 'une', 'vers']);

export function motsCherches(recherche: string): string[] {
  const mots = plier(recherche)
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  const utiles = mots.filter((m) => m.length > 1 && !MOTS_VIDES.has(m));
  // « photos » finds « photo » (and the other way round, since a word is looked for anywhere in the text).
  return [...new Set((utiles.length ? utiles : mots).map((m) => (m.length > 3 ? m.replace(/[sx]$/, '') : m)))];
}

function extraire(texte: string, mots: string[], longueur = 170): HelpFragment[] {
  const plie = plier(texte);
  const premiere = Math.min(...mots.map((m) => plie.indexOf(m)).filter((i) => i >= 0));
  let debut = Number.isFinite(premiere) ? Math.max(0, premiere - 50) : 0;
  if (debut > 0) {
    const espace = texte.indexOf(' ', debut);
    if (espace >= 0 && espace < premiere) debut = espace + 1;
  }
  let fin = Math.min(texte.length, debut + longueur);
  if (fin < texte.length) fin = Math.max(texte.lastIndexOf(' ', fin), debut + 1);

  const fragments: HelpFragment[] = [];
  const pousser = (t: string, marque: boolean) => {
    if (t) fragments.push({ texte: t, marque });
  };
  if (debut > 0) pousser('…', false);
  let i = debut;
  while (i < fin) {
    const suivant = mots
      .map((m) => ({ m, p: plie.indexOf(m, i) }))
      .filter((x) => x.p >= 0 && x.p + x.m.length <= fin)
      .sort((a, b) => a.p - b.p || b.m.length - a.m.length)[0];
    if (!suivant) break;
    pousser(texte.slice(i, suivant.p), false);
    pousser(texte.slice(suivant.p, suivant.p + suivant.m.length), true);
    i = suivant.p + suivant.m.length;
  }
  pousser(texte.slice(i, fin), false);
  if (fin < texte.length) pousser('…', false);
  return fragments;
}

const compter = (texte: string, mot: string): number => texte.split(mot).length - 1;

/**
 * The passages (one per section) where every word is found in the section, its heading or the article's title — closest first:
 * a word in a title weighs more than one in the text, and « comment faire » articles come before the reference of a screen.
 */
export function chercherPassages(documents: HelpDocument[], recherche: string): HelpPassage[] {
  const mots = motsCherches(recherche);
  if (!mots.length) return [];
  const passages: HelpPassage[] = [];

  for (const { article, sections } of documents) {
    const titreArticle = plier(`${article.titre} ${article.motsCles ?? ''}`);
    const trouvees: HelpPassage[] = [];
    for (const section of sections) {
      const titre = plier(section.titre);
      const texte = plier(section.texte);
      if (!mots.every((m) => titreArticle.includes(m) || titre.includes(m) || texte.includes(m))) continue;
      // Nothing but the article's title matches: the section itself is not a passage (see below).
      if (!mots.some((m) => titre.includes(m) || texte.includes(m))) continue;
      const score =
        mots.reduce((s, m) => s + (titreArticle.includes(m) ? 6 : 0) + (titre.includes(m) ? 5 : 0) + Math.min(3, compter(texte, m)), 0) + (article.genre === 'tache' ? 3 : 0);
      trouvees.push({ article, section, extrait: extraire(section.texte, mots), score });
    }
    if (!trouvees.length && sections.length && mots.every((m) => titreArticle.includes(m))) {
      trouvees.push({ article, section: sections[0], extrait: extraire(sections[0].texte, mots), score: 6 * mots.length });
    }
    passages.push(...trouvees);
  }

  return passages.sort((a, b) => b.score - a.score);
}

export function compterParModule(passages: HelpPassage[]): Map<HelpModuleKey, number> {
  const r = new Map<HelpModuleKey, number>();
  for (const p of passages) r.set(p.article.module, (r.get(p.article.module) ?? 0) + 1);
  return r;
}

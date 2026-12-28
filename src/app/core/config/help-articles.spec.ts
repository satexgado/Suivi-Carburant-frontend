/// <reference types="node" />
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseHelpArticle } from '../utils/help-markdown.util';
import { HELP_ARTICLES, HELP_NOUVEAUTES, HELP_RECHERCHES, articlesDeLEcran, articlesFrequents } from './help-articles';

const DOSSIER = 'public/help';
const ids = HELP_ARTICLES.map((a) => a.id);
const lire = (id: string) => readFileSync(`${DOSSIER}/${id}.md`, 'utf8');
const pour = (url: string) => articlesDeLEcran(url, HELP_ARTICLES).map((a) => a.id);

describe('catalogue de l’aide', () => {
  it('has one text per article, and no orphan text', () => {
    expect(existsSync(DOSSIER)).toBe(true);
    expect(readdirSync(DOSSIER).map((f) => f.replace(/\.md$/, '')).sort()).toEqual([...ids].sort());
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('only points at articles that exist', () => {
    const cibles = [...HELP_ARTICLES.flatMap((a) => a.voirAussi ?? []), ...HELP_RECHERCHES.map((r) => r.article), ...HELP_NOUVEAUTES.map((n) => n.article)];
    expect(cibles.filter((c) => !ids.includes(c))).toEqual([]);
    expect(HELP_ARTICLES.filter((a) => a.voirAussi?.includes(a.id))).toEqual([]);
  });

  it('keeps the addresses used by the « En savoir plus » links', () => {
    expect(ids).toEqual(expect.arrayContaining(['chauffeurs', 'vehicules', 'statistiques', 'import-export']));
  });

  it('gives steps to every « how to » that announces them, and a summary to every task', () => {
    for (const a of HELP_ARTICLES.filter((x) => x.genre === 'tache')) {
      expect(a.resume, a.id).toBeTruthy();
      expect(parseHelpArticle(lire(a.id)).some((s) => s.blocs.length > 0), a.id).toBe(true);
    }
  });

  it('uses the words of the application', () => {
    for (const id of ids) expect(lire(id), id).not.toMatch(/directeur général|\bDG\b/i);
  });
});

describe('articlesDeLEcran', () => {
  it('puts what is done on the screen first', () => {
    expect(pour('/saisie')[0]).toBe('saisir-demande');
    expect(pour('/validation?x=1')[0]).toBe('valider-demande');
    expect(pour('/achats/mon-materiel?mouvement=3')[0]).toBe('accepter-piece');
  });

  it('prefers the most precise screen', () => {
    expect(pour('/achats/mon-materiel/equipe')).toEqual(['materiel-equipe']);
    expect(pour('/historique/a-regulariser')).toEqual(['regulariser']);
    expect(pour('/demandes/12/modifier')).toEqual(['corriger-demande']);
    expect(pour('/achats/demandes/nouvelle')[0]).toBe('demander-materiel');
    expect(pour('/achats/demandes/7')).toEqual(['traiter-achat']);
    expect(pour('/admin/equipes')).toEqual(['composer-equipes']);
  });

  it('falls back on the module, then on nothing', () => {
    expect(pour('/achats/inventaire/4')).toEqual(['achats-materiel']);
    expect(pour('/admin/sites')).toEqual(['administration']);
    expect(pour('/saisies')).toEqual([]);
  });

  it('only looks in the articles given', () => expect(articlesDeLEcran('/validation', [])).toEqual([]));

  it('sorts the frequent questions by rank', () => {
    const rangs = articlesFrequents(HELP_ARTICLES, 6).map((a) => a.frequent!);
    expect(rangs).toEqual([...rangs].sort((a, b) => a - b));
    expect(rangs).toHaveLength(6);
  });
});

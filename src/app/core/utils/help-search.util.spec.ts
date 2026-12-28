import { describe, expect, it } from 'vitest';
import { HELP_ARTICLES } from '../config/help-articles';
import { parseHelpArticle } from './help-markdown.util';
import { chercherPassages, compterParModule, motsCherches, plier } from './help-search.util';

const doc = (id: string, md: string) => ({ article: HELP_ARTICLES.find((a) => a.id === id)!, sections: parseHelpArticle(md) });
const DOCS = [
  doc('refaire-demande', '## Les étapes\n\nLe responsable a refusé : corrigez la pièce manquante.'),
  doc('accepter-piece', '## Accepter\n\nUne PIÈCE qu’on vous remet.'),
  doc('profil', '## Mot de passe\n\nHuit caractères.'),
];

describe('recherche dans l’aide', () => {
  it('ignores accents, case and the kind of apostrophe, keeping the length', () => {
    expect(plier('L’Équipe')).toBe("l'equipe");
    expect(plier('Œuvre déjà')).toHaveLength('Œuvre déjà'.length);
  });

  it('keeps the words that say something', () => expect(motsCherches('Comment refaire une demande ?')).toEqual(['refaire', 'demande']));

  it('finds a passage and marks the word as written', () => {
    const p = chercherPassages(DOCS, 'piece');
    expect(p.map((x) => x.article.id)).toEqual(expect.arrayContaining(['refaire-demande', 'accepter-piece']));
    expect(p.map((x) => x.article.id)).not.toContain('profil');
    expect(p.flatMap((x) => x.extrait).filter((f) => f.marque).map((f) => f.texte.toLowerCase())).toContain('pièce');
  });

  it('puts the article about it first', () => expect(chercherPassages(DOCS, 'pièce')[0].article.id).toBe('accepter-piece'));

  it('counts the passages by module', () => expect(compterParModule(chercherPassages(DOCS, 'mot de passe')).get('general')).toBe(1));

  it('finds nothing for a word nobody wrote', () => expect(chercherPassages(DOCS, 'zzzz')).toEqual([]));
});

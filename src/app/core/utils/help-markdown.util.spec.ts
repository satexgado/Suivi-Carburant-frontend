import { describe, expect, it } from 'vitest';
import { minutesDeLecture, parseHelpArticle } from './help-markdown.util';

describe('parseHelpArticle', () => {
  it('splits the text in sections with anchors, steps and boxes', () => {
    const s = parseHelpArticle('Intro.\n\n## Les étapes\n\n1. **Ouvrez** — La page.\n2. **Envoyez** — Voilà.\n\n> [!astuce] Bon à savoir\n> Un brouillon est gardé.\n\n## Pièges\n\n- Un\n- Deux\n');
    const parts = s.filter((x) => x.blocs.length);
    expect(parts.map((x) => x.id)).toEqual(['', 'les-etapes', 'pieges']);
    expect(parts[1].blocs[0]).toEqual({ genre: 'etapes', items: [{ titre: 'Ouvrez', html: 'La page.' }, { titre: 'Envoyez', html: 'Voilà.' }] });
    expect(parts[1].blocs[1]).toMatchObject({ genre: 'note', ton: 'astuce', titre: 'Bon à savoir' });
    expect(parts[2].blocs[0]).toEqual({ genre: 'liste', items: ['Un', 'Deux'] });
    expect(parts[1].texte).toContain('Un brouillon est gardé.');
  });

  it('escapes HTML before adding its own markup', () => {
    const [s] = parseHelpArticle('Un <img src=x onerror=alert(1)> et **gras** et `code`');
    expect(s.blocs[0]).toEqual({ genre: 'texte', html: 'Un &lt;img src=x onerror=alert(1)&gt; et <strong>gras</strong> et <code>code</code>' });
  });

  it('gives two sections of the same name two anchors', () => {
    const ids = parseHelpArticle('## Filtres\n\na\n\n## Filtres\n\nb').map((s) => s.id).filter(Boolean);
    expect(new Set(ids).size).toBe(2);
  });

  it('never says « 0 min »', () => expect(minutesDeLecture(parseHelpArticle('Court.'))).toBe(1));
});

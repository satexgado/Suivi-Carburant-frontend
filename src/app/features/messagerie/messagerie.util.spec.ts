import { describe, expect, it } from 'vitest';
import { FilItem } from '../../core/models/messagerie.model';
import { heureListe, libelleJour, lignesDuFil, segmenter } from './messagerie.util';

const NOW = new Date(2026, 11, 22, 15, 0, 0);

describe('messagerie.util', () => {
  it('shows the hour today, « Hier » yesterday, then the date', () => {
    expect(heureListe(new Date(2026, 11, 22, 10, 42).toISOString(), NOW)).toBe('10:42');
    expect(heureListe(new Date(2026, 11, 21, 18, 0).toISOString(), NOW)).toBe('Hier');
    expect(heureListe(new Date(2026, 11, 3, 9, 0).toISOString(), NOW)).toBe('03/12');
    expect(heureListe(null, NOW)).toBe('');
  });

  it('labels the days of a thread', () => {
    expect(libelleJour(new Date(2026, 11, 22, 8, 0).toISOString(), NOW)).toBe('Aujourd’hui');
    expect(libelleJour(new Date(2026, 11, 21, 8, 0).toISOString(), NOW)).toBe('Hier');
    expect(libelleJour(new Date(2026, 11, 18, 8, 0).toISOString(), NOW)).toBe('vendredi 18 décembre');
  });

  it('cuts a message into text and confirmed mentions only', () => {
    expect(segmenter('Merci @Awa Ndiaye pour tout', ['Awa Ndiaye'])).toEqual([
      { texte: 'Merci ', mention: false },
      { texte: '@Awa Ndiaye', mention: true },
      { texte: ' pour tout', mention: false },
    ]);
    // A name the server did not confirm stays plain text; so does a name with regex characters.
    expect(segmenter('Salut @Bob', [])).toEqual([{ texte: 'Salut @Bob', mention: false }]);
    expect(segmenter('Hello @A.B (x)', ['A.B (x)']).some((s) => s.mention)).toBe(true);
  });

  it('adds day separators and groups quick messages of the same person', () => {
    const msg = (id: number, auteur: number, at: Date): FilItem => ({
      kind: 'message', id, auteur: { id: auteur, name: 'X', role: '', initiales: 'X', estMoi: false }, estMoi: false, corps: 'a', mentions: [], cite: null, fichiers: [], at: at.toISOString(), lu: null,
    });
    const lignes = lignesDuFil(
      [msg(1, 1, new Date(2026, 11, 21, 9, 0)), msg(2, 1, new Date(2026, 11, 22, 9, 0)), msg(3, 1, new Date(2026, 11, 22, 9, 2)), msg(4, 2, new Date(2026, 11, 22, 9, 3))],
      NOW,
    );
    expect(lignes.filter((l) => l.type === 'jour').map((l) => (l as { texte: string }).texte)).toEqual(['Hier', 'Aujourd’hui']);
    const groupes = lignes.filter((l) => l.type === 'item').map((l) => (l as { groupe: boolean }).groupe);
    expect(groupes).toEqual([false, false, true, false]);
  });
});

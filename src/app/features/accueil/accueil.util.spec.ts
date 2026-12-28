import { describe, expect, it } from 'vitest';
import { Accueil, AccueilFile } from './accueil.model';
import { ageLabel, construireVue, ligneDepart, phraseResume, pluriel } from './accueil.util';

const NOW = new Date(2026, 11, 17, 10, 0, 0);

function file(over: Partial<AccueilFile> & Pick<AccueilFile, 'key'>): AccueilFile {
  return { count: 3, plusAncienne: { id: 21, reference: 'DM-2026-0021', detail: 'Nokia', depuis: '2026-12-05T00:00:00Z' }, ageJours: 12, enRetard: true, ...over };
}

function accueil(over: Partial<Accueil> = {}): Accueil {
  return { pourVous: [], files: [], mesDemandes: { carburant: [], achats: [] }, enRetardApresJours: 7, ...over };
}

describe('accueil util', () => {
  it('pluralizes and words an age', () => {
    expect(pluriel(1, 'chose', 'choses')).toBe('chose');
    expect(pluriel(2, 'chose', 'choses')).toBe('choses');
    expect(ageLabel(0)).toBe("aujourd'hui");
    expect(ageLabel(1)).toBe('1 jour');
    expect(ageLabel(12)).toBe('12 jours');
  });

  it('turns a queue into a row with a verb, a number, the oldest request and one button', () => {
    const vue = construireVue(accueil({ files: [file({ key: 'achats_a_estimer', count: 5, renvoyees: 4 })] }), null, NOW);
    const ligne = vue.files[0];
    expect(ligne.titre).toBe('Estimer les prix de 5 demandes');
    expect(ligne.detail).toContain('Dont 4 renvoyées à l’achat');
    expect(ligne.detail).toContain('DM-2026-0021 · Nokia');
    expect(ligne.age).toBe('12 jours');
    expect(ligne.action).toMatchObject({ label: 'Estimer', route: '/achats/traitement' });
    expect(ligne.module).toBe('achats');
  });

  it('opens in a side panel what can be done on the screen', () => {
    const vue = construireVue(
      accueil({
        pourVous: [{ key: 'pieces_a_accepter', count: 1, depuis: '2026-12-12T08:00:00Z', ageJours: 5, enRetard: false, premiere: 'Échelle', de: ['Achat'] }],
        files: [
          file({ key: 'achats_a_valider' }),
          file({ key: 'achats_a_estimer' }),
          file({ key: 'achats_a_commander' }),
          file({ key: 'achats_a_receptionner' }),
          file({ key: 'articles_a_rattacher', plusAncienne: { id: null, reference: 'Gants', detail: null, depuis: '2026-12-05T00:00:00Z' } }),
          file({ key: 'carburant_a_valider', ids: [21], plusAncienne: { id: null, reference: 'DK 118 AB', detail: null, depuis: '2026-12-05T00:00:00Z' } }),
        ],
      }),
      null,
      NOW,
    );
    const kind = (id: string) => [...vue.pourVous, ...vue.files].find((l) => l.id === id)!.action.kind;
    expect(kind('pieces_a_accepter')).toBe('pieces');
    expect(kind('articles_a_rattacher')).toBe('rattacher');
    for (const id of ['achats_a_valider', 'achats_a_estimer', 'achats_a_commander', 'achats_a_receptionner']) expect(kind(id)).toBe('demande');
    expect(vue.files.find((l) => l.id === 'achats_a_valider')!.cible).toBe(21);
    expect(kind('carburant_a_valider')).toBe('carburant');
    expect(vue.files.find((l) => l.id === 'carburant_a_valider')!.cibles).toEqual([21]);
  });

  it('puts an empty queue in a sentence, never in a row', () => {
    const vue = construireVue(accueil({ files: [file({ key: 'a_regulariser', count: 0, plusAncienne: null, enRetard: false, ageJours: 0 })] }), null, NOW);
    expect(vue.files).toEqual([]);
    expect(vue.vides[0].texte).toMatch(/Rien à régulariser/);
    expect(vue.aDesFiles).toBe(true);
  });

  it('offers the draft left on the device last in « Pour vous »', () => {
    const vue = construireVue(
      accueil({ pourVous: [{ key: 'demande_rejetee', count: 1, id: 7, matricule: 'DK 118 AB', date: '2026-12-09', montant: 17500, motifRejetLabel: 'Pièce manquante ou illisible', motifRejetPrecision: null, depuis: '2026-12-16T08:00:00Z', ageJours: 1, enRetard: false }] }),
      { matricule: 'TH 204 CD', savedAt: new Date(2026, 11, 16, 16, 40, 0) },
      NOW,
    );
    expect(vue.pourVous.map((l) => l.id)).toEqual(['demande_rejetee', 'saisie_commencee']);
    expect(vue.pourVous[0].action.kind).toBe('refaire');
    expect(vue.pourVous[0].cible).toBe(7);
    expect(vue.pourVous[0].detail).toContain('Pièce manquante ou illisible');
    expect(vue.pourVous[1].detail).toContain('TH 204 CD');
    expect(vue.pourVous[1].detail).toContain('hier');
  });

  it('counts the things that wait and says which one to start with (the late one first)', () => {
    const vue = construireVue(
      accueil({
        pourVous: [{ key: 'pieces_a_accepter', count: 4, depuis: '2026-12-12T08:00:00Z', ageJours: 5, enRetard: true, premiere: 'Échelle', de: ['Responsable achat'] }],
        files: [file({ key: 'carburant_a_valider', count: 7, enRetard: false, ageJours: 3 })],
      }),
      null,
      NOW,
    );
    const r = phraseResume(vue);
    expect(r.nombre).toBe(2);
    expect(r.debut).toBe('2 tâches');
    expect(r.suite).toContain('Commencez par les pièces qu’on vous remet, en retard depuis le 12 déc.');
    expect(r.suite.endsWith('déc.')).toBe(true);
    expect(ligneDepart(vue)).toBe('pieces_a_accepter');
  });

  it('gives the two « answer » rows two different buttons (DC-48)', () => {
    const vue = construireVue(
      accueil({
        pourVous: [
          { key: 'pieces_a_accepter', count: 2, depuis: '2026-12-12T08:00:00Z', ageJours: 5, enRetard: false, premiere: 'Échelle', de: ['Achat'] },
          { key: 'question_achat', count: 1, id: 9, numero: 'DM-2026-0049', message: 'Quelle taille ?', depuis: '2026-12-16T08:00:00Z', ageJours: 1, enRetard: false },
        ],
      }),
      null,
      NOW,
    );
    expect(vue.pourVous.map((l) => l.action.label)).toEqual(['Voir les 2 pièces', 'Répondre à l’achat']);
    const une = construireVue(accueil({ pourVous: [{ key: 'pieces_a_accepter', count: 1, depuis: '2026-12-12T08:00:00Z', ageJours: 5, enRetard: false, premiere: 'Échelle', de: ['Achat'] }] }), null, NOW);
    expect(une.pourVous[0].action.label).toBe('Voir la pièce');
  });

  it('says « vous attendent » to a requester (no shared queue) and « à jour » when nothing waits', () => {
    const solo = construireVue(accueil({ pourVous: [{ key: 'question_achat', count: 1, id: 9, numero: 'DM-2026-0049', message: 'Quelle taille ?', depuis: '2026-12-16T08:00:00Z', ageJours: 1, enRetard: false }] }), null, NOW);
    expect(phraseResume(solo)).toMatchObject({ nombre: 1, debut: '1 tâche', suite: 'vous attend.' });

    const rien = phraseResume(construireVue(accueil(), null, NOW));
    expect(rien.nombre).toBe(0);
    expect(rien.suite).toMatch(/Tout est à jour/);
    expect(ligneDepart(construireVue(accueil(), null, NOW))).toBeNull();
  });
});

import { describe, expect, it } from 'vitest';
import { AppNotification } from '../../core/models/notification.model';
import { Accueil } from '../accueil/accueil.model';
import { attente, lienTache, marquerLues, moduleTache, parJour, tachesDe } from './notifications.util';

const NOW = new Date(2026, 11, 28, 12, 0, 0);

function notif(id: string, le: Date, over: Partial<AppNotification> = {}): AppNotification {
  return { id, data: { message: 'x', demandeId: 1 }, titre: `Titre ${id}`, detail: null, module: 'achats', groupe: null, readAt: null, createdAt: le.toISOString(), ...over };
}

const accepte = (objet: string, qui = 'Awa') => ({ groupe: { cle: `materiel_accepte|${qui}`, titre: `${qui} a accepté {n} articles`, objet } });

describe('notifications util', () => {
  it('gathers the same act of the same person on the same day only', () => {
    const jours = parJour(
      [
        notif('a', new Date(2026, 11, 28, 9, 15), accepte('« Perceuse »')),
        notif('b', new Date(2026, 11, 28, 9, 14), { ...accepte('2 × « Visserie »'), readAt: '2026-12-28T09:20:00Z' }),
        notif('c', new Date(2026, 11, 28, 9, 0), accepte('« Casque »', 'Ibrahima')),
        notif('d', new Date(2026, 11, 27, 23, 50), accepte('« Échelle »')),
        notif('e', new Date(2026, 11, 23, 8, 0)),
      ],
      NOW,
    );
    expect(jours.map((j) => [j.label, j.lignes.length])).toEqual([['Aujourd’hui', 2], ['Hier', 1], ['Plus tôt', 1]]);
    const groupe = jours[0].lignes[0];
    expect(groupe.titre).toBe('Awa a accepté 2 articles');
    expect(groupe.detail).toBe('Perceuse, 2 × Visserie');
    expect(groupe.nonLue).toBe(true);
    expect(groupe.quand).toBe('09:15');
    expect(jours[0].lignes[1].titre).toBe('Titre c'); // alone: its own sentence
    expect(jours[2].lignes[0].quand).toMatch(/23 déc/);
  });

  it('puts the late tasks first and opens them where they are done', () => {
    const file = { count: 2, plusAncienne: { id: 4, reference: 'DM-1', detail: null, depuis: '2026-12-10T00:00:00Z' }, ids: [4] };
    const taches = tachesDe({
      pourVous: [{ key: 'question_achat', count: 1, id: 9, numero: 'DM-9', message: '?', depuis: '2026-12-28T08:00:00Z', ageJours: 0, enRetard: false }],
      files: [{ ...file, key: 'carburant_a_valider', ageJours: 12, enRetard: true }, { ...file, key: 'achats_a_estimer', ageJours: 1, enRetard: false }],
      mesDemandes: { carburant: [], achats: [] },
      enRetardApresJours: 7,
    } as Accueil);
    expect(taches.map((t) => t.id)).toEqual(['carburant_a_valider', 'question_achat', 'achats_a_estimer']);
    expect(taches.map(attente)).toEqual(['En retard · 12 jours', '', 'Depuis 1 jour']);
    expect(taches.map(moduleTache)).toEqual(['carburant', 'achats', 'achats']);
    expect(taches.map(lienTache)).toEqual(['/accueil?faire=carburant_a_valider', '/achats/demandes/9', '/accueil?faire=achats_a_estimer']);
  });

  it('marks only the given ones read, and keeps the date of those already read', () => {
    const lue = '2026-12-01T00:00:00Z';
    const items = [notif('a', NOW), notif('b', NOW), notif('c', NOW, { readAt: lue })];
    expect(marquerLues(items, ['a']).map((n) => !!n.readAt)).toEqual([true, false, true]);
    expect(marquerLues(items, null).every((n) => n.readAt)).toBe(true);
    expect(marquerLues(items, null)[2].readAt).toBe(lue);
  });
});

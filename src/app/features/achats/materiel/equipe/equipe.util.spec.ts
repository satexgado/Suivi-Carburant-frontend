import { EquipeMateriel, PieceEquipe } from '../../../../core/models/achats/equipe-materiel.model';
import { aSurveiller, cleArticle, consommableDe, filtrer, pastille, pastillesDe, piecesDe, pluriel, proposesDe, resumePersonne, totalConsommable, totalPieces } from './equipe.util';

function piece(id: number, over: Partial<PieceEquipe> = {}): PieceEquipe {
  return {
    id,
    code: `MAT-${id}`,
    libelle: 'Perceuse',
    articleCode: null,
    projet: { id: 1, nom: 'Expresso' },
    detenteurId: 10,
    detenteur: { id: 10, name: 'Awa' },
    recuLe: '2026-03-01',
    garantieJusquAu: null,
    etat: 'bon',
    etatLabel: 'Bon',
    statut: 'en_service',
    garantie: null,
    mouvementEnAttente: null,
    can: { signalerEtat: true, envoyerEnReparation: false, modifierGarantie: false, reaffecter: true, recuperer: true, voirFiche: true },
    ...over,
  };
}

const DATA: EquipeMateriel = {
  equipes: [
    { id: 1, nom: 'A', membreIds: [10] },
    { id: 2, nom: 'B', membreIds: [10, 11] },
  ],
  personnes: [
    { id: 10, name: 'Awa', role: 'Technicien', equipeIds: [1, 2] },
    { id: 11, name: 'Moussa', role: 'Technicien', equipeIds: [2] },
  ],
  projets: [
    { id: 1, nom: 'Expresso' },
    { id: 2, nom: 'Wave' },
  ],
  pieces: [
    piece(1),
    piece(2, { etat: 'mauvais', projet: { id: 2, nom: 'Wave' } }),
    piece(3, { detenteurId: 11, libelle: 'Meuleuse', statut: 'reparation' }),
    piece(4, { detenteurId: 11, libelle: 'perceuse', mouvementEnAttente: { id: 9, type: 'transfert', vers: 'Awa', enRetard: false } }),
  ],
  consommables: [
    { id: 1, personneId: 10, libelle: 'Gants', unite: 'paire', quantite: 4, projet: { id: 1, nom: 'Expresso' } },
    { id: 2, personneId: 11, libelle: 'Gants', unite: 'paire', quantite: 2, projet: { id: 1, nom: 'Expresso' } },
  ],
  proposes: [{ id: 5, type: 'transfert', libelle: 'Scie', quantite: null, versId: 11, depuis: '2026-03-01T10:00:00Z', enRetard: true, peutRepondre: false, projet: 'Wave' }],
};

describe('equipe.util', () => {
  it('shows « en réparation » over the state, and the state otherwise', () => {
    expect(pastille(piece(1, { etat: 'moyen' }))).toBe('moyen');
    expect(pastille(piece(1, { etat: 'bon', statut: 'reparation' }))).toBe('reparation');
  });

  it('flags what is to be watched: bad state, repair, or an offer nobody answered — and nothing else', () => {
    expect(aSurveiller(piece(1))).toBe(false);
    expect(aSurveiller(piece(1, { etat: 'moyen' }))).toBe(false);
    expect(aSurveiller(piece(1, { etat: 'mauvais' }))).toBe(true);
    expect(aSurveiller(piece(1, { statut: 'reparation' }))).toBe(true);
    expect(aSurveiller(piece(1, { mouvementEnAttente: { id: 1, type: 'transfert', vers: 'X', enRetard: false } }))).toBe(true);
  });

  it('groups the columns by article whatever the casing, the accents or the plural of nothing', () => {
    expect(cleArticle(' Perçeuse ')).toBe('perceuse');
    const vue = filtrer(DATA, {});
    expect(vue.colonnesPieces.map((c) => c.cle)).toEqual(['meuleuse', 'perceuse', 'scie']);
    expect(piecesDe(vue, 11, 'perceuse')).toHaveLength(1);
    expect(totalPieces(vue, 'perceuse')).toBe(3);
  });

  it('limits to one team, one project, or what is to be watched (which leaves the consumables out)', () => {
    expect(filtrer(DATA, { equipeId: 1 }).personnes.map((p) => p.id)).toEqual([10]);
    expect(filtrer(DATA, { equipeId: 1 }).pieces.map((p) => p.id)).toEqual([1, 2]);
    expect(filtrer(DATA, { projetId: 2 }).pieces.map((p) => p.id)).toEqual([2]);
    expect(filtrer(DATA, { projetId: 2 }).proposes).toHaveLength(1);
    const surveiller = filtrer(DATA, { surveiller: true });
    expect(surveiller.pieces.map((p) => p.id)).toEqual([2, 3, 4]);
    expect(surveiller.consommables).toEqual([]);
  });

  it('counts the consumables and keeps the offers nobody answered against the person', () => {
    const vue = filtrer(DATA, {});
    expect(consommableDe(vue, 10, 'gants')[0].quantite).toBe(4);
    expect(totalConsommable(vue, 'gants')).toEqual({ quantite: 6, unite: 'paire' });
    expect(proposesDe(vue, 11, 'scie')).toHaveLength(1);
    expect(pastillesDe(piecesDe(vue, 11, 'perceuse'), proposesDe(vue, 11, 'scie'))).toEqual(['bon', 'propose']);
  });

  it('summarises one person by article for the phone cards', () => {
    const vue = filtrer(DATA, {});
    expect(resumePersonne(vue, 11).map((g) => g.cle)).toEqual(['meuleuse', 'perceuse', 'scie']);
    expect(resumePersonne(vue, 10).map((g) => g.cle)).toEqual(['perceuse']);
  });

  it('searches a person by name, ignoring case and accents', () => {
    expect(filtrer(DATA, { recherche: 'MOUSS' }).personnes.map((p) => p.id)).toEqual([11]);
    expect(filtrer(DATA, { recherche: 'zzz' }).personnes).toEqual([]);
    expect(filtrer(DATA, { recherche: '  ' }).personnes).toHaveLength(2);
  });

  it('agrees the title with the number', () => {
    expect(pluriel('Perceuse', 3)).toBe('Perceuses');
    expect(pluriel('Perceuse', 1)).toBe('Perceuse');
    expect(pluriel('Gants', 2)).toBe('Gants');
    expect(pluriel('Multimètre numérique', 2)).toBe('Multimètre numérique');
  });

  it('follows the table of cases shared with the server and the PDF (EquipeMaterielTest)', () => {
    const attente = { id: 9, type: 'transfert', vers: 'Moussa', enRetard: false } as PieceEquipe['mouvementEnAttente'];
    const cas: [Partial<PieceEquipe>, boolean][] = [
      [{ etat: 'bon', statut: 'en_service' }, false],
      [{ etat: 'moyen', statut: 'en_service' }, false],
      [{ etat: 'mauvais', statut: 'en_service' }, true],
      [{ etat: 'bon', statut: 'reparation' }, true],
      [{ etat: 'bon', statut: 'en_service', mouvementEnAttente: attente }, true],
    ];
    for (const [over, attendu] of cas) expect(aSurveiller(piece(1, over))).toBe(attendu);
  });
});

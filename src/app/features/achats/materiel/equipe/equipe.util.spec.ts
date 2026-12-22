import { EquipeMateriel, PieceEquipe } from '../../../../core/models/achats/equipe-materiel.model';
import { aSurveiller, articlesDe, nbConsommables, pastillesPersonne, sections, cleArticle, descriptionPastilles, consommableDe, filtrer, pastille, pastillesDe, piecesDe, pluriel, proposesDe, resumePersonne, totalConsommable, totalPieces } from './equipe.util';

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
  sites: [],
  pieces: [
    piece(1),
    piece(2, { etat: 'mauvais', projet: { id: 2, nom: 'Wave' } }),
    piece(3, { detenteurId: 11, libelle: 'Meuleuse', statut: 'reparation' }),
    piece(4, { detenteurId: 11, libelle: 'perceuse', mouvementEnAttente: { id: 9, type: 'transfert', vers: 'Awa', enRetard: false } }),
  ],
  consommables: [
    { id: 1, personneId: 10, libelle: 'Gants', unite: 'paire', quantite: 4, projet: { id: 1, nom: 'Expresso' }, can: { declarer: false } },
    { id: 2, personneId: 11, libelle: 'Gants', unite: 'paire', quantite: 2, projet: { id: 1, nom: 'Expresso' }, can: { declarer: false } },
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

  it('under « À surveiller » keeps only the people concerned, the most concerned first (DC-35)', () => {
    const data: EquipeMateriel = {
      ...DATA,
      personnes: [
        { id: 9, name: 'Zéro', role: 'Technicien', equipeIds: [2] },
        { id: 10, name: 'Awa', role: 'Technicien', equipeIds: [1, 2] },
        { id: 11, name: 'Moussa', role: 'Technicien', equipeIds: [2] },
      ],
    };
    expect(filtrer(data, {}).personnes.map((p) => p.id)).toEqual([9, 10, 11]);
    // Moussa has two pieces to watch (repair + a proposal) and an offer, Awa one: Zéro holds nothing and drops out.
    expect(filtrer(data, { surveiller: true }).personnes.map((p) => p.id)).toEqual([11, 10]);
  });

  it('one article keeps its holders only, and lists the articles for the filter (DC-36)', () => {
    const vue = filtrer(DATA, { articleCle: 'gants' });
    expect(vue.pieces).toEqual([]);
    expect(vue.consommables.map((c) => c.id)).toEqual([1, 2]);
    expect(vue.personnes.map((p) => p.id)).toEqual([10, 11]);
    expect(filtrer(DATA, { articleCle: 'meuleuse' }).personnes.map((p) => p.id)).toEqual([11]);
    expect(articlesDe(DATA).map((a) => a.cle)).toEqual(['gants', 'meuleuse', 'perceuse', 'scie']);
  });

  it('says in words what the dots of a cell say in colours (DC-37)', () => {
    expect(descriptionPastilles(['bon'])).toBe('1 pièce');
    expect(descriptionPastilles(['bon', 'moyen', 'bon'])).toBe('3 pièces');
    expect(descriptionPastilles(['bon', 'mauvais', 'reparation'])).toBe('3 pièces dont 1 mauvaise, 1 en réparation');
    expect(descriptionPastilles(['mauvais', 'mauvais', 'propose'])).toBe('3 pièces dont 2 mauvaises, 1 proposée sans réponse');
  });

  it('groups what a person holds without choosing an article, and counts her different consumables (grouped columns)', () => {
    const vue = filtrer(DATA, {});
    expect(piecesDe(vue, 11, null).map((p) => p.id)).toEqual([3, 4]);
    expect(pastillesPersonne(vue, 11)).toEqual(['reparation', 'bon', 'propose']);
    expect(nbConsommables(vue, 10)).toBe(1);
    expect(nbConsommables(vue, 99)).toBe(0);
  });

  it('splits by team only when asked, lists a person in each of her teams and totals her pieces once', () => {
    const vue = filtrer(DATA, {});
    const un = sections(DATA, vue, false);
    expect(un).toHaveLength(1);
    expect(un[0].equipe).toBeNull();
    const deux = sections(DATA, vue, true);
    expect(deux.map((g) => g.equipe?.nom)).toEqual(['A', 'B']);
    expect(deux[0].personnes.map((p) => p.id)).toEqual([10]);
    expect(deux[1].personnes.map((p) => p.id)).toEqual([10, 11]);
    // Awa is in both teams but her two pieces are in the table's total only once.
    expect(deux[0].nbPieces).toBe(2);
    expect(deux[1].nbPieces).toBe(4);
    expect(vue.pieces).toHaveLength(4);
    expect(deux[1].nbSurveiller).toBe(3);
    expect(sections(DATA, filtrer(DATA, { recherche: 'zzz' }), true)).toEqual([]);
  });
});

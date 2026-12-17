import { PieceParProjet, StockParProjet } from '../../../../core/models/achats/materiel.model';
import { Filtres, SANS_SITE, filtrerPieces, filtrerStocks, grouperParDetenteur, grouperParSite, initialesDe, montantCourt } from './par-projet.util';

const moussa = { id: 1, name: 'Moussa Ndiaye', role: 'Technicien' };
const awa = { id: 2, name: 'Awa Gueye', role: 'Cheffe d’équipe' };
const dakar = { id: 10, nom: 'Dakar — Plateau', region: 'Dakar' };
const thies = { id: 11, nom: 'Thiès — Centre', region: 'Thiès' };

const piece = (id: number, over: Partial<PieceParProjet> = {}): PieceParProjet => ({
  id,
  code: `MAT-${id}`,
  libelle: 'Perceuse 18 V',
  etat: 'bon',
  enAttente: false,
  transfertVers: null,
  site: dakar,
  detenteur: moussa,
  ...over,
});
const stock = (id: number, over: Partial<StockParProjet> = {}): StockParProjet => ({ id, libelle: 'Câble FTP Cat 6', unite: 'bobine', quantite: 3, enAttente: false, detenteur: moussa, ...over });
const none: Filtres = { search: '', site: '', etat: '' };

describe('par-projet util', () => {
  it('groups by site, people by name and the project stock last', () => {
    const groupes = grouperParSite([piece(1, { detenteur: null }), piece(2, { detenteur: awa }), piece(3), piece(4, { site: thies })], []);

    expect(groupes.map((g) => g.titre)).toEqual(['Dakar — Plateau', 'Thiès — Centre']);
    expect(groupes[0]!.lignes.map((l) => l.name)).toEqual(['Awa Gueye', 'Moussa Ndiaye', 'Stock du projet']);
    expect(groupes[0]!.pieces).toBe(3);
    expect(groupes[0]!.detenteurs).toBe(2);
    expect(groupes[0]!.region).toBe('Région de Dakar');
  });

  it('puts the pieces without a site in their own block at the end; a consumable follows its holder to a real site', () => {
    const groupes = grouperParSite([piece(1, { site: null }), piece(2)], [stock(1)]);

    expect(groupes.map((g) => g.titre)).toEqual(['Dakar — Plateau', 'Site non précisé']);
    expect(groupes[0]!.lignes[0]!.stocks).toHaveLength(1);
  });

  it('keeps in a « Consommables » block the stock whose holder has no piece, or the project stock', () => {
    const groupes = grouperParSite([piece(1)], [stock(1, { detenteur: awa }), stock(2, { detenteur: null })]);

    expect(groupes.map((g) => g.titre)).toEqual(['Dakar — Plateau', 'Consommables']);
    expect(groupes[1]!.lignes.map((l) => l.name)).toEqual(['Awa Gueye', 'Stock du projet']);
  });

  it('groups by holder with their pieces and consumables together', () => {
    const groupes = grouperParDetenteur([piece(1), piece(2, { site: thies })], [stock(1)]);

    expect(groupes).toHaveLength(1);
    expect(groupes[0]!.pieces).toBe(2);
    expect(groupes[0]!.lignes[0]!.stocks).toHaveLength(1);
  });

  it('filters by site, state and a search that ignores accents and case, on code, name or holder', () => {
    const pieces = [piece(1), piece(2, { etat: 'mauvais', libelle: 'Réflectomètre' }), piece(3, { site: thies, detenteur: awa })];

    expect(filtrerPieces(pieces, { ...none, site: String(thies.id) }).map((p) => p.id)).toEqual([3]);
    expect(filtrerPieces(pieces, { ...none, etat: 'mauvais' }).map((p) => p.id)).toEqual([2]);
    expect(filtrerPieces(pieces, { ...none, search: 'reflecto' }).map((p) => p.id)).toEqual([2]);
    expect(filtrerPieces(pieces, { ...none, search: 'awa' }).map((p) => p.id)).toEqual([3]);
    expect(filtrerPieces([piece(4, { site: null })], { ...none, site: SANS_SITE })).toHaveLength(1);
  });

  it('hides the consumables when a state or a real site is chosen (they have neither)', () => {
    expect(filtrerStocks([stock(1)], none)).toHaveLength(1);
    expect(filtrerStocks([stock(1)], { ...none, etat: 'bon' })).toHaveLength(0);
    expect(filtrerStocks([stock(1)], { ...none, site: '10' })).toHaveLength(0);
    expect(filtrerStocks([stock(1)], { ...none, search: 'brassage' })).toHaveLength(0);
  });

  it('writes the initials and the short amounts', () => {
    expect(initialesDe('Cheikh Ba')).toBe('CB');
    expect(montantCourt(12_400_000)).toBe('12,4 M');
    expect(montantCourt(850_000)).toBe('850 k');
    expect(montantCourt(884_500)).toBe('885 k');
    expect(montantCourt(63_000)).toBe('63 k');
    expect(montantCourt(9_500)).toMatch(/^9\s500$/);
    expect(montantCourt(-8_277_500)).toBe('−8,3 M');
  });
});

import { EquipesVue, VueEquipe, VueSuivi } from '../../../core/models/admin/equipe.model';
import { equipesApresDepot, filtrerVue, libellePieces, phraseDeplacement } from './equipes.util';

const resp = (id: number, name: string) => ({ id, name, role: 'Chef', pieces: 0 });
const A: VueEquipe = { id: 1, nom: 'A', responsable: resp(10, 'Chef A'), membres: [], piecesASuivre: 0 };
const B: VueEquipe = { id: 2, nom: 'B', responsable: resp(20, 'Chef B'), membres: [], piecesASuivre: 0 };
const awa: VueSuivi = {
  id: 5,
  name: 'Awa',
  role: 'Technicien',
  pieces: 0,
  masque: false,
  equipes: [
    { id: 1, nom: 'A', responsable: false },
    { id: 3, nom: 'C', responsable: false },
  ],
};

describe('equipes.util', () => {
  it('writes the number of pieces in plain words', () => {
    expect(libellePieces(0)).toBe('aucune pièce');
    expect(libellePieces(1)).toBe('1 pièce');
    expect(libellePieces(4)).toBe('4 pièces');
  });

  it('moves a person out of one team, or keeps them in both, without duplicating', () => {
    expect(equipesApresDepot(awa, 1, 2, 'deplacer')).toEqual([3, 2]);
    expect(equipesApresDepot(awa, 1, 2, 'ajouter')).toEqual([1, 3, 2]);
    expect(equipesApresDepot(awa, null, 3, 'ajouter')).toEqual([1, 3]);
  });

  it('says who follows the equipment after a move, in one sentence when both teams share a leader', () => {
    expect(phraseDeplacement('deplacer', A, B)).toBe('Quitte A. Seule Chef B suivra son matériel.');
    expect(phraseDeplacement('ajouter', A, B)).toBe('Reste dans A. Chef A et Chef B suivront son matériel.');
    const memeChef = { ...B, responsable: A.responsable };
    expect(phraseDeplacement('ajouter', A, memeChef)).toBe('Reste dans A. Chef A suit son matériel dans les deux équipes.');
    expect(phraseDeplacement('deplacer', A, memeChef)).toBe('Quitte A. Chef A suit déjà son matériel dans B.');
  });

  it('ignores accents and case when searching', () => {
    const vue: EquipesVue = { equipes: [{ ...A, nom: 'Thiès' }], personnes: [awa], masques: 0 };
    expect(filtrerVue(vue, 'THIES').equipes.length).toBe(1);
    expect(filtrerVue(vue, 'zzz').equipes.length).toBe(0);
    expect(filtrerVue(vue, '').personnes.length).toBe(1);
  });
});

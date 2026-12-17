import { DemandeMateriel } from '../../../core/models/achats/demande-materiel.model';
import { actionKind, ageDays, agoLabel, closable, stageIndex, stageLabel, stageSegments, statutPill, waitDays } from './traitement.util';

const d = (statut: DemandeMateriel['statut'], etape: DemandeMateriel['etape'] = null) => ({ statut, etape }) as Pick<DemandeMateriel, 'statut' | 'etape'>;

describe('traitement.util', () => {
  it('places a request on one of the seven steps and names what it waits for', () => {
    expect([stageIndex(d('en_attente', 'besoin_a_valider')), stageLabel(d('en_attente', 'besoin_a_valider'))]).toEqual([1, 'Besoin à valider']);
    expect([stageIndex(d('en_attente', 'prix_a_estimer')), stageLabel(d('en_attente', 'prix_a_estimer'))]).toEqual([2, 'Prix à estimer']);
    expect([stageIndex(d('en_attente', 'renvoyee')), stageLabel(d('en_attente', 'renvoyee'))]).toEqual([2, 'Renvoyée à l’achat']);
    expect([stageIndex(d('en_attente', 'prix_a_valider')), stageLabel(d('en_attente', 'prix_a_valider'))]).toEqual([3, 'Prix à valider']);
    expect([stageIndex(d('validee')), stageLabel(d('validee'))]).toEqual([4, 'À commander']);
    expect(stageIndex({ ...d('en_approvisionnement'), lignes: [{ livraison: 'en_attente' }] })).toBe(4);
    expect([stageIndex({ ...d('en_approvisionnement'), lignes: [{ livraison: 'livre' }, { livraison: 'en_attente' }] }), stageLabel(d('en_approvisionnement'))]).toEqual([5, 'Livraison en cours']);
    expect(stageIndex(d('cloturee'))).toBe(7);
    expect(stageIndex(d('rejetee'))).toBe(-1);
  });

  it('draws the bars: what is behind is done, the step is current, the rest is to come', () => {
    expect(stageSegments(d('en_attente', 'prix_a_valider'))).toEqual(['done', 'done', 'done', 'current', 'todo', 'todo', 'todo']);
    expect(stageSegments(d('cloturee'))).toEqual(Array(7).fill('done'));
    expect(stageSegments(d('rejetee'))).toEqual(Array(7).fill('todo'));
  });

  it('ages a request in whole days and counts the wait from its last move', () => {
    const now = new Date('2026-12-10T12:00:00Z').getTime();
    expect(ageDays('2026-12-01T12:00:00Z', now)).toBe(9);
    expect(ageDays('2026-12-10T08:00:00Z', now)).toBe(0);
    expect(ageDays('2027-01-01T00:00:00Z', now)).toBe(0);
    expect(ageDays(null, now)).toBe(0);
    expect(agoLabel(0)).toBe('aujourd’hui');
    expect(agoLabel(9)).toBe('il y a 9 j');
    expect(waitDays({ createdAt: '2026-11-01T12:00:00Z', derniereActionAt: '2026-12-07T12:00:00Z' }, now)).toBe(3);
    expect(waitDays({ createdAt: '2026-12-05T12:00:00Z' }, now)).toBe(5);
  });

  it('shows the closing only when the server rule would accept it', () => {
    const lines = (...l: Array<Partial<DemandeMateriel['lignes'][number]>>) => l as DemandeMateriel['lignes'];
    const ok = { can: { cloturer: true } as DemandeMateriel['can'], lignes: lines({ livraison: 'livre', prixReel: 10 }, { livraison: 'non_livre', resteOuvert: false }) };
    expect(closable(ok)).toBe(true);
    expect(closable({ ...ok, can: { cloturer: false } as DemandeMateriel['can'] })).toBe(false);
    expect(closable({ ...ok, lignes: lines({ livraison: 'en_attente' }) })).toBe(false);
    expect(closable({ ...ok, lignes: lines({ livraison: 'non_livre', resteOuvert: true }) })).toBe(false);
    expect(closable({ ...ok, lignes: lines({ livraison: 'livre', prixReel: null }) })).toBe(false);
  });

  it('reads the action a request waits on from the flags the server computed', () => {
    const can = (over: Partial<DemandeMateriel['can']>) => ({ can: { decideBesoin: false, estimer: false, decidePrix: false, approvisionner: false, cloturer: false, ...over } });
    expect(actionKind({ ...can({ estimer: true }), statut: 'en_attente' })).toBe('estimer');
    expect(actionKind({ ...can({ decideBesoin: true }), statut: 'en_attente' })).toBe('besoin');
    expect(actionKind({ ...can({ decidePrix: true }), statut: 'en_attente' })).toBe('prix');
    expect(actionKind({ ...can({ approvisionner: true }), statut: 'validee' })).toBe('commande');
    expect(actionKind({ ...can({ approvisionner: true }), statut: 'en_approvisionnement' })).toBe('livraison');
    expect(actionKind({ ...can({}), statut: 'en_attente' })).toBeNull();
  });

  it('shows short status words', () => {
    expect(statutPill(d('en_attente', 'prix_a_valider'))).toEqual({ label: 'En attente', variant: 'info' });
    expect(statutPill(d('en_attente', 'renvoyee')).variant).toBe('danger');
    expect(statutPill(d('validee')).label).toBe('Validée');
    expect(statutPill(d('en_approvisionnement')).variant).toBe('warning');
  });
});

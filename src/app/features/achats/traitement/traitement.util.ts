import { DemandeMateriel } from '../../../core/models/achats/demande-materiel.model';
import { DsBadgeVariant } from '../../../design-system/ui/ds-badge/ds-badge.component';

/** The seven steps of the life of a request — the same words as the file of the request (« Dossier »). */
export const STAGES = ['Soumise', 'Besoin validé', 'Prix estimés', 'Prix validé', 'Approvisionnement', 'Livraison', 'Clôturée'] as const;

type StageSource = Pick<DemandeMateriel, 'statut' | 'etape'> & { lignes?: Pick<DemandeMateriel['lignes'][number], 'livraison'>[] };

/**
 * Index (0–6) of the step the request is waiting on; 7 once closed; -1 when rejected (it left the cycle). Procurement and
 * delivery run side by side: once a line has been handled the request is « en livraison ».
 */
export function stageIndex(d: StageSource): number {
  switch (d.statut) {
    case 'cloturee':
      return STAGES.length;
    case 'rejetee':
      return -1;
    case 'validee':
      return 4;
    case 'en_approvisionnement':
      return (d.lignes ?? []).some((l) => l.livraison !== 'en_attente') ? 5 : 4;
    default:
      return d.etape === 'besoin_a_valider' ? 1 : d.etape === 'prix_a_valider' ? 3 : 2;
  }
}

/** What the request is waiting for, in the words of the screen (« Prix à valider », « À commander »…). */
export function stageLabel(d: StageSource): string {
  switch (d.statut) {
    case 'cloturee':
      return 'Clôturée';
    case 'rejetee':
      return 'Rejetée';
    case 'en_approvisionnement':
      return 'Livraison en cours';
    case 'validee':
      return 'À commander';
    default:
      return d.etape === 'besoin_a_valider' ? 'Besoin à valider' : d.etape === 'prix_a_valider' ? 'Prix à valider' : d.etape === 'renvoyee' ? 'Renvoyée à l’achat' : 'Prix à estimer';
  }
}

export type SegmentState = 'done' | 'current' | 'todo';

/** The segments of the progress bar of a row. */
export function stageSegments(d: StageSource): SegmentState[] {
  const index = stageIndex(d);
  return STAGES.map((_, i): SegmentState => (index < 0 ? 'todo' : i < index ? 'done' : i === index ? 'current' : 'todo'));
}

/** Whole days since an ISO date (never negative). */
export function ageDays(iso: string | null | undefined, now: number = Date.now()): number {
  if (!iso) return 0;
  return Math.max(0, Math.floor((now - new Date(iso).getTime()) / 86_400_000));
}

/** Days the request has been at its current step (since its last history entry; its creation if it has none yet). */
export const waitDays = (d: Pick<DemandeMateriel, 'createdAt' | 'derniereActionAt'>, now: number = Date.now()): number => ageDays(d.derniereActionAt ?? d.createdAt, now);

/** « il y a 9 j » / « aujourd’hui ». */
export function agoLabel(days: number): string {
  return days === 0 ? 'aujourd’hui' : `il y a ${days} j`;
}

/** « 3 j » next to a row. */
export const daysLabel = (days: number): string => `${days} j`;

/** The queue (« file ») whose action the request is waiting on for THIS caller, from the server's `can` flags. */
export function actionKind(d: Pick<DemandeMateriel, 'can' | 'statut'>): 'estimer' | 'besoin' | 'prix' | 'commande' | 'livraison' | null {
  if (d.can.estimer) return 'estimer';
  if (d.can.decideBesoin) return 'besoin';
  if (d.can.decidePrix) return 'prix';
  if (d.can.approvisionner) return d.statut === 'validee' ? 'commande' : 'livraison';
  return null;
}

/** The status pill of « Traitement »: short words (the step has its own column), colours as the queue reads them. */
export function statutPill(d: Pick<DemandeMateriel, 'statut' | 'etape'>): { label: string; variant: DsBadgeVariant } {
  switch (d.statut) {
    case 'validee':
      return { label: 'Validée', variant: 'success' };
    case 'en_approvisionnement':
      return { label: 'En approvisionnement', variant: 'warning' };
    case 'cloturee':
      return { label: 'Clôturée', variant: 'neutral' };
    case 'rejetee':
      return { label: 'Rejetée', variant: 'danger' };
    default:
      return { label: 'En attente', variant: d.etape === 'renvoyee' ? 'danger' : 'info' };
  }
}

/** The same rule the server enforces at the closing, shown in advance so the button is not a trap. */
export function closable(d: Pick<DemandeMateriel, 'can' | 'lignes'>): boolean {
  return d.can.cloturer && d.lignes.every((l) => l.livraison !== 'en_attente' && !(l.livraison === 'non_livre' && l.resteOuvert) && !(l.livraison === 'livre' && l.prixReel == null));
}

import { Materiel, Mouvement } from '../../../core/models/achats/materiel.model';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** « il y a 25 min », « il y a 3 jours », then a plain date (« 12 nov. », with the year when it is not this one). */
export function relativeDate(iso: string, now: number = Date.now()): string {
  const at = new Date(iso);
  const elapsed = Math.max(0, now - at.getTime());
  if (elapsed < MINUTE) return 'à l’instant';
  if (elapsed < HOUR) return `il y a ${Math.floor(elapsed / MINUTE)} min`;
  if (elapsed < DAY) return `il y a ${Math.floor(elapsed / HOUR)} h`;
  if (elapsed < 7 * DAY) {
    const days = Math.floor(elapsed / DAY);
    return `il y a ${days} jour${days > 1 ? 's' : ''}`;
  }
  return shortDate(iso, now);
}

/** « 12 nov. » (« 12 nov. 2025 » when the year is not the current one). */
export function shortDate(iso: string, now: number = Date.now()): string {
  const at = new Date(iso);
  const sameYear = at.getFullYear() === new Date(now).getFullYear();
  return new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }) }).format(at);
}

/** The « Dernier mouvement » cell: « Transfert · il y a 25 min ». */
export function dernierMouvementLabel(dernier: Materiel['dernierMouvement'], now: number = Date.now()): string {
  return dernier ? `${dernier.typeLabel} · ${relativeDate(dernier.at, now)}` : '—';
}

/** « sans réponse depuis 3 j » — whole days since the hand-over was offered. */
export function sansReponseLabel(depuis: string, now: number = Date.now()): string {
  return `sans réponse depuis ${Math.max(1, Math.floor((now - new Date(depuis).getTime()) / DAY))} j`;
}

/** Initials of the journal line (« ÉT », « TR », « RM », « RÇ »…): what kind of event it is, at a glance. */
export const MOUVEMENT_ICONE: Record<Mouvement['type'], string> = {
  reception: 'fa-box-open',
  remise: 'fa-hand-holding',
  transfert: 'fa-exchange-alt',
  retour_stock: 'fa-warehouse',
  etat: 'fa-heartbeat',
  sortie: 'fa-sign-out-alt',
  annulation: 'fa-ban',
  reparation_debut: 'fa-tools',
  reparation_fin: 'fa-wrench',
  entree_parc: 'fa-plus',
  utilisation: 'fa-clipboard-check',
  perte: 'fa-exclamation-triangle',
  recuperation: 'fa-undo',
};

/** « 3 bobines », « 5 rouleaux », « 1 paire »: the unit of a consumable agrees with its quantity. */
export function uniteAccordee(unite: string, quantite: number): string {
  if (quantite <= 1 || /[sx]$/.test(unite)) return unite;
  return unite.endsWith('eau') ? `${unite}x` : `${unite}s`;
}

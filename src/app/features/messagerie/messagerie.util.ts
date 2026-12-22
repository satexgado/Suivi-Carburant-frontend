import { FilItem, SujetType } from '../../core/models/messagerie.model';

/** The latest page of a thread plus the older pages loaded on request, once each, oldest first (a refresh brings the latest page again). */
export function fusionnerFil(anciens: FilItem[], recents: FilItem[]): FilItem[] {
  if (!anciens.length) return recents;
  const parCle = new Map<string, FilItem>();
  for (const i of [...anciens, ...recents]) parCle.set(i.kind + i.id, i);
  return [...parCle.values()].sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : a.id - b.id));
}

const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];

function memeJour(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

/** « 10:42 » today, « Hier », then « 21/12 »: what the list shows beside a discussion. */
export function heureListe(iso: string | null, now: Date = new Date()): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (memeJour(d, now)) return heure(iso);
  const hier = new Date(now);
  hier.setDate(now.getDate() - 1);
  if (memeJour(d, hier)) return 'Hier';
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function heure(iso: string): string {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** « AUJOURD'HUI », « HIER », otherwise the day written out: the separator between days of a thread. */
export function libelleJour(iso: string, now: Date = new Date()): string {
  const d = new Date(iso);
  if (memeJour(d, now)) return 'Aujourd’hui';
  const hier = new Date(now);
  hier.setDate(now.getDate() - 1);
  if (memeJour(d, hier)) return 'Hier';
  const mois = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  return `${JOURS[d.getDay()]} ${d.getDate()} ${mois[d.getMonth()]}`;
}

export interface Segment {
  texte: string;
  mention: boolean;
}

/** Cuts a message into plain text and « @Name » chips — only the names the server confirmed as mentioned. */
export function segmenter(corps: string, noms: string[]): Segment[] {
  const retenus = [...new Set(noms)].filter((n) => n && corps.includes('@' + n)).sort((a, b) => b.length - a.length);
  if (retenus.length === 0) return [{ texte: corps, mention: false }];
  const motif = new RegExp('(' + retenus.map((n) => '@' + n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')', 'g');
  return corps
    .split(motif)
    .filter((p) => p !== '')
    .map((p) => ({ texte: p, mention: p.startsWith('@') && retenus.includes(p.slice(1)) }));
}

export type Ligne = { type: 'jour'; texte: string; cle: string } | { type: 'item'; item: FilItem; groupe: boolean };

/** The thread with its day separators; a message directly after another one by the same person within 5 minutes is « grouped » (no name repeated). */
export function lignesDuFil(fil: FilItem[], now: Date = new Date()): Ligne[] {
  const lignes: Ligne[] = [];
  let dernierJour = '';
  let precedent: FilItem | null = null;
  for (const item of fil) {
    const jour = new Date(item.at).toDateString();
    if (jour !== dernierJour) {
      lignes.push({ type: 'jour', texte: libelleJour(item.at, now), cle: jour });
      dernierJour = jour;
      precedent = null;
    }
    const groupe =
      item.kind === 'message' &&
      precedent?.kind === 'message' &&
      precedent.auteur?.id === item.auteur?.id &&
      !precedent.cite &&
      new Date(item.at).getTime() - new Date(precedent.at).getTime() < 5 * 60_000;
    lignes.push({ type: 'item', item, groupe });
    precedent = item;
  }
  return lignes;
}

export function tailleLisible(octets: number): string {
  if (octets < 1024) return `${octets} o`;
  if (octets < 1024 * 1024) return `${Math.round(octets / 1024)} Ko`;
  return `${(octets / 1024 / 1024).toFixed(1).replace('.', ',')} Mo`;
}

/** A stable pastel for an avatar, derived from the name (never from a role). */
export function couleurAvatar(nom: string): { background: string; color: string } {
  let h = 0;
  for (const c of nom) h = (h * 31 + c.charCodeAt(0)) % 360;
  return { background: `oklch(90% 0.05 ${h})`, color: `oklch(34% 0.09 ${h})` };
}

export const ICONES_SUJET: Record<SujetType, string> = {
  demande_carburant: 'fa-gas-pump',
  demande_achat: 'fa-file-invoice',
  materiel: 'fa-toolbox',
  vehicule: 'fa-car',
};

import { AppNotification, NotificationModule } from '../../core/models/notification.model';
import { Accueil } from '../accueil/accueil.model';
import { TacheLigne, construireVue } from '../accueil/accueil.util';

export const MODULES: Record<NotificationModule, { label: string; icon: string }> = {
  carburant: { label: 'Carburant', icon: 'fas fa-gas-pump' },
  achats: { label: 'Achats et matériel', icon: 'fas fa-boxes' },
  messages: { label: 'Messages', icon: 'fas fa-comment-dots' },
};

/** One line of « À savoir »: a notification, or several alike of the same day (`items`, the most recent first). */
export interface InfoLigne {
  id: string;
  module: NotificationModule;
  titre: string;
  detail: string;
  /** « 10:42 » today and yesterday, « 23 déc. » before. */
  quand: string;
  nonLue: boolean;
  items: AppNotification[];
}

export interface InfoJour {
  label: string;
  lignes: InfoLigne[];
}

/** The tasks of the Accueil, the late ones first (the bell only shows the first few). The draft left on the device stays on the Accueil. */
export function tachesDe(data: Accueil): TacheLigne[] {
  const vue = construireVue(data, null);
  const toutes = [...vue.pourVous, ...vue.files];
  return [...toutes.filter((t) => t.enRetard), ...toutes.filter((t) => !t.enRetard)];
}

/** A personal line of the Accueil says no module: only the rejected request belongs to the fuel. */
export function moduleTache(t: TacheLigne): NotificationModule {
  return t.module ?? (t.id === 'demande_rejetee' ? 'carburant' : 'achats');
}

/** « En retard · 12 jours », « Depuis 3 jours », « Aujourd’hui » — or nothing when the age is not known. */
export function attente(t: TacheLigne): string {
  if (t.enRetard) return `En retard · ${t.age || t.retardDepuis}`;
  if (!t.age) return '';
  return t.age.startsWith('aujourd') ? 'Aujourd’hui' : `Depuis ${t.age}`;
}

/** A task opens where it is done: the panels live on the Accueil. */
export function lienTache(t: TacheLigne): string {
  return t.action.kind === 'lien' ? t.action.route : `/accueil?faire=${encodeURIComponent(t.id)}`;
}

function jourDe(d: Date): number {
  return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
}

export function heure(iso: string): string {
  return new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
}

/** By day, the most recent first; the same act of the same person on the same day makes one line. */
export function parJour(items: AppNotification[], now: Date = new Date()): InfoJour[] {
  const jours = new Map<string, InfoLigne[]>();
  const groupes = new Map<string, InfoLigne>();
  for (const n of items) {
    const date = new Date(n.createdAt);
    const ecart = Math.round((jourDe(now) - jourDe(date)) / 86_400_000);
    const cle = n.groupe ? `${jourDe(date)}|${n.groupe.cle}` : null;
    const existante = cle ? groupes.get(cle) : undefined;
    if (existante) {
      existante.items.push(n);
      existante.nonLue ||= !n.readAt;
      continue;
    }
    const ligne: InfoLigne = {
      id: n.id,
      module: n.module,
      titre: n.titre,
      detail: n.detail ?? '',
      quand: ecart <= 1 ? heure(n.createdAt) : date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }),
      nonLue: !n.readAt,
      items: [n],
    };
    if (cle) groupes.set(cle, ligne);
    const label = ecart <= 0 ? 'Aujourd’hui' : ecart === 1 ? 'Hier' : 'Plus tôt';
    jours.set(label, [...(jours.get(label) ?? []), ligne]);
  }
  for (const ligne of groupes.values()) {
    if (ligne.items.length < 2) continue;
    ligne.titre = ligne.items[0].groupe!.titre.replace('{n}', String(ligne.items.length));
    ligne.detail = [...new Set(ligne.items.map((n) => sansGuillemets(n.groupe!.objet)))].join(', ');
  }
  return [...jours].map(([label, lignes]) => ({ label, lignes }));
}

/** « 2 × « Visserie » » → « 2 × Visserie »: a list of names reads better without its quotes. */
export function sansGuillemets(objet: string): string {
  return objet.replace(/[«»]/g, '').replace(/\s+/g, ' ').trim();
}

/** Copies of these notifications marked read (the server is told apart). */
export function marquerLues(items: AppNotification[], ids: string[] | null): AppNotification[] {
  const quand = new Date().toISOString();
  return items.map((n) => (n.readAt || (ids && !ids.includes(n.id)) ? n : { ...n, readAt: quand }));
}

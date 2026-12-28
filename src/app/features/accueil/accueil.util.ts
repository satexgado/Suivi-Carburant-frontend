import { Accueil, AccueilFile, AccueilPourVous, FileKey } from './accueil.model';

/** A draft of the fuel request found on this device (never on the server): only its plate and its age are read. */
export interface BrouillonSaisie {
  matricule: string | null;
  savedAt: Date;
}

/** One line of the Accueil: a verb, a number, the oldest request, an age and one button. */
export interface TacheLigne {
  id: string;
  icon: string;
  /** Which module it belongs to (shown as a tag on the shared queues). */
  module: 'carburant' | 'achats' | null;
  titre: string;
  detail: string;
  /** « 8 jours » — how long the oldest request has waited. Empty for a personal line. */
  age: string;
  enRetard: boolean;
  /** « depuis le 12 déc. » for a late line. */
  retardDepuis: string;
  /** `lien` goes to the page; the others open a side panel on the screen itself (`demande`: the purchase request in `cible`). */
  action: { label: string; route: string; kind: 'lien' | 'refaire' | 'rattacher' | 'pieces' | 'demande' | 'carburant' };
  /** What the headline says about it: « la validation des demandes de carburant ». */
  court: string;
  /** The identifier of the thing behind the button (a rejected demande to redo). */
  cible?: number;
  /** The other requests of the same queue (oldest first, `cible` included): the side panel walks through them. */
  cibles?: number[];
}

export function pluriel(n: number, un: string, plusieurs: string): string {
  return n > 1 ? plusieurs : un;
}

/** « aujourd'hui », « 1 jour », « 8 jours ». */
export function ageLabel(jours: number): string {
  if (jours <= 0) return "aujourd'hui";
  return `${jours} ${pluriel(jours, 'jour', 'jours')}`;
}

/** « 9 déc. » */
export function dateCourte(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
}

const MODULE_DE: Record<FileKey, 'carburant' | 'achats'> = {
  carburant_a_valider: 'carburant',
  anomalies_hautes: 'carburant',
  a_regulariser: 'carburant',
  achats_a_valider: 'achats',
  achats_a_estimer: 'achats',
  achats_a_commander: 'achats',
  achats_a_receptionner: 'achats',
  achats_a_cloturer: 'achats',
  articles_a_rattacher: 'achats',
};

/** What a queue says when nobody waits in it — a sentence with a check, never a row. */
export const FILE_VIDE: Record<FileKey, string> = {
  carburant_a_valider: 'Aucune demande de carburant à valider.',
  anomalies_hautes: 'Aucune anomalie haute en attente.',
  a_regulariser: 'Rien à régulariser : toutes les demandes ont leur véhicule et leur chauffeur.',
  achats_a_valider: 'Aucune demande de matériel à valider.',
  achats_a_estimer: 'Aucun prix à estimer.',
  achats_a_commander: 'Rien à commander.',
  achats_a_receptionner: 'Aucune commande à réceptionner.',
  achats_a_cloturer: 'Aucune commande à clôturer.',
  articles_a_rattacher: 'Aucun article à rattacher au catalogue.',
};

function plusAncienne(file: AccueilFile): string {
  const o = file.plusAncienne;
  if (!o) return '';
  return [o.reference, o.detail].filter(Boolean).join(' · ');
}

function ligneFile(file: AccueilFile): TacheLigne {
  const n = file.count;
  const base = {
    id: file.key,
    module: MODULE_DE[file.key],
    age: ageLabel(file.ageJours),
    enRetard: file.enRetard,
    retardDepuis: file.plusAncienne?.depuis ? `depuis le ${dateCourte(file.plusAncienne.depuis)}` : '',
  };
  const ancienne = plusAncienne(file);
  switch (file.key) {
    case 'carburant_a_valider': {
      const haute = file.avecAnomalieHaute ?? 0;
      return {
        ...base,
        icon: 'fas fa-check',
        titre: `Valider ${n} ${pluriel(n, 'demande', 'demandes')} de carburant`,
        detail: `La plus ancienne : ${ancienne}${haute > 0 ? ` · ${haute} ${pluriel(haute, 'porte', 'portent')} une anomalie haute` : ''}`,
        action: { label: 'Valider', route: '/validation', kind: 'carburant' },
        cibles: file.ids,
        court: 'la validation des demandes de carburant',
      };
    }
    case 'anomalies_hautes':
      return {
        ...base,
        icon: 'fas fa-exclamation-triangle',
        titre: `Examiner ${n} ${pluriel(n, 'anomalie haute', 'anomalies hautes')}`,
        detail: `La plus ancienne : ${ancienne}`,
        action: { label: 'Examiner', route: '/anomalies', kind: 'carburant' },
        cibles: file.ids,
        court: 'les anomalies hautes',
      };
    case 'achats_a_valider':
      return {
        ...base,
        icon: 'fas fa-check',
        titre: `Valider ${n} ${pluriel(n, 'demande', 'demandes')} de matériel`,
        detail: `Besoin ou prix estimé · la plus ancienne : ${ancienne}`,
        action: { label: 'Valider', route: '/achats/traitement', kind: 'demande' },
        cible: file.plusAncienne?.id ?? undefined,
        cibles: file.ids,
        court: 'la validation des demandes de matériel',
      };
    case 'achats_a_estimer': {
      const renvoyees = file.renvoyees ?? 0;
      return {
        ...base,
        icon: 'fas fa-calculator',
        titre: `Estimer les prix de ${n} ${pluriel(n, 'demande', 'demandes')}`,
        detail: `${renvoyees > 0 ? `Dont ${renvoyees} ${pluriel(renvoyees, 'renvoyée', 'renvoyées')} à l’achat · ` : ''}la plus ancienne : ${ancienne}`,
        action: { label: 'Estimer', route: '/achats/traitement', kind: 'demande' },
        cible: file.plusAncienne?.id ?? undefined,
        cibles: file.ids,
        court: 'l’estimation des prix',
      };
    }
    case 'achats_a_commander':
      return {
        ...base,
        icon: 'fas fa-shopping-cart',
        titre: `Commander pour ${n} ${pluriel(n, 'demande', 'demandes')}`,
        detail: `Prix validés · la plus ancienne : ${ancienne}`,
        action: { label: 'Commander', route: '/achats/traitement', kind: 'demande' },
        cible: file.plusAncienne?.id ?? undefined,
        cibles: file.ids,
        court: 'les commandes à passer',
      };
    case 'achats_a_receptionner':
      return {
        ...base,
        icon: 'fas fa-truck',
        titre: `Réceptionner ou remettre ${n} ${pluriel(n, 'commande', 'commandes')}`,
        detail: `${file.articlesAttendus ? `${file.articlesAttendus} ${pluriel(file.articlesAttendus, 'article encore attendu', 'articles encore attendus')} · ` : ''}la plus ancienne : ${ancienne}${file.plusAncienne?.depuis ? `, commandée le ${dateCourte(file.plusAncienne.depuis)}` : ''}`,
        action: { label: 'Ouvrir', route: '/achats/traitement', kind: 'demande' },
        cible: file.plusAncienne?.id ?? undefined,
        cibles: file.ids,
        court: 'les réceptions de matériel',
      };
    case 'achats_a_cloturer':
      return {
        ...base,
        icon: 'fas fa-check-double',
        titre: `Clôturer ${n} ${pluriel(n, 'commande reçue', 'commandes reçues')}`,
        detail: `Plus rien n’est attendu · la plus ancienne : ${ancienne}`,
        // The page of the request: the delivery panel has no « Clôturer ».
        action: { label: 'Clôturer', route: file.plusAncienne?.id ? `/achats/demandes/${file.plusAncienne.id}` : '/achats/traitement', kind: 'lien' },
        court: 'les commandes à clôturer',
      };
    case 'articles_a_rattacher':
      return {
        ...base,
        icon: 'fas fa-link',
        titre: `Rattacher ${n} ${pluriel(n, 'article', 'articles')} au catalogue`,
        detail: 'Demandes hors catalogue : rattachez-les à un article existant ou créez-le',
        action: { label: 'Rattacher', route: '/admin/achats-catalogue', kind: 'rattacher' },
        court: 'les articles à rattacher',
      };
    case 'a_regulariser':
      return {
        ...base,
        icon: 'fas fa-link',
        titre: `Régulariser ${n} ${pluriel(n, 'demande', 'demandes')}`,
        detail: `Sans véhicule ou chauffeur lié · la plus ancienne : ${ancienne}`,
        action: { label: 'Régulariser', route: '/historique/a-regulariser', kind: 'carburant' },
        cibles: file.ids,
        court: 'les demandes à régulariser',
      };
  }
}

function lignePourVous(item: AccueilPourVous): TacheLigne {
  const base = { id: item.key, module: null, age: '', enRetard: item.enRetard, retardDepuis: item.depuis ? `depuis le ${dateCourte(item.depuis)}` : '' };
  switch (item.key) {
    case 'pieces_a_accepter': {
      const autres = item.count - 1;
      return {
        ...base,
        icon: 'fas fa-hand-holding',
        titre: `Accepter ${item.count} ${pluriel(item.count, 'pièce qu’on vous remet', 'pièces qu’on vous remet')}`,
        detail: `${item.premiere ?? 'Une pièce'}${autres > 0 ? ` et ${autres} ${pluriel(autres, 'autre', 'autres')}` : ''} · remises par ${item.de.join(', ') || 'un collègue'}`,
        action: { label: `Voir ${pluriel(item.count, 'la pièce', `les ${item.count} pièces`)}`, route: '/achats/mon-materiel', kind: 'pieces' },
        court: 'les pièces qu’on vous remet',
      };
    }
    case 'question_achat':
      return {
        ...base,
        icon: 'fas fa-question',
        titre: 'Répondre à la question de l’achat',
        detail: `${item.numero} — « ${item.message} »`,
        action: { label: 'Répondre à l’achat', route: `/achats/demandes/${item.id}`, kind: 'lien' },
        court: 'la question de l’achat',
      };
    case 'demande_rejetee': {
      const motif = [item.motifRejetLabel, item.motifRejetPrecision].filter(Boolean).join(' : ');
      return {
        ...base,
        icon: 'fas fa-redo',
        titre: 'Refaire une demande rejetée',
        // With several of them, say which one this is.
        detail: `${item.count > 1 ? `La plus récente des ${item.count} à refaire : ` : ''}${item.matricule}${item.date ? ` · ${dateCourte(item.date)}` : ''} · ${new Intl.NumberFormat('fr-FR').format(item.montant)} FCFA${motif ? ` — « ${motif} »` : ''}`,
        action: { label: 'Refaire', route: '/saisie', kind: 'refaire' },
        court: 'la demande rejetée à refaire',
        cible: item.id,
      };
    }
  }
}

function ligneBrouillon(b: BrouillonSaisie, now: Date): TacheLigne {
  // Calendar days (« hier » means yesterday's date, not 24 h ago).
  const jourDe = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  const jours = Math.round((jourDe(now) - jourDe(b.savedAt)) / 86_400_000);
  const quand = jours <= 0 ? `aujourd’hui à ${b.savedAt.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}` : jours === 1 ? 'hier' : `il y a ${jours} jours`;
  return {
    id: 'saisie_commencee',
    icon: 'fas fa-pen',
    module: null,
    titre: 'Terminer la saisie commencée',
    detail: `${b.matricule ? `${b.matricule} · ` : ''}commencée ${quand}`,
    age: '',
    enRetard: false,
    retardDepuis: '',
    action: { label: 'Reprendre', route: '/saisie', kind: 'lien' },
    court: 'la saisie commencée',
  };
}

export interface AccueilVue {
  pourVous: TacheLigne[];
  /** Shared queues that hold something (already sorted by the server: late first, then the oldest). */
  files: TacheLigne[];
  /** Shared queues the user may treat but that are empty: one sentence each. */
  vides: { key: FileKey; texte: string }[];
  /** True when the user may treat at least one shared queue. */
  aDesFiles: boolean;
}

export function construireVue(data: Accueil, brouillon: BrouillonSaisie | null, now: Date = new Date()): AccueilVue {
  const pourVous = [...data.pourVous.map(lignePourVous), ...(brouillon ? [ligneBrouillon(brouillon, now)] : [])];
  return {
    pourVous,
    files: data.files.filter((f) => f.count > 0).map(ligneFile),
    vides: data.files.filter((f) => f.count === 0).map((f) => ({ key: f.key, texte: FILE_VIDE[f.key] })),
    aDesFiles: data.files.length > 0,
  };
}

/** The sentence under the greeting: how many things wait (`debut`, shown in bold) and what to do first (`suite`). */
export function phraseResume(vue: AccueilVue): { nombre: number; debut: string; suite: string } {
  const toutes = [...vue.pourVous, ...vue.files];
  const nombre = toutes.length;
  if (nombre === 0) return { nombre, debut: '', suite: 'Tout est à jour : rien n’attend une action de votre part.' };
  const debut = `${nombre} ${pluriel(nombre, 'tâche', 'tâches')}`;
  if (!vue.aDesFiles) return { nombre, debut, suite: `${pluriel(nombre, 'vous attend', 'vous attendent')}.` };
  const premiere = toutes.find((t) => t.enRetard) ?? toutes[0];
  // « 12 déc. » already ends with a dot: the sentence's own full stop must not double it.
  const retard = premiere.enRetard ? `, en retard ${premiere.retardDepuis.replace(/\.$/, '')}` : '';
  return { nombre, debut, suite: `${pluriel(nombre, 'attend', 'attendent')} une action de votre part. Commencez par ${premiere.court}${retard}.` };
}

/** The line to light up with « Commencez par ici »: the first late one, else the first of the page. */
export function ligneDepart(vue: AccueilVue): string | null {
  const toutes = [...vue.pourVous, ...vue.files];
  return (toutes.find((t) => t.enRetard) ?? toutes[0])?.id ?? null;
}

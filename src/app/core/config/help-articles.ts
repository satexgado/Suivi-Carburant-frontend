import { Permission } from '../models/auth/permission.enum';
import { VisibilityGated } from '../utils/help-visibility.util';

/** A family of articles: the modules of the rail, plus what belongs to none (« Général »). */
export type HelpModuleKey = 'carburant' | 'achats' | 'parc' | 'analyse' | 'general' | 'administration';

export interface HelpModule {
  key: HelpModuleKey;
  label: string;
  icon: string;
}

/** Same words and icons as the rail (nav-items.ts), in the order of the help centre. */
export const HELP_MODULES: HelpModule[] = [
  { key: 'carburant', label: 'Carburant', icon: 'fas fa-gas-pump' },
  { key: 'achats', label: 'Achats et matériel', icon: 'fas fa-boxes' },
  { key: 'parc', label: 'Parc', icon: 'fas fa-car' },
  { key: 'analyse', label: 'Analyse', icon: 'fas fa-chart-pie' },
  { key: 'general', label: 'Général', icon: 'fas fa-home' },
  { key: 'administration', label: 'Administration', icon: 'fas fa-cog' },
];

/**
 * An article of the help centre. Its text is public/help/{id}.md (syntax: help-markdown.util.ts). Visibility follows the permissions of
 * the screen it talks about, never a role name: nobody reads about a screen they cannot open.
 */
export interface HelpArticle extends VisibilityGated {
  /** File name in public/help/, address (/aide/{id}) and value of the `chapterId` / `helpChapter` links. Never renamed. */
  id: string;
  titre: string;
  /** Shorter title for the menus. */
  court?: string;
  module: HelpModuleKey;
  /** `tache` = how to do something, in steps; `ecran` = everything about a screen. */
  genre: 'tache' | 'ecran';
  /** The line under the title in the lists: where it happens. */
  ou: string;
  /** What the article is about, in one or two sentences (tasks only: a screen's own text starts with it). */
  resume?: string;
  /** The button « Ouvrir … ». */
  ecran?: { route: string; label: string };
  /** Screens this article helps with: path, `*` for one variable part. The most precise match wins; see articlesDeLEcran. */
  ecrans?: string[];
  /** Words people type that the text does not hold. */
  motsCles?: string;
  voirAussi?: string[];
  /** Rank in « Questions fréquentes pour vous »; none = never there. */
  frequent?: number;
}

const ACHATS_TOUS = [
  Permission.MaterielDemander,
  Permission.MaterielConsulter,
  Permission.MaterielValider,
  Permission.MaterielEstimer,
  Permission.MaterielApprovisionner,
  Permission.MaterielGerer,
];
const CARBURANT_TOUS = [Permission.RavitaillementRead, Permission.RavitaillementWrite, Permission.RavitaillementValidate, Permission.AnomaliesRead];

export const HELP_ARTICLES: HelpArticle[] = [
  // ───── Carburant ─────
  {
    id: 'saisir-demande',
    titre: 'Saisir une demande de carburant',
    court: 'Saisir une demande',
    module: 'carburant',
    genre: 'tache',
    ou: 'Saisie · 5 étapes',
    resume: 'Vous créez la demande, le responsable la valide. Les litres sont calculés pour vous et les anomalies sont contrôlées pendant que vous tapez.',
    ecran: { route: '/saisie', label: 'Ouvrir la Saisie' },
    ecrans: ['/saisie'],
    motsCles: 'plein essence gasoil ravitaillement créer nouvelle',
    voirAussi: ['corriger-demande', 'refaire-demande', 'comprendre-alertes'],
    frequent: 1,
    permissions: [Permission.RavitaillementWrite],
  },
  {
    id: 'corriger-demande',
    titre: 'Corriger une demande déjà envoyée',
    court: 'Corriger une demande',
    module: 'carburant',
    genre: 'tache',
    ou: 'Tant qu’elle est en attente',
    resume: 'Vous pouvez corriger votre demande tant que personne n’a décidé. Le même formulaire s’ouvre, déjà rempli.',
    ecrans: ['/demandes/*/modifier', '/demandes/*', '/saisie'],
    motsCles: 'modifier changer erreur se tromper',
    voirAussi: ['refaire-demande', 'suivre-demandes', 'saisir-demande'],
    frequent: 2,
    permissions: [Permission.RavitaillementWrite],
  },
  {
    id: 'refaire-demande',
    titre: 'Refaire une demande rejetée',
    module: 'carburant',
    genre: 'tache',
    ou: 'Accueil ou Historique',
    resume: 'Une demande rejetée ne se rouvre pas, mais vous repartez de ses informations au lieu de tout retaper.',
    ecrans: ['/demandes/*', '/historique', '/saisie'],
    motsCles: 'rejet refus refusée recommencer',
    voirAussi: ['corriger-demande', 'comprendre-alertes', 'saisir-demande'],
    frequent: 3,
    permissions: [Permission.RavitaillementWrite],
  },
  {
    id: 'suivre-demandes',
    titre: 'Suivre mes demandes de carburant',
    court: 'Suivre mes demandes',
    module: 'carburant',
    genre: 'tache',
    ou: 'Accueil et Historique',
    resume: 'Où trouver vos demandes, et ce que veut dire chaque statut.',
    ecran: { route: '/historique', label: 'Ouvrir l’Historique' },
    ecrans: ['/historique'],
    motsCles: 'statut en attente validée rejetée',
    voirAussi: ['corriger-demande', 'refaire-demande', 'messages'],
    permissions: [Permission.RavitaillementRead],
  },
  {
    id: 'comprendre-alertes',
    titre: 'Comprendre les alertes d’une demande',
    court: 'Comprendre les alertes',
    module: 'carburant',
    genre: 'tache',
    ou: 'Saisie, Validation, Anomalies',
    resume: 'L’application compare chaque demande aux précédentes et signale ce qui sort de l’ordinaire.',
    ecrans: ['/saisie', '/anomalies', '/validation', '/demandes/*'],
    motsCles: 'anomalie plafond consommation contrôle automatique',
    voirAussi: ['saisir-demande', 'valider-demande', 'anomalies', 'parametres'],
    frequent: 9,
    permissions: CARBURANT_TOUS,
  },
  {
    id: 'valider-demande',
    titre: 'Valider ou rejeter une demande de carburant',
    court: 'Valider ou rejeter',
    module: 'carburant',
    genre: 'tache',
    ou: 'Validation · 4 étapes',
    resume: 'Vous avez la demande, ses photos et la comparaison avec le dernier plein sous les yeux avant de décider.',
    ecran: { route: '/validation', label: 'Ouvrir Validation' },
    ecrans: ['/validation', '/demandes/*'],
    motsCles: 'approuver refuser décision',
    voirAussi: ['comprendre-alertes', 'validation', 'regulariser'],
    frequent: 1,
    permissions: [Permission.RavitaillementValidate],
  },
  {
    id: 'regulariser',
    titre: 'Rattacher une demande à la bonne fiche',
    court: 'Rattacher une demande',
    module: 'carburant',
    genre: 'tache',
    ou: 'À régulariser',
    resume: 'Reliez les demandes saisies avec un matricule ou un nom inconnu au véhicule et au chauffeur correspondants.',
    ecran: { route: '/historique/a-regulariser', label: 'Ouvrir À régulariser' },
    ecrans: ['/historique/a-regulariser'],
    motsCles: 'régulariser lier véhicule non lié chauffeur non lié',
    voirAussi: ['historique', 'vehicules', 'chauffeurs'],
    frequent: 7,
    permissions: [Permission.VehiclesWrite, Permission.ChauffeursManage],
  },
  {
    id: 'saisie',
    titre: 'L’écran Saisie en détail',
    court: 'Saisie',
    module: 'carburant',
    genre: 'ecran',
    ou: 'Tous les champs et contrôles',
    ecran: { route: '/saisie', label: 'Ouvrir la Saisie' },
    ecrans: ['/saisie'],
    voirAussi: ['saisir-demande', 'corriger-demande'],
    permissions: [Permission.RavitaillementWrite],
  },
  {
    id: 'validation',
    titre: 'L’écran Validation en détail',
    court: 'Validation',
    module: 'carburant',
    genre: 'ecran',
    ou: 'Les vues, le lot, les raccourcis',
    ecran: { route: '/validation', label: 'Ouvrir Validation' },
    ecrans: ['/validation'],
    voirAussi: ['valider-demande', 'comprendre-alertes'],
    permissions: [Permission.RavitaillementValidate],
  },
  {
    id: 'anomalies',
    titre: 'L’écran Anomalies en détail',
    court: 'Anomalies',
    module: 'carburant',
    genre: 'ecran',
    ou: 'Types, filtres et gravité',
    ecran: { route: '/anomalies', label: 'Ouvrir Anomalies' },
    ecrans: ['/anomalies'],
    voirAussi: ['comprendre-alertes', 'valider-demande', 'parametres'],
    permissions: [Permission.AnomaliesRead],
  },
  {
    id: 'historique',
    titre: 'L’écran Historique en détail',
    court: 'Historique',
    module: 'carburant',
    genre: 'ecran',
    ou: 'Vues, filtres et export',
    ecran: { route: '/historique', label: 'Ouvrir l’Historique' },
    ecrans: ['/historique', '/fichiers'],
    voirAussi: ['suivre-demandes', 'regulariser'],
    permissions: [Permission.RavitaillementRead, Permission.RavitaillementValidate],
  },

  // ───── Achats et matériel ─────
  {
    id: 'demander-materiel',
    titre: 'Demander du matériel',
    module: 'achats',
    genre: 'tache',
    ou: 'Saisie · 5 étapes',
    resume: 'Vous décrivez le besoin. La direction décide, l’achat s’occupe des prix et de la livraison.',
    ecran: { route: '/achats/demandes/nouvelle', label: 'Faire une demande' },
    ecrans: ['/achats/demandes/nouvelle', '/achats/demandes'],
    motsCles: 'achat commander acheter article besoin',
    voirAussi: ['accepter-piece', 'achats-materiel', 'messages'],
    frequent: 4,
    permissions: [Permission.MaterielDemander],
  },
  {
    id: 'accepter-piece',
    titre: 'Accepter ou refuser une pièce qu’on me remet',
    court: 'Accepter une pièce',
    module: 'achats',
    genre: 'tache',
    ou: 'Mon matériel',
    resume: 'Cet écran montre ce que vous avez entre les mains. Ce qu’on vous remet n’est à vous qu’après votre accord.',
    ecran: { route: '/achats/mon-materiel', label: 'Ouvrir Mon matériel' },
    ecrans: ['/achats/mon-materiel'],
    motsCles: 'remise recevoir offre proposition',
    voirAussi: ['rendre-transferer', 'signaler-etat', 'achats-materiel'],
    frequent: 5,
    permissions: [Permission.MaterielDemander, Permission.MaterielEtat],
  },
  {
    id: 'rendre-transferer',
    titre: 'Rendre ou transférer une pièce',
    module: 'achats',
    genre: 'tache',
    ou: 'Mon matériel',
    resume: 'Donnez une pièce à un collègue, remettez-la au stock, ou déclarez ce que vous avez utilisé.',
    ecran: { route: '/achats/mon-materiel', label: 'Ouvrir Mon matériel' },
    ecrans: ['/achats/mon-materiel'],
    motsCles: 'donner retour consommable perdu perte utilisation',
    voirAussi: ['accepter-piece', 'signaler-etat'],
    frequent: 8,
    permissions: [Permission.MaterielDemander, Permission.MaterielEtat],
  },
  {
    id: 'signaler-etat',
    titre: 'Signaler qu’une pièce est en mauvais état',
    court: 'Signaler une pièce abîmée',
    module: 'achats',
    genre: 'tache',
    ou: 'Mon matériel',
    resume: 'Prévenez l’achat qu’une pièce est abîmée, avec une photo, et demandez son remplacement si besoin.',
    ecran: { route: '/achats/mon-materiel', label: 'Ouvrir Mon matériel' },
    ecrans: ['/achats/mon-materiel'],
    motsCles: 'cassé panne abîmé réparation garantie',
    voirAussi: ['rendre-transferer', 'demander-materiel'],
    frequent: 6,
    permissions: [Permission.MaterielEtat],
  },
  {
    id: 'materiel-equipe',
    titre: 'Suivre le matériel de mon équipe',
    court: 'Matériel par équipe',
    module: 'achats',
    genre: 'tache',
    ou: 'Pour les chefs d’équipe',
    resume: 'Voyez qui détient quoi dans vos équipes, récupérez une pièce ou confiez-la à quelqu’un d’autre.',
    ecran: { route: '/achats/mon-materiel/equipe', label: 'Ouvrir Matériel par équipe' },
    ecrans: ['/achats/mon-materiel/equipe'],
    motsCles: 'chef membres reprendre récupérer réaffecter confier',
    voirAussi: ['accepter-piece', 'composer-equipes', 'achats-materiel'],
    frequent: 4,
    permissions: [Permission.MaterielEtat],
    requiresTeamLead: true,
  },
  {
    id: 'traiter-achat',
    titre: 'Traiter une demande d’achat',
    module: 'achats',
    genre: 'tache',
    ou: 'Traitement',
    resume: 'Du besoin à la clôture : décider, estimer, commander et enregistrer les livraisons.',
    ecran: { route: '/achats/traitement', label: 'Ouvrir Traitement' },
    ecrans: ['/achats/traitement', '/achats/demandes/*'],
    motsCles: 'valider besoin prix commande livraison réception clôturer estimer fournisseur',
    voirAussi: ['achats-materiel', 'demander-materiel'],
    frequent: 2,
    permissions: [Permission.MaterielValider, Permission.MaterielEstimer, Permission.MaterielApprovisionner],
  },
  {
    id: 'achats-materiel',
    titre: 'Le module Achats et matériel en détail',
    court: 'Le module en détail',
    module: 'achats',
    genre: 'ecran',
    ou: 'Le cycle, les écrans, les montants',
    ecran: { route: '/achats/demandes', label: 'Ouvrir les demandes' },
    ecrans: ['/achats', '/admin/achats-catalogue', '/admin/achats-categories'],
    voirAussi: ['demander-materiel', 'traiter-achat', 'accepter-piece'],
    // Same set as the /achats/demandes route (achats.routes.ts) and its menu entry.
    permissions: ACHATS_TOUS,
  },

  // ───── Parc ─────
  {
    id: 'vehicules',
    titre: 'Véhicules',
    module: 'parc',
    genre: 'ecran',
    ou: 'Liste et fiche d’un véhicule',
    ecran: { route: '/vehicles', label: 'Ouvrir les véhicules' },
    ecrans: ['/vehicles'],
    voirAussi: ['chauffeurs', 'regulariser'],
    permissions: [Permission.VehiclesRead],
  },
  {
    id: 'chauffeurs',
    titre: 'Chauffeurs',
    module: 'parc',
    genre: 'ecran',
    ou: 'Liste et fiche d’un chauffeur',
    ecran: { route: '/chauffeurs', label: 'Ouvrir les chauffeurs' },
    ecrans: ['/chauffeurs'],
    voirAussi: ['vehicules', 'regulariser'],
    permissions: [Permission.ChauffeursRead, Permission.ChauffeursManage],
  },

  // ───── Analyse ─────
  {
    id: 'finances',
    titre: 'Finances',
    module: 'analyse',
    genre: 'ecran',
    ou: 'Dépenses, période et répartition',
    ecran: { route: '/finances', label: 'Ouvrir Finances' },
    ecrans: ['/finances'],
    voirAussi: ['statistiques', 'export-ravitaillement'],
    permissions: [Permission.FinancesRead],
  },
  {
    id: 'statistiques',
    titre: 'Statistiques et Analyse',
    module: 'analyse',
    genre: 'ecran',
    ou: 'Rapports et graphiques',
    ecran: { route: '/statistiques', label: 'Ouvrir Statistiques' },
    ecrans: ['/statistiques'],
    voirAussi: ['finances', 'historique'],
    // Same set as the /statistiques route and its menu entry.
    permissions: [Permission.RavitaillementRead, Permission.AnomaliesRead, Permission.VehiclesRead, Permission.MaterielConsulter],
  },

  // ───── Général : ouvert à tout compte ─────
  {
    id: 'accueil',
    titre: 'L’Accueil : ce que j’ai à faire',
    module: 'general',
    genre: 'tache',
    ou: 'Accueil',
    resume: 'Votre point de départ : ce qui attend une action de votre part, le plus urgent en premier.',
    ecran: { route: '/accueil', label: 'Ouvrir l’Accueil' },
    ecrans: ['/accueil'],
    motsCles: 'tâches retard commencer',
    voirAussi: ['notifications', 'messages', 'profil'],
    frequent: 10,
  },
  {
    id: 'messages',
    titre: 'Discuter avec un collègue ou une équipe',
    court: 'Messages',
    module: 'general',
    genre: 'tache',
    ou: 'Messages',
    resume: 'Écrivez à une personne, à une équipe, ou à propos d’une demande, d’une pièce ou d’un véhicule.',
    ecran: { route: '/messages', label: 'Ouvrir Messages' },
    ecrans: ['/messages'],
    motsCles: 'chat conversation écrire mention fichier joindre',
    voirAussi: ['notifications', 'accueil'],
    frequent: 7,
  },
  {
    id: 'notifications',
    titre: 'Notifications',
    module: 'general',
    genre: 'tache',
    ou: 'La cloche, en haut de l’écran',
    resume: 'L’application vous prévient quand quelque chose vous concerne.',
    ecran: { route: '/notifications', label: 'Ouvrir les notifications' },
    ecrans: ['/notifications'],
    motsCles: 'cloche alerte prévenu à faire à savoir tâche non lue',
    voirAussi: ['messages', 'accueil'],
  },
  {
    id: 'profil',
    titre: 'Mon profil et mes préférences',
    court: 'Mon profil',
    module: 'general',
    genre: 'tache',
    ou: 'Mon profil',
    resume: 'Votre mot de passe, vos préférences, votre rôle et vos accès.',
    ecran: { route: '/profile', label: 'Ouvrir Mon profil' },
    ecrans: ['/profile'],
    motsCles: 'mot de passe connexion identifiant sombre thème nom téléphone rôle accès permission équipe page ouverture',
    voirAussi: ['accueil', 'notifications'],
    frequent: 11,
  },
  {
    id: 'scanner',
    titre: 'Scanner un document',
    module: 'general',
    genre: 'tache',
    ou: 'Scanner de documents',
    resume: 'Transformez une photo de papier en document propre, au format PDF.',
    ecran: { route: '/scanner', label: 'Ouvrir le scanner' },
    ecrans: ['/scanner'],
    motsCles: 'photo pdf numériser recadrer',
    voirAussi: ['saisir-demande'],
    frequent: 12,
  },

  // ───── Administration ─────
  {
    id: 'composer-equipes',
    titre: 'Composer les équipes',
    module: 'administration',
    genre: 'tache',
    ou: 'Administration › Équipes',
    resume: 'Une équipe relie un chef d’équipe aux personnes dont il suit le matériel.',
    ecran: { route: '/admin/equipes', label: 'Ouvrir les équipes' },
    ecrans: ['/admin/equipes'],
    motsCles: 'chef membre ajouter retirer',
    voirAussi: ['materiel-equipe', 'administration'],
    frequent: 9,
    permissions: [Permission.EquipesGerer],
  },
  {
    id: 'repondre-questions',
    titre: 'Répondre aux questions posées depuis l’aide',
    court: 'Répondre aux questions',
    module: 'administration',
    genre: 'tache',
    ou: 'Messages',
    resume: 'Les questions des utilisateurs arrivent aux comptes à accès complet, dans Messages.',
    ecran: { route: '/messages', label: 'Ouvrir Messages' },
    ecrans: ['/messages'],
    motsCles: 'support assistance',
    voirAussi: ['messages', 'administration'],
    requiresFullAccess: true,
  },
  {
    id: 'administration',
    titre: 'Le module Administration en détail',
    court: 'Le module en détail',
    module: 'administration',
    genre: 'ecran',
    ou: 'Référentiels, comptes et journal',
    ecran: { route: '/admin/document-types', label: 'Ouvrir l’Administration' },
    ecrans: ['/admin'],
    voirAussi: ['parametres', 'permissions', 'composer-equipes'],
    // Full access (not the role *name*): a custom full-access role must see it too, a role named 'admin' without it must not.
    requiresFullAccess: true,
  },
  {
    id: 'parametres',
    titre: 'Paramètres',
    module: 'administration',
    genre: 'ecran',
    ou: 'Prix du litre, plafond et seuils',
    ecran: { route: '/admin/settings', label: 'Ouvrir les paramètres' },
    ecrans: ['/admin/settings'],
    voirAussi: ['comprendre-alertes', 'administration'],
    permissions: [Permission.SettingsManage],
  },
  {
    id: 'permissions',
    titre: 'Catalogue des permissions',
    module: 'administration',
    genre: 'ecran',
    ou: 'Ce que chaque droit autorise',
    ecran: { route: '/admin/roles', label: 'Ouvrir les rôles' },
    ecrans: ['/admin/roles', '/admin/users'],
    voirAussi: ['administration'],
    requiresFullAccess: true,
  },
  {
    id: 'export-ravitaillement',
    titre: 'Export ravitaillement',
    module: 'administration',
    genre: 'ecran',
    ou: 'FUEL, Team et exports personnalisés',
    ecran: { route: '/admin/export-ravitaillement', label: 'Ouvrir l’export' },
    ecrans: ['/admin/export-ravitaillement'],
    voirAussi: ['historique', 'parametres'],
    requiresFullAccess: true,
  },
  {
    id: 'import-export',
    titre: 'Import / Export Véhicule',
    module: 'administration',
    genre: 'ecran',
    ou: 'Fichier Excel des véhicules',
    ecran: { route: '/admin/import-export', label: 'Ouvrir l’import' },
    ecrans: ['/admin/import-export'],
    voirAussi: ['vehicules'],
    requiresFullAccess: true,
  },
];

/** « Souvent cherché »: shown only when the article that answers is visible. */
export const HELP_RECHERCHES: { mot: string; article: string }[] = [
  { mot: 'photo du compteur', article: 'saisir-demande' },
  { mot: 'demande rejetée', article: 'refaire-demande' },
  { mot: 'litres', article: 'saisir-demande' },
  { mot: 'pièce à accepter', article: 'accepter-piece' },
  { mot: 'brouillon', article: 'saisir-demande' },
  { mot: 'plafond', article: 'parametres' },
  { mot: 'livraison', article: 'traiter-achat' },
  { mot: 'mot de passe', article: 'profil' },
];

/** « Nouveautés », newest first; each one follows the visibility of its article. */
export const HELP_NOUVEAUTES: { date: string; titre: string; texte: string; article: string }[] = [
  { date: '2026-12-28', titre: 'Aide sur chaque écran', texte: 'Le bouton « ? » ouvre l’aide sans quitter votre page.', article: 'accueil' },
  { date: '2026-12-22', titre: 'Messages', texte: 'Discutez entre collègues, en équipe ou à propos d’une demande.', article: 'messages' },
  { date: '2026-12-21', titre: 'Matériel par équipe', texte: 'Le chef d’équipe voit le matériel de ses membres et peut le réaffecter.', article: 'materiel-equipe' },
  { date: '2026-12-21', titre: 'Mon matériel sur une seule page', texte: 'Ce que vous détenez, ce qu’on vous propose et ce que vous attendez.', article: 'accepter-piece' },
];

/** How well a pattern fits an address: number of parts matched, a literal part counting more than `*`; 0 = no match. */
function precision(motif: string, chemin: string[]): number {
  const parts = motif.split('/').filter(Boolean);
  if (parts.length > chemin.length) return 0;
  let score = 0;
  for (let i = 0; i < parts.length; i++) {
    if (parts[i] === '*') score += 10;
    else if (parts[i] === chemin[i]) score += 11;
    else return 0;
  }
  return score;
}

/**
 * The articles that help with the screen on display, the main one first, among the most precise matches.
 * Falls back on nothing (the panel then offers the search and the frequent questions).
 */
export function articlesDeLEcran(url: string, articles: HelpArticle[]): HelpArticle[] {
  const chemin = url
    .split(/[?#]/)[0]
    .split('/')
    .filter(Boolean);
  const notes = articles.map((article) => ({ article, note: Math.max(0, ...(article.ecrans ?? []).map((m) => precision(m, chemin))) }));
  const max = Math.max(0, ...notes.map((n) => n.note));
  if (max === 0) return [];
  // First what is done ON this screen, then the related tasks, then the reference text.
  const rang = (a: HelpArticle) => (a.genre === 'ecran' ? 2 : a.ecran?.route === `/${chemin.join('/')}` ? 0 : 1);
  return notes
    .filter((n) => n.note === max)
    .map((n) => n.article)
    .sort((a, b) => rang(a) - rang(b));
}

export function articlesFrequents(articles: HelpArticle[], nombre: number): HelpArticle[] {
  return articles
    .filter((a) => a.frequent !== undefined)
    .sort((a, b) => a.frequent! - b.frequent!)
    .slice(0, nombre);
}

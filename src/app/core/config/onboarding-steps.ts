import { Permission } from '../models/auth/permission.enum';

export type TooltipPlacement = 'top' | 'bottom' | 'left' | 'right';

export interface OnboardingStep {
  id: string;
  /** Navigated to before this step is shown, if the user isn't already there. */
  route: string;
  /** CSS selector for the element this step points at. */
  targetSelector: string;
  title: string;
  body: string;
  placement: TooltipPlacement;
  /** Step is skipped outright if the user lacks any of these — its target is likely hidden/absent for them anyway. */
  permissions?: Permission[];
}

export const BACKOFFICE_ONBOARDING_STEPS: OnboardingStep[] = [
  {
    id: 'sidebar',
    route: '/dashboard',
    targetSelector: '.sidebar__nav',
    title: 'Votre menu',
    body: 'Tous les modules accessibles selon votre rôle sont réunis ici : Clients, Véhicules, Dossiers, Statistiques…',
    placement: 'right',
  },
  {
    id: 'search',
    route: '/dashboard',
    targetSelector: 'app-global-search',
    title: 'Recherche globale',
    body: 'Retrouvez un dossier, un client ou un véhicule en tapant quelques lettres, depuis n\'importe quel écran.',
    placement: 'bottom',
  },
  {
    id: 'priority',
    route: '/dashboard',
    targetSelector: '[data-tour="priority-list"]',
    title: 'Dossiers à traiter en priorité',
    body: 'Ce bloc met en avant les dossiers qui attendent une action depuis un moment (tous ceux de l\'organisation, ou vos propres dossiers assignés si vous êtes gestionnaire) — un bon point de départ chaque matin.',
    placement: 'top',
  },
  {
    id: 'clients',
    route: '/clients',
    targetSelector: '[data-tour="new-client"]',
    title: 'Créer un client',
    body: 'Enregistrez un particulier ou une entreprise pour pouvoir lui associer des véhicules et des dossiers.',
    placement: 'bottom',
    permissions: [Permission.ClientsWrite],
  },
  {
    id: 'vehicules',
    route: '/vehicles',
    targetSelector: '[data-tour="new-vehicle"]',
    title: 'Créer un véhicule',
    body: 'Enregistrez un véhicule et associez-le à son propriétaire pour pouvoir ouvrir des dossiers à son sujet.',
    placement: 'bottom',
    permissions: [Permission.VehiclesWrite],
  },
  {
    id: 'new-dossier',
    route: '/dossiers',
    targetSelector: '[data-tour="new-dossier"]',
    title: 'Créer un dossier',
    body: 'Démarrez une nouvelle démarche pour un client et un véhicule déjà enregistrés.',
    placement: 'bottom',
    permissions: [Permission.DossiersWrite],
  },
  {
    id: 'dossier-financials',
    route: '/dossiers',
    targetSelector: '[data-tour="dossiers-page"]',
    title: 'Avancement, paiements et facturation',
    body: 'En ouvrant un dossier, vous retrouvez son avancement, ses pièces jointes, ses paiements et sa facturation — avec, une fois le dossier finalisé et son prix défini, un bouton pour télécharger la facture en PDF.',
    placement: 'bottom',
    permissions: [Permission.DossiersRead],
  },
  {
    id: 'statistiques',
    route: '/statistiques',
    targetSelector: '[data-tour="statistiques-page"]',
    title: 'Statistiques et Analyse',
    body: 'Consultez des rapports prêts à l\'emploi ou construisez les vôtres (métrique, dimension, séries), et exportez-les en CSV, Excel ou PDF.',
    placement: 'bottom',
    permissions: [Permission.ClientsRead, Permission.VehiclesRead, Permission.DossiersRead],
  },
  {
    id: 'admin-nav',
    route: '/dashboard',
    targetSelector: '[data-tour="admin-nav"]',
    title: 'Administration',
    body: 'Configurez ici les types de documents, les modèles de processus, les tarifs, les comptes utilisateurs et leurs rôles.',
    placement: 'right',
    permissions: [Permission.DocumentTypesManage, Permission.ProcessTemplatesManage, Permission.TarifsManage],
  },
  {
    id: 'tarifs',
    route: '/admin/tarifs',
    targetSelector: '[data-tour="tarifs-page"]',
    title: 'Tarifs',
    body: 'Définissez un tarif de base par type de démarche, ou un tarif spécifique pour un client donné — c\'est ce qui fixe automatiquement le prix des nouveaux dossiers.',
    placement: 'bottom',
    permissions: [Permission.TarifsManage],
  },
  {
    id: 'import-export',
    route: '/admin/import-export',
    targetSelector: '[data-tour="import-export-page"]',
    title: 'Import / Export Excel',
    body: 'Importez des clients, véhicules ou dossiers en masse depuis un fichier Excel, ou exportez les données existantes.',
    placement: 'bottom',
    // This screen is actually gated by requiresFullAccess (see nav-items.ts), which
    // OnboardingStep has no equivalent for — these three are the closest approximation
    // (any one of them already implies a role rich enough to reach admin screens).
    // Without this, a non-full-access user gets redirected away from the route, the
    // target never appears, and the resulting auto-skip raced with the final "help"
    // step's own navigation and ended the tour early, before "help" ever showed.
    permissions: [Permission.DocumentTypesManage, Permission.ProcessTemplatesManage, Permission.TarifsManage],
  },
  {
    id: 'help',
    route: '/dossiers',
    targetSelector: '[title="Centre d\'aide"]',
    title: "Besoin d'aide ?",
    body: "Le centre d'aide explique chaque écran en détail, avec les pièges les plus courants — accessible à tout moment ici.",
    placement: 'bottom',
  },
];

export const PORTAL_ONBOARDING_STEPS: OnboardingStep[] = [
  {
    id: 'my-dossiers',
    route: '/portal',
    targetSelector: '.sidebar__nav',
    title: 'Vos dossiers',
    body: "Suivez ici l'avancement de toutes vos démarches en cours.",
    placement: 'right',
  },
  {
    id: 'vehicules',
    route: '/portal/vehicules',
    targetSelector: '[data-tour="vehicules-page"]',
    title: 'Vos véhicules',
    body: "Carte grise, contrôle technique, assurance : suivez l'échéance de chaque document par véhicule, et renouvelez-la en déposant un nouveau fichier ou en réutilisant un document déjà présent dans vos documents.",
    placement: 'bottom',
  },
  {
    id: 'titulaires',
    route: '/portal/titulaires',
    targetSelector: '[data-tour="titulaires-page"]',
    title: 'Vos titulaires',
    body: "Retrouvez ici les tiers pour qui vous gérez un véhicule ou un dossier, avec pour chacun uniquement ce qui vous concerne, vous.",
    placement: 'bottom',
  },
  {
    id: 'documents',
    route: '/portal/documents',
    targetSelector: '[data-tour="documents-page"]',
    title: 'Vos documents',
    body: 'Tous vos fichiers déposés sont réunis ici — réutilisables sur plusieurs dossiers ou véhicules sans avoir à les re-déposer.',
    placement: 'bottom',
  },
  {
    id: 'new-request',
    route: '/portal',
    targetSelector: '[data-tour="new-request"]',
    title: 'Nouvelle demande',
    body: 'Démarrez une nouvelle démarche (immatriculation, changement de titulaire…) directement depuis votre espace.',
    placement: 'bottom',
    permissions: [Permission.PortalRequest],
  },
  {
    id: 'profil',
    route: '/portal/profil',
    targetSelector: '[data-tour="profil-page"]',
    title: 'Votre profil',
    body: 'Mettez à jour vos coordonnées, choisissez si vous voulez recevoir les emails de notification, et retrouvez votre historique de notifications.',
    placement: 'bottom',
  },
  {
    id: 'help',
    route: '/portal',
    targetSelector: '[title="Centre d\'aide"]',
    title: "Besoin d'aide ?",
    body: "Le centre d'aide explique chaque écran en détail — accessible à tout moment ici.",
    placement: 'bottom',
  },
];

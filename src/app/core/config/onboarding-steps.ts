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
  /** Step is shown if the user holds ANY of these (skipped otherwise — its target is likely hidden/absent for them anyway). */
  permissions?: Permission[];
  /** Step is skipped unless the user has full access (screens gated by requiresFullAccess, see nav-items.ts). */
  requiresFullAccess?: boolean;
}

// Steps follow the daily fuel workflow — Saisie for a technicien, Validation/Anomalies for a
// responsable — filtered by permission, so each role only sees what it can actually open. The
// previous tour was inherited from the vehicle-registration app (menu, search, vehicles, Excel
// import) and never mentioned the screens the app exists for (audit).
export const BACKOFFICE_ONBOARDING_STEPS: OnboardingStep[] = [
  {
    id: 'sidebar',
    route: '/dashboard',
    targetSelector: '.sidebar',
    title: 'Votre menu',
    body: 'Tous les modules accessibles selon votre rôle sont réunis ici.',
    placement: 'right',
  },
  {
    id: 'search',
    route: '/dashboard',
    targetSelector: 'app-global-search',
    title: 'Recherche globale',
    body: 'Retrouvez un véhicule ou une demande en tapant quelques lettres, depuis n\'importe quel écran (Ctrl+K).',
    placement: 'bottom',
  },
  {
    id: 'saisie',
    route: '/saisie',
    targetSelector: '.saisie-progress',
    title: 'Déclarer un ravitaillement',
    body: 'Renseignez le véhicule, les relevés, le montant et les 2 photos. Le contrôle automatique signale les anomalies avant l\'envoi ; la barre indique ce qu\'il reste à remplir.',
    placement: 'bottom',
    permissions: [Permission.RavitaillementWrite],
  },
  {
    id: 'validation',
    route: '/validation',
    targetSelector: '.page__header',
    title: 'Valider les demandes',
    body: 'Les demandes en attente arrivent ici, la plus ancienne d\'abord. V valide, R rejette, J/K naviguent ; un bandeau permet d\'annuler une validation.',
    placement: 'bottom',
    permissions: [Permission.RavitaillementValidate],
  },
  {
    id: 'anomalies',
    route: '/anomalies',
    targetSelector: '.anomalies-controls',
    title: 'Comprendre les anomalies',
    body: 'Les demandes signalées sont regroupées par gravité. « Examiner » ouvre la demande dans la file de validation.',
    placement: 'bottom',
    permissions: [Permission.AnomaliesRead],
  },
  {
    id: 'vehicules',
    route: '/vehicles',
    targetSelector: '[data-tour="new-vehicle"]',
    title: 'Créer un véhicule',
    body: 'Enregistrez un véhicule pour pouvoir lui associer des demandes de ravitaillement.',
    placement: 'bottom',
    permissions: [Permission.VehiclesWrite],
  },
  {
    id: 'statistiques',
    route: '/statistiques',
    targetSelector: '[data-tour="statistiques-page"]',
    title: 'Statistiques et Analyse',
    body: "Consultez des rapports prêts à l'emploi ou construisez les vôtres (métrique, dimension, séries), et exportez-les en CSV, Excel ou PDF.",
    placement: 'bottom',
    permissions: [Permission.RavitaillementRead, Permission.AnomaliesRead, Permission.VehiclesRead, Permission.MaterielConsulter],
  },
  {
    id: 'import-export',
    route: '/admin/import-export',
    targetSelector: '[data-tour="import-export-page"]',
    title: 'Import / Export Véhicule',
    body: 'Importez des véhicules en masse depuis un fichier Excel, ou exportez les données existantes.',
    placement: 'bottom',
    // Gated by requiresFullAccess (see nav-items.ts): a responsable used to be sent to this
    // screen by the tour and bounced back by the route guard.
    requiresFullAccess: true,
  },
  {
    id: 'help',
    route: '/dashboard',
    targetSelector: '[title="Centre d\'aide"]',
    title: "Besoin d'aide ?",
    body: "Le centre d'aide explique chaque écran en détail, avec les pièges les plus courants — accessible à tout moment ici.",
    placement: 'bottom',
  },
];

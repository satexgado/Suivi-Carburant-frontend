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

// Steps for the removed immatriculation domain (clients, dossiers, tarifs) and the
// client portal (PORTAL_ONBOARDING_STEPS, now deleted — portal-shell no longer exists)
// were dropped along with those features — see plan step 1. TODO: add Saisie/
// Validation/Anomalies/Historique steps once features/ravitaillement exists (plan §11).
export const BACKOFFICE_ONBOARDING_STEPS: OnboardingStep[] = [
  {
    id: 'sidebar',
    route: '/vehicles',
    targetSelector: '.sidebar__nav',
    title: 'Votre menu',
    body: 'Tous les modules accessibles selon votre rôle sont réunis ici.',
    placement: 'right',
  },
  {
    id: 'search',
    route: '/vehicles',
    targetSelector: 'app-global-search',
    title: 'Recherche globale',
    body: "Retrouvez un véhicule en tapant quelques lettres, depuis n'importe quel écran.",
    placement: 'bottom',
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
    permissions: [Permission.VehiclesRead],
  },
  {
    id: 'import-export',
    route: '/admin/import-export',
    targetSelector: '[data-tour="import-export-page"]',
    title: 'Import / Export Excel',
    body: 'Importez des véhicules en masse depuis un fichier Excel, ou exportez les données existantes.',
    placement: 'bottom',
    // This screen is actually gated by requiresFullAccess (see nav-items.ts), which
    // OnboardingStep has no equivalent for — VehiclesRead is the closest approximation
    // (any role reaching this far already has enough access to matter here).
    permissions: [Permission.VehiclesRead],
  },
  {
    id: 'help',
    route: '/vehicles',
    targetSelector: '[title="Centre d\'aide"]',
    title: "Besoin d'aide ?",
    body: "Le centre d'aide explique chaque écran en détail, avec les pièges les plus courants — accessible à tout moment ici.",
    placement: 'bottom',
  },
];

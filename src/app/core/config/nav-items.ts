import { UserRole } from '../models/auth/user-role.enum';
import { Permission } from '../models/auth/permission.enum';

/** Sidebar navigation item definition. */
export interface NavItem {
  label: string;
  route: string;
  icon: string;
  roles?: UserRole[];
  permissions?: Permission[];
  /** Admin module's sole gate — see AuthService.isFullAccess / permissionGuard. */
  requiresFullAccess?: boolean;
  /** Renders a count pill next to the label — see RavitaillementBadgeService (plan §5 "Sidebar"). */
  badgeKey?: 'pending' | 'anomalies';
  children?: NavItem[];
}

export const BACKOFFICE_NAV_ITEMS: NavItem[] = [
  {
    label: 'Tableau de bord',
    route: '/dashboard',
    icon: 'fas fa-tachometer-alt',
    // Outil transverse, comme Scanner de documents — aucune permission gate, chaque
    // widget se garde lui-même (voir DASHBOARD_WIDGET_CATALOG).
  },
  {
    label: 'Saisie',
    route: '/saisie',
    icon: 'fas fa-edit',
    permissions: [Permission.RavitaillementWrite],
  },
  {
    label: 'Validation',
    route: '/validation',
    icon: 'fas fa-check-circle',
    permissions: [Permission.RavitaillementValidate],
    badgeKey: 'pending',
  },
  {
    label: 'Anomalies',
    route: '/anomalies',
    icon: 'fas fa-exclamation-triangle',
    permissions: [Permission.AnomaliesRead],
    badgeKey: 'anomalies',
  },
  {
    label: 'Historique',
    route: '/historique',
    icon: 'fas fa-folder',
    permissions: [Permission.RavitaillementRead, Permission.RavitaillementValidate],
  },
  {
    label: 'Véhicules',
    route: '/vehicles',
    icon: 'fas fa-car',
    permissions: [Permission.VehiclesRead],
  },
  {
    label: 'Chauffeurs',
    route: '/chauffeurs',
    icon: 'fas fa-id-badge',
    permissions: [Permission.ChauffeursRead, Permission.ChauffeursManage],
  },
  {
    label: 'Statistiques et Analyse',
    route: '/statistiques',
    icon: 'fas fa-chart-pie',
    permissions: [Permission.VehiclesRead],
  },
  {
    label: 'Scanner de documents',
    route: '/scanner',
    icon: 'fas fa-camera',
    // Outil transverse, pas rattaché à une ressource précise — aucune permission gate,
    // volontairement visible par tout agent authentifié (voir canSeeNavItem).
  },
  {
    label: 'Administration',
    route: '/admin',
    icon: 'fas fa-cog',
    // No roles/permissions gate here on purpose — visibility falls through to
    // canSeeNavItem's "at least one visible child" rule below, so a custom role
    // granted e.g. just chauffeurs:manage still sees this section (each child already
    // carries its own correct permission/requiresFullAccess gate).
    children: [
      {
        label: 'Bibliothèque de fichiers',
        route: '/admin/fichiers',
        icon: 'fas fa-folder-open',
        permissions: [Permission.RavitaillementRead],
      },
      {
        label: 'Types de documents',
        route: '/admin/document-types',
        icon: 'fas fa-file-alt',
        permissions: [Permission.DocumentTypesManage],
      },
      {
        label: 'Régions et sites',
        route: '/admin/reference-data',
        icon: 'fas fa-map-marker-alt',
        permissions: [Permission.ReferenceDataManage],
      },
      {
        label: 'Motifs, projets et types de véhicule',
        route: '/admin/reference-data-motifs',
        icon: 'fas fa-tags',
        permissions: [Permission.ReferenceDataManage],
      },
      {
        label: 'Marques et modèles',
        route: '/admin/reference-data-marques',
        icon: 'fas fa-car-side',
        permissions: [Permission.ReferenceDataManage],
      },
      {
        label: 'Paramètres',
        route: '/admin/settings',
        icon: 'fas fa-sliders-h',
        permissions: [Permission.SettingsManage],
      },
      {
        label: 'Utilisateurs',
        route: '/admin/users',
        icon: 'fas fa-user-shield',
        requiresFullAccess: true,
      },
      {
        label: 'Rôles & permissions',
        route: '/admin/roles',
        icon: 'fas fa-shield-alt',
        requiresFullAccess: true,
      },
      {
        label: "Journal d'activité",
        route: '/admin/activity-log',
        icon: 'fas fa-clipboard-list',
        requiresFullAccess: true,
      },
      {
        label: 'Import / Export',
        route: '/admin/import-export',
        icon: 'fas fa-file-excel',
        requiresFullAccess: true,
      },
    ],
  },
];

// PORTAL_NAV_ITEMS removed along with the client portal (client-portal, portal-shell,
// portal.guard) — see plan step 1. The new domain has no client-facing portal.

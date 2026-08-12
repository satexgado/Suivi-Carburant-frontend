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
  children?: NavItem[];
}

export const BACKOFFICE_NAV_ITEMS: NavItem[] = [
  // TODO: Saisie / Validation (badge = nb en attente) / Anomalies (badge = total
  // anomalies) / Historique go here once the ravitaillement carburant feature
  // exists — see plan §5 ("Sidebar").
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
        permissions: [Permission.VehiclesRead],
      },
      {
        label: 'Types de documents',
        route: '/admin/document-types',
        icon: 'fas fa-file-alt',
        permissions: [Permission.DocumentTypesManage],
      },
      // TODO: Régions-Sites-Motifs (reference-data) / Paramètres go here once
      // those features exist — see plan §9.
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

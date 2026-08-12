import { AppUserRole, UserRole } from '../models/auth/user-role.enum';
import { Permission } from '../models/auth/permission.enum';

/** Help-center chapter definition — same visibility fields as NavItem (nav-items.ts) on purpose. */
export interface HelpChapter {
  id: string;
  title: string;
  icon: string;
  /** Filename under src/assets/help/. */
  mdFile: string;
  /** "Aller à cet écran" target — omitted for chapters with no single matching screen. */
  route?: string;
  roles?: UserRole[];
  permissions?: Permission[];
  requiresFullAccess?: boolean;
}

// Chapters for the removed immatriculation domain (tableau-de-bord, clients, dossiers,
// tarifs) and the client portal (portail-*) were dropped along with those features —
// see plan step 1. TODO: add Saisie/Validation/Anomalies/Historique chapters once
// features/ravitaillement exists (plan §11).
export const HELP_CHAPTERS: HelpChapter[] = [
  {
    id: 'vehicules',
    title: 'Véhicules',
    icon: 'fas fa-car',
    mdFile: 'vehicules.md',
    route: '/vehicles',
    permissions: [Permission.VehiclesRead],
  },
  {
    id: 'administration',
    title: 'Administration',
    icon: 'fas fa-cog',
    mdFile: 'administration.md',
    route: '/admin/document-types',
    roles: [AppUserRole.Admin],
  },
  {
    id: 'import-export',
    title: 'Import / Export Excel',
    icon: 'fas fa-file-excel',
    mdFile: 'import-export.md',
    route: '/admin/import-export',
    requiresFullAccess: true,
  },
  {
    id: 'statistiques',
    title: 'Statistiques et Analyse',
    icon: 'fas fa-chart-pie',
    mdFile: 'statistiques.md',
    route: '/statistiques',
    permissions: [Permission.VehiclesRead],
  },
];

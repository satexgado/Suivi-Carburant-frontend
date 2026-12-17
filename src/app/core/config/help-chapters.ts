import { UserRole } from '../models/auth/user-role.enum';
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
// see plan step 1.
export const HELP_CHAPTERS: HelpChapter[] = [
  {
    id: 'saisie',
    title: 'Saisie',
    icon: 'fas fa-edit',
    mdFile: 'saisie.md',
    route: '/saisie',
    permissions: [Permission.RavitaillementWrite],
  },
  {
    id: 'validation',
    title: 'Validation',
    icon: 'fas fa-check-circle',
    mdFile: 'validation.md',
    route: '/validation',
    permissions: [Permission.RavitaillementValidate],
  },
  {
    id: 'anomalies',
    title: 'Anomalies',
    icon: 'fas fa-exclamation-triangle',
    mdFile: 'anomalies.md',
    route: '/anomalies',
    permissions: [Permission.AnomaliesRead],
  },
  {
    id: 'historique',
    title: 'Historique',
    icon: 'fas fa-folder',
    mdFile: 'historique.md',
    route: '/historique',
    permissions: [Permission.RavitaillementRead, Permission.RavitaillementValidate],
  },
  {
    id: 'vehicules',
    title: 'Véhicules',
    icon: 'fas fa-car',
    mdFile: 'vehicules.md',
    route: '/vehicles',
    permissions: [Permission.VehiclesRead],
  },
  {
    id: 'chauffeurs',
    title: 'Chauffeurs',
    icon: 'fas fa-id-badge',
    mdFile: 'chauffeurs.md',
    route: '/chauffeurs',
    permissions: [Permission.ChauffeursRead, Permission.ChauffeursManage],
  },
  {
    id: 'administration',
    title: 'Administration',
    icon: 'fas fa-cog',
    mdFile: 'administration.md',
    route: '/admin/document-types',
    // Full access (not the role *name*): a custom full-access role must see it too, a role named 'admin' without it must not.
    requiresFullAccess: true,
  },
  {
    id: 'export-ravitaillement',
    title: 'Export ravitaillement',
    icon: 'fas fa-file-export',
    mdFile: 'export-ravitaillement.md',
    route: '/admin/export-ravitaillement',
    requiresFullAccess: true,
  },
  {
    id: 'import-export',
    title: 'Import / Export Véhicule',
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
    // Same set as the /statistiques route and its menu entry.
    permissions: [Permission.RavitaillementRead, Permission.AnomaliesRead, Permission.VehiclesRead, Permission.MaterielConsulter],
  },
  {
    id: 'achats-materiel',
    title: 'Achats et matériel',
    icon: 'fas fa-boxes',
    mdFile: 'achats-materiel.md',
    route: '/achats/demandes',
    // Same set as the /achats/demandes route (achats.routes.ts) and its menu entry.
    permissions: [
      Permission.MaterielDemander,
      Permission.MaterielConsulter,
      Permission.MaterielValider,
      Permission.MaterielEstimer,
      Permission.MaterielApprovisionner,
    ],
  },
  {
    id: 'finances',
    title: 'Finances',
    icon: 'fas fa-coins',
    mdFile: 'finances.md',
    route: '/finances',
    // Same permission as the /finances route and its menu entry.
    permissions: [Permission.FinancesRead],
  },
  {
    id: 'parametres',
    title: 'Paramètres',
    icon: 'fas fa-sliders-h',
    mdFile: 'parametres.md',
    route: '/admin/settings',
    permissions: [Permission.SettingsManage],
  },
  {
    id: 'permissions',
    title: 'Catalogue des permissions',
    icon: 'fas fa-key',
    mdFile: 'permissions.md',
    route: '/admin/roles',
    requiresFullAccess: true,
  },
];

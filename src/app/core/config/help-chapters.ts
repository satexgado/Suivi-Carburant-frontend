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

export const HELP_CHAPTERS: HelpChapter[] = [
  {
    id: 'tableau-de-bord',
    title: 'Tableau de bord',
    icon: 'fas fa-tachometer-alt',
    mdFile: 'tableau-de-bord.md',
    route: '/dashboard',
    permissions: [Permission.DashboardRead],
  },
  {
    id: 'clients',
    title: 'Clients',
    icon: 'fas fa-users',
    mdFile: 'clients.md',
    route: '/clients',
    permissions: [Permission.ClientsRead],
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
    id: 'dossiers',
    title: "Détail d'un dossier",
    icon: 'fas fa-folder-open',
    mdFile: 'dossiers.md',
    route: '/dossiers',
    permissions: [Permission.DossiersRead],
  },
  {
    id: 'tarifs',
    title: 'Tarifs',
    icon: 'fas fa-tags',
    mdFile: 'tarifs.md',
    route: '/admin/tarifs',
    permissions: [Permission.TarifsManage],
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
    permissions: [Permission.ClientsRead, Permission.VehiclesRead, Permission.DossiersRead],
  },
  // Portail client chapters — one per screen (same granularity as the back-office chapters
  // above), each with its own `route` so "Aller à cet écran" works. Shown to the client role
  // they actually describe, and to full-access admins so back-office support can see what a
  // client sees — never to Agent/Viewer staff. Order matches PORTAL_NAV_ITEMS (nav-items.ts).
  {
    id: 'portail-vue-ensemble',
    title: "Vue d'ensemble",
    icon: 'fas fa-th-large',
    mdFile: 'portail-vue-ensemble.md',
    route: '/portal',
    roles: [AppUserRole.Client, AppUserRole.Admin],
  },
  {
    id: 'portail-dossiers',
    title: 'Mes dossiers',
    icon: 'fas fa-folder-open',
    mdFile: 'portail-dossiers.md',
    route: '/portal/dossiers',
    roles: [AppUserRole.Client, AppUserRole.Admin],
  },
  {
    id: 'portail-vehicules',
    title: 'Mes véhicules',
    icon: 'fas fa-car',
    mdFile: 'portail-vehicules.md',
    route: '/portal/vehicules',
    roles: [AppUserRole.Client, AppUserRole.Admin],
  },
  {
    id: 'portail-titulaires',
    title: 'Mes titulaires',
    icon: 'fas fa-id-card',
    mdFile: 'portail-titulaires.md',
    route: '/portal/titulaires',
    roles: [AppUserRole.Client, AppUserRole.Admin],
  },
  {
    id: 'portail-documents',
    title: 'Documents',
    icon: 'fas fa-folder',
    mdFile: 'portail-documents.md',
    route: '/portal/documents',
    roles: [AppUserRole.Client, AppUserRole.Admin],
  },
  {
    id: 'portail-demande',
    title: 'Nouvelle demande',
    icon: 'fas fa-plus-circle',
    mdFile: 'portail-demande.md',
    route: '/portal/demande',
    roles: [AppUserRole.Client, AppUserRole.Admin],
  },
  {
    id: 'portail-profil',
    title: 'Mon profil',
    icon: 'fas fa-user',
    mdFile: 'portail-profil.md',
    route: '/portal/profil',
    roles: [AppUserRole.Client, AppUserRole.Admin],
  },
];

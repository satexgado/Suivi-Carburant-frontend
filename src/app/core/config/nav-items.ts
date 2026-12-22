import { UserRole } from '../models/auth/user-role.enum';
import { Permission } from '../models/auth/permission.enum';

/** Sidebar section groupings (audit N1) — an item with no `section` renders outside
 * every group, at its position in the array (Accueil first, Administration last). */
export type NavSection = 'mon-travail' | 'parc' | 'analyse' | 'achats';

export const NAV_SECTION_LABELS: Record<NavSection, string> = {
  'mon-travail': 'Carburant',
  // Between the fuel work and the fleet (the order of this object is the order of the sidebar).
  achats: 'Achats et matériel',
  parc: 'Parc',
  analyse: 'Analyse',
};

/** The icon of each module in the rail of the sidebar (variant C: one button per section). */
export const NAV_SECTION_ICONS: Record<NavSection, string> = {
  'mon-travail': 'fas fa-gas-pump',
  achats: 'fas fa-boxes',
  parc: 'fas fa-car',
  analyse: 'fas fa-chart-pie',
};

/** Sidebar navigation item definition. */
export interface NavItem {
  label: string;
  route: string;
  icon: string;
  roles?: UserRole[];
  permissions?: Permission[];
  /** Admin module's sole gate — see AuthService.isFullAccess / permissionGuard. */
  requiresFullAccess?: boolean;
  /** Only for a person who leads at least one team. */
  requiresTeamLead?: boolean;
  /** Renders a count pill next to the label — see RavitaillementBadgeService (plan §5 "Sidebar"). */
  badgeKey?: 'pending' | 'anomalies' | 'unlinked' | 'traitement' | 'materiel';
  children?: NavItem[];
  /** Sidebar group this item renders under (audit N1) — see NAV_SECTION_LABELS. */
  section?: NavSection;
}

export const BACKOFFICE_NAV_ITEMS: NavItem[] = [
  {
    label: 'Accueil',
    route: '/accueil',
    icon: 'fas fa-home',
    // Écran d'arrivée de tout le monde : ce que j'ai à faire. Aucune permission gate, chaque ligne se garde côté serveur
    // (AccueilController). N'ouvre aucun module, donc pas de panneau latéral (voir BackofficeShellComponent.panelKey).
  },
  {
    label: 'Tableau de bord carburant',
    route: '/carburant/tableau-de-bord',
    icon: 'fas fa-tachometer-alt',
    // L'ancien « Tableau de bord » : chaque widget se garde lui-même (voir DASHBOARD_WIDGET_CATALOG). Le module n'apparaît
    // que pour qui touche au carburant, pour ne pas montrer un module vide à un compte « achats » seul.
    permissions: [Permission.RavitaillementRead, Permission.RavitaillementWrite, Permission.RavitaillementValidate, Permission.AnomaliesRead],
    section: 'mon-travail',
  },
  {
    label: 'Saisie',
    route: '/saisie',
    icon: 'fas fa-edit',
    permissions: [Permission.RavitaillementWrite],
    section: 'mon-travail',
  },
  {
    label: 'Scanner de documents',
    route: '/scanner',
    icon: 'fas fa-camera',
    // Outil transverse, pas rattaché à une ressource précise — aucune permission gate,
    // volontairement visible par tout agent authentifié (voir canSeeNavItem).
    section: 'mon-travail',
  },
  {
    label: 'Validation',
    route: '/validation',
    icon: 'fas fa-check-circle',
    permissions: [Permission.RavitaillementValidate],
    badgeKey: 'pending',
    section: 'mon-travail',
  },
  {
    label: 'Anomalies',
    route: '/anomalies',
    // Anomalies is the one nav item allowed to use the warning-triangle glyph as a
    // destination icon — it's thematically inseparable from the concept (audit N5).
    // No other nav item should reuse fa-exclamation-triangle
    // as ITS destination icon; that glyph stays reserved for anomaly/warning states.
    icon: 'fas fa-exclamation-triangle',
    permissions: [Permission.AnomaliesRead],
    badgeKey: 'anomalies',
    section: 'mon-travail',
  },
  {
    label: 'À régulariser',
    route: '/historique/a-regulariser',
    icon: 'fas fa-unlink',
    permissions: [Permission.VehiclesWrite, Permission.ChauffeursManage],
    badgeKey: 'unlinked',
    section: 'mon-travail',
  },
  {
    label: 'Historique',
    route: '/historique',
    icon: 'fas fa-history',
    permissions: [Permission.RavitaillementRead, Permission.RavitaillementValidate],
    section: 'mon-travail',
  },
  {
    label: 'Bibliothèque de fichiers',
    route: '/fichiers',
    icon: 'fas fa-folder-open',
    permissions: [Permission.RavitaillementRead],
    section: 'mon-travail',
  },
  {
    label: 'Tableau de bord achats',
    route: '/achats/tableau-de-bord',
    icon: 'fas fa-chart-line',
    permissions: [Permission.MaterielPrix],
    section: 'achats',
  },
  {
    label: 'Saisie',
    // The form of a new request (the fuel module's « Saisie » is its twin): the page of the list has no sub-route of its own.
    route: '/achats/demandes/nouvelle',
    icon: 'fas fa-edit',
    permissions: [Permission.MaterielDemander],
    section: 'achats',
  },
  {
    label: 'Demandes',
    route: '/achats/demandes',
    icon: 'fas fa-boxes',
    permissions: [
      Permission.MaterielDemander,
      Permission.MaterielConsulter,
      Permission.MaterielValider,
      Permission.MaterielEstimer,
      Permission.MaterielApprovisionner,
      Permission.MaterielGerer,
    ],
    section: 'achats',
  },
  {
    label: 'Traitement',
    route: '/achats/traitement',
    icon: 'fas fa-clipboard-check',
    permissions: [Permission.MaterielEstimer, Permission.MaterielValider, Permission.MaterielApprovisionner],
    badgeKey: 'traitement',
    section: 'achats',
  },
  {
    label: 'Mon matériel',
    route: '/achats/mon-materiel',
    icon: 'fas fa-toolbox',
    permissions: [Permission.MaterielDemander, Permission.MaterielEtat],
    badgeKey: 'materiel',
    section: 'achats',
  },
  {
    label: 'Matériel par équipe',
    route: '/achats/mon-materiel/equipe',
    icon: 'fas fa-users',
    permissions: [Permission.MaterielEtat],
    requiresTeamLead: true,
    section: 'achats',
  },
  {
    label: 'Inventaire',
    route: '/achats/inventaire',
    icon: 'fas fa-warehouse',
    permissions: [Permission.MaterielConsulter, Permission.MaterielValider, Permission.MaterielEstimer, Permission.MaterielApprovisionner, Permission.MaterielGerer],
    section: 'achats',
  },
  {
    label: 'Matériel par projet',
    route: '/achats/materiel-par-projet',
    icon: 'fas fa-sitemap',
    permissions: [Permission.MaterielConsulter, Permission.MaterielValider, Permission.MaterielEstimer, Permission.MaterielApprovisionner, Permission.MaterielGerer],
    section: 'achats',
  },
  {
    label: 'Matériel par article',
    route: '/achats/materiel-par-article',
    icon: 'fas fa-cubes',
    permissions: [Permission.MaterielConsulter, Permission.MaterielValider, Permission.MaterielEstimer, Permission.MaterielApprovisionner, Permission.MaterielGerer],
    section: 'achats',
  },
  {
    label: 'Projets × catégories',
    route: '/achats/projets-categories',
    icon: 'fas fa-th',
    permissions: [Permission.MaterielConsulter, Permission.MaterielValider, Permission.MaterielEstimer, Permission.MaterielApprovisionner, Permission.MaterielGerer],
    section: 'achats',
  },
  {
    label: 'Fournisseurs',
    route: '/achats/fournisseurs',
    icon: 'fas fa-truck',
    permissions: [
      Permission.MaterielConsulter,
      Permission.MaterielValider,
      Permission.MaterielEstimer,
      Permission.MaterielApprovisionner,
      Permission.MaterielCatalogue,
    ],
    section: 'achats',
  },
  {
    label: "Catalogue d'articles",
    route: '/admin/achats-catalogue',
    icon: 'fas fa-boxes',
    permissions: [Permission.MaterielCatalogue],
    section: 'achats',
  },
  {
    label: "Catégories d'articles",
    route: '/admin/achats-categories',
    icon: 'fas fa-tags',
    permissions: [Permission.MaterielCatalogue],
    section: 'achats',
  },
  {
    label: 'Véhicules',
    route: '/vehicles',
    icon: 'fas fa-car',
    permissions: [Permission.VehiclesRead],
    section: 'parc',
  },
  {
    label: 'Chauffeurs',
    route: '/chauffeurs',
    icon: 'fas fa-id-badge',
    permissions: [Permission.ChauffeursRead, Permission.ChauffeursManage],
    section: 'parc',
  },
  {
    label: 'Statistiques et Analyse',
    route: '/statistiques',
    icon: 'fas fa-chart-pie',
    // Same permissions as the route itself (reporting.routes.ts) — a validator or an
    // anomalies reader without vehicles:read could open the page by URL but never saw the link.
    permissions: [Permission.RavitaillementRead, Permission.AnomaliesRead, Permission.VehiclesRead, Permission.MaterielConsulter],
    section: 'analyse',
  },
  {
    label: 'Finances',
    route: '/finances',
    icon: 'fas fa-coins',
    // Held by no seeded role: the administrator (full access) has it implicitly, a custom role can be given it.
    permissions: [Permission.FinancesRead],
    section: 'analyse',
  },
  {
    label: 'Administration',
    route: '/admin',
    icon: 'fas fa-cog',
    // No roles/permissions gate here on purpose — visibility falls through to
    // canSeeNavItem's "at least one visible child" rule below, so a custom role
    // granted e.g. just chauffeurs:manage still sees this section (each child already
    // carries its own correct permission/requiresFullAccess gate). No `section` — rendered
    // standalone, last, collapsed by default (audit N1).
    children: [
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
        label: 'Équipes',
        route: '/admin/equipes',
        icon: 'fas fa-users',
        permissions: [Permission.EquipesGerer],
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
        label: 'Export ravitaillement',
        route: '/admin/export-ravitaillement',
        icon: 'fas fa-file-export',
        requiresFullAccess: true,
      },
      {
        label: 'Import / Export Véhicule',
        route: '/admin/import-export',
        icon: 'fas fa-file-excel',
        requiresFullAccess: true,
      },
    ],
  },
];

// PORTAL_NAV_ITEMS removed along with the client portal (client-portal, portal-shell,
// portal.guard) — see plan step 1. The new domain has no client-facing portal.

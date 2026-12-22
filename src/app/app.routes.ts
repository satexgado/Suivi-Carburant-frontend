import { Routes } from '@angular/router';
import { AuthGuard } from './core/guards/auth.guard';
import { homeRedirectGuard } from './core/guards/home-redirect.guard';
import { AuthResolver } from './core/services/auth.resolver';
import { BackofficeShellComponent } from './core/layout/backoffice-shell/backoffice-shell.component';
import { RAVITAILLEMENT_ROUTES } from './features/ravitaillement/ravitaillement.routes';
import { environment } from '../environments/environment';

export const routes: Routes = [
  // Redesign style guide / component reference — no shell, no auth guard.
  // Excluded from production builds entirely (not just hidden from nav).
  ...(environment.production
    ? []
    : [
        {
          path: 'design-system',
          loadChildren: () => import('./design-system/design-system.routes').then((m) => m.DESIGN_SYSTEM_ROUTES),
        },
      ]),
  {
    path: 'login',
    resolve: { auth: AuthResolver },
    loadChildren: () => import('./features/auth/auth.routes').then((m) => m.AUTH_ROUTES),
  },
  // Client portal (client-portal, portal-shell, portal.guard) was removed with the
  // immatriculation domain — see plan step 1. The new domain has no client-facing
  // portal (auto-routage to any validate-permission holder, see plan §2 decisions).
  {
    path: '',
    component: BackofficeShellComponent,
    canActivate: [AuthGuard],
    children: [
      { path: '', pathMatch: 'full', canActivate: [homeRedirectGuard], children: [] },
      {
        // The Accueil: what the signed-in user has to do. Open to every authenticated user (each row follows a permission, server-side).
        path: 'accueil',
        loadComponent: () => import('./features/accueil/accueil.component').then((m) => m.AccueilComponent),
        data: { title: 'Accueil' },
      },
      {
        // The former « Tableau de bord », now the fuel module's own dashboard.
        path: 'carburant/tableau-de-bord',
        loadChildren: () => import('./features/dashboard/dashboard.routes').then((m) => m.DASHBOARD_ROUTES),
      },
      // The old address (bookmarks, help links, the dashboard KPI of the onboarding tour) keeps working.
      { path: 'dashboard', pathMatch: 'full', redirectTo: 'carburant/tableau-de-bord' },
      ...RAVITAILLEMENT_ROUTES,
      {
        path: 'vehicles',
        loadChildren: () => import('./features/vehicles/vehicles.routes').then((m) => m.VEHICLES_ROUTES),
      },
      {
        path: 'chauffeurs',
        loadChildren: () => import('./features/chauffeurs/chauffeurs.routes').then((m) => m.CHAUFFEURS_ROUTES),
      },
      {
        path: 'statistiques',
        loadChildren: () => import('./features/reporting/reporting.routes').then((m) => m.REPORTING_ROUTES),
      },
      {
        path: 'finances',
        loadChildren: () => import('./features/finances/finances.routes').then((m) => m.FINANCES_ROUTES),
      },
      {
        path: 'scanner',
        loadChildren: () => import('./features/scanner/scanner.routes').then((m) => m.SCANNER_ROUTES),
      },
      {
        path: 'profile',
        loadChildren: () => import('./features/profile/profile.routes').then((m) => m.PROFILE_ROUTES),
      },
      {
        path: 'aide',
        loadChildren: () => import('./features/help-center/help-center.routes').then((m) => m.HELP_CENTER_ROUTES),
      },
      {
        path: 'messages',
        loadComponent: () => import('./features/messagerie/messagerie-page.component').then((m) => m.MessageriePageComponent),
        data: { title: 'Messages' },
      },
      {
        path: 'notifications',
        loadChildren: () => import('./features/notifications/notifications.routes').then((m) => m.NOTIFICATIONS_ROUTES),
      },
      {
        // The library is a "Mon travail" screen for anyone with ravitaillement:read, not an
        // admin one — its URL no longer says otherwise. The old path keeps working (bookmarks,
        // help links, the dashboard KPI) through the redirect below, query params included.
        path: 'fichiers',
        loadChildren: () => import('./features/fichiers/fichiers.routes').then((m) => m.FICHIERS_ROUTES),
      },
      { path: 'admin/fichiers', redirectTo: 'fichiers' },
      {
        path: 'admin/document-types',
        loadChildren: () =>
          import('./features/document-types/document-types.routes').then((m) => m.DOCUMENT_TYPES_ROUTES),
      },
      {
        path: 'achats',
        loadChildren: () => import('./features/achats/achats.routes').then((m) => m.ACHATS_ROUTES),
      },
      {
        path: 'admin/achats-categories',
        loadChildren: () =>
          import('./features/achats/catalogue/categories.routes').then((m) => m.ACHATS_CATEGORIES_ROUTES),
      },
      {
        path: 'admin/achats-catalogue',
        loadChildren: () =>
          import('./features/achats/catalogue/catalogue.routes').then((m) => m.ACHATS_CATALOGUE_ROUTES),
      },
      {
        path: 'admin/users',
        loadChildren: () => import('./features/admin/users/users.routes').then((m) => m.ADMIN_USERS_ROUTES),
      },
      {
        path: 'admin/roles',
        loadChildren: () => import('./features/admin/roles/roles.routes').then((m) => m.ADMIN_ROLES_ROUTES),
      },
      {
        path: 'admin/activity-log',
        loadChildren: () =>
          import('./features/admin/activity-log/activity-log.routes').then((m) => m.ADMIN_ACTIVITY_LOG_ROUTES),
      },
      {
        path: 'admin/export-ravitaillement',
        loadChildren: () =>
          import('./features/admin/export-ravitaillement/export-ravitaillement.routes').then(
            (m) => m.ADMIN_EXPORT_RAVITAILLEMENT_ROUTES
          ),
      },
      {
        path: 'admin/import-export',
        loadChildren: () =>
          import('./features/admin/import-export/import-export.routes').then(
            (m) => m.ADMIN_IMPORT_EXPORT_ROUTES
          ),
      },
      {
        path: 'admin/reference-data',
        loadChildren: () =>
          import('./features/admin/reference-data/reference-data.routes').then(
            (m) => m.ADMIN_REFERENCE_DATA_ROUTES
          ),
      },
      {
        path: 'admin/reference-data-motifs',
        loadChildren: () =>
          import('./features/admin/reference-data/reference-data-motifs.routes').then(
            (m) => m.ADMIN_REFERENCE_DATA_MOTIFS_ROUTES
          ),
      },
      {
        path: 'admin/reference-data-marques',
        loadChildren: () =>
          import('./features/admin/reference-data/reference-data-marques.routes').then(
            (m) => m.ADMIN_REFERENCE_DATA_MARQUES_ROUTES
          ),
      },
      {
        path: 'admin/equipes',
        loadChildren: () => import('./features/admin/equipes/equipes.routes').then((m) => m.ADMIN_EQUIPES_ROUTES),
      },
      {
        path: 'admin/settings',
        loadChildren: () => import('./features/admin/settings/settings.routes').then((m) => m.ADMIN_SETTINGS_ROUTES),
      },
    ],
  },
  { path: '**', redirectTo: '/saisie' },
];

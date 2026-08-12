import { Routes } from '@angular/router';
import { AuthGuard } from './core/guards/auth.guard';
import { PortalGuard } from './core/guards/portal.guard';
import { AuthResolver } from './core/services/auth.resolver';
import { BackofficeShellComponent } from './core/layout/backoffice-shell/backoffice-shell.component';
import { PortalShellComponent } from './core/layout/portal-shell/portal-shell.component';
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
  {
    path: 'portal',
    component: PortalShellComponent,
    canActivate: [AuthGuard, PortalGuard],
    loadChildren: () =>
      import('./features/client-portal/client-portal.routes').then((m) => m.CLIENT_PORTAL_ROUTES),
  },
  {
    path: '',
    component: BackofficeShellComponent,
    canActivate: [AuthGuard],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      {
        path: 'dashboard',
        loadChildren: () => import('./features/dashboard/dashboard.routes').then((m) => m.DASHBOARD_ROUTES),
      },
      {
        path: 'clients',
        loadChildren: () => import('./features/clients/clients.routes').then((m) => m.CLIENTS_ROUTES),
      },
      {
        path: 'vehicles',
        loadChildren: () => import('./features/vehicles/vehicles.routes').then((m) => m.VEHICLES_ROUTES),
      },
      {
        path: 'titulaires',
        loadChildren: () => import('./features/titulaires/titulaires.routes').then((m) => m.TITULAIRES_ROUTES),
      },
      {
        path: 'dossiers',
        loadChildren: () => import('./features/dossiers/dossiers.routes').then((m) => m.DOSSIERS_ROUTES),
      },
      {
        path: 'statistiques',
        loadChildren: () => import('./features/reporting/reporting.routes').then((m) => m.REPORTING_ROUTES),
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
        path: 'admin/fichiers',
        loadChildren: () => import('./features/fichiers/fichiers.routes').then((m) => m.FICHIERS_ROUTES),
      },
      {
        path: 'admin/document-types',
        loadChildren: () =>
          import('./features/document-types/document-types.routes').then((m) => m.DOCUMENT_TYPES_ROUTES),
      },
      {
        path: 'admin/marques',
        loadChildren: () => import('./features/marques/marques.routes').then((m) => m.MARQUES_ROUTES),
      },
      {
        path: 'admin/modeles',
        loadChildren: () => import('./features/modeles/modeles.routes').then((m) => m.MODELES_ROUTES),
      },
      {
        path: 'admin/process-templates',
        loadChildren: () =>
          import('./features/process-templates/process-templates.routes').then(
            (m) => m.PROCESS_TEMPLATES_ROUTES
          ),
      },
      {
        path: 'admin/tarifs',
        loadChildren: () => import('./features/tarifs/tarifs.routes').then((m) => m.TARIFS_ROUTES),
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
        path: 'admin/dossier-assignments',
        loadChildren: () =>
          import('./features/admin/dossier-assignments/dossier-assignments.routes').then(
            (m) => m.ADMIN_DOSSIER_ASSIGNMENTS_ROUTES
          ),
      },
      {
        path: 'admin/activity-log',
        loadChildren: () =>
          import('./features/admin/activity-log/activity-log.routes').then((m) => m.ADMIN_ACTIVITY_LOG_ROUTES),
      },
      {
        path: 'admin/import-export',
        loadChildren: () =>
          import('./features/admin/import-export/import-export.routes').then(
            (m) => m.ADMIN_IMPORT_EXPORT_ROUTES
          ),
      },
    ],
  },
  { path: '**', redirectTo: '/dashboard' },
];

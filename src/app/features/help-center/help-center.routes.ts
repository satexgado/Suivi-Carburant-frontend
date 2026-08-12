import { Routes } from '@angular/router';
import { permissionGuard } from '../../core/guards/permission.guard';

// No permission gate here on purpose — open to any authenticated user regardless
// of role (was gated by the now-removed DashboardRead, whose only role was "you're
// logged in"; AuthGuard at the shell level already enforces that).
export const HELP_CENTER_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./help-center.component').then((m) => m.HelpCenterComponent),
    canActivate: [permissionGuard],
    data: { title: "Centre d'aide" },
  },
];

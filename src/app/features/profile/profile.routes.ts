import { unsavedChangesGuard } from '../../core/unsaved/unsaved-changes.service';
import { Routes } from '@angular/router';
import { permissionGuard } from '../../core/guards/permission.guard';

// No permission gate here on purpose — open to any authenticated user regardless
// of role (was gated by the now-removed DashboardRead, whose only role was "you're
// logged in"; AuthGuard at the shell level already enforces that).
export const PROFILE_ROUTES: Routes = [
  {
    path: '',
    canDeactivate: [unsavedChangesGuard],
    loadComponent: () => import('./profile.component').then((m) => m.ProfileComponent),
    canActivate: [permissionGuard],
    data: { title: 'Mon profil' },
  },
];

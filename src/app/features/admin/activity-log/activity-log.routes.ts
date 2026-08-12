import { Routes } from '@angular/router';
import { permissionGuard } from '../../../core/guards/permission.guard';

export const ADMIN_ACTIVITY_LOG_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./list/activity-log-list.component').then((m) => m.ActivityLogListComponent),
    canActivate: [permissionGuard],
    data: { title: "Journal d'activité", requiresFullAccess: true },
  },
];

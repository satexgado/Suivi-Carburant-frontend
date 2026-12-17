import { NOTIFICATION_PERMISSIONS } from '../../core/config/notification-permissions';
import { Routes } from '@angular/router';
import { permissionGuard } from '../../core/guards/permission.guard';

export const NOTIFICATIONS_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./list/notification-list.component').then((m) => m.NotificationListComponent),
    canActivate: [permissionGuard],
    data: {
      title: 'Notifications',
      permissions: NOTIFICATION_PERMISSIONS,
    },
  },
];

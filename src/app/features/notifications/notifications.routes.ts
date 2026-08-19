import { Routes } from '@angular/router';
import { permissionGuard } from '../../core/guards/permission.guard';
import { Permission } from '../../core/models/auth/permission.enum';

export const NOTIFICATIONS_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./list/notification-list.component').then((m) => m.NotificationListComponent),
    canActivate: [permissionGuard],
    data: {
      title: 'Notifications',
      permissions: [Permission.RavitaillementRead, Permission.RavitaillementWrite, Permission.RavitaillementValidate],
    },
  },
];

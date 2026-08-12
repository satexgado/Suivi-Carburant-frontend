import { Routes } from '@angular/router';
import { permissionGuard } from '../../../core/guards/permission.guard';

export const ADMIN_ROLES_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./list/role-list.component').then((m) => m.RoleListComponent),
    canActivate: [permissionGuard],
    data: { title: 'Rôles & permissions', requiresFullAccess: true },
  },
  {
    path: 'new',
    loadComponent: () => import('./form/role-form.component').then((m) => m.RoleFormComponent),
    canActivate: [permissionGuard],
    data: { title: 'Nouveau rôle', requiresFullAccess: true },
  },
  {
    path: ':id/edit',
    loadComponent: () => import('./form/role-form.component').then((m) => m.RoleFormComponent),
    canActivate: [permissionGuard],
    data: { title: 'Modifier le rôle', requiresFullAccess: true },
  },
];

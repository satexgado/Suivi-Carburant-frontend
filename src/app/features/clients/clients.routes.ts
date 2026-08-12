import { Routes } from '@angular/router';
import { permissionGuard } from '../../core/guards/permission.guard';
import { Permission } from '../../core/models/auth/permission.enum';

export const CLIENTS_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./list/client-list.component').then((m) => m.ClientListComponent),
    canActivate: [permissionGuard],
    data: { title: 'Clients', permissions: [Permission.ClientsRead] },
  },
  {
    path: 'new',
    loadComponent: () => import('./form/client-form.component').then((m) => m.ClientFormComponent),
    canActivate: [permissionGuard],
    data: { title: 'Nouveau client', permissions: [Permission.ClientsWrite] },
  },
  {
    path: ':id',
    loadComponent: () => import('./detail/client-detail.component').then((m) => m.ClientDetailComponent),
    canActivate: [permissionGuard],
    data: { title: 'Détail client', permissions: [Permission.ClientsRead] },
  },
  {
    path: ':id/edit',
    loadComponent: () => import('./form/client-form.component').then((m) => m.ClientFormComponent),
    canActivate: [permissionGuard],
    data: { title: 'Modifier client', permissions: [Permission.ClientsWrite] },
  },
];

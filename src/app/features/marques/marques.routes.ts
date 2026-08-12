import { Routes } from '@angular/router';
import { permissionGuard } from '../../core/guards/permission.guard';
import { Permission } from '../../core/models/auth/permission.enum';

export const MARQUES_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./list/marque-list.component').then((m) => m.MarqueListComponent),
    canActivate: [permissionGuard],
    data: { title: 'Marques', permissions: [Permission.VehicleReferenceManage] },
  },
  {
    path: 'new',
    loadComponent: () => import('./form/marque-form.component').then((m) => m.MarqueFormComponent),
    canActivate: [permissionGuard],
    data: { title: 'Nouvelle marque', permissions: [Permission.VehicleReferenceManage] },
  },
  {
    path: ':id/edit',
    loadComponent: () => import('./form/marque-form.component').then((m) => m.MarqueFormComponent),
    canActivate: [permissionGuard],
    data: { title: 'Modifier la marque', permissions: [Permission.VehicleReferenceManage] },
  },
];

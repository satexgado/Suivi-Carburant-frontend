import { Routes } from '@angular/router';
import { permissionGuard } from '../../core/guards/permission.guard';
import { Permission } from '../../core/models/auth/permission.enum';

export const MODELES_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./list/modele-list.component').then((m) => m.ModeleListComponent),
    canActivate: [permissionGuard],
    data: { title: 'Modèles', permissions: [Permission.VehicleReferenceManage] },
  },
  {
    path: 'new',
    loadComponent: () => import('./form/modele-form.component').then((m) => m.ModeleFormComponent),
    canActivate: [permissionGuard],
    data: { title: 'Nouveau modèle', permissions: [Permission.VehicleReferenceManage] },
  },
  {
    path: ':id/edit',
    loadComponent: () => import('./form/modele-form.component').then((m) => m.ModeleFormComponent),
    canActivate: [permissionGuard],
    data: { title: 'Modifier le modèle', permissions: [Permission.VehicleReferenceManage] },
  },
];

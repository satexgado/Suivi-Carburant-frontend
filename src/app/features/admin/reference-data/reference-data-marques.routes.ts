import { Routes } from '@angular/router';
import { permissionGuard } from '../../../core/guards/permission.guard';
import { Permission } from '../../../core/models/auth/permission.enum';

export const ADMIN_REFERENCE_DATA_MARQUES_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./reference-data-marques.component').then((m) => m.ReferenceDataMarquesComponent),
    canActivate: [permissionGuard],
    data: { title: 'Marques et modèles', permissions: [Permission.ReferenceDataManage] },
  },
];

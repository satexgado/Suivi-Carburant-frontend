import { Routes } from '@angular/router';
import { permissionGuard } from '../../../core/guards/permission.guard';
import { Permission } from '../../../core/models/auth/permission.enum';

export const ADMIN_REFERENCE_DATA_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./reference-data.component').then((m) => m.ReferenceDataComponent),
    canActivate: [permissionGuard],
    data: { title: 'Régions, sites et motifs', permissions: [Permission.ReferenceDataManage] },
  },
];

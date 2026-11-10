import { Routes } from '@angular/router';
import { permissionGuard } from '../../../core/guards/permission.guard';

export const ADMIN_EXPORT_RAVITAILLEMENT_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./export-ravitaillement.component').then((m) => m.ExportRavitaillementComponent),
    canActivate: [permissionGuard],
    data: { title: 'Export ravitaillement', requiresFullAccess: true },
  },
];

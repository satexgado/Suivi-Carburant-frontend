import { Routes } from '@angular/router';
import { permissionGuard } from '../../../core/guards/permission.guard';

export const ADMIN_IMPORT_EXPORT_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./import-export.component').then((m) => m.ImportExportComponent),
    canActivate: [permissionGuard],
    data: { title: 'Import / Export Véhicule', requiresFullAccess: true },
  },
];

import { Routes } from '@angular/router';
import { permissionGuard } from '../../../core/guards/permission.guard';

export const ADMIN_DOSSIER_ASSIGNMENTS_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./list/dossier-assignment-list.component').then((m) => m.DossierAssignmentListComponent),
    canActivate: [permissionGuard],
    data: { title: 'Attribution des dossiers', requiresFullAccess: true },
  },
];

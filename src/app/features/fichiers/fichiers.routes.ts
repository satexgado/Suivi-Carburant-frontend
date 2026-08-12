import { Routes } from '@angular/router';
import { permissionGuard } from '../../core/guards/permission.guard';
import { Permission } from '../../core/models/auth/permission.enum';

export const FICHIERS_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./list/fichier-list.component').then((m) => m.FichierListComponent),
    canActivate: [permissionGuard],
    data: { title: 'Bibliothèque de fichiers', permissions: [Permission.RavitaillementRead] },
  },
];

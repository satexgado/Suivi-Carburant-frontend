import { Routes } from '@angular/router';
import { permissionGuard } from '../../../core/guards/permission.guard';
import { Permission } from '../../../core/models/auth/permission.enum';

export const ADMIN_EQUIPES_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./equipes.component').then((m) => m.EquipesComponent),
    canActivate: [permissionGuard],
    data: { title: 'Équipes', permissions: [Permission.EquipesGerer] },
  },
];

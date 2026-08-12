import { Routes } from '@angular/router';
import { permissionGuard } from '../../core/guards/permission.guard';
import { Permission } from '../../core/models/auth/permission.enum';

export const TARIFS_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./list/tarifs-list.component').then((m) => m.TarifsListComponent),
    canActivate: [permissionGuard],
    data: { title: 'Tarifs', permissions: [Permission.TarifsManage] },
  },
  {
    path: 'base/new',
    loadComponent: () => import('./form/tarif-base-form.component').then((m) => m.TarifBaseFormComponent),
    canActivate: [permissionGuard],
    data: { title: 'Nouveau tarif de base', permissions: [Permission.TarifsManage] },
  },
  {
    path: 'specifiques/new',
    loadComponent: () => import('./form/tarif-specifique-form.component').then((m) => m.TarifSpecifiqueFormComponent),
    canActivate: [permissionGuard],
    data: { title: 'Nouveau tarif spécifique', permissions: [Permission.TarifsManage] },
  },
];

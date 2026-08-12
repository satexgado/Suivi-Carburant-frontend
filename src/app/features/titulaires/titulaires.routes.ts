import { Routes } from '@angular/router';
import { permissionGuard } from '../../core/guards/permission.guard';
import { Permission } from '../../core/models/auth/permission.enum';

export const TITULAIRES_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./list/titulaires-list.component').then((m) => m.TitulairesListComponent),
    canActivate: [permissionGuard],
    data: { title: 'Titulaires', permissions: [Permission.VehiclesRead] },
  },
  {
    // Must stay before ':id' below — otherwise ':id' would capture the literal segment 'edit'.
    path: ':id/edit',
    loadComponent: () => import('./form/titulaire-form.component').then((m) => m.TitulaireFormComponent),
    canActivate: [permissionGuard],
    data: { title: 'Modifier titulaire', permissions: [Permission.VehiclesWrite] },
  },
  {
    path: ':id',
    loadComponent: () => import('./detail/titulaire-detail.component').then((m) => m.TitulaireDetailComponent),
    canActivate: [permissionGuard],
    data: { title: 'Détail titulaire', permissions: [Permission.VehiclesRead] },
  },
];

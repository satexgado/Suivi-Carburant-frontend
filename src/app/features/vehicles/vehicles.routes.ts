import { unsavedChangesGuard } from '../../core/unsaved/unsaved-changes.service';
import { Routes } from '@angular/router';
import { permissionGuard } from '../../core/guards/permission.guard';
import { Permission } from '../../core/models/auth/permission.enum';

export const VEHICLES_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./list/vehicle-list.component').then((m) => m.VehicleListComponent),
    canActivate: [permissionGuard],
    data: { title: 'Véhicules', permissions: [Permission.VehiclesRead] },
  },
  {
    path: 'new',
    canDeactivate: [unsavedChangesGuard],
    loadComponent: () => import('./form/vehicle-form.component').then((m) => m.VehicleFormComponent),
    canActivate: [permissionGuard],
    data: { title: 'Nouveau véhicule', permissions: [Permission.VehiclesWrite] },
  },
  {
    path: ':id',
    loadComponent: () => import('./detail/vehicle-detail.component').then((m) => m.VehicleDetailComponent),
    canActivate: [permissionGuard],
    data: { title: 'Détail véhicule', permissions: [Permission.VehiclesRead] },
  },
  {
    path: ':id/edit',
    canDeactivate: [unsavedChangesGuard],
    loadComponent: () => import('./form/vehicle-form.component').then((m) => m.VehicleFormComponent),
    canActivate: [permissionGuard],
    data: { title: 'Modifier véhicule', permissions: [Permission.VehiclesWrite] },
  },
];

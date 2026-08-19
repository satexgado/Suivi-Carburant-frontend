import { Routes } from '@angular/router';
import { permissionGuard } from '../../../core/guards/permission.guard';
import { Permission } from '../../../core/models/auth/permission.enum';

export const ADMIN_REFERENCE_DATA_MOTIFS_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./reference-data-motifs.component').then((m) => m.ReferenceDataMotifsComponent),
    canActivate: [permissionGuard],
    data: { title: "Motifs, domaines d'activité et types de véhicule", permissions: [Permission.ReferenceDataManage] },
  },
];

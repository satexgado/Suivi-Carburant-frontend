import { unsavedChangesGuard } from '../../core/unsaved/unsaved-changes.service';
import { Routes } from '@angular/router';
import { permissionGuard } from '../../core/guards/permission.guard';
import { Permission } from '../../core/models/auth/permission.enum';

export const CHAUFFEURS_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./list/chauffeur-list.component').then((m) => m.ChauffeurListComponent),
    canActivate: [permissionGuard],
    data: { title: 'Chauffeurs', permissions: [Permission.ChauffeursRead, Permission.ChauffeursManage] },
  },
  {
    path: 'new',
    canDeactivate: [unsavedChangesGuard],
    loadComponent: () => import('./form/chauffeur-form.component').then((m) => m.ChauffeurFormComponent),
    canActivate: [permissionGuard],
    data: { title: 'Nouveau chauffeur', permissions: [Permission.ChauffeursManage] },
  },
  {
    path: ':id',
    loadComponent: () => import('./detail/chauffeur-detail.component').then((m) => m.ChauffeurDetailComponent),
    canActivate: [permissionGuard],
    data: { title: 'Détail chauffeur', permissions: [Permission.ChauffeursRead, Permission.ChauffeursManage] },
  },
  {
    path: ':id/edit',
    canDeactivate: [unsavedChangesGuard],
    loadComponent: () => import('./form/chauffeur-form.component').then((m) => m.ChauffeurFormComponent),
    canActivate: [permissionGuard],
    data: { title: 'Modifier chauffeur', permissions: [Permission.ChauffeursManage] },
  },
];

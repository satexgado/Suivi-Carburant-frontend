import { Routes } from '@angular/router';
import { permissionGuard } from '../../core/guards/permission.guard';
import { Permission } from '../../core/models/auth/permission.enum';

export const PROCESS_TEMPLATES_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./list/process-template-list.component').then((m) => m.ProcessTemplateListComponent),
    canActivate: [permissionGuard],
    data: { title: 'Modèles de processus', permissions: [Permission.ProcessTemplatesManage] },
  },
  {
    path: 'new',
    loadComponent: () =>
      import('./form/process-template-form.component').then((m) => m.ProcessTemplateFormComponent),
    canActivate: [permissionGuard],
    data: { title: 'Nouveau modèle de processus', permissions: [Permission.ProcessTemplatesManage] },
  },
  {
    path: ':id/edit',
    loadComponent: () =>
      import('./form/process-template-form.component').then((m) => m.ProcessTemplateFormComponent),
    canActivate: [permissionGuard],
    data: { title: 'Modifier modèle de processus', permissions: [Permission.ProcessTemplatesManage] },
  },
];

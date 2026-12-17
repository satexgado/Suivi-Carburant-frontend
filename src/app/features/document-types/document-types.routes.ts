import { unsavedChangesGuard } from '../../core/unsaved/unsaved-changes.service';
import { Routes } from '@angular/router';
import { permissionGuard } from '../../core/guards/permission.guard';
import { Permission } from '../../core/models/auth/permission.enum';

export const DOCUMENT_TYPES_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./list/document-type-list.component').then((m) => m.DocumentTypeListComponent),
    canActivate: [permissionGuard],
    data: { title: 'Types de documents', permissions: [Permission.DocumentTypesManage] },
  },
  {
    path: 'new',
    canDeactivate: [unsavedChangesGuard],
    loadComponent: () =>
      import('./form/document-type-form.component').then((m) => m.DocumentTypeFormComponent),
    canActivate: [permissionGuard],
    data: { title: 'Nouveau type de document', permissions: [Permission.DocumentTypesManage] },
  },
  {
    path: ':id/edit',
    canDeactivate: [unsavedChangesGuard],
    loadComponent: () =>
      import('./form/document-type-form.component').then((m) => m.DocumentTypeFormComponent),
    canActivate: [permissionGuard],
    data: { title: 'Modifier type de document', permissions: [Permission.DocumentTypesManage] },
  },
];

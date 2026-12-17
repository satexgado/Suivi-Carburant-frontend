import { unsavedChangesGuard } from '../../../core/unsaved/unsaved-changes.service';
import { Routes } from '@angular/router';
import { permissionGuard } from '../../../core/guards/permission.guard';

export const ADMIN_USERS_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./list/admin-user-list.component').then((m) => m.AdminUserListComponent),
    canActivate: [permissionGuard],
    data: { title: 'Utilisateurs', requiresFullAccess: true },
  },
  {
    path: 'new',
    canDeactivate: [unsavedChangesGuard],
    loadComponent: () => import('./form/admin-user-form.component').then((m) => m.AdminUserFormComponent),
    canActivate: [permissionGuard],
    data: { title: 'Nouvel utilisateur', requiresFullAccess: true },
  },
  {
    path: ':id/edit',
    canDeactivate: [unsavedChangesGuard],
    loadComponent: () => import('./form/admin-user-form.component').then((m) => m.AdminUserFormComponent),
    canActivate: [permissionGuard],
    data: { title: "Modifier l'utilisateur", requiresFullAccess: true },
  },
  {
    // Must stay after ':id/edit' above — otherwise ':id' would capture the literal segment 'edit'.
    path: ':id',
    loadComponent: () => import('./detail/user-detail.component').then((m) => m.UserDetailComponent),
    canActivate: [permissionGuard],
    data: { title: "Détail de l'utilisateur", requiresFullAccess: true },
  },
];

import { unsavedChangesGuard } from '../../../core/unsaved/unsaved-changes.service';
import { Routes } from '@angular/router';
import { permissionGuard } from '../../../core/guards/permission.guard';
import { Permission } from '../../../core/models/auth/permission.enum';

export const ADMIN_SETTINGS_ROUTES: Routes = [
  {
    path: '',
    canDeactivate: [unsavedChangesGuard],
    loadComponent: () => import('./settings.component').then((m) => m.SettingsComponent),
    canActivate: [permissionGuard],
    data: { title: 'Paramètres', permissions: [Permission.SettingsManage] },
  },
];

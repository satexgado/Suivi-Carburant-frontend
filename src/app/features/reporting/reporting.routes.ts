import { Routes } from '@angular/router';
import { permissionGuard } from '../../core/guards/permission.guard';
import { Permission } from '../../core/models/auth/permission.enum';

/**
 * Statistiques et Analyse — gated by the union of every entity READ permission the
 * module can touch (OR semantics, matching permissionGuard's hasAnyPermission);
 * per-card/per-metric AND-gating for combined metrics happens component-side (hide,
 * don't rely on) and is re-enforced authoritatively server-side.
 */
export const REPORTING_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./statistics-page/statistics-page.component').then((m) => m.StatisticsPageComponent),
    canActivate: [permissionGuard],
    data: {
      title: 'Statistiques et Analyse',
      permissions: [Permission.RavitaillementRead, Permission.AnomaliesRead, Permission.VehiclesRead, Permission.MaterielConsulter],
    },
  },
];

import { Routes } from '@angular/router';
import { permissionGuard } from '../../core/guards/permission.guard';

/** Écran optionnel — accessible à tout agent authentifié, chaque widget se garde lui-même (voir DASHBOARD_WIDGET_CATALOG). */
export const DASHBOARD_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./dashboard.component').then((m) => m.DashboardComponent),
    canActivate: [permissionGuard],
    data: { title: 'Tableau de bord carburant' },
  },
];

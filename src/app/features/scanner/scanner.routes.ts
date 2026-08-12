import { Routes } from '@angular/router';
import { permissionGuard } from '../../core/guards/permission.guard';

/** Outil transverse — accessible à tout agent authentifié, aucune permission métier requise. */
export const SCANNER_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./scanner-page/scanner-page.component').then((m) => m.ScannerPageComponent),
    canActivate: [permissionGuard],
    data: { title: 'Scanner de documents' },
  },
];

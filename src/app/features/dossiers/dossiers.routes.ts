import { Routes } from '@angular/router';
import { permissionGuard } from '../../core/guards/permission.guard';
import { Permission } from '../../core/models/auth/permission.enum';

/**
 * `''` and `finalises` map to the same list component with a different
 * `dossierStatus` in route data (nav-items.ts links them as separate items).
 */
export const DOSSIERS_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./list/dossier-list.component').then((m) => m.DossierListComponent),
    canActivate: [permissionGuard],
    data: { title: 'Dossiers actifs', permissions: [Permission.DossiersRead], dossierStatus: 'active' },
  },
  {
    path: 'finalises',
    loadComponent: () => import('./list/dossier-list.component').then((m) => m.DossierListComponent),
    canActivate: [permissionGuard],
    data: { title: 'Dossiers finalisés', permissions: [Permission.DossiersRead], dossierStatus: 'completed' },
  },
  {
    path: 'new',
    loadComponent: () => import('./form/dossier-form.component').then((m) => m.DossierFormComponent),
    canActivate: [permissionGuard],
    data: { title: 'Nouveau dossier', permissions: [Permission.DossiersWrite] },
  },
  {
    // The old dossiers/analyses module was absorbed into the new Statistiques et
    // Analyse module (see features/reporting) — keep this redirect so any
    // bookmarked/linked URL still lands somewhere valid. Must stay before the ':id'
    // catch-all below — otherwise ':id' would capture the literal segment 'analyses'.
    path: 'analyses',
    redirectTo: '/statistiques',
    pathMatch: 'full',
  },
  {
    // Must stay before ':id' below — otherwise ':id' would capture the literal segment 'edit'.
    path: ':id/edit',
    loadComponent: () => import('./edit/dossier-edit.component').then((m) => m.DossierEditComponent),
    canActivate: [permissionGuard],
    data: { title: 'Modifier le dossier', permissions: [Permission.DossiersRead], requiresFullAccess: true },
  },
  {
    path: ':id',
    loadComponent: () => import('./detail/dossier-detail.component').then((m) => m.DossierDetailComponent),
    canActivate: [permissionGuard],
    data: { title: 'Détail dossier', permissions: [Permission.DossiersRead] },
  },
];

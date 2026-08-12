import { Routes } from '@angular/router';
import { permissionGuard } from '../../core/guards/permission.guard';
import { Permission } from '../../core/models/auth/permission.enum';

/** Mounted under /portal, behind AuthGuard + PortalGuard (see app.routes.ts). */
export const CLIENT_PORTAL_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./overview/overview.component').then((m) => m.OverviewComponent),
    canActivate: [permissionGuard],
    data: { title: "Vue d'ensemble", permissions: [Permission.PortalRead] },
  },
  {
    // Must stay before ':id' below — see the 'demande'/'aide' comment further down.
    path: 'dossiers',
    loadComponent: () => import('./my-dossiers/my-dossiers.component').then((m) => m.MyDossiersComponent),
    canActivate: [permissionGuard],
    data: { title: 'Mes dossiers', permissions: [Permission.PortalRead] },
  },
  {
    path: 'vehicules',
    loadComponent: () => import('./my-vehicles/my-vehicles.component').then((m) => m.MyVehiclesComponent),
    canActivate: [permissionGuard],
    data: { title: 'Mes véhicules', permissions: [Permission.PortalRead] },
  },
  {
    path: 'documents',
    loadComponent: () => import('./documents/portal-documents.component').then((m) => m.PortalDocumentsComponent),
    canActivate: [permissionGuard],
    data: { title: 'Documents', permissions: [Permission.PortalRead] },
  },
  {
    path: 'profil',
    loadComponent: () => import('./profile/profile.component').then((m) => m.ProfileComponent),
    canActivate: [permissionGuard],
    data: { title: 'Mon profil', permissions: [Permission.PortalRead] },
  },
  {
    // Must stay before the ':id' catch-all below — otherwise ':id' would
    // capture the literal segment 'demande' as a dossier id.
    path: 'demande',
    loadComponent: () => import('./request/dossier-request.component').then((m) => m.DossierRequestComponent),
    canActivate: [permissionGuard],
    data: { title: 'Nouvelle demande', permissions: [Permission.PortalRequest] },
  },
  {
    // Same ordering caveat as 'demande' above — must stay before ':id'.
    path: 'aide',
    loadComponent: () => import('../help-center/help-center.component').then((m) => m.HelpCenterComponent),
    canActivate: [permissionGuard],
    data: { title: "Centre d'aide", permissions: [Permission.PortalRead] },
  },
  {
    // Same ordering caveat as 'demande'/'aide' above — must stay before ':id'.
    path: 'titulaires',
    loadComponent: () =>
      import('./titulaires-list/portal-titulaires-list.component').then((m) => m.PortalTitulairesListComponent),
    canActivate: [permissionGuard],
    data: { title: 'Mes titulaires', permissions: [Permission.PortalRead] },
  },
  {
    // Same ordering caveat as 'demande'/'aide' above — must stay before ':id'.
    path: 'titulaires/:id',
    loadComponent: () =>
      import('./titulaire-detail/portal-titulaire-detail.component').then((m) => m.PortalTitulaireDetailComponent),
    canActivate: [permissionGuard],
    data: { title: 'Titulaire', permissions: [Permission.PortalRead] },
  },
  {
    path: ':id',
    loadComponent: () => import('./dossier-view/dossier-view.component').then((m) => m.DossierViewComponent),
    canActivate: [permissionGuard],
    data: { title: 'Dossier', permissions: [Permission.PortalRead] },
  },
];

import { Routes } from '@angular/router';
import { permissionGuard } from '../../../core/guards/permission.guard';
import { Permission } from '../../../core/models/auth/permission.enum';

export const ACHATS_CATALOGUE_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./catalogue.component').then((m) => m.CatalogueComponent),
    canActivate: [permissionGuard],
    data: { title: "Catalogue d'articles", permissions: [Permission.MaterielCatalogue] },
  },
];

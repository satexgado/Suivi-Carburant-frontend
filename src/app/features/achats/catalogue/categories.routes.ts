import { Routes } from '@angular/router';
import { permissionGuard } from '../../../core/guards/permission.guard';
import { Permission } from '../../../core/models/auth/permission.enum';

export const ACHATS_CATEGORIES_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./categories/categories.component').then((m) => m.CategoriesArticlesComponent),
    canActivate: [permissionGuard],
    data: { title: "Catégories d'articles", permissions: [Permission.MaterielCatalogue] },
  },
];

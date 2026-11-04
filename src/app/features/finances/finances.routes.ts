import { Routes } from '@angular/router';
import { permissionGuard } from '../../core/guards/permission.guard';
import { Permission } from '../../core/models/auth/permission.enum';

export const FINANCES_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./finances.component').then((m) => m.FinancesComponent),
    canActivate: [permissionGuard],
    // Held by no seeded role: the administrator has it implicitly (full access), a custom role can be given it later.
    data: { title: 'Finances', permissions: [Permission.FinancesRead] },
  },
];

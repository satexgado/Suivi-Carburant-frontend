import { Routes } from '@angular/router';
import { permissionGuard } from '../../core/guards/permission.guard';
import { Permission } from '../../core/models/auth/permission.enum';

export const RAVITAILLEMENT_ROUTES: Routes = [
  {
    path: 'saisie',
    loadComponent: () => import('./saisie/saisie.component').then((m) => m.SaisieComponent),
    canActivate: [permissionGuard],
    data: { title: 'Saisie', permissions: [Permission.RavitaillementWrite] },
  },
  {
    path: 'validation',
    loadComponent: () => import('./validation/validation.component').then((m) => m.ValidationComponent),
    canActivate: [permissionGuard],
    data: { title: 'Validation', permissions: [Permission.RavitaillementValidate] },
  },
  {
    path: 'anomalies',
    loadComponent: () => import('./anomalies/anomalies.component').then((m) => m.AnomaliesComponent),
    canActivate: [permissionGuard],
    data: { title: 'Anomalies', permissions: [Permission.AnomaliesRead] },
  },
  {
    path: 'historique',
    loadComponent: () => import('./historique/historique.component').then((m) => m.HistoriqueComponent),
    canActivate: [permissionGuard],
    data: { title: 'Historique', permissions: [Permission.RavitaillementRead, Permission.RavitaillementValidate] },
  },
  {
    path: 'historique/a-regulariser',
    loadComponent: () => import('./regularisation/regularisation.component').then((m) => m.RegularisationComponent),
    canActivate: [permissionGuard],
    data: { title: 'Demandes à régulariser', permissions: [Permission.RavitaillementValidate, Permission.VehiclesWrite, Permission.ChauffeursManage] },
  },
  {
    path: 'demandes/:id',
    loadComponent: () => import('./detail/detail.component').then((m) => m.DetailComponent),
    canActivate: [permissionGuard],
    data: {
      title: 'Détail de la demande',
      // Same set as DemandeCarburantController::show(): RavitaillementWrite alone is refused there (403), so it is not listed.
      // VehiclesWrite/ChauffeursManage: the backend only serves the detail of a still-unlinked demande to them.
      permissions: [Permission.RavitaillementRead, Permission.RavitaillementValidate, Permission.VehiclesWrite, Permission.ChauffeursManage],
    },
  },
];

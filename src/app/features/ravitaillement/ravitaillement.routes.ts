import { unsavedChangesGuard } from '../../core/unsaved/unsaved-changes.service';
import { Routes } from '@angular/router';
import { permissionGuard } from '../../core/guards/permission.guard';
import { Permission } from '../../core/models/auth/permission.enum';

export const RAVITAILLEMENT_ROUTES: Routes = [
  {
    path: 'saisie',
    canDeactivate: [unsavedChangesGuard],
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
    data: { title: 'Demandes à régulariser', permissions: [Permission.VehiclesWrite, Permission.ChauffeursManage] },
  },
  {
    path: 'demandes/:id/modifier',
    // The Saisie form in edit mode. Who may modify which demande is decided by the server (administrator: always; author: while
    // pending) and by the form itself (`canEdit`); the route only asks for the right to enter demandes, which an administrator holds.
    canDeactivate: [unsavedChangesGuard],
    loadComponent: () => import('./saisie/saisie.component').then((m) => m.SaisieComponent),
    canActivate: [permissionGuard],
    data: { title: 'Modifier la demande', permissions: [Permission.RavitaillementWrite] },
  },
  {
    path: 'demandes/:id',
    loadComponent: () => import('./detail/detail.component').then((m) => m.DetailComponent),
    canActivate: [permissionGuard],
    data: {
      title: 'Détail de la demande',
      // Same set as DemandeCarburantController::show(). RavitaillementWrite: the backend serves an author their OWN demandes (to open
      // the form of modification and to land back on it after saving); anybody else's is refused there with a 403.
      // VehiclesWrite/ChauffeursManage: the backend only serves the detail of a still-unlinked demande to them.
      permissions: [Permission.RavitaillementRead, Permission.RavitaillementValidate, Permission.RavitaillementWrite, Permission.VehiclesWrite, Permission.ChauffeursManage],
    },
  },
];

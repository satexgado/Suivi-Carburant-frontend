import { Component, inject, signal } from '@angular/core';
import { DsCardComponent } from '../../design-system/ui/ds-card/ds-card.component';
import { ProfileInfoFormComponent } from './info-form/profile-info-form.component';
import { ThemeService, AppTheme } from '../../core/services/theme.service';
import { WorkspaceProfileService } from '../../core/services/workspace-profile.service';
import { AuthService } from '../../core/services/auth.service';
import { Permission } from '../../core/models/auth/permission.enum';
import { NotificationService } from '../../core/services/notification.service';

interface HomeRouteOption {
  value: string;
  label: string;
  permissions?: Permission[];
}

/** Mirrors the backend's `in:accueil,dashboard,saisie,validation,historique,vehicles,chauffeurs,statistiques`
 * allow-list on AuthController::updateWorkspacePreferences — kept in sync manually. */
const HOME_ROUTE_OPTIONS: HomeRouteOption[] = [
  { value: 'accueil', label: 'Accueil' },
  // The stored value stays « dashboard » (old preferences keep working: /dashboard redirects).
  { value: 'dashboard', label: 'Tableau de bord carburant', permissions: [Permission.RavitaillementRead, Permission.RavitaillementWrite, Permission.RavitaillementValidate, Permission.AnomaliesRead] },
  { value: 'saisie', label: 'Saisie', permissions: [Permission.RavitaillementWrite] },
  { value: 'validation', label: 'Validation', permissions: [Permission.RavitaillementValidate] },
  { value: 'historique', label: 'Historique', permissions: [Permission.RavitaillementRead, Permission.RavitaillementValidate] },
  { value: 'vehicles', label: 'Véhicules', permissions: [Permission.VehiclesRead] },
  { value: 'chauffeurs', label: 'Chauffeurs', permissions: [Permission.ChauffeursRead, Permission.ChauffeursManage] },
  { value: 'statistiques', label: 'Statistiques et Analyse', permissions: [Permission.RavitaillementRead, Permission.AnomaliesRead, Permission.VehiclesRead, Permission.MaterielConsulter] },
];

// "Mes notifications" (ProfileNotificationsListComponent, dossier_events-driven) was
// removed along with the immatriculation domain — see plan step 1.
@Component({
  selector: 'app-profile',
  imports: [DsCardComponent, ProfileInfoFormComponent],
  templateUrl: './profile.component.html',
  styleUrl: './profile.component.scss',
})
export class ProfileComponent {
  protected readonly themeService = inject(ThemeService);
  private readonly workspaceProfile = inject(WorkspaceProfileService);
  private readonly authService = inject(AuthService);
  private readonly notifications = inject(NotificationService);

  protected readonly homeRouteOptions = HOME_ROUTE_OPTIONS.filter(
    (option) => !option.permissions?.length || this.authService.hasAnyPermission(option.permissions)
  );

  protected readonly savingHomeRoute = signal(false);

  protected readonly homeRoute = this.workspaceProfile.homeRoute;

  protected setTheme(theme: AppTheme): void {
    this.themeService.set(theme);
  }

  protected onHomeRouteChange(value: string): void {
    this.savingHomeRoute.set(true);
    this.workspaceProfile.updateHomeRoute(value || null).subscribe({
      next: () => {
        this.savingHomeRoute.set(false);
        this.notifications.success('Préférence enregistrée.');
      },
      error: () => {
        this.savingHomeRoute.set(false);
        this.notifications.error("Impossible d'enregistrer la préférence.");
      },
    });
  }
}

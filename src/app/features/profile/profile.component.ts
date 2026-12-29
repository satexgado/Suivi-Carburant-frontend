import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiError } from '../../core/models/common/api-response.model';
import { Permission } from '../../core/models/auth/permission.enum';
import { AuthService } from '../../core/services/auth.service';
import { HelpPanelService } from '../../core/services/help-panel.service';
import { NotificationService } from '../../core/services/notification.service';
import { OnboardingService } from '../../core/services/onboarding.service';
import { AppTheme, ThemeService } from '../../core/services/theme.service';
import { WorkspaceProfileService } from '../../core/services/workspace-profile.service';
import { UnsavedGuardDirective } from '../../core/unsaved/unsaved-guard.directive';
import { DsAvatarComponent } from '../../design-system/ui/ds-avatar/ds-avatar.component';
import { PreviewDrawerComponent } from '../../shared/ui/preview-drawer/preview-drawer.component';
import { mesAcces } from './mes-acces.util';
import { PasswordFormComponent } from './password-form.component';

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

/** « Mon profil » : who I am, what I can set, what I may do. One line = one piece of information and at most one action. */
@Component({
  selector: 'app-profile',
  imports: [FormsModule, RouterLink, DsAvatarComponent, PreviewDrawerComponent, PasswordFormComponent, UnsavedGuardDirective],
  templateUrl: './profile.component.html',
  styleUrl: './profile.component.scss',
})
export class ProfileComponent {
  protected readonly themeService = inject(ThemeService);
  private readonly workspaceProfile = inject(WorkspaceProfileService);
  private readonly authService = inject(AuthService);
  private readonly notifications = inject(NotificationService);
  private readonly onboarding = inject(OnboardingService);
  private readonly aide = inject(HelpPanelService);

  protected readonly user = toSignal(this.authService.currentUser$, { initialValue: this.authService.currentUser });
  protected readonly equipes = computed(() => this.user()?.equipes ?? []);
  protected readonly nomsEquipes = computed(() => this.equipes().map((e) => e.nom).join(' · '));
  protected readonly acces = computed(() => mesAcces(this.user()?.permissions ?? []));
  protected readonly tiroir = signal<'mdp' | 'acces' | null>(null);

  protected readonly homeRouteOptions = HOME_ROUTE_OPTIONS.filter(
    (option) => !option.permissions?.length || this.authService.hasAnyPermission(option.permissions)
  );
  protected readonly savingHomeRoute = signal(false);
  protected readonly homeRoute = this.workspaceProfile.homeRoute;

  protected readonly editionNom = signal(false);
  protected readonly nom = signal('');
  protected readonly erreurNom = signal<string | null>(null);
  protected readonly envoiNom = signal(false);

  protected modifierNom(): void {
    this.nom.set(this.user()?.name ?? '');
    this.erreurNom.set(null);
    this.editionNom.set(true);
    setTimeout(() => document.getElementById('profil-nom')?.focus());
  }

  protected fermerNom(): void {
    this.editionNom.set(false);
    setTimeout(() => document.getElementById('profil-nom-modifier')?.focus());
  }

  protected enregistrerNom(): void {
    const name = this.nom().trim();
    if (!name) {
      this.erreurNom.set('Le nom ne peut pas être vide.');
      return;
    }
    if (name === this.user()?.name) {
      this.fermerNom();
      return;
    }
    this.envoiNom.set(true);
    this.authService.updateProfile({ name }).subscribe({
      next: () => {
        this.envoiNom.set(false);
        this.fermerNom();
        this.notifications.success('Nom enregistré.');
      },
      error: (e: ApiError) => {
        this.envoiNom.set(false);
        this.erreurNom.set(e.message || 'Le nom n’a pas pu être enregistré. Réessayez.');
      },
    });
  }

  protected motDePasseChange(): void {
    this.tiroir.set(null);
    this.notifications.success('Mot de passe changé.');
  }

  /** Writes to the administrators through the existing help discussion. */
  protected demander(sujet: string): void {
    this.tiroir.set(null);
    this.aide.demander(sujet);
  }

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

  protected revoirVisite(): void {
    this.onboarding.restart().subscribe();
  }

  protected deconnecter(): void {
    this.authService.logout().subscribe(() => {
      window.location.href = '/login';
    });
  }
}

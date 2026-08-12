import { Component, OnInit, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { PortalProfileService } from '../data/portal-profile.service';
import { Client } from '../../../core/models/client/client.model';
import { NotificationService } from '../../../core/services/notification.service';
import { clientDisplayName } from '../../../core/utils/client-display-name.util';
import { vibrateTap } from '../../../core/utils/haptics.util';
import { DsCardComponent } from '../../../design-system/ui/ds-card/ds-card.component';
import { DsAvatarComponent } from '../../../design-system/ui/ds-avatar/ds-avatar.component';
import { EmptyStateComponent } from '../../../shared';
import { ProfileNotificationsListComponent } from '../../profile/notifications-list/profile-notifications-list.component';

@Component({
  selector: 'app-portal-profile',
  imports: [DsCardComponent, DsAvatarComponent, EmptyStateComponent, ReactiveFormsModule, ProfileNotificationsListComponent],
  templateUrl: './profile.component.html',
  styleUrl: './profile.component.scss',
})
export class ProfileComponent implements OnInit {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly portalProfileService = inject(PortalProfileService);
  private readonly notifications = inject(NotificationService);

  protected readonly client = signal<Client | null>(null);
  protected readonly loading = signal(true);
  protected readonly saving = signal(false);

  /** Only telephone/adresse are client-editable — legal identity fields stay staff-managed (see PortalProfileController::update). */
  protected readonly form = this.fb.group({
    telephone: this.fb.control(''),
    adresse: this.fb.control(''),
  });

  ngOnInit(): void {
    this.portalProfileService.getProfile().subscribe({
      next: (client) => {
        this.client.set(client);
        this.form.patchValue({ telephone: client.telephone ?? '', adresse: client.adresse ?? '' });
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.notifications.error('Impossible de charger votre profil.');
      },
    });
  }

  protected save(): void {
    this.saving.set(true);
    this.portalProfileService.update(this.form.getRawValue()).subscribe({
      next: (client) => {
        this.client.set(client);
        this.saving.set(false);
        this.notifications.success('Profil mis à jour.');
      },
      error: () => {
        this.saving.set(false);
        this.notifications.error('Impossible de mettre à jour votre profil.');
      },
    });
  }

  protected toggleEmailNotifications(): void {
    const current = this.client();
    if (!current) return;
    vibrateTap();
    const next = !current.emailNotificationsEnabled;
    this.client.set({ ...current, emailNotificationsEnabled: next });
    this.portalProfileService.update({ emailNotificationsEnabled: next }).subscribe({
      next: (client) => this.client.set(client),
      error: () => {
        this.client.set(current);
        this.notifications.error('Impossible de mettre à jour vos préférences email.');
      },
    });
  }

  protected readonly displayName = clientDisplayName;
}

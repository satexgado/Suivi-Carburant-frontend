import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { DatePipe } from '@angular/common';
import { EmptyStateComponent, PreviewDrawerComponent, RefreshToastComponent } from '../../../../shared';
import { RemoteUpdateWatcherService } from '../../../../core/services/remote-update-watcher.service';
import { AdminUserService } from '../data/admin-user.service';
import { ActivityLogService } from '../../activity-log/data/activity-log.service';
import { AdminUser } from '../../../../core/models/admin/admin-user.model';
import { ActivityLog } from '../../../../core/models/admin/activity-log.model';
import { actionLabel, actionVariant } from '../../../../core/utils/activity-log.util';
import { DsCardComponent } from '../../../../design-system/ui/ds-card/ds-card.component';
import { DsBadgeComponent } from '../../../../design-system/ui/ds-badge/ds-badge.component';
import { DsAvatarComponent } from '../../../../design-system/ui/ds-avatar/ds-avatar.component';

/**
 * Admin-only "who is this user" page — informations + everything linked to them
 * (activity performed, activity on the account itself). Reached from every
 * `app-user-link`/`app-user-link-icon` in the app, plus a direct "Voir" action
 * on the admin Users list. Reuses existing endpoints (activity-log?actor_id/
 * subject_type) rather than a bespoke aggregate payload.
 *
 * The "Dossiers assignés" section (dossiers?assignee_id) was removed along
 * with the immatriculation domain — see plan step 1.
 */
@Component({
  selector: 'app-user-detail',
  imports: [
    RouterLink,
    DatePipe,
    EmptyStateComponent,
    PreviewDrawerComponent,
    DsCardComponent,
    DsBadgeComponent,
    DsAvatarComponent,
    RefreshToastComponent,
  ],
  templateUrl: './user-detail.component.html',
  styleUrl: './user-detail.component.scss',
})
export class UserDetailComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly adminUserService = inject(AdminUserService);
  private readonly activityLogService = inject(ActivityLogService);
  private readonly destroyRef = inject(DestroyRef);

  /** Concurrent-edit detection — see loadUser()/reloadAfterRemoteUpdate() below. */
  private readonly remoteUpdate = inject(RemoteUpdateWatcherService).watch(this.destroyRef);
  protected readonly remoteUpdateAvailable = this.remoteUpdate.remoteUpdateAvailable;
  private currentUserId: number | null = null;

  protected readonly user = signal<AdminUser | null>(null);
  protected readonly loading = signal(true);
  protected readonly activity = signal<ActivityLog[]>([]);
  protected readonly accountActivity = signal<ActivityLog[]>([]);

  protected readonly actionLabel = actionLabel;
  protected readonly actionVariant = actionVariant;

  ngOnInit(): void {
    this.route.paramMap.subscribe((params) => {
      const id = Number(params.get('id'));
      this.currentUserId = id;
      this.loadUser(id);
      this.loadActivity(id);
      this.loadAccountActivity(id);
    });
  }

  /** "Actualiser" on the refresh-toast — reloads the user and dismisses the toast. Never automatic. */
  protected reloadAfterRemoteUpdate(): void {
    this.remoteUpdate.dismiss();
    if (this.currentUserId !== null) {
      this.loadUser(this.currentUserId);
    }
  }

  /** ✕ dismiss on the refresh-toast — hides it without reloading. */
  protected dismissRemoteUpdate(): void {
    this.remoteUpdate.dismiss();
  }

  private loadUser(id: number): void {
    this.loading.set(true);
    this.adminUserService.get(id).subscribe({
      next: (user) => {
        this.user.set(user);
        this.loading.set(false);
        this.remoteUpdate.start(() => this.adminUserService.getUpdatedAt(id), user.updatedAt);
      },
      error: () => this.loading.set(false),
    });
  }

  /** Actions performed by this user across the app. */
  private loadActivity(id: number): void {
    this.activityLogService.list({ actor_id: id, per_page: 5 }).subscribe({
      next: (response) => this.activity.set(response.data),
      error: () => this.activity.set([]),
    });
  }

  /** Admin actions performed on this account itself (created, role changed, status changed…). */
  private loadAccountActivity(id: number): void {
    this.activityLogService.list({ subject_type: 'User', subject_id: id, per_page: 5 }).subscribe({
      next: (response) => this.accountActivity.set(response.data),
      error: () => this.accountActivity.set([]),
    });
  }
}

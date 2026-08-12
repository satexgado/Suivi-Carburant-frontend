import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { DatePipe } from '@angular/common';
import { EmptyStateComponent, PreviewDrawerComponent, RefreshToastComponent } from '../../../../shared';
import { RemoteUpdateWatcherService } from '../../../../core/services/remote-update-watcher.service';
import { AdminUserService } from '../data/admin-user.service';
import { DossierService } from '../../../dossiers/data/dossier.service';
import { ActivityLogService } from '../../activity-log/data/activity-log.service';
import { AdminUser } from '../../../../core/models/admin/admin-user.model';
import { Dossier, FinancialStatus } from '../../../../core/models/dossier/dossier.model';
import { ActivityLog } from '../../../../core/models/admin/activity-log.model';
import { actionLabel, actionVariant } from '../../../../core/utils/activity-log.util';
import { dossierStatusVariant } from '../../../../core/utils/status-variant.util';
import { DOSSIER_STATUS_LABELS } from '../../../../core/config/route-data.types';
import { FINANCIAL_STATUS_LABELS, financialStatusVariant } from '../../../../core/utils/financial-status.util';
import { DsCardComponent } from '../../../../design-system/ui/ds-card/ds-card.component';
import { DsBadgeComponent } from '../../../../design-system/ui/ds-badge/ds-badge.component';
import { DsAvatarComponent } from '../../../../design-system/ui/ds-avatar/ds-avatar.component';

/**
 * Admin-only "who is this user" page — informations + everything linked to them
 * (dossiers assigned, activity performed, activity on the account itself).
 * Reached from every `app-user-link`/`app-user-link-icon` in the app, plus a
 * direct "Voir" action on the admin Users list. Reuses existing endpoints
 * (dossiers?assignee_id, activity-log?actor_id/subject_type) rather than a
 * bespoke aggregate payload — same independent-loading pattern as client-detail.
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
  private readonly dossierService = inject(DossierService);
  private readonly activityLogService = inject(ActivityLogService);
  private readonly destroyRef = inject(DestroyRef);

  /** Concurrent-edit detection — see loadUser()/reloadAfterRemoteUpdate() below. */
  private readonly remoteUpdate = inject(RemoteUpdateWatcherService).watch(this.destroyRef);
  protected readonly remoteUpdateAvailable = this.remoteUpdate.remoteUpdateAvailable;
  private currentUserId: number | null = null;

  protected readonly user = signal<AdminUser | null>(null);
  protected readonly loading = signal(true);
  protected readonly dossiers = signal<Dossier[]>([]);
  protected readonly dossiersLoading = signal(true);
  protected readonly activity = signal<ActivityLog[]>([]);
  protected readonly accountActivity = signal<ActivityLog[]>([]);
  protected readonly previewDossier = signal<Dossier | null>(null);

  protected readonly statusVariant = dossierStatusVariant;
  protected readonly financialVariant = financialStatusVariant;
  protected readonly actionLabel = actionLabel;
  protected readonly actionVariant = actionVariant;

  ngOnInit(): void {
    this.route.paramMap.subscribe((params) => {
      const id = Number(params.get('id'));
      this.currentUserId = id;
      this.loadUser(id);
      this.loadDossiers(id);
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

  protected statusLabel(status: string): string {
    return DOSSIER_STATUS_LABELS[status as keyof typeof DOSSIER_STATUS_LABELS]?.label ?? status;
  }

  protected financialLabel(status: FinancialStatus): string {
    return FINANCIAL_STATUS_LABELS[status] ?? status;
  }

  protected openDossierPreview(dossier: Dossier): void {
    this.previewDossier.set(dossier);
  }

  protected closeDossierPreview(): void {
    this.previewDossier.set(null);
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

  private loadDossiers(id: number): void {
    this.dossiersLoading.set(true);
    this.dossierService.list({ assignee_id: id, per_page: 50 }).subscribe({
      next: (response) => {
        this.dossiers.set(response.data);
        this.dossiersLoading.set(false);
      },
      error: () => this.dossiersLoading.set(false),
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

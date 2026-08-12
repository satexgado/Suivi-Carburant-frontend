import { Component, OnDestroy, OnInit, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import { NotificationsFeedService } from '../../../core/services/notifications-feed.service';
import { AppNotification } from '../../../core/models/notification/notification.model';
import { PaginationMeta } from '../../../core/models/common/pagination.model';
import { EmptyStateComponent, UserLinkIconComponent } from '../../../shared';
import { DsPaginationComponent } from '../../../design-system/ui/ds-pagination/ds-pagination.component';
import { ScrollMemoryService } from '../../../core/services/scroll-memory.service';

const TYPE_ICONS: Record<string, string> = {
  creation: 'fas fa-plus-circle',
  assignation: 'fas fa-user-tag',
  etape: 'fas fa-arrow-right',
  annulation: 'fas fa-ban',
  finalisation: 'fas fa-check-circle',
  document_upload: 'fas fa-upload',
  document_validation: 'fas fa-clipboard-check',
  document_attach: 'fas fa-link',
  document_detach: 'fas fa-unlink',
  rejet: 'fas fa-times-circle',
};

@Component({
  selector: 'app-profile-notifications-list',
  imports: [EmptyStateComponent, DsPaginationComponent, UserLinkIconComponent],
  templateUrl: './profile-notifications-list.component.html',
  styleUrl: './profile-notifications-list.component.scss',
})
export class ProfileNotificationsListComponent implements OnInit, OnDestroy {
  private readonly notificationsService = inject(NotificationsFeedService);
  private readonly router = inject(Router);
  private readonly scrollMemory = inject(ScrollMemoryService);
  private static readonly SCROLL_KEY = 'profile-notifications-list';

  /** Where a notification click navigates — staff profile uses '/dossiers' (default), client portal profile passes '/portal'. */
  readonly basePath = input('/dossiers');

  protected readonly loading = signal(false);
  protected readonly notifications = signal<AppNotification[]>([]);
  protected readonly meta = signal<PaginationMeta | null>(null);
  protected readonly unreadCount = signal(0);
  /** Optimistic-UI rollback feedback (plan Bloc G) — see notifications-bell.component.ts's identical pattern. */
  protected readonly flashErrorIds = signal<Set<number>>(new Set());

  private page = 1;

  ngOnInit(): void {
    this.load(true);
  }

  /** Bloc I — remembers scroll position for up to 10 minutes so returning from a detail screen doesn't reset to the top. */
  ngOnDestroy(): void {
    this.scrollMemory.save(ProfileNotificationsListComponent.SCROLL_KEY, window.scrollY);
  }

  protected typeIcon(type: string): string {
    return TYPE_ICONS[type] ?? 'fas fa-info-circle';
  }

  protected timeAgo(iso: string): string {
    const diffMs = Date.now() - new Date(iso).getTime();
    const minutes = Math.floor(diffMs / 60000);
    if (minutes < 1) return "à l'instant";
    if (minutes < 60) return `il y a ${minutes} min`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `il y a ${hours} h`;
    const days = Math.floor(hours / 24);
    return `il y a ${days} j`;
  }

  protected onPageChange(page: number): void {
    this.page = page;
    this.load();
  }

  protected openNotification(notification: AppNotification): void {
    if (!notification.readAt) {
      this.notificationsService.markReadAndUpdate(notification.id, this.notifications, this.unreadCount, (id) =>
        this.flashError(id)
      );
    }
    this.router.navigate([this.basePath(), notification.dossierId]);
  }

  protected markAllRead(): void {
    this.notificationsService.markAllReadAndUpdate(this.notifications, this.unreadCount, () =>
      this.notifications().forEach((n) => this.flashError(n.id))
    );
  }

  private flashError(id: number): void {
    this.flashErrorIds.update((ids) => new Set(ids).add(id));
    setTimeout(() => {
      this.flashErrorIds.update((ids) => {
        const next = new Set(ids);
        next.delete(id);
        return next;
      });
    }, 600);
  }

  private load(restoreScroll = false): void {
    this.loading.set(true);
    this.notificationsService.listAll({ page: this.page, per_page: 10 }).subscribe({
      next: (response) => {
        this.notifications.set(response.data);
        this.meta.set(response.meta);
        this.unreadCount.set(response.unreadCount);
        this.loading.set(false);
        if (restoreScroll) {
          const savedScrollTop = this.scrollMemory.restore(ProfileNotificationsListComponent.SCROLL_KEY);
          if (savedScrollTop !== null) {
            setTimeout(() => window.scrollTo({ top: savedScrollTop }));
          }
        }
      },
      error: () => this.loading.set(false),
    });
  }
}

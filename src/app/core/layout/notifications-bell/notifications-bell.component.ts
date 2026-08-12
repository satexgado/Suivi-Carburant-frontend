import { Component, ElementRef, HostListener, OnInit, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import { NotificationsFeedService } from '../../services/notifications-feed.service';
import { AppNotification } from '../../models/notification/notification.model';
import { UserLinkIconComponent } from '../../../shared';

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

/**
 * Backoffice topbar notification bell — reads dossier_events rows addressed
 * to the current user (see NotificationsFeedService / NotificationController).
 * Same open/close-on-outside-click shape as GlobalSearchComponent.
 */
@Component({
  selector: 'app-notifications-bell',
  imports: [UserLinkIconComponent],
  templateUrl: './notifications-bell.component.html',
  styleUrl: './notifications-bell.component.scss',
})
export class NotificationsBellComponent implements OnInit {
  private readonly notificationsService = inject(NotificationsFeedService);
  private readonly router = inject(Router);
  private readonly elementRef = inject(ElementRef<HTMLElement>);

  /** Where a notification click navigates — staff shell uses '/dossiers' (default), client portal passes '/portal'. */
  basePath = input('/dossiers');
  /** True when hosted in the portal sidebar footer (near the bottom of a narrow 100vh column) — flips the panel to open upward/leftward instead of the topbar's downward/rightward default. See .notifications-bell__panel--sidebar. */
  readonly sidebar = input(false);

  protected readonly open = signal(false);
  protected readonly loading = signal(false);
  protected readonly notifications = signal<AppNotification[]>([]);
  protected readonly unreadCount = signal(0);
  /** Optimistic-UI rollback feedback (plan Bloc G) — a notification id sits here briefly to trigger a red flash, then self-clears. */
  protected readonly flashErrorIds = signal<Set<number>>(new Set());

  ngOnInit(): void {
    this.refresh();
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

  protected toggle(): void {
    this.open.update((v) => !v);
    if (this.open()) {
      this.refresh();
    }
  }

  protected close(): void {
    this.open.set(false);
  }

  protected openNotification(notification: AppNotification): void {
    if (!notification.readAt) {
      this.notificationsService.markReadAndUpdate(notification.id, this.notifications, this.unreadCount, (id) =>
        this.flashError(id)
      );
    }
    this.close();
    this.router.navigate([this.basePath(), notification.dossierId]);
  }

  protected markAllRead(): void {
    this.notificationsService.markAllReadAndUpdate(this.notifications, this.unreadCount, () =>
      this.notifications().forEach((n) => this.flashError(n.id))
    );
  }

  /** Briefly flags a row for the red flash, then self-clears — see .notifications-bell__item--flash-error. */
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

  private refresh(): void {
    this.loading.set(true);
    this.notificationsService.list().subscribe({
      next: (response) => {
        this.notifications.set(response.data);
        this.unreadCount.set(response.unreadCount);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  @HostListener('document:click', ['$event.target'])
  protected onDocumentClick(target: EventTarget | null): void {
    if (this.open() && target instanceof Node && !this.elementRef.nativeElement.contains(target)) {
      this.close();
    }
  }

  @HostListener('document:keydown.escape')
  protected onEscape(): void {
    this.close();
  }
}

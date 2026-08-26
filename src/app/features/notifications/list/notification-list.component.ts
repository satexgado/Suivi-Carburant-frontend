import { Component, OnInit, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { Router } from '@angular/router';
import { NotificationCenterService } from '../../../core/services/notification-center.service';
import { AppNotification } from '../../../core/models/notification.model';
import { PaginationMeta } from '../../../core/models/common/pagination.model';
import { EmptyStateComponent } from '../../../shared';
import { DsCardComponent } from '../../../design-system/ui/ds-card/ds-card.component';
import { DsPaginationComponent } from '../../../design-system/ui/ds-pagination/ds-pagination.component';

/** Full notification inbox — the bell dropdown (see plan §C) only shows the latest page. */
@Component({
  selector: 'app-notification-list',
  imports: [DatePipe, EmptyStateComponent, DsCardComponent, DsPaginationComponent],
  templateUrl: './notification-list.component.html',
  styleUrl: './notification-list.component.scss',
})
export class NotificationListComponent implements OnInit {
  private readonly router = inject(Router);
  protected readonly center = inject(NotificationCenterService);

  protected readonly rows = signal<AppNotification[]>([]);
  protected readonly meta = signal<PaginationMeta | null>(null);
  protected readonly loading = signal(true);
  protected readonly loadError = signal(false);

  private page = 1;
  private static readonly PER_PAGE = 15;

  ngOnInit(): void {
    this.load();
  }

  protected onPageChange(page: number): void {
    this.page = page;
    this.load();
  }

  protected selectNotification(notification: AppNotification): void {
    if (!notification.readAt) {
      this.center.markRead(notification.id);
      this.rows.update((rows) => rows.map((r) => (r.id === notification.id ? { ...r, readAt: new Date().toISOString() } : r)));
    }
    this.router.navigate(['/demandes', notification.data.demandeId]);
  }

  protected markAllRead(): void {
    this.center.markAllRead();
    this.rows.update((rows) => rows.map((r) => (r.readAt ? r : { ...r, readAt: new Date().toISOString() })));
  }

  private load(): void {
    this.loading.set(true);
    this.loadError.set(false);
    this.center.list(this.page, NotificationListComponent.PER_PAGE).subscribe({
      next: (response) => {
        this.rows.set(response.data);
        this.meta.set(response.meta);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.loadError.set(true);
      },
    });
  }
}

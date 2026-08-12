import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, WritableSignal, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AppNotification, NotificationList, NotificationPage } from '../models/notification/notification.model';

/**
 * The backoffice notification bell's data — distinct from NotificationService
 * (the ngx-toastr wrapper for success/error banners). Single aggregate
 * endpoint, not a REST collection, so it doesn't extend BaseApiService
 * (same reasoning as DashboardService).
 */
@Injectable({ providedIn: 'root' })
export class NotificationsFeedService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = environment.apiUrl;

  list(): Observable<NotificationList> {
    return this.http.get<NotificationList>(`${this.apiUrl}/notifications`);
  }

  listAll(params?: { page?: number; per_page?: number }): Observable<NotificationPage> {
    let httpParams = new HttpParams();
    if (params?.page) {
      httpParams = httpParams.set('page', params.page);
    }
    if (params?.per_page) {
      httpParams = httpParams.set('per_page', params.per_page);
    }
    return this.http.get<NotificationPage>(`${this.apiUrl}/notifications/all`, { params: httpParams });
  }

  markRead(id: number): Observable<void> {
    return this.http.patch<void>(`${this.apiUrl}/notifications/${id}/read`, {});
  }

  markAllRead(): Observable<void> {
    return this.http.post<void>(`${this.apiUrl}/notifications/read-all`, {});
  }

  /**
   * Optimistic UI (plan Bloc G) — flips the local read state immediately, before the server
   * confirms, then fires the PATCH in parallel. On failure, rolls back to the exact prior
   * snapshot and calls `onError` (if given) so the caller can trigger a brief red flash on
   * that row — the only signal a plain boolean rollback wouldn't convey on its own.
   */
  markReadAndUpdate(
    id: number,
    notifications: WritableSignal<AppNotification[]>,
    unreadCount: WritableSignal<number>,
    onError?: (id: number) => void
  ): void {
    const previousNotifications = notifications();
    const target = previousNotifications.find((n) => n.id === id);
    if (!target || target.readAt) {
      return;
    }
    const previousUnreadCount = unreadCount();

    notifications.set(previousNotifications.map((n) => (n.id === id ? { ...n, readAt: new Date().toISOString() } : n)));
    unreadCount.set(Math.max(0, previousUnreadCount - 1));

    this.markRead(id).subscribe({
      error: () => {
        notifications.set(previousNotifications);
        unreadCount.set(previousUnreadCount);
        onError?.(id);
      },
    });
  }

  /** Same optimistic-then-rollback shape as markReadAndUpdate(), for "Tout marquer comme lu". */
  markAllReadAndUpdate(
    notifications: WritableSignal<AppNotification[]>,
    unreadCount: WritableSignal<number>,
    onError?: () => void
  ): void {
    const previousNotifications = notifications();
    const previousUnreadCount = unreadCount();

    notifications.set(previousNotifications.map((n) => ({ ...n, readAt: n.readAt ?? new Date().toISOString() })));
    unreadCount.set(0);

    this.markAllRead().subscribe({
      error: () => {
        notifications.set(previousNotifications);
        unreadCount.set(previousUnreadCount);
        onError?.();
      },
    });
  }
}

import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { interval } from 'rxjs';
import { filter, switchMap } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import { AppNotification } from '../models/notification.model';
import { PaginatedResponse } from '../models/common/pagination.model';
import { Permission } from '../models/auth/permission.enum';
import { AuthService } from './auth.service';

/**
 * Per-user notification bell (see plan §C) — unread count polled every ~30s
 * (paused while the tab is backgrounded), same pattern as
 * RemoteUpdateWatcherService. The list itself is only fetched on demand
 * (dropdown opened), not polled.
 */
@Injectable({ providedIn: 'root' })
export class NotificationCenterService {
  private static readonly POLL_INTERVAL_MS = 30_000;

  private readonly http = inject(HttpClient);
  private readonly apiUrl = environment.apiUrl;
  private readonly router = inject(Router);
  private readonly authService = inject(AuthService);

  readonly unreadCount = signal(0);
  readonly items = signal<AppNotification[]>([]);

  refreshUnreadCount(): void {
    this.http.get<{ count: number }>(`${this.apiUrl}/notifications/unread-count`).subscribe({
      next: (response) => this.unreadCount.set(response.count),
      error: () => {},
    });
  }

  loadList(): void {
    this.http.get<PaginatedResponse<AppNotification>>(`${this.apiUrl}/notifications`).subscribe({
      next: (response) => this.items.set(response.data),
      error: () => {},
    });
  }

  /** Full "/notifications" page — paginated, unlike the dropdown's loadList(). */
  list(page: number, perPage: number) {
    return this.http.get<PaginatedResponse<AppNotification>>(`${this.apiUrl}/notifications`, {
      params: { page, per_page: perPage },
    });
  }

  markRead(id: string): void {
    this.http.post<AppNotification>(`${this.apiUrl}/notifications/${id}/read`, {}).subscribe({
      next: (updated) => {
        this.items.update((items) => items.map((n) => (n.id === id ? updated : n)));
        this.refreshUnreadCount();
      },
      error: () => {},
    });
  }

  /** Where a notification leads — one rule for the bell and the « Notifications » page. */
  openTarget(notification: AppNotification): void {
    // A notification may carry its own route (module « Achats et matériel »).
    if (notification.data.route) {
      void this.router.navigateByUrl(notification.data.route);
      return;
    }
    // A saisie-only account receives notifications about its own demandes but cannot open the detail page.
    if (this.authService.hasAnyPermission([Permission.RavitaillementRead, Permission.RavitaillementValidate])) {
      void this.router.navigate(['/demandes', notification.data.demandeId]);
    }
  }

  markAllRead(): void {
    this.http.post(`${this.apiUrl}/notifications/read-all`, {}).subscribe({
      next: () => {
        this.items.update((items) => items.map((n) => (n.readAt ? n : { ...n, readAt: new Date().toISOString() })));
        this.unreadCount.set(0);
      },
      error: () => {},
    });
  }

  startPolling(destroyRef: DestroyRef): void {
    interval(NotificationCenterService.POLL_INTERVAL_MS)
      .pipe(
        filter(() => !document.hidden),
        switchMap(() => this.http.get<{ count: number }>(`${this.apiUrl}/notifications/unread-count`)),
        takeUntilDestroyed(destroyRef)
      )
      .subscribe({ next: (response) => this.unreadCount.set(response.count), error: () => {} });
  }
}

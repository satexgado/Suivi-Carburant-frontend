import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { interval } from 'rxjs';
import { filter } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import { AppNotification, NotificationModule } from '../models/notification.model';
import { PaginatedResponse } from '../models/common/pagination.model';
import { Permission } from '../models/auth/permission.enum';
import { AuthService } from './auth.service';

export interface NotificationFilters {
  unread?: boolean;
  module?: NotificationModule | null;
}

/**
 * Per-user notifications (see plan §C) — two numbers polled every ~30s (paused while the tab is backgrounded): what waits for an
 * action (`aFaire`, the same tasks as the Accueil) and the unread information (`unreadCount`). The list itself holds the
 * information only and is fetched on demand.
 */
@Injectable({ providedIn: 'root' })
export class NotificationCenterService {
  private static readonly POLL_INTERVAL_MS = 30_000;

  private readonly http = inject(HttpClient);
  private readonly apiUrl = environment.apiUrl;
  private readonly router = inject(Router);
  private readonly authService = inject(AuthService);

  readonly unreadCount = signal(0);
  readonly aFaire = signal(0);

  refreshCounts(): void {
    this.http.get<{ count: number; aFaire: number }>(`${this.apiUrl}/notifications/unread-count`).subscribe({
      next: (response) => {
        this.unreadCount.set(response.count);
        this.aFaire.set(response.aFaire);
      },
      error: () => {},
    });
  }

  list(page: number, perPage: number, filters: NotificationFilters = {}) {
    let params = new HttpParams().set('page', page).set('per_page', perPage);
    if (filters.unread) params = params.set('unread', 1);
    if (filters.module) params = params.set('module', filters.module);
    return this.http.get<PaginatedResponse<AppNotification>>(`${this.apiUrl}/notifications`, { params });
  }

  /** Marks these notifications read; without `ids`, every one of them (what waits for an action is not concerned). */
  markRead(ids?: string[]): void {
    if (ids?.length === 0) return;
    this.http.post(`${this.apiUrl}/notifications/read-all`, ids ? { ids } : {}).subscribe({
      next: () => this.refreshCounts(),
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

  startPolling(destroyRef: DestroyRef): void {
    interval(NotificationCenterService.POLL_INTERVAL_MS)
      .pipe(
        filter(() => !document.hidden),
        takeUntilDestroyed(destroyRef),
      )
      .subscribe(() => this.refreshCounts());
  }
}

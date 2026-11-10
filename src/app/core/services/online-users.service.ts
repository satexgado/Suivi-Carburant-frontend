import { HttpClient } from '@angular/common/http';
import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter, interval, switchMap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { OnlineUser, OnlineUsersResponse } from '../models/admin/online-user.model';
import { SKIP_ERROR_HANDLING } from './http/api-error.util';

/**
 * « N en ligne » of the top bar (administrators only — the caller decides, never this service). The list is refreshed every 30 s
 * while the tab is visible, the same rhythm as the notification bell, whose own polling is the heartbeat that keeps people online.
 * Requests are silent: a failure is shown inside the panel (with a retry), never as a toast every 30 seconds.
 */
@Injectable({ providedIn: 'root' })
export class OnlineUsersService {
  static readonly POLL_INTERVAL_MS = 30_000;

  private readonly http = inject(HttpClient);
  private readonly apiUrl = environment.apiUrl;

  readonly users = signal<OnlineUser[]>([]);
  readonly count = signal(0);
  /** True once a first answer has arrived: until then the count is unknown, not zero. */
  readonly loaded = signal(false);
  readonly failed = signal(false);

  refresh(): void {
    this.http
      .get<OnlineUsersResponse>(`${this.apiUrl}/admin/online-users`, { headers: { [SKIP_ERROR_HANDLING]: '1' } })
      .subscribe({ next: (response) => this.apply(response), error: () => this.failed.set(true) });
  }

  startPolling(destroyRef: DestroyRef): void {
    interval(OnlineUsersService.POLL_INTERVAL_MS)
      .pipe(
        filter(() => !document.hidden),
        switchMap(() => this.http.get<OnlineUsersResponse>(`${this.apiUrl}/admin/online-users`, { headers: { [SKIP_ERROR_HANDLING]: '1' } })),
        takeUntilDestroyed(destroyRef)
      )
      .subscribe({ next: (response) => this.apply(response), error: () => this.failed.set(true) });
  }

  private apply(response: OnlineUsersResponse): void {
    this.users.set(response.users);
    this.count.set(response.count);
    this.loaded.set(true);
    this.failed.set(false);
  }
}

import { DestroyRef, Injectable, Signal, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, Subscription, interval } from 'rxjs';
import { filter, switchMap } from 'rxjs/operators';

export interface RemoteUpdateWatcherHandle {
  readonly remoteUpdateAvailable: Signal<boolean>;
  /** (Re)arms polling against pollFn, comparing each tick's updatedAt against loadedUpdatedAt.
   * Safe to call repeatedly (e.g. every load()) — cancels any previous interval first. */
  start(pollFn: () => Observable<{ updatedAt: string }>, loadedUpdatedAt: string): void;
  /** Clears the flag without stopping polling — e.g. the toast's dismiss (✕) button. */
  dismiss(): void;
}

/**
 * Concurrent-edit detection (polling) — generalized from dossier-detail's original
 * implementation, now shared by every *-detail screen. Pings every ~25s (paused while the
 * tab is backgrounded via document.hidden) and flips a signal when the server's updatedAt
 * differs from what's loaded — never a forced reload, see RefreshToastComponent. Call
 * watch(destroyRef) once per screen, then start() on every load().
 */
@Injectable({ providedIn: 'root' })
export class RemoteUpdateWatcherService {
  private static readonly POLL_INTERVAL_MS = 25_000;

  watch(destroyRef: DestroyRef): RemoteUpdateWatcherHandle {
    const remoteUpdateAvailable = signal(false);
    let sub: Subscription | null = null;

    return {
      remoteUpdateAvailable,
      start: (pollFn, loadedUpdatedAt) => {
        sub?.unsubscribe();
        remoteUpdateAvailable.set(false);
        sub = interval(RemoteUpdateWatcherService.POLL_INTERVAL_MS)
          .pipe(
            filter(() => !document.hidden),
            switchMap(pollFn),
            takeUntilDestroyed(destroyRef)
          )
          .subscribe({
            next: ({ updatedAt }) => {
              if (updatedAt !== loadedUpdatedAt) {
                remoteUpdateAvailable.set(true);
              }
            },
            // Skipped on purpose — a transient failed ping shouldn't disrupt the screen, and
            // getUpdatedAt() already sets SKIP_ERROR_HANDLING so no toast fires for it either.
            error: () => {},
          });
      },
      dismiss: () => remoteUpdateAvailable.set(false),
    };
  }
}

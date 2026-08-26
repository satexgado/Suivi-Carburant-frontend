import { Injectable, inject, signal } from '@angular/core';
import { SwUpdate, VersionReadyEvent } from '@angular/service-worker';
import { interval } from 'rxjs';
import { filter } from 'rxjs/operators';

const POLL_INTERVAL_MS = 6 * 60 * 60 * 1000;
const UNRECOVERABLE_RELOAD_DELAY_MS = 3000;

/**
 * App-shell update notifications for the PWA service worker (see app.config.ts's
 * provideServiceWorker()) — a long-lived open tab otherwise never notices a new
 * deployment until the next full navigation. No-op when the service worker isn't
 * enabled (dev builds, unsupported browser) — mirrors NetworkStatusService's
 * self-contained-constructor pattern, no explicit teardown needed for an
 * app-lifetime singleton.
 */
@Injectable({ providedIn: 'root' })
export class AppUpdateService {
  private readonly swUpdate = inject(SwUpdate);

  readonly updateReady = signal(false);
  readonly unrecoverable = signal(false);
  readonly unrecoverableMessage = signal('');

  constructor() {
    if (!this.swUpdate.isEnabled) {
      return;
    }

    this.swUpdate.versionUpdates
      .pipe(filter((event): event is VersionReadyEvent => event.type === 'VERSION_READY'))
      .subscribe(() => this.updateReady.set(true));

    this.swUpdate.unrecoverable.subscribe((event) => {
      this.unrecoverableMessage.set(`L'application doit être rechargée (${event.reason}).`);
      this.unrecoverable.set(true);
      setTimeout(() => this.reload(), UNRECOVERABLE_RELOAD_DELAY_MS);
    });

    interval(POLL_INTERVAL_MS).subscribe(() => {
      this.swUpdate.checkForUpdate().catch(() => {});
    });
  }

  activateUpdate(): void {
    this.swUpdate.activateUpdate().finally(() => this.reload());
  }

  dismissUpdate(): void {
    this.updateReady.set(false);
  }

  dismissUnrecoverable(): void {
    this.unrecoverable.set(false);
  }

  private reload(): void {
    window.location.reload();
  }
}

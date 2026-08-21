import { Component, DestroyRef, effect, inject, input } from '@angular/core';
import { DatePipe } from '@angular/common';
import { NetworkStatusService } from '../../../core/services/network-status.service';

/**
 * Bloc 3 PWA — prominent per-screen banner shown when a list/detail screen is
 * displaying its last known snapshot (OfflineReadCacheService) instead of a live
 * response, because the most recent fetch failed at the network level. Distinct
 * from the small shell-level ds-offline-badge (Bloc 2, reference-data catalogs):
 * this one names the specific screen's staleness and its last-sync time, since
 * the caller controls both via `active`/`syncedAt`. Reports its own active state
 * to NetworkStatusService so the shell can suppress the (less specific) badge
 * while this banner is already telling the user they're offline (audit finding,
 * step 14 B6).
 */
@Component({
  selector: 'ds-offline-banner',
  standalone: true,
  imports: [DatePipe],
  template: `
    @if (active()) {
      <div class="ds-offline-banner" role="status">
        <i class="fas fa-exclamation-triangle" aria-hidden="true"></i>
        <span>
          Vous êtes hors-ligne — données affichées non à jour depuis
          {{ syncedAt() ? (syncedAt() | date: 'HH:mm') : '—' }}
        </span>
      </div>
    }
  `,
  styleUrl: './ds-offline-banner.component.scss',
})
export class DsOfflineBannerComponent {
  private readonly networkStatus = inject(NetworkStatusService);

  readonly active = input(false);
  readonly syncedAt = input<Date | null>(null);

  constructor() {
    let registeredActive = false;

    effect(() => {
      const isActive = this.active();
      if (isActive !== registeredActive) {
        this.networkStatus.registerBannerActive(isActive);
        registeredActive = isActive;
      }
    });

    inject(DestroyRef).onDestroy(() => {
      if (registeredActive) {
        this.networkStatus.registerBannerActive(false);
      }
    });
  }
}

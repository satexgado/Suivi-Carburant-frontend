import { Component, input } from '@angular/core';
import { DatePipe } from '@angular/common';

/**
 * Bloc 3 PWA — prominent per-screen banner shown when a list/detail screen is
 * displaying its last known snapshot (OfflineReadCacheService) instead of a live
 * response, because the most recent fetch failed at the network level. Distinct
 * from the small shell-level ds-offline-badge (Bloc 2, reference-data catalogs):
 * this one names the specific screen's staleness and its last-sync time, since
 * the caller controls both via `active`/`syncedAt`.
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
  readonly active = input(false);
  readonly syncedAt = input<Date | null>(null);
}

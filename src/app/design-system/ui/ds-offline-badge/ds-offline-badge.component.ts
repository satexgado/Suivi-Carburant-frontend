import { Component, input } from '@angular/core';

/**
 * Discreet top-of-screen indicator — shown only while a Bloc-2 reference
 * endpoint (types de processus, types de documents, tarifs de base, centre
 * d'aide) is actually being served from the service worker's cache rather
 * than the network (see NetworkStatusService.referenceDataFromCache).
 * Purely presentational, same pattern as ds-progress-bar: the caller
 * controls visibility via `active`.
 */
@Component({
  selector: 'ds-offline-badge',
  standalone: true,
  template: `
    @if (active()) {
      <div class="ds-offline-badge" role="status">
        <i class="fas fa-cloud-download-alt" aria-hidden="true"></i>
        Hors-ligne — données en cache
      </div>
    }
  `,
  styleUrl: './ds-offline-badge.component.scss',
})
export class DsOfflineBadgeComponent {
  readonly active = input(false);
}

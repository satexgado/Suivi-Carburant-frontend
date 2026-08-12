import { Component, inject } from '@angular/core';
import { OfflineActionQueueService } from '../../../core/services/offline-action-queue.service';

/**
 * Bloc 4 PWA — topbar/sidebar indicator for actions queued while offline
 * (validate/reject a document, detach/attach a library file, self-assign a
 * dossier), waiting to sync back to the server. Reuses `.topbar__icon-btn`
 * (same class both shells already use for their icon-only actions) so it
 * drops into either header without new layout rules.
 */
@Component({
  selector: 'ds-sync-queue-badge',
  standalone: true,
  template: `
    @if (queue.pendingCount() > 0) {
      <span
        class="topbar__icon-btn ds-sync-queue-badge__trigger"
        role="status"
        [title]="queue.pendingCount() + ' action(s) en attente de synchronisation'"
        [attr.aria-label]="queue.pendingCount() + ' action(s) en attente de synchronisation'"
      >
        <i class="fas fa-cloud-upload-alt"></i>
        <span class="ds-sync-queue-badge__count">{{ queue.pendingCount() > 9 ? '9+' : queue.pendingCount() }}</span>
      </span>
    }
  `,
  styleUrl: './ds-sync-queue-badge.component.scss',
})
export class DsSyncQueueBadgeComponent {
  protected readonly queue = inject(OfflineActionQueueService);
}

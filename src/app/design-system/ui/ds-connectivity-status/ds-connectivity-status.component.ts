import { Component, computed, inject, input } from '@angular/core';
import { NetworkStatusService } from '../../../core/services/network-status.service';

type ConnectivityState = 'offline' | 'reconnecting' | 'cached' | null;

/**
 * F1 — single connectivity surface, replacing the shell-level ds-offline-badge, the
 * per-screen ds-offline-banner, and the sidebar footer's own status dot (3 separate
 * visual languages for what was really one thing). One source of truth
 * (NetworkStatusService), two presentation modes: `band` (a full-width bar mounted once
 * in the shell, under the topbar) and `compact` (a dot + optional label, replacing the
 * old sidebar footer status). Priority order matches the audit's 3 states — offline wins
 * over reconnecting wins over cached, since each implies the ones after it don't apply.
 */
@Component({
  selector: 'ds-connectivity-status',
  template: `
    @if (mode() === 'band') {
      @if (state(); as s) {
        <div class="ds-connectivity-band" [class]="'ds-connectivity-band--' + s" role="status">
          <i class="fas" [class]="icon(s)" aria-hidden="true"></i>
          <span>{{ label(s) }}</span>
        </div>
      }
    } @else {
      <div
        class="ds-connectivity-compact"
        [class.ds-connectivity-compact--centered]="!showLabel()"
        [title]="label(state() ?? 'online')"
      >
        <span class="ds-connectivity-dot" [class]="'ds-connectivity-dot--' + (state() ?? 'online')"></span>
        @if (showLabel()) {
          <span>{{ label(state() ?? 'online') }}</span>
        }
      </div>
    }
  `,
  styleUrl: './ds-connectivity-status.component.scss',
})
export class DsConnectivityStatusComponent {
  private readonly networkStatus = inject(NetworkStatusService);

  readonly mode = input<'band' | 'compact'>('band');
  /** compact mode only — mirrors the sidebar footer's own collapsed/mobile gate. */
  readonly showLabel = input(true);

  protected readonly state = computed<ConnectivityState>(() => {
    if (!this.networkStatus.online()) {
      return 'offline';
    }
    if (this.networkStatus.reconnecting()) {
      return 'reconnecting';
    }
    if (this.networkStatus.anyScreenStale() || this.networkStatus.referenceDataFromCache()) {
      return 'cached';
    }
    return null;
  });

  protected icon(state: ConnectivityState | 'online'): string {
    switch (state) {
      case 'offline':
        return 'fa-wifi-slash';
      case 'reconnecting':
        return 'fa-sync fa-spin';
      case 'cached':
        return 'fa-cloud-download-alt';
      default:
        return 'fa-circle';
    }
  }

  protected label(state: ConnectivityState | 'online'): string {
    switch (state) {
      case 'offline':
        return 'Hors ligne — données affichées non à jour';
      case 'reconnecting':
        return 'Synchronisation en cours…';
      case 'cached':
        return 'Données servies depuis le cache';
      default:
        return 'Connecté';
    }
  }
}

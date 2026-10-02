import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../environments/environment';

/**
 * Sidebar badge counts for Validation (nb en attente) / Anomalies (total anomalies)
 * — see plan §5 ("Sidebar"). Fetched once on shell init and refreshed explicitly by
 * the Validation/Anomalies/Saisie components after an action that could change either
 * count (validate/reject/create a demande) — no polling, since these are cheap counts
 * only meaningfully stale right after the current user's own action.
 *
 * Also the source for the dashboard's KPI tiles (plan §Lot 3/B3) — kept here rather
 * than fetched directly by DashboardComponent so the sidebar and the dashboard never
 * show two different counts from two different requests.
 */
@Injectable({ providedIn: 'root' })
export class RavitaillementBadgeService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = environment.apiUrl;

  readonly pendingCount = signal(0);
  readonly anomalyCount = signal(0);
  readonly vehiclesActiveCount = signal(0);
  readonly unlinkedCount = signal(0);

  refreshPending(): void {
    this.http
      .get<{ meta: { total: number } }>(`${this.apiUrl}/demandes-carburant/pending`, { params: { per_page: '1' } })
      .subscribe({ next: (response) => this.pendingCount.set(response.meta.total), error: () => {} });
  }

  refreshAnomalies(): void {
    this.http
      .get<{ total: number }>(`${this.apiUrl}/anomalies/counts`)
      .subscribe({ next: (response) => this.anomalyCount.set(response.total), error: () => {} });
  }

  refreshVehiclesActive(): void {
    this.http
      .get<{ meta: { total: number } }>(`${this.apiUrl}/vehicles`, { params: { actif: 'true', per_page: '1' } })
      .subscribe({ next: (response) => this.vehiclesActiveCount.set(response.meta.total), error: () => {} });
  }

  /** "À régulariser" nav badge (audit v2, N6) — same count already used by the dashboard's
   * "kpi-unlinked-demandes" KPI and "À régulariser" B1 tile, just also mirrored here. */
  refreshUnlinked(): void {
    this.http
      .get<{ meta: { total: number } }>(`${this.apiUrl}/demandes-carburant`, { params: { non_lie: 'true', per_page: '1' } })
      .subscribe({ next: (response) => this.unlinkedCount.set(response.meta.total), error: () => {} });
  }

  refreshAll(): void {
    this.refreshPending();
    this.refreshAnomalies();
    this.refreshVehiclesActive();
    this.refreshUnlinked();
  }
}

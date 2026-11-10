import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { ChartSeries } from '../../../core/models/common/chart.model';
import { SavedReport, SavedReportPayload } from '../../../core/models/reporting/reporting.model';
import { SKIP_ERROR_HANDLING } from '../../../core/services/http/api-error.util';
import { AnalyticsResponseEntry, toChartSeries } from './analytics-response.util';

/** `silent`: the caller shows the failure itself (an inline state), so the global toast stays quiet. */
export interface SavedReportCallOptions {
  silent?: boolean;
}

/** "Mes rapports" (default=false, owned) and "Rapports par défaut" (default=true, seeded) — same table/resource, see SavedReportController. */
@Injectable({ providedIn: 'root' })
export class SavedReportsService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${environment.apiUrl}/reporting/saved-reports`;

  listMine(): Observable<SavedReport[]> {
    return this.http.get<SavedReport[]>(this.apiUrl);
  }

  listDefault(): Observable<SavedReport[]> {
    return this.http.get<SavedReport[]>(this.apiUrl, { params: { default: '1' } });
  }

  get(id: number, options?: SavedReportCallOptions): Observable<SavedReport> {
    return this.http.get<SavedReport>(`${this.apiUrl}/${id}`, this.callOptions(options));
  }

  save(payload: SavedReportPayload): Observable<SavedReport> {
    return this.http.post<SavedReport>(this.apiUrl, payload);
  }

  delete(id: number): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/${id}`);
  }

  /** "Personnaliser ce rapport" — clone a default report into a new row the current user owns. */
  duplicate(id: number, name?: string): Observable<SavedReport> {
    return this.http.post<SavedReport>(`${this.apiUrl}/${id}/duplicate`, name ? { name } : {});
  }

  /** One-click re-run from a "Mes rapports"/"Rapports par défaut" card — same raw shape as StatisticsService.analyze(), mapped the same way. */
  run(id: number, options?: SavedReportCallOptions): Observable<ChartSeries[]> {
    return this.http.post<AnalyticsResponseEntry[]>(`${this.apiUrl}/${id}/run`, {}, this.callOptions(options)).pipe(map(toChartSeries));
  }

  private callOptions(options?: SavedReportCallOptions): { headers?: Record<string, string> } {
    return options?.silent ? { headers: { [SKIP_ERROR_HANDLING]: '1' } } : {};
  }
}

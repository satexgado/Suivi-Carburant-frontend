import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { DashboardSummary } from '../../../core/models/dashboard/dashboard.model';
import { SparklinePoint } from '../../../shared';

/** Single aggregate endpoint, not a REST collection — doesn't fit BaseApiService's resourcePath shape. */
@Injectable({ providedIn: 'root' })
export class DashboardService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = environment.apiUrl;

  getSummary(): Observable<DashboardSummary> {
    return this.http.get<DashboardSummary>(`${this.apiUrl}/dashboard/summary`);
  }

  /** "Volume de dossiers" sparkline widget — same shape as ActivityLogService.dailyCounts(). */
  dossiersDailyCounts(): Observable<SparklinePoint[]> {
    return this.http
      .get<{ data: SparklinePoint[] }>(`${this.apiUrl}/dashboard/dossiers-daily-counts`)
      .pipe(map((response) => response.data));
  }
}

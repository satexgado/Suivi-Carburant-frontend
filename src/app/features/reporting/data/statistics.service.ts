import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { ChartSeries } from '../../../core/models/common/chart.model';
import { StatisticsAnalyzeRequest } from '../../../core/models/reporting/reporting.model';

interface AnalyticsResponseEntry {
  libelle: string;
  couleur: string;
  type: ChartSeries['type'];
  data: { libelle: string; data: number }[];
}

/** POSTs a chart-builder query to /reporting/analyze — spans demande_carburant/anomalie/vehicle metrics. */
@Injectable({ providedIn: 'root' })
export class StatisticsService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = environment.apiUrl;

  /** `silent: true` marks a background call (e.g. the dashboard's KPI/trend-chart fetches, see
   * DashboardComponent) that shouldn't count as genuine Statistiques et Analyse usage server-side. */
  analyze(payload: StatisticsAnalyzeRequest, options?: { silent?: boolean }): Observable<ChartSeries[]> {
    const headers = options?.silent ? { 'X-Skip-Activity-Log': '1' } : undefined;
    return this.http.post<AnalyticsResponseEntry[]>(`${this.apiUrl}/reporting/analyze`, payload, headers ? { headers } : {}).pipe(
      map((entries) =>
        entries.map((entry) => ({
          label: entry.libelle,
          color: entry.couleur,
          type: entry.type,
          points: entry.data.map((d) => ({ label: d.libelle, value: d.data })),
        }))
      )
    );
  }
}

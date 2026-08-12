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

  analyze(payload: StatisticsAnalyzeRequest): Observable<ChartSeries[]> {
    return this.http.post<AnalyticsResponseEntry[]>(`${this.apiUrl}/reporting/analyze`, payload).pipe(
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

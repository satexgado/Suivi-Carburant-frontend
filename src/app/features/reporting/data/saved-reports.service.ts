import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { ChartSeries } from '../../../core/models/common/chart.model';
import { SavedReport, SavedReportPayload } from '../../../core/models/reporting/reporting.model';

interface AnalyticsResponseEntry {
  libelle: string;
  couleur: string;
  type: ChartSeries['type'];
  data: { libelle: string; data: number }[];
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

  get(id: number): Observable<SavedReport> {
    return this.http.get<SavedReport>(`${this.apiUrl}/${id}`);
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
  run(id: number): Observable<ChartSeries[]> {
    return this.http.post<AnalyticsResponseEntry[]>(`${this.apiUrl}/${id}/run`, {}).pipe(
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

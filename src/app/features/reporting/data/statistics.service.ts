import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { ChartSeries } from '../../../core/models/common/chart.model';
import { StatisticsAnalyzeRequest } from '../../../core/models/reporting/reporting.model';
import { Dossier } from '../../../core/models/dossier/dossier.model';

interface AnalyticsResponseEntry {
  libelle: string;
  couleur: string;
  type: ChartSeries['type'];
  data: { libelle: string; data: number }[];
}

/** POSTs a chart-builder query to the generalized /reporting/analyze endpoint — same request/response shape as the old dossiers-only DossierAnalyticsService, now spanning Clients/Vehicles/Dossiers metrics. */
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

  /** Backs the "Dossiers en retard / à traiter en priorité" default report — a fixed table-only preset, not a StatisticsQueryService aggregate. */
  priorityDossiers(): Observable<Dossier[]> {
    return this.http.get<Dossier[]>(`${this.apiUrl}/reporting/priority-dossiers`);
  }

  /** Backs the "Tranches en retard" default report (Bloc 6) — same fixed table-only preset pattern as priorityDossiers(). */
  overdueDossiers(): Observable<Dossier[]> {
    return this.http.get<Dossier[]>(`${this.apiUrl}/reporting/overdue-dossiers`);
  }
}

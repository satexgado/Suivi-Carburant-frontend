import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { ReportEntity, ReportTableResult } from '../../../core/models/reporting/reporting.model';

/** Bloc-2 tabular report — column selection + the same filters as the list screens (ReportTableController delegates to Vehicle/DemandeCarburantController::applyFilters()). */
@Injectable({ providedIn: 'root' })
export class ReportTableService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${environment.apiUrl}/reporting/table`;

  fetch(
    entity: ReportEntity,
    columns: string[],
    filters: Record<string, unknown> = {},
    page = 1,
    perPage = 15
  ): Observable<ReportTableResult> {
    let params = new HttpParams().set('entity', entity).set('page', page).set('per_page', perPage);
    columns.forEach((col) => (params = params.append('columns[]', col)));
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== null && value !== undefined && value !== '') {
        params = params.set(key, String(value));
      }
    });

    return this.http.get<ReportTableResult>(this.apiUrl, { params });
  }
}

import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { DemandeCarburant } from '../../../core/models/ravitaillement/demande-carburant.model';
import { AnomalyType } from '../../../core/models/ravitaillement/anomalie.model';
import { PaginatedResponse } from '../../../core/models/common/pagination.model';
import { environment } from '../../../../environments/environment';

export interface AnomalyCounts {
  total: number;
  byType: Record<AnomalyType, number>;
  bySeverite: { haute: number; moyenne: number };
}

@Injectable({ providedIn: 'root' })
export class AnomalieService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = environment.apiUrl;

  index(params: { type?: AnomalyType; page?: number; per_page?: number } = {}): Observable<PaginatedResponse<DemandeCarburant>> {
    let httpParams = new HttpParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined) {
        httpParams = httpParams.set(key, String(value));
      }
    });
    return this.http.get<PaginatedResponse<DemandeCarburant>>(`${this.apiUrl}/anomalies`, { params: httpParams });
  }

  counts(): Observable<AnomalyCounts> {
    return this.http.get<AnomalyCounts>(`${this.apiUrl}/anomalies/counts`);
  }
}

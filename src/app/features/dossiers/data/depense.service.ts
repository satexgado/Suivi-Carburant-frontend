import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { Dossier } from '../../../core/models/dossier/dossier.model';
import { DepensePayload, DepenseSuggestions } from '../../../core/models/depense/depense.model';

/** Nested under dossiers/{dossier}/depenses — both endpoints return the refreshed parent Dossier. */
@Injectable({ providedIn: 'root' })
export class DepenseService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = environment.apiUrl;

  create(dossierId: number, payload: DepensePayload): Observable<Dossier> {
    return this.http.post<Dossier>(`${this.apiUrl}/dossiers/${dossierId}/depenses`, payload);
  }

  remove(dossierId: number, depenseId: number): Observable<Dossier> {
    return this.http.delete<Dossier>(`${this.apiUrl}/dossiers/${dossierId}/depenses/${depenseId}`);
  }

  /** Standalone endpoint (not nested under a dossier) — usable before a dossier exists, e.g. the
   * "Frais initiaux" section on the dossier creation form. */
  suggestions(processTemplateId?: number | null, clientId?: number | null): Observable<DepenseSuggestions> {
    const params: Record<string, string> = {};
    if (processTemplateId) params['processTemplateId'] = String(processTemplateId);
    if (clientId) params['clientId'] = String(clientId);
    return this.http.get<DepenseSuggestions>(`${this.apiUrl}/depenses/suggestions`, { params });
  }
}

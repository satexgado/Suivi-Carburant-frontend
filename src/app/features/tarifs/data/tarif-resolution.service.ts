import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { TarifResolution } from '../../../core/models/tarif/tarif-resolution.model';

/** Preview-only lookup for the "Nouveau dossier" form — CreateDossierAction re-resolves server-side at submit time. */
@Injectable({ providedIn: 'root' })
export class TarifResolutionService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = environment.apiUrl;

  resolve(clientId: number, processTemplateId: number): Observable<TarifResolution> {
    const params = new HttpParams().set('clientId', clientId).set('processTemplateId', processTemplateId);
    return this.http.get<TarifResolution>(`${this.apiUrl}/tarif-resolution`, { params });
  }
}

import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { Dossier } from '../../../core/models/dossier/dossier.model';
import { PaiementPayload } from '../../../core/models/paiement/paiement.model';

/** Nested under dossiers/{dossier}/paiements — both endpoints return the refreshed parent Dossier. */
@Injectable({ providedIn: 'root' })
export class PaiementService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = environment.apiUrl;

  create(dossierId: number, payload: PaiementPayload): Observable<Dossier> {
    return this.http.post<Dossier>(`${this.apiUrl}/dossiers/${dossierId}/paiements`, payload);
  }

  remove(dossierId: number, paiementId: number): Observable<Dossier> {
    return this.http.delete<Dossier>(`${this.apiUrl}/dossiers/${dossierId}/paiements/${paiementId}`);
  }
}

import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../../../environments/environment';
import { RavitaillementSettings } from '../../../../core/models/admin/ravitaillement-settings.model';

export interface PlafondImpact {
  windowDays: number;
  demandesCount: number;
  overCurrentPlafond: number;
  overProposedPlafond: number;
  /** Litres a demande can buy at the proposed plafond and the cheapest fuel price — null if no price. */
  litresAtProposedPlafond: number | null;
}

@Injectable({ providedIn: 'root' })
export class RavitaillementSettingsService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${environment.apiUrl}/settings/ravitaillement`;

  get(): Observable<RavitaillementSettings> {
    return this.http.get<RavitaillementSettings>(this.apiUrl);
  }

  /** Read-only preview: how many demandes of the last 30 days each plafond would flag. */
  impact(plafondMontant: number): Observable<PlafondImpact> {
    return this.http.get<PlafondImpact>(`${this.apiUrl}/impact`, { params: { plafondMontant } });
  }

  update(payload: Partial<RavitaillementSettings>): Observable<RavitaillementSettings> {
    return this.http.patch<RavitaillementSettings>(this.apiUrl, payload);
  }
}

import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../../../environments/environment';
import { RavitaillementSettings } from '../../../../core/models/admin/ravitaillement-settings.model';

@Injectable({ providedIn: 'root' })
export class RavitaillementSettingsService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${environment.apiUrl}/settings/ravitaillement`;

  get(): Observable<RavitaillementSettings> {
    return this.http.get<RavitaillementSettings>(this.apiUrl);
  }

  update(payload: Partial<RavitaillementSettings>): Observable<RavitaillementSettings> {
    return this.http.patch<RavitaillementSettings>(this.apiUrl, payload);
  }
}

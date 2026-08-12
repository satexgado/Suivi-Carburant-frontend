import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { ReferenceData } from '../../../core/models/ravitaillement/reference-data.model';
import { environment } from '../../../../environments/environment';

@Injectable({ providedIn: 'root' })
export class ReferenceDataService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = environment.apiUrl;

  get(): Observable<ReferenceData> {
    return this.http.get<ReferenceData>(`${this.apiUrl}/ravitaillement/reference-data`);
  }
}

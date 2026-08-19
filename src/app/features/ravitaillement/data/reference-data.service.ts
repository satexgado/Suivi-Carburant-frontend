import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, tap } from 'rxjs';
import { ReferenceData } from '../../../core/models/ravitaillement/reference-data.model';
import { environment } from '../../../../environments/environment';
import { NetworkStatusService } from '../../../core/services/network-status.service';

/** Bloc 2 PWA — served network-first with an offline fallback from the service worker's `freshness` cache (see ngsw-config.json). */
@Injectable({ providedIn: 'root' })
export class ReferenceDataService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = environment.apiUrl;
  private readonly networkStatus = inject(NetworkStatusService);

  get(): Observable<ReferenceData> {
    return this.http
      .get<ReferenceData>(`${this.apiUrl}/ravitaillement/reference-data`)
      .pipe(tap(() => this.networkStatus.markReferenceDataFromCache()));
  }
}

import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, shareReplay } from 'rxjs';
import { environment } from '../../../../environments/environment';

export interface AgenceContact {
  nom: string;
  telephone: string | null;
  whatsapp: string | null;
}

/** Public agency contact info (.env-driven server-side) — static per deploy, so cached for the session. */
@Injectable({ providedIn: 'root' })
export class PortalAgenceService {
  private readonly http = inject(HttpClient);

  private readonly contact$ = this.http
    .get<AgenceContact>(`${environment.apiUrl}/portal/agence`)
    .pipe(shareReplay(1));

  get(): Observable<AgenceContact> {
    return this.contact$;
  }
}

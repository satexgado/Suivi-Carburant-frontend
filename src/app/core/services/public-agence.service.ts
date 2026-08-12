import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, shareReplay } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AgenceContact } from '../../features/client-portal/data/portal-agence.service';

/** Same agency contact info as PortalAgenceService, but reachable before login — see the public /agence-contact route. */
@Injectable({ providedIn: 'root' })
export class PublicAgenceService {
  private readonly http = inject(HttpClient);

  private readonly contact$ = this.http
    .get<AgenceContact>(`${environment.apiUrl}/agence-contact`)
    .pipe(shareReplay(1));

  get(): Observable<AgenceContact> {
    return this.contact$;
  }
}

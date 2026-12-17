import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { SKIP_ERROR_HANDLING } from '../../core/services/http/api-error.util';
import { Accueil } from './accueil.model';

@Injectable({ providedIn: 'root' })
export class AccueilService {
  private readonly http = inject(HttpClient);

  /** The failure is shown on the screen itself (« Réessayer »), not as a toast on top of it. */
  load(): Observable<Accueil> {
    return this.http.get<Accueil>(`${environment.apiUrl}/accueil`, { headers: { [SKIP_ERROR_HANDLING]: '1' } });
  }
}

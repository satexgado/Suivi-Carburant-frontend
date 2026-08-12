import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { Titulaire } from '../../../core/models/titulaire/titulaire.model';

/**
 * Client-portal titulaire access — gated server-side to titulaires that have at least
 * one vehicle managed by the authenticated client (see PortalTitulaireController).
 */
@Injectable({ providedIn: 'root' })
export class PortalTitulaireService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = environment.apiUrl;

  get(id: number): Observable<Titulaire> {
    return this.http.get<Titulaire>(`${this.apiUrl}/portal/titulaires/${id}`);
  }

  /** Third-party titulaires linked to one of the client's own vehicles — excludes the client's own self-titulaire row (see index()). */
  list(): Observable<Titulaire[]> {
    return this.http.get<Titulaire[]>(`${this.apiUrl}/portal/titulaires`);
  }
}

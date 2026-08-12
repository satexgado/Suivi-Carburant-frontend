import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { Client } from '../../../core/models/client/client.model';

/** Single non-collection endpoint (the caller's own profile) — doesn't fit BaseApiService's resourcePath shape. */
@Injectable({ providedIn: 'root' })
export class PortalProfileService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = environment.apiUrl;

  getProfile(): Observable<Client> {
    return this.http.get<Client>(`${this.apiUrl}/portal/profile`);
  }

  update(payload: Partial<{ telephone: string; adresse: string; emailNotificationsEnabled: boolean }>): Observable<Client> {
    return this.http.patch<Client>(`${this.apiUrl}/portal/profile`, payload);
  }
}

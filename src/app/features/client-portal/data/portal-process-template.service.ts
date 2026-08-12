import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { ProcessTemplate } from '../../../core/models/process-template/process-template.model';

/** Client-portal process-template access — flat, unpaginated, active templates only (server-filtered). */
@Injectable({ providedIn: 'root' })
export class PortalProcessTemplateService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = environment.apiUrl;

  list(): Observable<ProcessTemplate[]> {
    return this.http.get<ProcessTemplate[]>(`${this.apiUrl}/portal/process-templates`);
  }
}

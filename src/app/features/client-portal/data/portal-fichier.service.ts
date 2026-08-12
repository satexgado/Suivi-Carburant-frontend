import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { BaseApiService } from '../../../core/services/http/base-api.service';
import { Fichier, FichierFilter } from '../../../core/models/fichier/fichier.model';
import { PaginatedResponse } from '../../../core/models/common/pagination.model';

/**
 * Client-portal surface of the file library — /api/portal/fichiers, always
 * scoped server-side to the authenticated client's own client_id. No
 * rename/delete in v1 (plan §5) — only list + download.
 */
@Injectable({ providedIn: 'root' })
export class PortalFichierService extends BaseApiService {
  protected readonly resourcePath = 'portal/fichiers';

  list(filter?: FichierFilter): Observable<PaginatedResponse<Fichier>> {
    return this.getList<Fichier>(filter);
  }

  upload(file: File): Observable<Fichier> {
    const formData = new FormData();
    formData.append('fichier', file);
    return this.create<Fichier, FormData>(formData);
  }

  downloadUrl(id: number): string {
    return `${this.url(id)}/download`;
  }

  fetchBlob(id: number): Observable<Blob> {
    return this.http.get(this.downloadUrl(id), { responseType: 'blob' });
  }
}

import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { BaseApiService } from '../../../core/services/http/base-api.service';
import { Fichier, FichierFilter } from '../../../core/models/fichier/fichier.model';
import { PaginatedResponse } from '../../../core/models/common/pagination.model';

/** Staff surface of the file library — /api/fichiers, RAVITAILLEMENT_READ/WRITE-gated server-side. */
@Injectable({ providedIn: 'root' })
export class FichierService extends BaseApiService {
  protected readonly resourcePath = 'fichiers';

  list(filter?: FichierFilter): Observable<PaginatedResponse<Fichier>> {
    return this.getList<Fichier>(filter);
  }

  get(id: number): Observable<Fichier> {
    return this.getOne<Fichier>(id);
  }

  rename(id: number, nomOriginal: string): Observable<Fichier> {
    return this.http.patch<Fichier>(this.url(id), { nomOriginal });
  }

  delete(id: number): Observable<void> {
    return this.remove(id);
  }

  downloadUrl(id: number): string {
    return `${this.url(id)}/download`;
  }

  /** For inline previews (image thumbnail, PDF viewer) — fetched via authenticated XHR then rendered as a blob: URL, never a bare <img src>. */
  fetchBlob(id: number): Observable<Blob> {
    return this.http.get(this.downloadUrl(id), { responseType: 'blob' });
  }
}

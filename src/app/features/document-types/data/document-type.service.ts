import { Injectable, inject } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { BaseApiService } from '../../../core/services/http/base-api.service';
import { NetworkStatusService } from '../../../core/services/network-status.service';
import { DocumentType } from '../../../core/models/document-type/document-type.model';
import { DocumentTypeFilter } from '../../../core/models/document-type/document-type-filter.model';
import { PaginatedResponse } from '../../../core/models/common/pagination.model';

/** Reference-data catalog — Bloc 2 PWA: served network-first with an offline fallback from the service worker's `freshness` cache (see ngsw-config.json). */
@Injectable({ providedIn: 'root' })
export class DocumentTypeService extends BaseApiService {
  protected readonly resourcePath = 'document-types';
  private readonly networkStatus = inject(NetworkStatusService);

  list(filter?: DocumentTypeFilter): Observable<PaginatedResponse<DocumentType>> {
    return this.getList<DocumentType>(filter).pipe(tap(() => this.networkStatus.markReferenceDataFromCache()));
  }

  get(id: number): Observable<DocumentType> {
    return this.getOne<DocumentType>(id).pipe(tap(() => this.networkStatus.markReferenceDataFromCache()));
  }

  createOne(payload: Partial<DocumentType>): Observable<DocumentType> {
    return this.create<DocumentType>(payload);
  }

  updateOne(id: number, payload: Partial<DocumentType>): Observable<DocumentType> {
    return this.update<DocumentType>(id, payload);
  }

  delete(id: number): Observable<void> {
    return this.remove(id);
  }
}

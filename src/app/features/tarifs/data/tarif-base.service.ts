import { Injectable, inject } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { BaseApiService } from '../../../core/services/http/base-api.service';
import { NetworkStatusService } from '../../../core/services/network-status.service';
import { TarifBase, TarifBasePayload } from '../../../core/models/tarif/tarif-base.model';
import { TarifBaseFilter } from '../../../core/models/tarif/tarif-base-filter.model';
import { PaginatedResponse } from '../../../core/models/common/pagination.model';

/**
 * Append-only catalog — no update/delete methods, mirrors the backend's index+store-only route.
 * Bloc 2 PWA: served network-first with an offline fallback from the service worker's
 * `freshness` cache (see ngsw-config.json) — base tariffs only, never tarifs spécifiques.
 */
@Injectable({ providedIn: 'root' })
export class TarifBaseService extends BaseApiService {
  protected readonly resourcePath = 'tarifs-base';
  private readonly networkStatus = inject(NetworkStatusService);

  list(filter?: TarifBaseFilter): Observable<PaginatedResponse<TarifBase>> {
    return this.getList<TarifBase>(filter).pipe(tap(() => this.networkStatus.markReferenceDataFromCache()));
  }

  createOne(payload: TarifBasePayload): Observable<TarifBase> {
    return this.create<TarifBase>(payload);
  }
}

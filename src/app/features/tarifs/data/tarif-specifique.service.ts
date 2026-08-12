import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { BaseApiService } from '../../../core/services/http/base-api.service';
import { TarifSpecifique, TarifSpecifiquePayload } from '../../../core/models/tarif/tarif-specifique.model';
import { TarifSpecifiqueFilter } from '../../../core/models/tarif/tarif-specifique-filter.model';
import { PaginatedResponse } from '../../../core/models/common/pagination.model';

/** Append-only catalog — no update/delete methods, mirrors the backend's index+store-only route. */
@Injectable({ providedIn: 'root' })
export class TarifSpecifiqueService extends BaseApiService {
  protected readonly resourcePath = 'tarifs-specifiques';

  list(filter?: TarifSpecifiqueFilter): Observable<PaginatedResponse<TarifSpecifique>> {
    return this.getList<TarifSpecifique>(filter);
  }

  createOne(payload: TarifSpecifiquePayload): Observable<TarifSpecifique> {
    return this.create<TarifSpecifique>(payload);
  }
}

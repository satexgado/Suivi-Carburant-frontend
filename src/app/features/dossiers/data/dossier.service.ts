import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { BaseApiService } from '../../../core/services/http/base-api.service';
import { Dossier } from '../../../core/models/dossier/dossier.model';
import { DossierFilter } from '../../../core/models/dossier/dossier.model';
import { PaginatedResponse } from '../../../core/models/common/pagination.model';

@Injectable({ providedIn: 'root' })
export class DossierService extends BaseApiService {
  protected readonly resourcePath = 'dossiers';

  list(filter?: DossierFilter): Observable<PaginatedResponse<Dossier>> {
    return this.getList<Dossier>(filter);
  }

  get(id: number): Observable<Dossier> {
    return this.getOne<Dossier>(id);
  }

  createOne(
    payload: { clientId: number; vehicleId: number; processTemplateId: number; prix?: number | null }
  ): Observable<Dossier> {
    return this.create<Dossier>(payload);
  }

  delete(id: number): Observable<void> {
    return this.remove(id);
  }
}

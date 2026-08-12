import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { BaseApiService } from '../../../../core/services/http/base-api.service';
import { DossierAssignment, DossierAssignmentFilter } from '../../../../core/models/admin/dossier-assignment.model';
import { PaginatedResponse } from '../../../../core/models/common/pagination.model';

@Injectable({ providedIn: 'root' })
export class DossierAssignmentService extends BaseApiService {
  protected readonly resourcePath = 'admin/dossier-assignments';

  list(filter?: DossierAssignmentFilter): Observable<PaginatedResponse<DossierAssignment>> {
    return this.getList<DossierAssignment>(filter);
  }

  reassign(dossierId: number, assigneeId: number | null): Observable<DossierAssignment> {
    return this.http.patch<DossierAssignment>(this.url(dossierId), { assigneeId });
  }
}

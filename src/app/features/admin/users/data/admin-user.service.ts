import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { BaseApiService } from '../../../../core/services/http/base-api.service';
import { AdminUser, AdminUserPayload } from '../../../../core/models/admin/admin-user.model';
import { AdminUserFilter } from '../../../../core/models/admin/admin-user-filter.model';
import { PaginatedResponse } from '../../../../core/models/common/pagination.model';

@Injectable({ providedIn: 'root' })
export class AdminUserService extends BaseApiService {
  protected readonly resourcePath = 'admin/users';

  list(filter?: AdminUserFilter): Observable<PaginatedResponse<AdminUser>> {
    return this.getList<AdminUser>(filter);
  }

  get(id: number): Observable<AdminUser> {
    return this.getOne<AdminUser>(id);
  }

  createOne(payload: AdminUserPayload): Observable<AdminUser> {
    return this.create<AdminUser, AdminUserPayload>(payload);
  }

  updateOne(id: number, payload: Partial<AdminUserPayload>, expectedUpdatedAt?: string): Observable<AdminUser> {
    return this.update<AdminUser, Partial<AdminUserPayload>>(id, payload, { ifUnmodifiedSince: expectedUpdatedAt });
  }

  updateStatus(id: number, isActive: boolean): Observable<AdminUser> {
    return this.http.patch<AdminUser>(`${this.url(id)}/status`, { isActive });
  }
}

import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { BaseApiService } from '../../../../core/services/http/base-api.service';
import { Role, RoleDetail, RolePayload } from '../../../../core/models/admin/role.model';

/** Not paginated — the role catalog is small by design (a handful of roles, not a growing list). */
@Injectable({ providedIn: 'root' })
export class RoleService extends BaseApiService {
  protected readonly resourcePath = 'admin/roles';

  list(): Observable<Role[]> {
    return this.http.get<Role[]>(this.resourceUrl());
  }

  get(id: number): Observable<RoleDetail> {
    return this.getOne<RoleDetail>(id);
  }

  createOne(payload: RolePayload): Observable<RoleDetail> {
    return this.create<RoleDetail, RolePayload>(payload);
  }

  updateOne(id: number, payload: Partial<RolePayload>): Observable<RoleDetail> {
    return this.update<RoleDetail, Partial<RolePayload>>(id, payload);
  }

  delete(id: number): Observable<void> {
    return this.remove(id);
  }
}

import { Injectable } from '@angular/core';
import { Observable, map } from 'rxjs';
import { BaseApiService } from '../../../../core/services/http/base-api.service';
import { AdminSite } from '../../../../core/models/admin/reference-data-admin.model';

@Injectable({ providedIn: 'root' })
export class SiteService extends BaseApiService {
  protected readonly resourcePath = 'sites';

  list(): Observable<AdminSite[]> {
    return this.http.get<{ data: AdminSite[] }>(this.resourceUrl()).pipe(map((r) => r.data));
  }

  createOne(nom: string, regionId: number): Observable<AdminSite> {
    return this.create<AdminSite>({ nom, regionId });
  }

  updateOne(id: number, nom: string, regionId: number): Observable<AdminSite> {
    return this.update<AdminSite>(id, { nom, regionId });
  }

  delete(id: number): Observable<void> {
    return this.remove(id);
  }
}

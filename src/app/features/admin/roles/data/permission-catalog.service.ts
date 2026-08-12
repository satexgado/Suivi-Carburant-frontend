import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../../environments/environment';
import { PermissionCatalogItem } from '../../../../core/models/admin/permission-catalog-item.model';

/** Single aggregate endpoint, not a REST collection — same reasoning as DashboardService. */
@Injectable({ providedIn: 'root' })
export class PermissionCatalogService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = environment.apiUrl;

  list(): Observable<{ data: PermissionCatalogItem[] }> {
    return this.http.get<{ data: PermissionCatalogItem[] }>(`${this.apiUrl}/admin/permissions`);
  }
}

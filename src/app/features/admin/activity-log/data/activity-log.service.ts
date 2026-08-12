import { Injectable } from '@angular/core';
import { Observable, map } from 'rxjs';
import { BaseApiService } from '../../../../core/services/http/base-api.service';
import { ActivityLog, ActivityLogDailyCount, ActivityLogFilter, ActivityLogTopActor } from '../../../../core/models/admin/activity-log.model';
import { PaginatedResponse } from '../../../../core/models/common/pagination.model';

@Injectable({ providedIn: 'root' })
export class ActivityLogService extends BaseApiService {
  protected readonly resourcePath = 'admin/activity-log';

  list(filter?: ActivityLogFilter): Observable<PaginatedResponse<ActivityLog>> {
    return this.getList<ActivityLog>(filter);
  }

  listActions(): Observable<{ data: string[] }> {
    return this.http.get<{ data: string[] }>(`${this.resourceUrl()}/actions`);
  }

  /** Sparkline data — same actor/action/search/date filters as list(), see dailyCounts() on the backend. */
  dailyCounts(
    filter?: Pick<ActivityLogFilter, 'action' | 'group' | 'verb' | 'actor_id' | 'date_from' | 'date_to' | 'search'>
  ): Observable<{ points: ActivityLogDailyCount[]; topActor: ActivityLogTopActor | null }> {
    return this.http
      .get<{ data: ActivityLogDailyCount[]; topActor: ActivityLogTopActor | null }>(`${this.resourceUrl()}/daily-counts`, {
        params: this.toHttpParams(filter),
      })
      .pipe(map((response) => ({ points: response.data, topActor: response.topActor })));
  }
}

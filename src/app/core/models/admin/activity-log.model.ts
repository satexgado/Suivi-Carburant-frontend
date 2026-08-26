import { BaseFilter } from '../common/base-filter.model';

/** One row of the app-wide audit trail — see ActivityLog::record() on the backend. */
export interface ActivityLog {
  id: number;
  actorId: number | null;
  actorName: string;
  action: string;
  description: string;
  subjectType: string | null;
  subjectId: number | null;
  createdAt: string;
}

export interface ActivityLogFilter extends BaseFilter {
  action?: string;
  group?: string;
  /** Comma-separated group prefixes (e.g. "roles,users,settings") — several `group` values at once. Backs the "Activité de sécurité récente" dashboard widget. */
  groups?: string;
  verb?: string;
  actor_id?: number;
  /** Powers the "Activité" card on Client/Vehicle/Titulaire detail screens — see ActivityLog::record()'s subject param. */
  subject_type?: string;
  subject_id?: number;
  date_from?: string;
  date_to?: string;
}

/** One point of the activity-log sparkline — see ActivityLogController::dailyCounts(). */
export interface ActivityLogDailyCount {
  date: string;
  count: number;
}

/** Most active actor over the sparkline's date range — see ActivityLogController::dailyCounts(). */
export interface ActivityLogTopActor {
  id: number;
  name: string;
  count: number;
}

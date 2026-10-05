import { BaseFilter } from '../common/base-filter.model';

export interface ChauffeurFilter extends BaseFilter {
  actif?: boolean;
  site_id?: number;
  /** Asks the backend for the per-chauffeur usage aggregates (table view only — see ChauffeurController::index()). */
  with_usage?: boolean;
}

import { BaseFilter } from '../common/base-filter.model';

export interface VehicleFilter extends BaseFilter {
  type?: string;
  type_carburant?: string;
  actif?: boolean;
  /** Asks the backend for the per-vehicle usage aggregates (table view only — see VehicleController::index()). */
  with_usage?: boolean;
}

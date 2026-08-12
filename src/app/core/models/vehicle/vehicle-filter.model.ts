import { BaseFilter } from '../common/base-filter.model';
import { VehicleType } from './vehicle.model';

export interface VehicleFilter extends BaseFilter {
  /** snake_case to match query-param convention (see PaginationParams.per_page). */
  client_id?: number;
  titulaire_id?: number;
  type?: VehicleType;
}

import { BaseFilter } from '../common/base-filter.model';

export interface VehicleFilter extends BaseFilter {
  type?: string;
  type_carburant?: string;
  actif?: boolean;
}

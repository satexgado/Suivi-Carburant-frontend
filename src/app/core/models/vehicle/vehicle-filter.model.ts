import { BaseFilter } from '../common/base-filter.model';
import { VehicleType } from './vehicle.model';

export interface VehicleFilter extends BaseFilter {
  type?: VehicleType;
}

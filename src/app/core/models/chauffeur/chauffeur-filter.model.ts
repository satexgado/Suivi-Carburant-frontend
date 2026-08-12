import { BaseFilter } from '../common/base-filter.model';

export interface ChauffeurFilter extends BaseFilter {
  actif?: boolean;
  site_id?: number;
}

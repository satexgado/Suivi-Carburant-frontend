import { BaseFilter } from '../common/base-filter.model';

export interface TarifBaseFilter extends BaseFilter {
  process_template_id?: number;
  current?: boolean;
}

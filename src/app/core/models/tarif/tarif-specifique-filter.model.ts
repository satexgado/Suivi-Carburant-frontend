import { BaseFilter } from '../common/base-filter.model';

export interface TarifSpecifiqueFilter extends BaseFilter {
  client_id?: number;
  process_template_id?: number;
  current?: boolean;
}

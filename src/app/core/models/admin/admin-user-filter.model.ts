import { BaseFilter } from '../common/base-filter.model';

export interface AdminUserFilter extends BaseFilter {
  role?: string;
  is_active?: boolean;
}

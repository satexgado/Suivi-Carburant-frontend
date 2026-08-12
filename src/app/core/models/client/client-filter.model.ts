import { BaseFilter } from '../common/base-filter.model';
import { ClientType } from './client.model';

export interface ClientFilter extends BaseFilter {
  type?: ClientType;
  actif?: boolean;
}

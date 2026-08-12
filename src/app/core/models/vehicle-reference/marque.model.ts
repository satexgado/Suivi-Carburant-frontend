import { BaseFilter } from '../common/base-filter.model';

export interface Marque {
  id: number;
  label: string;
  createdAt: string;
  updatedAt: string;
}

export interface MarqueFilter extends BaseFilter {}

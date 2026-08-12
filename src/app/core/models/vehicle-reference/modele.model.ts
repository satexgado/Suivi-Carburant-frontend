import { BaseFilter } from '../common/base-filter.model';

export interface Modele {
  id: number;
  label: string;
  createdAt: string;
  updatedAt: string;
}

export interface ModeleFilter extends BaseFilter {}

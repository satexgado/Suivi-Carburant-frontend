import { BaseFilter } from '../common/base-filter.model';

export interface DossierAssignment {
  id: number;
  reference: string;
  statut: string;
  client: { id: number; nom: string } | null;
  vehicle: { id: number; immatriculation: string | null; label: string } | null;
  assignee: { id: number; name: string; email: string } | null;
  createdAt: string;
}

export interface DossierAssignmentFilter extends BaseFilter {
  /** A user id, or the literal string 'unassigned'. */
  assignee_id?: number | 'unassigned';
  status?: string;
}

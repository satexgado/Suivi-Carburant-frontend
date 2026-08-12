import { DsBadgeVariant } from '../../design-system/ui/ds-badge/ds-badge.component';
import { FinancialStatus } from '../models/dossier/dossier.model';

/** Reuses the success/warning/danger vocabulary already used for dossier/document statuses — see status-variant.util.ts. */
export const FINANCIAL_STATUS_LABELS: Record<FinancialStatus, string> = {
  [FinancialStatus.Paye]: 'Payé',
  [FinancialStatus.PartiellementPaye]: 'Partiellement payé',
  [FinancialStatus.Impaye]: 'Impayé',
};

export function financialStatusVariant(status: FinancialStatus | string): DsBadgeVariant {
  switch (status) {
    case FinancialStatus.Paye:
      return 'success';
    case FinancialStatus.PartiellementPaye:
      return 'warning';
    default:
      return 'danger';
  }
}

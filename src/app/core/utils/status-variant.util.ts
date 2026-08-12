import { DsBadgeVariant } from '../../design-system/ui/ds-badge/ds-badge.component';
import { DOSSIER_STATUS_LABELS, DOCUMENT_STATUS_LABELS } from '../config/route-data.types';
import { DossierStatus, DocumentStatus } from '../models/dossier/dossier.model';

/** Reuses the neutral/info/warning/success/danger vocabulary already defined by DOSSIER_STATUS_LABELS/DOCUMENT_STATUS_LABELS, just without the "status-" prefix ds-badge expects. */
export function dossierStatusVariant(status: DossierStatus | string): DsBadgeVariant {
  const cssClass = DOSSIER_STATUS_LABELS[status as DossierStatus]?.cssClass ?? 'status-neutral';
  return cssClass.replace('status-', '') as DsBadgeVariant;
}

export function documentStatusVariant(status: DocumentStatus | string): DsBadgeVariant {
  const cssClass = DOCUMENT_STATUS_LABELS[status as DocumentStatus]?.cssClass ?? 'status-neutral';
  return cssClass.replace('status-', '') as DsBadgeVariant;
}

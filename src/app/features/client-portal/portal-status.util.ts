import { DsBadgeVariant } from '../../design-system/ui/ds-badge/ds-badge.component';
import { DossierStatus } from '../../core/models/dossier/dossier.model';

/** Client-facing status vocabulary — deliberately simpler than the internal DOSSIER_STATUS_LABELS (no "attente admin" jargon). Shared by every portal page so the same dossier always shows the same label. */
export const PORTAL_STATUS_META: Record<DossierStatus, { label: string; variant: DsBadgeVariant }> = {
  [DossierStatus.Brouillon]: { label: 'Brouillon', variant: 'neutral' },
  [DossierStatus.EnCours]: { label: 'En cours', variant: 'info' },
  [DossierStatus.EnAttenteClient]: { label: 'Action requise', variant: 'warning' },
  [DossierStatus.EnAttenteAdmin]: { label: 'En cours', variant: 'info' },
  [DossierStatus.Finalise]: { label: 'Finalisé', variant: 'success' },
  [DossierStatus.Annule]: { label: 'Annulé', variant: 'danger' },
  [DossierStatus.Rejete]: { label: 'Rejetée', variant: 'danger' },
};

export function portalStatusLabel(status: DossierStatus): string {
  return PORTAL_STATUS_META[status]?.label ?? status;
}

export function portalStatusVariant(status: DossierStatus): DsBadgeVariant {
  return PORTAL_STATUS_META[status]?.variant ?? 'neutral';
}

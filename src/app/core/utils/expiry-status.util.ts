import { DsBadgeVariant } from '../../design-system/ui/ds-badge/ds-badge.component';

/** Days-before-expiry horizon for the "warning" tier — matches the reminder threshold in my-dossiers.component.ts's `renewals` widget. */
const WARNING_HORIZON_DAYS = 60;

export interface ExpiryStatus {
  label: string;
  variant: DsBadgeVariant;
}

/**
 * 3-tier échéance status shared by "Mes véhicules" chips and any other expiry
 * display (carte grise/assurance/contrôle technique). `dateExpiration` is a
 * plain `YYYY-MM-DD` string as returned by the API.
 */
export function expiryStatus(dateExpiration: string | null | undefined): ExpiryStatus {
  if (!dateExpiration) {
    return { label: 'Non renseigné', variant: 'neutral' };
  }

  const today = new Date().toISOString().slice(0, 10);
  if (dateExpiration < today) {
    return { label: 'Expiré', variant: 'danger' };
  }

  const horizon = new Date();
  horizon.setDate(horizon.getDate() + WARNING_HORIZON_DAYS);
  const horizonIso = horizon.toISOString().slice(0, 10);

  if (dateExpiration <= horizonIso) {
    return { label: 'Expire bientôt', variant: 'warning' };
  }

  return { label: 'À jour', variant: 'success' };
}

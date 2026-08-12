import { UserRole } from '../models/auth/user-role.enum';
import { Permission } from '../models/auth/permission.enum';

/** Typed route.data contract used across the application. */
export interface AppRouteData {
  title?: string;
  breadcrumb?: string;
  roles?: UserRole[];
  /** Checked by `permissionGuard` via `authService.hasAnyPermission`. */
  permissions?: Permission[];
  /** Checked by `permissionGuard` via `authService.isFullAccess` — the admin module's sole gate, separate from the delegable permission catalog. */
  requiresFullAccess?: boolean;
}

/** Visual status keys consumed by StatusBadgeComponent. */
export type StatusBadgeKind = 'generic';

export interface StatusBadgeConfig {
  label: string;
  cssClass: string;
}

// DOSSIER_STATUS_LABELS/DOCUMENT_STATUS_LABELS (DossierStatus/DocumentStatus from
// core/models/dossier/) were removed along with the immatriculation domain — see
// plan step 1. Reintroduce equivalents for the ravitaillement domain (statut
// en_attente/validé/rejeté) when that feature lands (plan §2/§5).

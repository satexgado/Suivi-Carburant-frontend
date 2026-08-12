import { DossierStatus, DocumentStatus } from '../models/dossier/dossier.model';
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
  dossierStatus?: DossierStatus | 'active' | 'completed';
}

/** Visual status keys consumed by StatusBadgeComponent. */
export type StatusBadgeKind = 'dossier' | 'document' | 'generic';

export interface StatusBadgeConfig {
  label: string;
  cssClass: string;
}

export const DOSSIER_STATUS_LABELS: Record<DossierStatus, StatusBadgeConfig> = {
  [DossierStatus.Brouillon]: { label: 'Brouillon', cssClass: 'status-neutral' },
  [DossierStatus.EnCours]: { label: 'En cours', cssClass: 'status-info' },
  [DossierStatus.EnAttenteClient]: { label: 'Attente client', cssClass: 'status-warning' },
  [DossierStatus.EnAttenteAdmin]: { label: 'Attente admin', cssClass: 'status-warning' },
  [DossierStatus.Finalise]: { label: 'Finalisé', cssClass: 'status-success' },
  [DossierStatus.Annule]: { label: 'Annulé', cssClass: 'status-danger' },
  [DossierStatus.Rejete]: { label: 'Rejeté', cssClass: 'status-danger' },
};

export const DOCUMENT_STATUS_LABELS: Record<DocumentStatus, StatusBadgeConfig> = {
  [DocumentStatus.Manquant]: { label: 'Manquant', cssClass: 'status-neutral' },
  [DocumentStatus.EnAttente]: { label: 'En attente', cssClass: 'status-warning' },
  [DocumentStatus.Valide]: { label: 'Validé', cssClass: 'status-success' },
  [DocumentStatus.Rejete]: { label: 'Rejeté', cssClass: 'status-danger' },
};

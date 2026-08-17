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

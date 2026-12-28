import { AuthService } from '../services/auth.service';
import { Permission } from '../models/auth/permission.enum';
import { UserRole } from '../models/auth/user-role.enum';

/** Anything gated the same way as NavItem (roles/permissions/requiresFullAccess) — HelpArticle, onboarding steps, etc. */
export interface VisibilityGated {
  roles?: UserRole[];
  permissions?: Permission[];
  requiresFullAccess?: boolean;
  requiresTeamLead?: boolean;
}

/**
 * Same visibility rule as BackofficeShellComponent.canSeeNavItem() (backoffice-shell.component.ts)
 * — duplicated in ~8 lines rather than imported, to avoid coupling the help center / onboarding
 * tour to a component that isn't meant to be a shared dependency.
 */
export function canSeeGatedItem(item: VisibilityGated, authService: AuthService): boolean {
  if (item.roles?.length && !authService.hasRole(item.roles)) {
    return false;
  }
  if (item.permissions?.length && !authService.hasAnyPermission(item.permissions)) {
    return false;
  }
  if (item.requiresFullAccess && !authService.isFullAccess) {
    return false;
  }
  if (item.requiresTeamLead && !authService.currentUser?.dirigeEquipe && !authService.isFullAccess) {
    return false;
  }
  return true;
}

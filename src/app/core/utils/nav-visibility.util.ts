import { AuthService } from '../services/auth.service';
import { NavItem } from '../config/nav-items';

/** Shared visibility predicate for NavItem — used by the sidebar and the command palette's page-jump commands, so both apply the exact same role/permission/full-access rules. */
export function canSeeNavItem(item: NavItem, authService: AuthService): boolean {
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
  if (item.children?.length) {
    return item.children.some((child) => canSeeNavItem(child, authService));
  }
  return true;
}

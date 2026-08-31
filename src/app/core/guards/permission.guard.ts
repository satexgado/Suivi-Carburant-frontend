import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';
import { AppRouteData } from '../config/route-data.types';
import { Permission } from '../models/auth/permission.enum';

/**
 * The fallback must be based on an actual permission the user holds, not a
 * role special-case: picking a fixed route loops forever for any account
 * that fails that same permission check too — which includes a custom role
 * granted zero permissions. Routes to whichever landing page best matches
 * what the user can actually do (technicien -> saisie, responsable ->
 * validation, read-only -> historique/vehicles). Shared by permissionGuard
 * (permission-denied recovery) and the root-path redirect (initial landing,
 * see app.routes.ts), which also layers a per-user `homeRoute` preference
 * (WorkspaceProfileService) on top of this same cascade.
 *
 * Returns `null` (never a fixed route) when the user holds no AutoSuivi
 * permission at all (e.g. a legacy-only account) — the caller must log the
 * user out rather than strand them on a route they can never pass.
 */
export function resolveFallbackRoute(authService: AuthService): string | null {
  if (authService.hasPermission(Permission.RavitaillementWrite)) {
    return '/saisie';
  }
  if (authService.hasPermission(Permission.RavitaillementValidate)) {
    return '/validation';
  }
  if (authService.hasPermission(Permission.RavitaillementRead)) {
    return '/historique';
  }
  if (authService.hasPermission(Permission.VehiclesRead)) {
    return '/vehicles';
  }
  return null;
}

/**
 * Route guard checking `route.data.permissions` against the current user
 * (any-match) and, when set, `route.data.requiresFullAccess` against
 * `authService.isFullAccess` — the admin module's sole gate, deliberately
 * separate from the delegable permission catalog (see AuthService). Routes
 * with neither entry are allowed through — pair with `AuthGuard`/
 * `PortalGuard` at the shell level for session/role checks.
 */
export const permissionGuard: CanActivateFn = (route) => {
  const authService = inject(AuthService);
  const router = inject(Router);

  const data = route.data as AppRouteData;
  const required = data?.permissions;

  const hasRequiredFullAccess = !data?.requiresFullAccess || authService.isFullAccess;
  const hasRequiredPermission = !required?.length || authService.hasAnyPermission(required);

  if (hasRequiredFullAccess && hasRequiredPermission) {
    return true;
  }

  const fallback = resolveFallbackRoute(authService);
  if (fallback) {
    router.navigate([fallback]);
  } else {
    // No AutoSuivi permission at all: there is no valid landing page for
    // them in this app. Log out rather than strand them on a route they can
    // never pass.
    //
    // Must be a real logout() (POST /logout, invalidating the server-side
    // session), not clearSession() alone: clearSession() only wipes client
    // memory, so the browser's still-valid session cookie would let
    // AuthResolver's bootstrapSession() re-authenticate the instant /login
    // loads, bouncing the user straight back to returnUrl ('/' — which
    // redirects right back to this same failing permission check) — an
    // infinite redirect loop for exactly the accounts this branch exists to
    // handle safely.
    authService.logout().subscribe({
      next: () => router.navigate(['/login']),
      error: () => router.navigate(['/login']),
    });
  }
  return false;
};

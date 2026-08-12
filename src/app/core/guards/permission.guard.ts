import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';
import { AppRouteData } from '../config/route-data.types';
import { Permission } from '../models/auth/permission.enum';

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

  // The fallback must be based on an actual permission the user holds, not a
  // role special-case: picking a fixed route loops forever for any account
  // that fails that same permission check too — which includes every legacy
  // JCI-activity role (super_admin included), since they were deliberately
  // given zero Suivi Carburant permissions. Routes to whichever landing page
  // best matches what the user can actually do (technicien -> saisie,
  // responsable -> validation, read-only -> historique/vehicles).
  if (authService.hasPermission(Permission.RavitaillementWrite)) {
    router.navigate(['/saisie']);
  } else if (authService.hasPermission(Permission.RavitaillementValidate)) {
    router.navigate(['/validation']);
  } else if (authService.hasPermission(Permission.RavitaillementRead)) {
    router.navigate(['/historique']);
  } else if (authService.hasPermission(Permission.VehiclesRead)) {
    router.navigate(['/vehicles']);
  } else {
    // No AutoSuivi permission at all (e.g. a legacy-only account): there is
    // no valid landing page for them in this app. Log out rather than strand
    // them on a route they can never pass.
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

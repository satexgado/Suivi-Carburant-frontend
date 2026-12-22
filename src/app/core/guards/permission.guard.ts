import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';
import { AppRouteData } from '../config/route-data.types';
import { Permission } from '../models/auth/permission.enum';
import { NotificationStackService } from '../../shared/ui/notification-stack/notification-stack.service';

/**
 * Landing page per permission, in priority order — the single source of truth read by
 * resolveFallbackRoute() and by the role editor's "this role opens no screen" warning, so the two
 * never drift apart. The admin-catalog permissions (vehicles:write, document-types:manage,
 * reference-data:manage, settings:manage) DO open real screens (À régulariser, Types de documents,
 * Régions et sites, Paramètres) but used to have no landing entry, so an account holding only one of
 * them was signed out right after logging in (audit B-07).
 */
const LANDING_BY_PERMISSION: readonly { permission: Permission; route: string }[] = [
  { permission: Permission.RavitaillementWrite, route: '/saisie' },
  { permission: Permission.RavitaillementValidate, route: '/validation' },
  { permission: Permission.RavitaillementRead, route: '/historique' },
  { permission: Permission.AnomaliesRead, route: '/anomalies' },
  { permission: Permission.VehiclesRead, route: '/vehicles' },
  { permission: Permission.ChauffeursRead, route: '/chauffeurs' },
  { permission: Permission.ChauffeursManage, route: '/chauffeurs' },
  { permission: Permission.VehiclesWrite, route: '/historique/a-regulariser' },
  { permission: Permission.SettingsManage, route: '/admin/settings' },
  { permission: Permission.ReferenceDataManage, route: '/admin/reference-data' },
  { permission: Permission.DocumentTypesManage, route: '/admin/document-types' },
  // « Achats et matériel » — the module's own screens arrive lot by lot; until then the catalogue is the only one a purchasing-only
  // account can open (an account landing nowhere is signed out at login).
  { permission: Permission.MaterielCatalogue, route: '/admin/achats-catalogue' },
  // « Achats et matériel »: the queue first for who acts on it, else the list of requests. `etat` and `prix` alone open no screen yet
  // (the Accueil, open to everyone, keeps such an account signed in); the next lots give them theirs.
  { permission: Permission.MaterielValider, route: '/achats/traitement' },
  { permission: Permission.MaterielEstimer, route: '/achats/traitement' },
  { permission: Permission.MaterielApprovisionner, route: '/achats/traitement' },
  { permission: Permission.MaterielGerer, route: '/achats/inventaire' },
  { permission: Permission.MaterielDemander, route: '/achats/demandes' },
  { permission: Permission.MaterielConsulter, route: '/achats/demandes' },
  { permission: Permission.MaterielEtat, route: '/achats/mon-materiel' },
  { permission: Permission.MaterielPrix, route: '/accueil' },
  { permission: Permission.EquipesGerer, route: '/admin/equipes' },
];

/** Permissions that give a landing page on their own. */
export const SCREEN_OPENING_PERMISSIONS: readonly string[] = LANDING_BY_PERMISSION.map((entry) => entry.permission);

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
 * Returns `null` (never a fixed route) when the user holds none of the permissions above
 * (e.g. a zero-permission custom role) — the caller must log the user out (with an explanatory
 * message, see logoutWithoutAccess) rather than strand them on a route they can never pass.
 */
export function resolveFallbackRoute(authService: AuthService): string | null {
  return LANDING_BY_PERMISSION.find((entry) => authService.hasPermission(entry.permission))?.route ?? null;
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
  const notifications = inject(NotificationStackService);

  const data = route.data as AppRouteData;
  const required = data?.permissions;

  const hasRequiredFullAccess = !data?.requiresFullAccess || authService.isFullAccess;
  const hasRequiredPermission = !required?.length || authService.hasAnyPermission(required);

  if (hasRequiredFullAccess && hasRequiredPermission) {
    return true;
  }

  const fallback = resolveFallbackRoute(authService);
  if (fallback) {
    // Say why the page changed: a saved or shared link that lands somewhere else, with no word, looks like a bug (audit R10).
    notifications.push({ variant: 'info', message: 'Vous n’avez pas accès à cette page : voici votre page d’accueil.', durationMs: 5000 });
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
    logoutWithoutAccess(authService, router);
  }
  return false;
};

/**
 * Real logout for an account whose role opens no screen at all, landing on /login with
 * `?reason=no-access` so the login form can explain what happened — before, the user only
 * saw the button stuck on "Connexion…" (audit B-07). The query param also makes the
 * navigation a real one when the user is already sitting on /login.
 */
export function logoutWithoutAccess(authService: AuthService, router: Router): void {
  const goToLogin = () => router.navigate(['/login'], { queryParams: { reason: 'no-access' } });
  authService.logout().subscribe({ next: goToLogin, error: goToLogin });
}

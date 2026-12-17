import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';
import { WorkspaceProfileService } from '../services/workspace-profile.service';
import { logoutWithoutAccess, resolveFallbackRoute } from './permission.guard';

/**
 * Root-path (`''`) landing guard — replaces the old fixed `redirectTo: 'saisie'`.
 * If the user has set a "écran d'accueil" preference (Profile > Préférences,
 * WorkspaceProfileService.homeRoute), navigate there directly: `permissionGuard`
 * on the target route itself re-validates permission and redirects further if the
 * preference is stale (permissions changed since it was set), so no duplicate
 * permission check is needed here. Otherwise lands on the Accueil (what is waiting for me).
 */
export const homeRedirectGuard: CanActivateFn = () => {
  const router = inject(Router);
  const authService = inject(AuthService);
  const workspaceProfile = inject(WorkspaceProfileService);

  const preferred = workspaceProfile.homeRoute();
  if (preferred) {
    router.navigate([`/${preferred}`]);
    return false;
  }

  // The Accueil is everybody's landing page (what is waiting for me). An account holding no permission at all has nothing to do
  // there either: it is signed out with an explanation, as before.
  if (resolveFallbackRoute(authService)) {
    router.navigate(['/accueil']);
  } else {
    logoutWithoutAccess(authService, router);
  }
  return false;
};

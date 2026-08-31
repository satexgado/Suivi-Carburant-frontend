import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';
import { WorkspaceProfileService } from '../services/workspace-profile.service';
import { resolveFallbackRoute } from './permission.guard';

/**
 * Root-path (`''`) landing guard — replaces the old fixed `redirectTo: 'saisie'`.
 * If the user has set a "écran d'accueil" preference (Profile > Préférences,
 * WorkspaceProfileService.homeRoute), navigate there directly: `permissionGuard`
 * on the target route itself re-validates permission and redirects further if the
 * preference is stale (permissions changed since it was set), so no duplicate
 * permission check is needed here. Otherwise falls back to the same permission
 * cascade permissionGuard already uses for its own fallback.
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

  const fallback = resolveFallbackRoute(authService);
  if (fallback) {
    router.navigate([fallback]);
  } else {
    authService.logout().subscribe({
      next: () => router.navigate(['/login']),
      error: () => router.navigate(['/login']),
    });
  }
  return false;
};

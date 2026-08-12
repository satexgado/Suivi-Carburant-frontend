import { Injectable } from '@angular/core';
import { CanActivate, Router } from '@angular/router';
import { AppUserRole } from '../models/auth/user-role.enum';
import { AuthService } from '../services/auth.service';

/** Restricts portal routes to client users; staff are redirected to dashboard. */
@Injectable({ providedIn: 'root' })
export class PortalGuard implements CanActivate {
  constructor(
    private authService: AuthService,
    private router: Router
  ) {}

  canActivate(): boolean {
    if (this.authService.hasRole(AppUserRole.Client)) {
      return true;
    }
    this.router.navigate(['/dashboard']);
    return false;
  }
}

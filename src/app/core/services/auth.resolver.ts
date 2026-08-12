import { Injectable } from '@angular/core';
import { Resolve, ActivatedRouteSnapshot, RouterStateSnapshot, Router } from '@angular/router';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { AuthService } from './auth.service';

/** Bounces an already-authenticated user away from /login toward returnUrl (or /). */
@Injectable({ providedIn: 'root' })
export class AuthResolver implements Resolve<boolean> {
  constructor(private authService: AuthService, private router: Router) {}

  resolve(route: ActivatedRouteSnapshot, state: RouterStateSnapshot): Observable<boolean> {
    const returnUrl = route.queryParams['returnUrl'] || '/';
    return this.authService.bootstrapSession().pipe(
      map(() => {
        if (this.authService.currentUser) {
          this.router.navigateByUrl(returnUrl);
          return false;
        }
        return true;
      })
    );
  }
}

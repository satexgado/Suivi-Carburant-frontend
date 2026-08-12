import { Injectable, computed, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { toSignal } from '@angular/core/rxjs-interop';
import { tap } from 'rxjs';
import { AuthService } from './auth.service';
import { User } from '../models/auth/user.model';
import { environment } from '../../../environments/environment';

/** Onboarding-tour completion — server-persisted per user (PATCH /api/user/onboarding), same precedent as NotificationsFeedService's read/unread state, so it follows the user across devices. */
@Injectable({ providedIn: 'root' })
export class OnboardingService {
  private readonly http = inject(HttpClient);
  private readonly authService = inject(AuthService);
  private readonly apiUrl = environment.apiUrl;

  private readonly currentUser = toSignal(this.authService.currentUser$);

  readonly tourCompleted = computed(() => !!this.currentUser()?.onboardingCompletedAt);

  complete() {
    return this.http.patch<User>(`${this.apiUrl}/user/onboarding`, { completed: true }).pipe(tap((user) => this.authService.setCurrentUser(user)));
  }

  /** "Revoir la visite guidée" — clears the completion flag so the tour starts again. */
  restart() {
    return this.http.patch<User>(`${this.apiUrl}/user/onboarding`, { completed: false }).pipe(tap((user) => this.authService.setCurrentUser(user)));
  }
}

import { Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, ActivatedRoute } from '@angular/router';
import { TimeoutError } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';
import { ThemeService } from '../../core/services/theme.service';
import { ApiError } from '../../core/models/common/api-response.model';

// "Mot de passe oublié ?" contact-agency panel (PublicAgenceService, AgenceContact) was
// removed along with the client portal / PortalProfileController — see plan step 1.
// Task 12 (restyle only, AuthService/logique inchangés) deliberately does not reintroduce
// a reset-password affordance — there is still no backing flow for it.
@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule],
  templateUrl: './login.component.html',
  styleUrl: './login.component.scss',
})
export class LoginComponent {
  protected readonly themeService = inject(ThemeService);

  loginForm: FormGroup;
  // Signal, not a plain property: this app has no zone.js (zoneless by
  // default), so mutating a plain property inside an async subscribe
  // callback never triggers a re-render — the button would visually stay
  // stuck on "Connexion..." forever even after the request resolved.
  readonly loading = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly passwordVisible = signal(false);
  returnUrl: string;

  constructor(
    private fb: FormBuilder,
    private authService: AuthService,
    private router: Router,
    private route: ActivatedRoute
  ) {
    this.loginForm = this.fb.group({
      login: ['', Validators.required],
      password: ['', Validators.required],
      remember: [false]
    });
    this.returnUrl = this.route.snapshot.queryParams['returnUrl'] || '/';

    // Explains a forced return to this form: expired session, or a role that opens no screen
    // (audit B-07/B-14). queryParamMap (not snapshot) because the component is reused when the
    // guard navigates /login → /login?reason=… — and the button must leave its "Connexion…" state.
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      const reason = params.get('reason');
      if (reason === 'no-access') {
        this.loading.set(false);
        this.errorMessage.set("Votre rôle ne donne accès à aucun écran de l'application. Contactez votre administrateur.");
      } else if (reason === 'expired') {
        this.loading.set(false);
        this.errorMessage.set('Votre session a expiré. Reconnectez-vous pour continuer.');
      }
    });
  }

  togglePasswordVisibility(): void {
    this.passwordVisible.update((visible) => !visible);
  }

  onSubmit(): void {
    if (this.loginForm.invalid) return;
    this.loading.set(true);
    this.errorMessage.set(null);
    const { login, password, remember } = this.loginForm.value;
    this.authService.login(login, password, remember).subscribe({
      next: () => {
        // A guard may bounce the user straight back (no reachable screen) — never leave the
        // button stuck on "Connexion…" whatever the navigation outcome.
        this.router.navigateByUrl(this.returnUrl).finally(() => this.loading.set(false));
      },
      error: (err: unknown) => {
        this.loading.set(false);
        this.errorMessage.set(
          err instanceof TimeoutError
            ? "Le serveur ne répond pas. Vérifiez votre connexion et réessayez."
            // The error interceptor already normalizes a 422 into an ApiError whose message
            // distinguishes "identifiants incorrects" from "compte désactivé" (see
            // AuthController::login()) — surface it instead of a single generic message.
            : (err as ApiError)?.message || 'Identifiants incorrects'
        );
      }
    });
  }
}
import { Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, ActivatedRoute } from '@angular/router';
import { TimeoutError } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';
import { ThemeService } from '../../core/services/theme.service';
import { AgenceContact } from '../client-portal/data/portal-agence.service';
import { PublicAgenceService } from '../../core/services/public-agence.service';

@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule],
  templateUrl: './login.component.html',
  styleUrl: './login.component.scss',
})
export class LoginComponent {
  protected readonly themeService = inject(ThemeService);
  private readonly publicAgenceService = inject(PublicAgenceService);

  loginForm: FormGroup;
  // Signal, not a plain property: this app has no zone.js (zoneless by
  // default), so mutating a plain property inside an async subscribe
  // callback never triggers a re-render — the button would visually stay
  // stuck on "Connexion..." forever even after the request resolved.
  readonly loading = signal(false);
  readonly errorMessage = signal<string | null>(null);
  returnUrl: string;

  /** "Mot de passe oublié ?" reveals a contact-admin block instead of a real reset flow — see PublicAgenceService doc. */
  protected readonly forgotPasswordOpen = signal(false);
  protected readonly agence = signal<AgenceContact | null>(null);

  protected readonly whatsappHref = computed(() => {
    const number = this.agence()?.whatsapp?.replace(/\D/g, '');
    if (!number) {
      return null;
    }
    const text = encodeURIComponent('Bonjour, j\'ai besoin d\'aide pour accéder à mon compte MAK-IMMAT.');
    return `https://wa.me/${number}?text=${text}`;
  });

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
    this.publicAgenceService.get().subscribe((contact) => this.agence.set(contact));
  }

  protected toggleForgotPassword(): void {
    this.forgotPasswordOpen.set(!this.forgotPasswordOpen());
  }

  onSubmit(): void {
    if (this.loginForm.invalid) return;
    this.loading.set(true);
    this.errorMessage.set(null);
    const { login, password, remember } = this.loginForm.value;
    this.authService.login(login, password, remember).subscribe({
      next: () => {
        this.router.navigateByUrl(this.returnUrl);
      },
      error: (err: unknown) => {
        this.loading.set(false);
        this.errorMessage.set(
          err instanceof TimeoutError
            ? "Le serveur ne répond pas. Vérifiez votre connexion et réessayez."
            : 'Identifiants incorrects'
        );
      }
    });
  }
}
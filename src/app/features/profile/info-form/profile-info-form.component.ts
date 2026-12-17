import { UnsavedChangesService } from '../../../core/unsaved/unsaved-changes.service';
import { UnsavedGuardDirective } from '../../../core/unsaved/unsaved-guard.directive';
import { Component, OnInit, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { AuthService } from '../../../core/services/auth.service';
import { NotificationService } from '../../../core/services/notification.service';
import { User } from '../../../core/models/auth/user.model';
import { DsCardComponent } from '../../../design-system/ui/ds-card/ds-card.component';

@Component({
  selector: 'app-profile-info-form',
  imports: [UnsavedGuardDirective, ReactiveFormsModule, DsCardComponent],
  templateUrl: './profile-info-form.component.html',
  styleUrl: './profile-info-form.component.scss',
})
export class ProfileInfoFormComponent implements OnInit {
  private readonly unsaved = inject(UnsavedChangesService);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly authService = inject(AuthService);
  private readonly notifications = inject(NotificationService);

  protected readonly saving = signal(false);
  /** Read-only — identifiers a user might not know they can log in with (audit finding: the login placeholder mentions email/identifiant/téléphone, but none were ever shown anywhere for the current user to check). */
  protected readonly user = signal<User | null>(null);

  protected readonly form = this.fb.group({
    name: ['', [Validators.required, Validators.maxLength(255)]],
    currentPassword: [''],
    password: ['', [Validators.minLength(8)]],
    passwordConfirmation: [''],
  });

  ngOnInit(): void {
    const user = this.authService.currentUser;
    this.user.set(user);
    if (user) {
      this.form.patchValue({ name: user.name });
    }

    this.form.controls.password.valueChanges.subscribe((password) => {
      const currentPasswordControl = this.form.controls.currentPassword;
      if (password) {
        currentPasswordControl.addValidators(Validators.required);
      } else {
        currentPasswordControl.clearValidators();
      }
      currentPasswordControl.updateValueAndValidity();
    });

    this.form.controls.password.valueChanges.subscribe(() => this.syncPasswordMismatch());
    this.form.controls.passwordConfirmation.valueChanges.subscribe(() => this.syncPasswordMismatch());
  }

  /** Surfaces a mismatch as an inline field error (not just a toast) on the confirmation field, same convention as every other validated field on this form. */
  private syncPasswordMismatch(): void {
    const { password, passwordConfirmation } = this.form.getRawValue();
    const confirmControl = this.form.controls.passwordConfirmation;
    if (password && password !== passwordConfirmation) {
      confirmControl.setErrors({ ...confirmControl.errors, mismatch: true });
    } else if (confirmControl.hasError('mismatch')) {
      const { mismatch, ...rest } = confirmControl.errors ?? {};
      confirmControl.setErrors(Object.keys(rest).length ? rest : null);
    }
  }

  protected invalidFieldsCount(): number {
    return Object.values(this.form.controls).filter((control) => control.invalid).length;
  }

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const raw = this.form.getRawValue();

    this.saving.set(true);
    this.authService
      .updateProfile({
        name: raw.name,
        ...(raw.password
          ? {
              currentPassword: raw.currentPassword,
              password: raw.password,
              password_confirmation: raw.passwordConfirmation,
            }
          : {}),
      })
      .subscribe({
        next: () => {
          this.unsaved.markSaved();
          this.notifications.success('Profil mis à jour.');
          this.saving.set(false);
          this.form.patchValue({ currentPassword: '', password: '', passwordConfirmation: '' });
          this.form.markAsPristine();
        },
        error: (err: HttpErrorResponse) => {
          this.saving.set(false);
          this.notifications.error(err?.error?.message ?? err?.error?.errors?.currentPassword?.[0] ?? 'Mise à jour impossible.');
        },
      });
  }
}

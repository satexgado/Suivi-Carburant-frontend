import { UnsavedChangesService } from '../../../core/unsaved/unsaved-changes.service';
import { UnsavedGuardDirective } from '../../../core/unsaved/unsaved-guard.directive';
import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { catchError, debounceTime, distinctUntilChanged, filter, map, of, startWith, switchMap } from 'rxjs';
import { PlafondImpact, RavitaillementSettingsService } from './data/ravitaillement-settings.service';
import { NotificationService } from '../../../core/services/notification.service';
import { AuthService } from '../../../core/services/auth.service';
import { DsCardComponent } from '../../../design-system/ui/ds-card/ds-card.component';

/** Global anomaly-detection thresholds admin screen (see plan §3/§9). */
@Component({
  selector: 'app-ravitaillement-settings',
  imports: [UnsavedGuardDirective, ReactiveFormsModule, RouterLink, DsCardComponent],
  templateUrl: './settings.component.html',
  styleUrl: './settings.component.scss',
})
export class SettingsComponent implements OnInit {
  private readonly unsaved = inject(UnsavedChangesService);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly settingsService = inject(RavitaillementSettingsService);
  private readonly notifications = inject(NotificationService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly authService = inject(AuthService);

  protected readonly loading = signal(true);
  protected readonly saving = signal(false);

  protected readonly form = this.fb.group({
    plafondMontant: this.fb.control<number>(300, [Validators.required, Validators.min(0)]),
    seuilConsommationMultiplicateur: this.fb.control<number>(1.3, [Validators.required, Validators.min(1)]),
    consumptionHistoryWindow: this.fb.control<number>(5, [Validators.required, Validators.min(2)]),
    consoMaxFallback: this.fb.control<number>(14, [Validators.required, Validators.min(0)]),
    normeKmParLitre: this.fb.control<number>(8, [Validators.required, Validators.min(0.1)]),
    prixLitreEssence: this.fb.control<number>(800, [Validators.required, Validators.min(0.01)]),
    prixLitreGasoil: this.fb.control<number>(800, [Validators.required, Validators.min(0.01)]),
  });

  /** Preview of what the plafond typed in the form would flag over the last 30 days. */
  protected readonly impact = signal<PlafondImpact | null>(null);

  ngOnInit(): void {
    this.settingsService.get().subscribe({
      next: (settings) => {
        this.form.setValue(settings);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });

    this.form.controls.plafondMontant.valueChanges
      .pipe(
        startWith(null),
        debounceTime(400),
        map(() => this.form.controls.plafondMontant.value),
        filter((value) => typeof value === 'number' && value >= 0),
        distinctUntilChanged(),
        switchMap((value) => this.settingsService.impact(value).pipe(catchError(() => of(null)))),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe((impact) => this.impact.set(impact));
  }

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.saving.set(true);
    this.settingsService.update(this.form.getRawValue()).subscribe({
      next: (settings) => {
        this.form.setValue(settings);
        this.saving.set(false);
        this.unsaved.markSaved();
        this.notifications.success('Paramètres enregistrés.');
      },
      error: () => this.saving.set(false),
    });
  }
}

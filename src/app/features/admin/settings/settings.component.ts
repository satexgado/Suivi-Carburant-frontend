import { Component, OnInit, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { RavitaillementSettingsService } from './data/ravitaillement-settings.service';
import { NotificationService } from '../../../core/services/notification.service';
import { AuthService } from '../../../core/services/auth.service';
import { DsCardComponent } from '../../../design-system/ui/ds-card/ds-card.component';

/** Global anomaly-detection thresholds admin screen (see plan §3/§9). */
@Component({
  selector: 'app-ravitaillement-settings',
  imports: [ReactiveFormsModule, RouterLink, DsCardComponent],
  templateUrl: './settings.component.html',
  styleUrl: './settings.component.scss',
})
export class SettingsComponent implements OnInit {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly settingsService = inject(RavitaillementSettingsService);
  private readonly notifications = inject(NotificationService);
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

  ngOnInit(): void {
    this.settingsService.get().subscribe({
      next: (settings) => {
        this.form.setValue(settings);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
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
        this.notifications.success('Paramètres enregistrés.');
      },
      error: () => this.saving.set(false),
    });
  }
}

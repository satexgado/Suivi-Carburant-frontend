import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { VehicleService } from '../data/vehicle.service';
import { NotificationService } from '../../../core/services/notification.service';
import { Vehicle, VehicleType } from '../../../core/models/vehicle/vehicle.model';
import { DsCardComponent } from '../../../design-system/ui/ds-card/ds-card.component';
import { DraftRecoveryBannerComponent } from '../../../shared';
import { FormDraftHandle, FormDraftService } from '../../../core/services/form-draft.service';

@Component({
  selector: 'app-vehicle-form',
  imports: [ReactiveFormsModule, RouterLink, DsCardComponent, DraftRecoveryBannerComponent],
  templateUrl: './vehicle-form.component.html',
  styleUrl: './vehicle-form.component.scss',
})
export class VehicleFormComponent implements OnInit {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly vehicleService = inject(VehicleService);
  private readonly notifications = inject(NotificationService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly formDraftService = inject(FormDraftService);
  private readonly destroyRef = inject(DestroyRef);
  protected draft!: FormDraftHandle;

  protected readonly saving = signal(false);
  protected readonly editingId = signal<number | null>(null);
  /** Concurrent-edit detection — captured on load, sent as If-Unmodified-Since on submit. */
  protected readonly loadedUpdatedAt = signal<string | undefined>(undefined);
  protected readonly vehicleTypes = Object.values(VehicleType);

  /** 17 alphanumeric characters, excluding I/O/Q (ISO 3779) — matches the hint text next to the field. Optional: Validators.pattern only fires on a non-empty value. */
  private static readonly VIN_PATTERN = /^[A-HJ-NPR-Z0-9]{17}$/i;

  protected readonly form = this.fb.group({
    immatriculation: [''],
    vin: ['', Validators.pattern(VehicleFormComponent.VIN_PATTERN)],
    marque: ['', [Validators.required, Validators.maxLength(100)]],
    modele: ['', [Validators.required, Validators.maxLength(100)]],
    dateMiseEnCirculation: [''],
    type: this.fb.control<VehicleType | ''>('', Validators.required),
  });

  protected invalidFieldsCount(): number {
    return Object.values(this.form.controls).filter((control) => control.invalid).length;
  }

  ngOnInit(): void {
    this.route.paramMap.subscribe((params) => {
      const idParam = params.get('id');

      if (!idParam) {
        this.editingId.set(null);
        this.resetForm();
        this.draft = this.formDraftService.attach('vehicle-form', this.form, this.destroyRef);

        const dupId = this.route.snapshot.queryParamMap.get('dup');
        if (dupId) {
          this.vehicleService.get(Number(dupId)).subscribe((vehicle) => this.patchFormForDuplicate(vehicle));
        }
        return;
      }

      const id = Number(idParam);
      this.editingId.set(id);
      this.draft = this.formDraftService.attach(`vehicle-form:edit:${id}`, this.form, this.destroyRef);
      this.vehicleService.get(id).subscribe((vehicle) => {
        this.patchForm(vehicle);
        this.loadedUpdatedAt.set(vehicle.updatedAt);
      });
    });
  }

  protected restoreDraft(): void {
    this.draft.restore();
  }

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const raw = this.form.getRawValue();

    const payload: Partial<Vehicle> = {
      immatriculation: raw.immatriculation || undefined,
      vin: raw.vin || undefined,
      marque: raw.marque,
      modele: raw.modele,
      dateMiseEnCirculation: raw.dateMiseEnCirculation || undefined,
      type: raw.type as VehicleType,
    };

    this.saving.set(true);
    const id = this.editingId();
    const request = id ? this.vehicleService.updateOne(id, payload, this.loadedUpdatedAt()) : this.vehicleService.createOne(payload);

    request.subscribe({
      next: () => {
        this.notifications.success(id ? 'Véhicule modifié.' : 'Véhicule créé.');
        this.draft.clear();
        this.router.navigate(['/vehicles']);
      },
      error: () => this.saving.set(false),
    });
  }

  private resetForm(): void {
    this.form.reset({
      immatriculation: '',
      vin: '',
      marque: '',
      modele: '',
      dateMiseEnCirculation: '',
      type: '',
    });
  }

  private patchForm(vehicle: Vehicle): void {
    this.form.patchValue({
      immatriculation: vehicle.immatriculation ?? '',
      vin: vehicle.vin ?? '',
      marque: vehicle.marque,
      modele: vehicle.modele,
      dateMiseEnCirculation: vehicle.dateMiseEnCirculation ?? '',
      type: vehicle.type,
    });
  }

  /** "Dupliquer" — prefills marque/modele/type, leaves the physical vehicle's unique identifiers (immatriculation, vin, dateMiseEnCirculation) empty. */
  private patchFormForDuplicate(vehicle: Vehicle): void {
    this.form.patchValue({
      marque: vehicle.marque,
      modele: vehicle.modele,
      type: vehicle.type,
    });
  }
}

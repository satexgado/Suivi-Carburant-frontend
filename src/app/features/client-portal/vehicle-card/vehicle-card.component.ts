import { DatePipe } from '@angular/common';
import { Component, inject, input, output, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { FileUploadComponent, FileUploadValue, FilePickerDrawerComponent } from '../../../shared';
import { PortalVehicleService } from '../data/portal-vehicle.service';
import { PortalFichierService } from '../data/portal-fichier.service';
import { NotificationService } from '../../../core/services/notification.service';
import { Vehicle, VehicleEcheance } from '../../../core/models/vehicle/vehicle.model';
import { Fichier } from '../../../core/models/fichier/fichier.model';
import { PaginationMeta } from '../../../core/models/common/pagination.model';
import { DsBadgeComponent } from '../../../design-system/ui/ds-badge/ds-badge.component';
import { expiryStatus } from '../../../core/utils/expiry-status.util';

/**
 * One vehicle's header (name/plate/"Ses dossiers") + its 3 échéances
 * (carte grise/contrôle technique/assurance), each with an inline
 * upload-or-renew form — extracted from my-vehicles.component so the same
 * markup/logic can be reused inside a drawer (Vue d'ensemble's "Échéances à
 * venir") without duplicating the form-slot/picker state management. Each
 * instance owns exactly one vehicle, so slot keys only need documentTypeId
 * (no composite vehicleId-documentTypeId key needed anymore).
 *
 * Emits `vehicleUpdated` after a successful attach instead of mutating a
 * list itself — the host (vehicle list page, or Vue d'ensemble's drawer)
 * decides how to fold the fresh Vehicle back into its own state.
 */
@Component({
  selector: 'app-vehicle-card',
  imports: [RouterLink, DatePipe, ReactiveFormsModule, DsBadgeComponent, FileUploadComponent, FilePickerDrawerComponent],
  templateUrl: './vehicle-card.component.html',
  styleUrl: './vehicle-card.component.scss',
})
export class VehicleCardComponent {
  private readonly portalVehicleService = inject(PortalVehicleService);
  private readonly portalFichierService = inject(PortalFichierService);
  private readonly notifications = inject(NotificationService);
  private readonly router = inject(Router);

  readonly vehicle = input.required<Vehicle>();
  readonly vehicleUpdated = output<Vehicle>();

  protected readonly expiryStatus = expiryStatus;

  /** Which échéance's inline form is currently open, at most one at a time. */
  protected readonly openSlot = signal<number | null>(null);
  protected readonly submittingSlot = signal<number | null>(null);
  private readonly fileControls = new Map<number, FormControl<FileUploadValue | null>>();
  private readonly dateControls = new Map<number, FormControl<string>>();

  /** "Depuis mon coffre" — the portal picker is already scoped server-side to this client's own files. */
  protected readonly pickerOpen = signal(false);
  protected readonly pickerFiles = signal<Fichier[]>([]);
  protected readonly pickerMeta = signal<PaginationMeta | null>(null);
  protected readonly pickerLoading = signal(false);
  protected readonly pickerSearch = signal('');
  private pickerTarget: VehicleEcheance | null = null;

  protected vehicleLabel(vehicle: Vehicle): string {
    return `${vehicle.marque} ${vehicle.modele}`;
  }

  protected fileControlFor(echeance: VehicleEcheance): FormControl<FileUploadValue | null> {
    if (!this.fileControls.has(echeance.documentTypeId)) {
      this.fileControls.set(echeance.documentTypeId, new FormControl<FileUploadValue | null>(null));
    }
    return this.fileControls.get(echeance.documentTypeId)!;
  }

  protected dateControlFor(echeance: VehicleEcheance): FormControl<string> {
    if (!this.dateControls.has(echeance.documentTypeId)) {
      this.dateControls.set(echeance.documentTypeId, new FormControl<string>('', { nonNullable: true }));
    }
    return this.dateControls.get(echeance.documentTypeId)!;
  }

  protected isSlotOpen(echeance: VehicleEcheance): boolean {
    return this.openSlot() === echeance.documentTypeId;
  }

  protected isSlotSubmitting(echeance: VehicleEcheance): boolean {
    return this.submittingSlot() === echeance.documentTypeId;
  }

  protected toggleSlot(echeance: VehicleEcheance): void {
    this.openSlot.set(this.openSlot() === echeance.documentTypeId ? null : echeance.documentTypeId);
  }

  protected renewEcheance(echeance: VehicleEcheance): void {
    if (!echeance.processTemplateId) {
      return;
    }
    this.router.navigate(['/portal/demande'], {
      queryParams: { vehicleId: this.vehicle().id, processTemplateId: echeance.processTemplateId },
    });
  }

  protected submitEcheance(echeance: VehicleEcheance): void {
    const file = this.fileControlFor(echeance).value?.file;
    const dateExpiration = this.dateControlFor(echeance).value;
    if (!file || !dateExpiration) {
      return;
    }
    this.submittingSlot.set(echeance.documentTypeId);
    this.portalVehicleService
      .attachDocument(this.vehicle().id, { documentTypeId: echeance.documentTypeId, dateExpiration, file })
      .subscribe({
        next: (updated) => {
          this.fileControls.delete(echeance.documentTypeId);
          this.dateControls.delete(echeance.documentTypeId);
          this.openSlot.set(null);
          this.submittingSlot.set(null);
          this.vehicleUpdated.emit(updated);
          this.notifications.success('Document ajouté.');
        },
        error: () => {
          this.submittingSlot.set(null);
          this.notifications.error("Impossible d'ajouter ce document.");
        },
      });
  }

  protected openPicker(echeance: VehicleEcheance): void {
    this.pickerTarget = echeance;
    this.pickerSearch.set('');
    this.pickerOpen.set(true);
    this.loadPickerFiles(1);
  }

  protected closePicker(): void {
    this.pickerOpen.set(false);
    this.pickerTarget = null;
  }

  protected onPickerSearch(value: string): void {
    this.pickerSearch.set(value);
    this.loadPickerFiles(1);
  }

  protected onPickerPageChange(page: number): void {
    this.loadPickerFiles(page);
  }

  protected onFilePicked(fichier: Fichier): void {
    const echeance = this.pickerTarget;
    if (!echeance) {
      return;
    }
    const dateExpiration = this.dateControlFor(echeance).value;
    if (!dateExpiration) {
      this.notifications.error("Indiquez d'abord une date d'expiration avant de choisir un fichier depuis le coffre.");
      return;
    }
    this.submittingSlot.set(echeance.documentTypeId);
    this.portalVehicleService
      .attachDocument(this.vehicle().id, { documentTypeId: echeance.documentTypeId, dateExpiration, fichierId: fichier.id })
      .subscribe({
        next: (updated) => {
          this.fileControls.delete(echeance.documentTypeId);
          this.dateControls.delete(echeance.documentTypeId);
          this.openSlot.set(null);
          this.submittingSlot.set(null);
          this.closePicker();
          this.vehicleUpdated.emit(updated);
          this.notifications.success('Document attaché depuis la bibliothèque.');
        },
        error: () => {
          this.submittingSlot.set(null);
          this.notifications.error("Impossible d'attacher ce fichier.");
        },
      });
  }

  private loadPickerFiles(page: number): void {
    this.pickerLoading.set(true);
    this.portalFichierService.list({ search: this.pickerSearch(), page }).subscribe((response) => {
      this.pickerFiles.set(response.data);
      this.pickerMeta.set(response.meta);
      this.pickerLoading.set(false);
    });
  }
}

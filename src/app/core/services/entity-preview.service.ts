import { Injectable, inject, signal } from '@angular/core';
import { Vehicle } from '../models/vehicle/vehicle.model';
import { Chauffeur } from '../models/chauffeur/chauffeur.model';
import { VehicleService } from '../../features/vehicles/data/vehicle.service';
import { ChauffeurService } from '../../features/chauffeurs/data/chauffeur.service';
import { AuthService } from './auth.service';
import { NotificationService } from './notification.service';
import { Permission } from '../models/auth/permission.enum';

/**
 * Backs the app-wide Vehicle/Chauffeur quick-preview drawers (mounted once at
 * the app root, see App). Originally the vehicle-list/chauffeur-list screens
 * each owned their own preview signals + inline drawer markup, with zero HTTP
 * cost since the list row already carries every field the drawer shows — this
 * service keeps that same zero-fetch path (pass the already-loaded entity) and
 * adds a second path (pass a bare id) for every other screen that only has
 * `vehicleId`/`chauffeurId` on a DemandeCarburant row, not the full entity.
 */
@Injectable({ providedIn: 'root' })
export class EntityPreviewService {
  private readonly vehicleService = inject(VehicleService);
  private readonly chauffeurService = inject(ChauffeurService);
  private readonly authService = inject(AuthService);
  private readonly notifications = inject(NotificationService);

  readonly vehicleOpen = signal(false);
  readonly vehicle = signal<Vehicle | null>(null);
  readonly vehicleLoading = signal(false);

  readonly chauffeurOpen = signal(false);
  readonly chauffeur = signal<Chauffeur | null>(null);
  readonly chauffeurLoading = signal(false);

  openVehicle(vehicleOrId: Vehicle | number): void {
    // By id the drawer fetches GET /vehicles/:id (vehicles:read): a screen reachable without that permission
    // (Historique, Anomalies, Validation…) says so instead of surfacing a raw 403.
    if (typeof vehicleOrId === 'number' && !this.authService.hasPermission(Permission.VehiclesRead)) {
      this.notifications.info("La fiche véhicule n'est pas accessible avec votre rôle.");
      return;
    }
    this.vehicleOpen.set(true);
    if (typeof vehicleOrId !== 'number') {
      this.vehicle.set(vehicleOrId);
      this.vehicleLoading.set(false);
      return;
    }
    this.vehicle.set(null);
    this.vehicleLoading.set(true);
    this.vehicleService.get(vehicleOrId).subscribe({
      next: (vehicle) => {
        this.vehicle.set(vehicle);
        this.vehicleLoading.set(false);
      },
      error: () => this.vehicleLoading.set(false),
    });
  }

  closeVehicle(): void {
    this.vehicleOpen.set(false);
  }

  openChauffeur(chauffeurOrId: Chauffeur | number): void {
    if (typeof chauffeurOrId === 'number' && !this.authService.hasAnyPermission([Permission.ChauffeursRead, Permission.ChauffeursManage])) {
      this.notifications.info("La fiche chauffeur n'est pas accessible avec votre rôle.");
      return;
    }
    this.chauffeurOpen.set(true);
    if (typeof chauffeurOrId !== 'number') {
      this.chauffeur.set(chauffeurOrId);
      this.chauffeurLoading.set(false);
      return;
    }
    this.chauffeur.set(null);
    this.chauffeurLoading.set(true);
    this.chauffeurService.get(chauffeurOrId).subscribe({
      next: (chauffeur) => {
        this.chauffeur.set(chauffeur);
        this.chauffeurLoading.set(false);
      },
      error: () => this.chauffeurLoading.set(false),
    });
  }

  closeChauffeur(): void {
    this.chauffeurOpen.set(false);
  }
}

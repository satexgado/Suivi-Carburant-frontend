import { Component, OnInit, inject, signal } from '@angular/core';
import { EmptyStateComponent } from '../../../shared';
import { PortalVehicleService } from '../data/portal-vehicle.service';
import { NotificationService } from '../../../core/services/notification.service';
import { Vehicle } from '../../../core/models/vehicle/vehicle.model';
import { DsCardComponent } from '../../../design-system/ui/ds-card/ds-card.component';
import { VehicleCardComponent } from '../vehicle-card/vehicle-card.component';

/**
 * "Mes véhicules" — each vehicle as its own entity with its 3 échéances
 * (carte grise/contrôle technique/assurance), not just a dossier filter.
 * Per-vehicle échéance rendering/forms live in VehicleCardComponent (shared
 * with Vue d'ensemble's "Échéances à venir" drawer) — this page just fetches
 * the list and lays out the grid.
 */
@Component({
  selector: 'app-my-vehicles',
  imports: [EmptyStateComponent, DsCardComponent, VehicleCardComponent],
  templateUrl: './my-vehicles.component.html',
  styleUrl: './my-vehicles.component.scss',
})
export class MyVehiclesComponent implements OnInit {
  private readonly portalVehicleService = inject(PortalVehicleService);
  private readonly notifications = inject(NotificationService);

  protected readonly vehicles = signal<Vehicle[]>([]);
  protected readonly loading = signal(true);

  ngOnInit(): void {
    this.load();
  }

  protected onVehicleUpdated(updated: Vehicle): void {
    this.vehicles.update((list) => list.map((v) => (v.id === updated.id ? updated : v)));
  }

  private load(): void {
    this.loading.set(true);
    this.portalVehicleService.list().subscribe({
      next: (vehicles) => {
        this.vehicles.set(vehicles);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.notifications.error('Impossible de charger vos véhicules.');
      },
    });
  }
}

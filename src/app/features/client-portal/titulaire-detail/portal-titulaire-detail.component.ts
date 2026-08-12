import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { EmptyStateComponent } from '../../../shared';
import { PortalTitulaireService } from '../data/portal-titulaire.service';
import { PortalVehicleService } from '../data/portal-vehicle.service';
import { PortalDossierService } from '../data/portal-dossier.service';
import { Titulaire, TitulaireType } from '../../../core/models/titulaire/titulaire.model';
import { Vehicle } from '../../../core/models/vehicle/vehicle.model';
import { Dossier } from '../../../core/models/dossier/dossier.model';
import { vehicleTypeIcon } from '../../../core/utils/vehicle-type.util';
import { portalStatusLabel, portalStatusVariant } from '../portal-status.util';
import { DsCardComponent } from '../../../design-system/ui/ds-card/ds-card.component';
import { DsBadgeComponent } from '../../../design-system/ui/ds-badge/ds-badge.component';
import { DsAvatarComponent } from '../../../design-system/ui/ds-avatar/ds-avatar.component';

/**
 * Portal-scoped titulaire fiche — deliberately more restricted than the back-office
 * TitulaireDetailComponent it's modeled after: only vehicles/dossiers managed by the
 * connected client are ever requested (titulaire_id filter applied on top of the
 * server's own client_id scope — see PortalVehicleController/PortalDossierController),
 * never the titulaire's full cross-client picture.
 */
@Component({
  selector: 'app-portal-titulaire-detail',
  imports: [RouterLink, EmptyStateComponent, DsCardComponent, DsBadgeComponent, DsAvatarComponent],
  templateUrl: './portal-titulaire-detail.component.html',
  styleUrl: './portal-titulaire-detail.component.scss',
})
export class PortalTitulaireDetailComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly portalTitulaireService = inject(PortalTitulaireService);
  private readonly portalVehicleService = inject(PortalVehicleService);
  private readonly portalDossierService = inject(PortalDossierService);
  protected readonly TitulaireType = TitulaireType;

  protected readonly titulaire = signal<Titulaire | null>(null);
  protected readonly vehicles = signal<Vehicle[]>([]);
  protected readonly dossiers = signal<Dossier[]>([]);
  protected readonly loading = signal(true);
  protected readonly notFound = signal(false);
  protected readonly vehiclesLoading = signal(true);
  protected readonly dossiersLoading = signal(true);

  protected readonly typeIcon = vehicleTypeIcon;
  protected readonly statusLabel = portalStatusLabel;
  protected readonly statusVariant = portalStatusVariant;

  ngOnInit(): void {
    this.route.paramMap.subscribe((params) => {
      const id = Number(params.get('id'));
      this.loadTitulaire(id);
      this.loadVehicles(id);
      this.loadDossiers(id);
    });
  }

  private loadTitulaire(id: number): void {
    this.loading.set(true);
    this.notFound.set(false);
    this.portalTitulaireService.get(id).subscribe({
      next: (titulaire) => {
        this.titulaire.set(titulaire);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.notFound.set(true);
      },
    });
  }

  private loadVehicles(id: number): void {
    this.vehiclesLoading.set(true);
    this.portalVehicleService.list({ titulaire_id: id }).subscribe((vehicles) => {
      this.vehicles.set(vehicles);
      this.vehiclesLoading.set(false);
    });
  }

  private loadDossiers(id: number): void {
    this.dossiersLoading.set(true);
    this.portalDossierService.list({ titulaire_id: id, per_page: 50 }).subscribe((response) => {
      this.dossiers.set(response.data);
      this.dossiersLoading.set(false);
    });
  }
}

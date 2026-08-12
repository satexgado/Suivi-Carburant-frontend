import { DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { EmptyStateComponent } from '../../../shared';
import { PortalDossierService } from '../data/portal-dossier.service';
import { PortalVehicleService } from '../data/portal-vehicle.service';
import { NotificationService } from '../../../core/services/notification.service';
import { Dossier, DossierDocument, DossierStatus } from '../../../core/models/dossier/dossier.model';
import { Vehicle } from '../../../core/models/vehicle/vehicle.model';
import { PaginationMeta } from '../../../core/models/common/pagination.model';
import { estimateRemainingDays } from '../portal-estimate.util';
import { downloadBlob } from '../../../core/utils/download-blob.util';
import { DsCardComponent } from '../../../design-system/ui/ds-card/ds-card.component';
import { DsBadgeComponent } from '../../../design-system/ui/ds-badge/ds-badge.component';
import { PORTAL_STATUS_META } from '../portal-status.util';

interface PortalDossierRow extends Dossier {
  processLabel: string;
  vehicleLabel: string;
  stepIndex: number;
  stepTotal: number;
  message: string;
  messageIcon: string;
  needsUpload: boolean;
  missingDocs: DossierDocument[];
  /** "≈ N jours restants" — null for terminal statuses or when nothing to estimate from. */
  remainingDays: number | null;
}

/**
 * Client-role users only hold PortalRead/PortalUpload — they can't call
 * /api/vehicles, /api/process-templates or /api/document-types themselves
 * (403). So unlike the back-office screens, this enriches rows purely from
 * the vehicle/processTemplate/documentTypeLabel the portal endpoint already
 * eager-loads and embeds (see PortalDossierController, DossierResource) —
 * no separate lookups, no forkJoin race to worry about either.
 */
@Component({
  selector: 'app-my-dossiers',
  imports: [RouterLink, DatePipe, EmptyStateComponent, DsCardComponent, DsBadgeComponent],
  templateUrl: './my-dossiers.component.html',
  styleUrl: './my-dossiers.component.scss',
})
export class MyDossiersComponent implements OnInit {
  private readonly portalDossierService = inject(PortalDossierService);
  private readonly portalVehicleService = inject(PortalVehicleService);
  private readonly notifications = inject(NotificationService);
  protected readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly rows = signal<PortalDossierRow[]>([]);
  protected readonly meta = signal<PaginationMeta | null>(null);
  protected readonly loading = signal(true);

  protected readonly vehicles = signal<Vehicle[]>([]);
  protected readonly selectedVehicleId = signal<number | null>(null);
  private readonly avgByTemplate = signal<Map<number, number>>(new Map());
  protected readonly exporting = signal(false);

  protected readonly statusMeta = PORTAL_STATUS_META;

  ngOnInit(): void {
    // Pre-filter when arriving from Overview/Mes véhicules "Ses dossiers" links (?vehicleId=…).
    const vehicleIdParam = this.route.snapshot.queryParamMap.get('vehicleId');
    if (vehicleIdParam) {
      this.selectedVehicleId.set(Number(vehicleIdParam));
    }
    this.load();
    this.portalVehicleService.list().subscribe((vehicles) => this.vehicles.set(vehicles));
    this.portalDossierService.averageDurations().subscribe((response) => {
      this.avgByTemplate.set(new Map(response.data.map((d) => [d.processTemplateId, d.avgDays])));
      // Re-derive estimates for rows that arrived before the averages did.
      this.rows.update((rows) => rows.map((row) => ({ ...row, remainingDays: this.estimateRemainingDays(row) })));
    });
  }

  protected onVehicleFilterChange(value: string): void {
    this.selectedVehicleId.set(value ? Number(value) : null);
    this.load();
  }

  protected exportPdf(): void {
    this.exporting.set(true);
    this.portalDossierService.exportPdf().subscribe({
      next: (blob) => {
        this.exporting.set(false);
        downloadBlob(blob, `mes-dossiers_${new Date().toISOString().slice(0, 10)}.pdf`);
      },
      error: () => {
        this.exporting.set(false);
        this.notifications.error('Impossible de générer le récapitulatif PDF.');
      },
    });
  }

  /** Widget "Refaire une demande similaire" — the whole card is already an <a>, so this must
   * be a button that swallows the click instead of a nested (invalid) anchor. */
  protected redoRequest(event: Event, dossier: PortalDossierRow): void {
    event.preventDefault();
    event.stopPropagation();
    this.router.navigate(['/portal/demande'], {
      queryParams: { vehicleId: dossier.vehicleId, processTemplateId: dossier.processTemplateId },
    });
  }

  protected isFinalise(row: PortalDossierRow): boolean {
    return row.statut === DossierStatus.Finalise;
  }

  private load(): void {
    this.loading.set(true);
    this.portalDossierService.list({ per_page: 20, vehicle_id: this.selectedVehicleId() ?? undefined }).subscribe({
      next: (response) => {
        this.rows.set(response.data.map((dossier) => this.enrichRow(dossier)));
        this.meta.set(response.meta);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.notifications.error('Impossible de charger vos dossiers.');
      },
    });
  }

  private estimateRemainingDays(dossier: Dossier): number | null {
    return estimateRemainingDays(dossier, this.avgByTemplate().get(dossier.processTemplateId));
  }

  private enrichRow(dossier: Dossier): PortalDossierRow {
    const steps = dossier.processTemplate?.etapes ?? [];
    const stepIndex = Math.max(0, steps.findIndex((s) => s.code === dossier.etapeCourante));
    const currentStepLabel = steps[stepIndex]?.label ?? dossier.etapeCourante;

    const missingDocs = dossier.documents.filter((d) => d.statut === 'manquant' || d.statut === 'rejete');
    const needsUpload = dossier.statut === DossierStatus.EnAttenteClient && missingDocs.length > 0;

    let message: string;
    let messageIcon: string;

    if (dossier.statut === DossierStatus.Finalise) {
      const closedDate = dossier.dateCloture ? new Date(dossier.dateCloture).toLocaleDateString('fr-FR') : '';
      message = `Dossier finalisé${closedDate ? ' le ' + closedDate : ''}.`;
      messageIcon = 'fas fa-check-circle';
    } else if (dossier.statut === DossierStatus.Annule) {
      message = 'Ce dossier a été annulé.';
      messageIcon = 'fas fa-info-circle';
    } else if (dossier.statut === DossierStatus.Rejete) {
      const rejetEvent = [...dossier.historique].reverse().find((e) => e.type === 'rejet');
      message = rejetEvent?.libelle ?? 'Cette demande a été rejetée.';
      messageIcon = 'fas fa-times-circle';
    } else if (needsUpload) {
      const labels = missingDocs.map((d) => d.documentTypeLabel ?? 'document').join(', ');
      message = `Merci de téléverser : ${labels}.`;
      messageIcon = 'fas fa-file-upload';
    } else {
      message = `Étape en cours : ${currentStepLabel} — aucune action de votre part.`;
      messageIcon = 'fas fa-info-circle';
    }

    const vehicle = dossier.vehicle;

    return {
      ...dossier,
      processLabel: dossier.processTemplate?.label ?? 'Dossier',
      vehicleLabel: vehicle ? `${vehicle.marque} ${vehicle.modele}${vehicle.immatriculation ? ' · ' + vehicle.immatriculation : ''}` : '',
      stepIndex,
      stepTotal: steps.length,
      message,
      messageIcon,
      needsUpload,
      missingDocs,
      remainingDays: this.estimateRemainingDays(dossier),
    };
  }
}

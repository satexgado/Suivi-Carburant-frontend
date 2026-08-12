import { DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { PortalDossierService } from '../data/portal-dossier.service';
import { PortalVehicleService } from '../data/portal-vehicle.service';
import { AuthService } from '../../../core/services/auth.service';
import { NotificationService } from '../../../core/services/notification.service';
import { Dossier, DossierDocument, DossierStatus } from '../../../core/models/dossier/dossier.model';
import { Vehicle } from '../../../core/models/vehicle/vehicle.model';
import { PaginationMeta } from '../../../core/models/common/pagination.model';
import { formatFcfa } from '../../../core/utils/currency.util';
import { expiryStatus } from '../../../core/utils/expiry-status.util';
import { portalStatusLabel, portalStatusVariant } from '../portal-status.util';
import { DsCardComponent } from '../../../design-system/ui/ds-card/ds-card.component';
import { DsBadgeComponent } from '../../../design-system/ui/ds-badge/ds-badge.component';
import { EmptyStateComponent, PreviewDrawerComponent } from '../../../shared';
import { VehicleCardComponent } from '../vehicle-card/vehicle-card.component';

interface OverviewDossierRow extends Dossier {
  needsUpload: boolean;
  missingDocs: DossierDocument[];
  processLabel: string;
  stepIndex: number;
  stepTotal: number;
}

interface UpcomingEcheance {
  documentTypeId: number;
  documentTypeLabel: string;
  dateExpiration: string;
  vehicleLabel: string;
  vehicleId: number;
}

/**
 * Landing screen of the redesigned Portail client — "Vue d'ensemble". A real
 * dashboard: 4 KPI cards (dossiers actifs / pièces à fournir / véhicules /
 * total dû), then "Démarches en cours" (recent dossiers, clickable) and
 * "Échéances à venir" (vehicle échéances, soonest first — clicking one opens
 * a drawer with that vehicle's full card, same as Mes véhicules) side by side.
 */
@Component({
  selector: 'app-portal-overview',
  imports: [RouterLink, DatePipe, DsCardComponent, DsBadgeComponent, EmptyStateComponent, PreviewDrawerComponent, VehicleCardComponent],
  templateUrl: './overview.component.html',
  styleUrl: './overview.component.scss',
})
export class OverviewComponent implements OnInit {
  private readonly portalDossierService = inject(PortalDossierService);
  private readonly portalVehicleService = inject(PortalVehicleService);
  private readonly authService = inject(AuthService);
  private readonly notifications = inject(NotificationService);
  protected readonly router = inject(Router);

  protected readonly rows = signal<OverviewDossierRow[]>([]);
  protected readonly meta = signal<PaginationMeta | null>(null);
  protected readonly vehicles = signal<Vehicle[]>([]);
  protected readonly loading = signal(true);

  protected readonly firstName = (this.authService.currentUser?.name ?? '').split(' ')[0];
  protected readonly formatFcfa = formatFcfa;
  protected readonly statusLabel = portalStatusLabel;
  protected readonly statusVariant = portalStatusVariant;
  protected readonly DossierStatus = DossierStatus;

  /** KPI "Dossiers actifs" — everything except cancelled/rejected. */
  protected readonly activeDossiers = computed(() =>
    this.rows().filter((row) => row.statut !== DossierStatus.Annule && row.statut !== DossierStatus.Rejete)
  );

  /** KPI "Pièces à fournir" + row highlight in "Démarches en cours". */
  protected readonly actionRequired = computed(() => this.rows().filter((row) => row.needsUpload));

  /** KPI "Total dû". */
  protected readonly totalDue = computed(() => this.rows().reduce((sum, row) => sum + (row.resteDue ?? 0), 0));

  /** "Démarches en cours" — most recent dossiers, cancelled/rejected excluded (nothing actionable to show there). */
  protected readonly recentDossiers = computed(() => this.activeDossiers().slice(0, 5));

  /** "Échéances à venir" — every vehicle échéance with a date, soonest first. */
  protected readonly upcomingEcheances = computed<UpcomingEcheance[]>(() =>
    this.vehicles()
      .flatMap((vehicle) =>
        (vehicle.echeances ?? [])
          .filter((echeance) => echeance.dateExpiration)
          .map((echeance) => ({
            documentTypeId: echeance.documentTypeId,
            documentTypeLabel: echeance.documentTypeLabel,
            dateExpiration: echeance.dateExpiration!,
            vehicleLabel: `${vehicle.marque} ${vehicle.modele}${vehicle.immatriculation ? ' · ' + vehicle.immatriculation : ''}`,
            vehicleId: vehicle.id,
          }))
      )
      .sort((a, b) => a.dateExpiration.localeCompare(b.dateExpiration))
      .slice(0, 5)
  );

  /** "Échéances à venir" row click → drawer showing that vehicle's full card (same as Mes véhicules). */
  protected readonly selectedVehicle = signal<Vehicle | null>(null);

  ngOnInit(): void {
    this.loading.set(true);
    this.portalDossierService.list({ per_page: 20 }).subscribe({
      next: (response) => {
        this.rows.set(response.data.map((dossier) => this.enrichRow(dossier)));
        this.meta.set(response.meta);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.notifications.error('Impossible de charger le résumé de vos dossiers.');
      },
    });
    this.portalVehicleService.list().subscribe((vehicles) => this.vehicles.set(vehicles));
  }

  protected openVehicleDrawer(echeance: UpcomingEcheance): void {
    this.selectedVehicle.set(this.vehicles().find((v) => v.id === echeance.vehicleId) ?? null);
  }

  protected closeVehicleDrawer(): void {
    this.selectedVehicle.set(null);
  }

  protected onVehicleUpdated(updated: Vehicle): void {
    this.vehicles.update((list) => list.map((v) => (v.id === updated.id ? updated : v)));
    this.selectedVehicle.set(updated);
  }

  protected isFinalise(row: OverviewDossierRow): boolean {
    return row.statut === DossierStatus.Finalise;
  }

  /**
   * Parses either a plain date ("2026-07-15", échéances) or a full ISO
   * datetime ("2026-05-28T00:00:00.000000Z", dossier.dateCloture) as a local
   * date — appending a bare time to an already-timestamped string produces
   * an invalid Date, which is why this can't just always concatenate.
   */
  private toLocalDate(dateIso: string): Date {
    return new Date(dateIso.includes('T') ? dateIso : `${dateIso}T00:00:00`);
  }

  /** Day + short month, e.g. "14 sept." — this app's global DatePipe locale isn't French, so formatted explicitly rather than via the `date` pipe. */
  protected formatShortDate(dateIso: string): string {
    const date = this.toLocalDate(dateIso);
    const month = new Intl.DateTimeFormat('fr-FR', { month: 'short' }).format(date);
    return `${date.getDate()} ${month}`;
  }

  /** Day-of-month for the calendar-style date badge, e.g. "14". */
  protected dayNumber(dateIso: string): string {
    return String(this.toLocalDate(dateIso).getDate()).padStart(2, '0');
  }

  /** Uppercase month abbreviation for the date badge, e.g. "SEPT". */
  protected monthAbbrev(dateIso: string): string {
    const date = this.toLocalDate(dateIso);
    return new Intl.DateTimeFormat('fr-FR', { month: 'short' }).format(date).replace('.', '').toUpperCase();
  }

  /** Date-badge color tier — success and "no status" both read as the calm neutral tier here. */
  protected badgeTone(dateIso: string): 'danger' | 'warning' | 'neutral' {
    const variant = expiryStatus(dateIso).variant;
    return variant === 'danger' || variant === 'warning' ? variant : 'neutral';
  }

  /** Wording follows urgency: overdue → just the document name, soon → "à renouveler", comfortable → "à jour jusqu'au". */
  protected echeanceLabel(echeance: UpcomingEcheance): string {
    const tone = this.badgeTone(echeance.dateExpiration);
    if (tone === 'danger') {
      return echeance.documentTypeLabel;
    }
    if (tone === 'warning') {
      return `${echeance.documentTypeLabel} à renouveler`;
    }
    return `${echeance.documentTypeLabel} à jour jusqu'au`;
  }

  private enrichRow(dossier: Dossier): OverviewDossierRow {
    const missingDocs = dossier.documents.filter((d) => d.statut === 'manquant' || d.statut === 'rejete');
    const needsUpload = dossier.statut === DossierStatus.EnAttenteClient && missingDocs.length > 0;
    const steps = dossier.processTemplate?.etapes ?? [];
    const stepIndex = Math.max(0, steps.findIndex((s) => s.code === dossier.etapeCourante));

    return {
      ...dossier,
      needsUpload,
      missingDocs,
      processLabel: dossier.processTemplate?.label ?? 'Dossier',
      stepIndex,
      stepTotal: steps.length,
    };
  }
}

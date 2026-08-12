import { DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PreviewDrawerComponent } from '../../../shared';
import { PortalFichierService } from '../data/portal-fichier.service';
import { PortalVehicleService } from '../data/portal-vehicle.service';
import { Fichier, FichierFilter } from '../../../core/models/fichier/fichier.model';
import { DocumentStatus } from '../../../core/models/dossier/dossier.model';
import { Vehicle } from '../../../core/models/vehicle/vehicle.model';
import { PaginationMeta } from '../../../core/models/common/pagination.model';
import { formatBytes } from '../../../core/utils/file-size.util';
import { downloadBlob } from '../../../core/utils/download-blob.util';
import { documentStatusVariant } from '../../../core/utils/status-variant.util';
import { DOCUMENT_STATUS_LABELS } from '../../../core/config/route-data.types';
import { NotificationService } from '../../../core/services/notification.service';
import { EmptyStateComponent } from '../../../shared';
import { DsCardComponent } from '../../../design-system/ui/ds-card/ds-card.component';
import { DsBadgeComponent, DsBadgeVariant } from '../../../design-system/ui/ds-badge/ds-badge.component';
import { DsPaginationComponent } from '../../../design-system/ui/ds-pagination/ds-pagination.component';

/**
 * "Documents" — the client's own coffre-fort, one row per physical file (see
 * FIC-4/PortalFichierController). DOCUMENT/VÉHICULE/STATUT/EXPIRE LE are all
 * derived from `fichier.usages` (populated since PortalFichierController::index
 * now eager-loads dossierDocuments/vehicleDocuments — see FichierResource):
 * a vehicle-attached document (VehicleDocument, no staff workflow) is always
 * "Validé"; a dossier-attached document can be "Rejeté" (DossierDocument.statut).
 * "— (personnel)" means the file's usages don't all point at the same vehicle
 * (or it has none yet) — e.g. an ID card reused across dossiers for different
 * vehicles isn't attributable to any single one.
 */
@Component({
  selector: 'app-portal-documents',
  imports: [
    DatePipe,
    RouterLink,
    EmptyStateComponent,
    DsCardComponent,
    DsBadgeComponent,
    DsPaginationComponent,
    PreviewDrawerComponent,
  ],
  templateUrl: './portal-documents.component.html',
  styleUrl: './portal-documents.component.scss',
})
export class PortalDocumentsComponent implements OnInit {
  private readonly portalFichierService = inject(PortalFichierService);
  private readonly portalVehicleService = inject(PortalVehicleService);
  private readonly notifications = inject(NotificationService);

  protected readonly rows = signal<Fichier[]>([]);
  protected readonly meta = signal<PaginationMeta | null>(null);
  protected readonly loading = signal(true);
  protected readonly vehicles = signal<Vehicle[]>([]);
  protected readonly selectedVehicleId = signal<number | null>(null);
  protected readonly search = signal('');
  protected readonly openMenuFor = signal<number | null>(null);
  protected readonly previewFichier = signal<Fichier | null>(null);
  protected readonly formatBytes = formatBytes;
  protected readonly DocumentStatus = DocumentStatus;

  private filter: FichierFilter = { page: 1, per_page: 15 };

  ngOnInit(): void {
    this.load();
    this.portalVehicleService.list().subscribe((vehicles) => this.vehicles.set(vehicles));
  }

  protected onSearch(value: string): void {
    this.search.set(value);
    this.filter = { ...this.filter, search: value, page: 1 };
    this.load();
  }

  protected onVehicleFilterChange(value: string): void {
    this.selectedVehicleId.set(value ? Number(value) : null);
    this.filter = { ...this.filter, vehicle_id: value ? Number(value) : undefined, page: 1 };
    this.load();
  }

  protected onPageChange(page: number): void {
    this.filter = { ...this.filter, page };
    this.load();
  }

  protected fileIcon(mimeType: string): string {
    if (mimeType.startsWith('image/')) {
      return 'fas fa-file-image';
    }
    if (mimeType === 'application/pdf') {
      return 'fas fa-file-pdf';
    }
    return 'fas fa-file';
  }

  /** Icon for the DOCUMENT column — a warning triangle takes over once the row is rejected. */
  protected rowIcon(fichier: Fichier): string {
    return this.rowStatut(fichier) === DocumentStatus.Rejete ? 'fas fa-exclamation-triangle' : this.fileIcon(fichier.mimeType);
  }

  protected documentLabel(fichier: Fichier): string {
    return fichier.usages?.[0]?.documentTypeLabel ?? fichier.nomOriginal;
  }

  protected reusedHint(fichier: Fichier): string | null {
    return fichier.usagesCount > 1 ? `réutilisée sur ${fichier.usagesCount} dossiers` : null;
  }

  /** The shared plate if every usage points at the same vehicle, "— (personnel)" otherwise (no usage, or usages spread across several vehicles). */
  protected vehicleColumnLabel(fichier: Fichier): string {
    const usages = fichier.usages ?? [];
    const plates = new Set(usages.map((u) => u.vehiclePlate).filter((plate): plate is string => !!plate));
    return plates.size === 1 ? [...plates][0] : '— (personnel)';
  }

  /** Worst-case statut across usages: any rejection wins, else "valide" if there's at least one usage, else no statut at all. */
  protected rowStatut(fichier: Fichier): DocumentStatus | null {
    const usages = fichier.usages ?? [];
    if (usages.length === 0) {
      return null;
    }
    return usages.some((u) => u.statut === DocumentStatus.Rejete) ? DocumentStatus.Rejete : DocumentStatus.Valide;
  }

  protected rowStatutLabel(fichier: Fichier): string | null {
    const statut = this.rowStatut(fichier);
    if (statut === null) {
      return null;
    }
    return statut === DocumentStatus.Rejete ? 'Rejeté — à renvoyer' : DOCUMENT_STATUS_LABELS[statut].label;
  }

  protected rowStatutVariant(fichier: Fichier): DsBadgeVariant | null {
    const statut = this.rowStatut(fichier);
    return statut === null ? null : documentStatusVariant(statut);
  }

  /** The soonest non-null expiry among the file's usages, or null. */
  protected rowExpiry(fichier: Fichier): string | null {
    const dates = (fichier.usages ?? [])
      .map((u) => u.dateExpiration)
      .filter((d): d is string => !!d)
      .sort();
    return dates[0] ?? null;
  }

  protected openPreview(fichier: Fichier): void {
    this.previewFichier.set(fichier);
  }

  protected closePreview(): void {
    this.previewFichier.set(null);
  }

  protected toggleMenu(fichier: Fichier): void {
    this.openMenuFor.set(this.openMenuFor() === fichier.id ? null : fichier.id);
  }

  protected closeMenu(): void {
    this.openMenuFor.set(null);
  }

  protected downloadFichier(fichier: Fichier): void {
    this.closeMenu();
    this.portalFichierService.fetchBlob(fichier.id).subscribe({
      next: (blob) => downloadBlob(blob, fichier.nomOriginal),
      error: () => this.notifications.error('Impossible de télécharger ce fichier.'),
    });
  }

  private load(): void {
    this.loading.set(true);
    this.portalFichierService.list(this.filter).subscribe({
      next: (response) => {
        this.rows.set(response.data);
        this.meta.set(response.meta);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.notifications.error('Impossible de charger vos documents.');
      },
    });
  }
}

import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DatePipe } from '@angular/common';
import { DemandeCarburantService } from '../data/demande-carburant.service';
import { DemandeCarburant, RejectDemandePayload } from '../../../core/models/ravitaillement/demande-carburant.model';
import { PaginationMeta } from '../../../core/models/common/pagination.model';
import { NotificationService } from '../../../core/services/notification.service';
import { ConfirmDialogService } from '../../../shared/ui/confirm-dialog/confirm-dialog.service';
import { RavitaillementBadgeService } from '../../../core/services/ravitaillement-badge.service';
import { FichierService } from '../../fichiers/data/fichier.service';
import { EmptyStateComponent, FcfaPipe } from '../../../shared';
import { DsCardComponent } from '../../../design-system/ui/ds-card/ds-card.component';
import { DsBadgeComponent } from '../../../design-system/ui/ds-badge/ds-badge.component';
import { DsPaginationComponent } from '../../../design-system/ui/ds-pagination/ds-pagination.component';
import { DsOfflineBannerComponent } from '../../../design-system/ui/ds-offline-banner/ds-offline-banner.component';
import { ModalShellComponent } from '../../../shared/ui/modal-shell/modal-shell.component';
import { ImageLightboxComponent } from '../../../shared/ui/image-lightbox/image-lightbox.component';
import { RejectDemandeModalComponent } from '../../../shared/ui/reject-demande-modal/reject-demande-modal.component';
import { OfflineReadCacheService } from '../../../core/services/offline-read-cache.service';
import { EntityPreviewService } from '../../../core/services/entity-preview.service';
import { isNetworkFailure } from '../../../core/utils/http-network-failure.util';

interface ValidationListSnapshot {
  rows: DemandeCarburant[];
  meta: PaginationMeta | null;
}

const OFFLINE_CACHE_KEY = 'validation-list';

@Component({
  selector: 'app-validation',
  imports: [
    RouterLink,
    DatePipe,
    EmptyStateComponent,
    DsCardComponent,
    DsBadgeComponent,
    DsPaginationComponent,
    DsOfflineBannerComponent,
    ModalShellComponent,
    ImageLightboxComponent,
    RejectDemandeModalComponent,
    FcfaPipe,
  ],
  templateUrl: './validation.component.html',
  styleUrl: './validation.component.scss',
})
export class ValidationComponent implements OnInit {
  private readonly demandeService = inject(DemandeCarburantService);
  private readonly notifications = inject(NotificationService);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly badges = inject(RavitaillementBadgeService);
  protected readonly entityPreview = inject(EntityPreviewService);
  private readonly offlineCache = inject(OfflineReadCacheService);
  private readonly fichierService = inject(FichierService);

  /** Bloc 3 PWA — true once a load falls back to the last known snapshot after a network failure. */
  protected readonly offlineMode = signal(false);
  protected readonly offlineSyncedAt = signal<Date | null>(null);

  protected readonly rows = signal<DemandeCarburant[]>([]);
  protected readonly meta = signal<PaginationMeta | null>(null);
  protected readonly loading = signal(false);
  protected readonly processingId = signal<number | null>(null);

  /** "Documents" modal — see plan §J part 2. Fetched on demand per demande, blob URLs
   * revoked on close/reopen (same pattern as fichier-list.component.ts's preview). */
  protected readonly documentsModalOpen = signal(false);
  protected readonly documentsModalDemande = signal<DemandeCarburant | null>(null);
  protected readonly photoCompteurUrl = signal<string | null>(null);
  protected readonly photoFactureUrl = signal<string | null>(null);
  protected readonly photoCompteurLoading = signal(false);
  protected readonly photoFactureLoading = signal(false);
  protected readonly dynamicDocumentUrls = signal<Map<number, string>>(new Map());
  private activeObjectUrls: string[] = [];

  protected readonly lightboxOpen = signal(false);
  protected readonly lightboxUrl = signal<string | null>(null);
  protected readonly lightboxAlt = signal('');

  protected readonly rejectModalOpen = signal(false);
  protected readonly rejectModalDemande = signal<DemandeCarburant | null>(null);

  private page = 1;

  ngOnInit(): void {
    this.load();
  }

  protected onPageChange(page: number): void {
    this.page = page;
    this.load();
  }

  protected approve(demande: DemandeCarburant): void {
    if (this.blockIfOffline()) {
      return;
    }
    this.confirmDialog
      .confirm({ title: 'Valider la demande', message: `Valider la demande de « ${demande.matricule} » ? Cette décision est définitive.`, confirmLabel: 'Valider' })
      .subscribe((confirmed) => {
        if (!confirmed) return;
        this.processingId.set(demande.id);
        this.demandeService.validateDemande(demande.id).subscribe({
          next: () => {
            this.notifications.success(`Demande « ${demande.matricule} » validée.`);
            this.processingId.set(null);
            this.load();
            this.badges.refreshPending();
          },
          error: () => this.processingId.set(null),
        });
      });
  }

  protected reject(demande: DemandeCarburant): void {
    if (this.blockIfOffline()) {
      return;
    }
    this.rejectModalDemande.set(demande);
    this.rejectModalOpen.set(true);
  }

  protected closeRejectModal(): void {
    this.rejectModalOpen.set(false);
    this.rejectModalDemande.set(null);
  }

  protected confirmReject(payload: RejectDemandePayload): void {
    const demande = this.rejectModalDemande();
    if (!demande) return;
    this.rejectModalOpen.set(false);
    this.processingId.set(demande.id);
    this.demandeService.reject(demande.id, payload).subscribe({
      next: () => {
        this.notifications.success(`Demande « ${demande.matricule} » rejetée.`);
        this.processingId.set(null);
        this.rejectModalDemande.set(null);
        this.load();
        this.badges.refreshPending();
      },
      error: () => {
        this.processingId.set(null);
        this.rejectModalDemande.set(null);
      },
    });
  }

  protected openDocuments(demande: DemandeCarburant): void {
    this.revokeDocumentUrls();
    this.documentsModalDemande.set(demande);
    this.documentsModalOpen.set(true);

    if (demande.photoCompteurFichierId) {
      this.photoCompteurLoading.set(true);
      this.fichierService.fetchBlob(demande.photoCompteurFichierId).subscribe((blob) => {
        const url = URL.createObjectURL(blob);
        this.activeObjectUrls.push(url);
        this.photoCompteurUrl.set(url);
        this.photoCompteurLoading.set(false);
      });
    }
    if (demande.photoFactureFichierId) {
      this.photoFactureLoading.set(true);
      this.fichierService.fetchBlob(demande.photoFactureFichierId).subscribe((blob) => {
        const url = URL.createObjectURL(blob);
        this.activeObjectUrls.push(url);
        this.photoFactureUrl.set(url);
        this.photoFactureLoading.set(false);
      });
    }
    for (const document of demande.documents ?? []) {
      this.fichierService.fetchBlob(document.fichierId).subscribe((blob) => {
        const url = URL.createObjectURL(blob);
        this.activeObjectUrls.push(url);
        this.dynamicDocumentUrls.update((urls) => new Map(urls).set(document.documentTypeId, url));
      });
    }
  }

  protected closeDocuments(): void {
    this.documentsModalOpen.set(false);
    this.documentsModalDemande.set(null);
    this.revokeDocumentUrls();
  }

  protected openLightbox(url: string, alt: string): void {
    this.lightboxUrl.set(url);
    this.lightboxAlt.set(alt);
    this.lightboxOpen.set(true);
  }

  protected closeLightbox(): void {
    this.lightboxOpen.set(false);
  }

  private revokeDocumentUrls(): void {
    for (const url of this.activeObjectUrls) {
      URL.revokeObjectURL(url);
    }
    this.activeObjectUrls = [];
    this.photoCompteurUrl.set(null);
    this.photoFactureUrl.set(null);
    this.photoCompteurLoading.set(false);
    this.photoFactureLoading.set(false);
    this.dynamicDocumentUrls.set(new Map());
  }

  /** Bloc 3 PWA — explicit message rather than a silent failure once a write action is attempted while serving the offline snapshot. */
  private blockIfOffline(): boolean {
    if (this.offlineMode()) {
      this.notifications.error('Action indisponible hors-ligne — reconnectez-vous pour effectuer cette action.');
    }
    return this.offlineMode();
  }

  private load(): void {
    this.loading.set(true);
    this.demandeService.pendingList({ page: this.page, per_page: 15 }).subscribe({
      next: (response) => {
        this.rows.set(response.data);
        this.meta.set(response.meta);
        this.loading.set(false);
        this.offlineMode.set(false);
        this.offlineCache.save<ValidationListSnapshot>(OFFLINE_CACHE_KEY, { rows: response.data, meta: response.meta });
      },
      error: (err) => {
        this.loading.set(false);
        if (!isNetworkFailure(err)) {
          return;
        }
        const snapshot = this.offlineCache.get<ValidationListSnapshot>(OFFLINE_CACHE_KEY);
        if (!snapshot) {
          return;
        }
        this.rows.set(snapshot.data.rows);
        this.meta.set(snapshot.data.meta);
        this.offlineMode.set(true);
        this.offlineSyncedAt.set(snapshot.syncedAt);
      },
    });
  }
}

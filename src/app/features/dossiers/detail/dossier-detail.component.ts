import { Component, DestroyRef, ElementRef, OnDestroy, OnInit, ViewChild, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { DsProcessStepperComponent, ProcessStepView } from '../../../design-system/ui/ds-process-stepper/ds-process-stepper.component';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  FileUploadComponent,
  FileUploadValue,
  HelpTooltipComponent,
  FilePickerDrawerComponent,
  PreviewDrawerComponent,
  UserLinkComponent,
  RefreshToastComponent,
} from '../../../shared';
import { RemoteUpdateWatcherService } from '../../../core/services/remote-update-watcher.service';
import { DossierService } from '../data/dossier.service';
import { DossierWorkflowService } from '../data/dossier-workflow.service';
import { ClientService } from '../../clients/data/client.service';
import { VehicleService } from '../../vehicles/data/vehicle.service';
import { DocumentTypeService } from '../../document-types/data/document-type.service';
import { FichierService } from '../../fichiers/data/fichier.service';
import { AuthService } from '../../../core/services/auth.service';
import { NotificationService } from '../../../core/services/notification.service';
import { ConfirmDialogService } from '../../../shared/ui/confirm-dialog/confirm-dialog.service';
import { DeferredDeleteService } from '../../../core/services/deferred-delete.service';
import { Permission } from '../../../core/models/auth/permission.enum';
import { Dossier, DossierDocument, DocumentStatus, DossierProcessTemplateSummary } from '../../../core/models/dossier/dossier.model';
import { Client } from '../../../core/models/client/client.model';
import { Vehicle } from '../../../core/models/vehicle/vehicle.model';
import { DocumentType } from '../../../core/models/document-type/document-type.model';
import { Fichier } from '../../../core/models/fichier/fichier.model';
import { PaginationMeta } from '../../../core/models/common/pagination.model';
import { DOSSIER_STATUS_LABELS, DOCUMENT_STATUS_LABELS } from '../../../core/config/route-data.types';
import { dossierStatusVariant, documentStatusVariant } from '../../../core/utils/status-variant.util';
import { DsCardComponent } from '../../../design-system/ui/ds-card/ds-card.component';
import { DsBadgeComponent } from '../../../design-system/ui/ds-badge/ds-badge.component';
import { DsOfflineBannerComponent } from '../../../design-system/ui/ds-offline-banner/ds-offline-banner.component';
import { DsDropdownMenuComponent } from '../../../design-system/ui/ds-dropdown-menu/ds-dropdown-menu.component';
import { FacturationCardComponent } from './facturation-card/facturation-card.component';
import { OfflineReadCacheService } from '../../../core/services/offline-read-cache.service';
import { NetworkStatusService } from '../../../core/services/network-status.service';
import { OfflineActionQueueService } from '../../../core/services/offline-action-queue.service';
import { isNetworkFailure } from '../../../core/utils/http-network-failure.util';
import { OfflineDossier, isOfflineDossierDetail, redactDossierFinancials } from '../../../core/utils/dossier-offline-redact.util';
import { ScrollMemoryService } from '../../../core/services/scroll-memory.service';
import { formatBytes } from '../../../core/utils/file-size.util';
import { downloadBlob } from '../../../core/utils/download-blob.util';
import { fileIcon } from '../../../core/utils/file-icon.util';

interface DossierDetailSnapshot {
  dossier: OfflineDossier;
  client: Client | null;
  vehicle: Vehicle | null;
}

/** One étape of the dossier's own frozen etapes_snapshot (see DossierProcessTemplateSummary). */
type DossierStep = DossierProcessTemplateSummary['etapes'][number];

@Component({
  selector: 'app-dossier-detail',
  imports: [
    RouterLink,
    ReactiveFormsModule,
    DatePipe,
    FileUploadComponent,
    HelpTooltipComponent,
    DsCardComponent,
    DsBadgeComponent,
    DsOfflineBannerComponent,
    DsDropdownMenuComponent,
    FacturationCardComponent,
    FilePickerDrawerComponent,
    PreviewDrawerComponent,
    DsProcessStepperComponent,
    UserLinkComponent,
    RefreshToastComponent,
  ],
  providers: [DatePipe],
  templateUrl: './dossier-detail.component.html',
  styleUrl: './dossier-detail.component.scss',
})
export class DossierDetailComponent implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly scrollMemory = inject(ScrollMemoryService);
  /** Only real continuous-scroll area in this screen (everything else is paginated) — element-based, unlike the window-scroll lists (Bloc I). */
  @ViewChild('historyList') private readonly historyListRef?: ElementRef<HTMLElement>;
  private readonly router = inject(Router);
  private readonly dossierService = inject(DossierService);
  private readonly workflowService = inject(DossierWorkflowService);
  private readonly clientService = inject(ClientService);
  private readonly vehicleService = inject(VehicleService);
  private readonly documentTypeService = inject(DocumentTypeService);
  private readonly fichierService = inject(FichierService);
  private readonly offlineCache = inject(OfflineReadCacheService);
  protected readonly networkStatus = inject(NetworkStatusService);
  protected readonly queue = inject(OfflineActionQueueService);
  protected readonly authService = inject(AuthService);
  private readonly notifications = inject(NotificationService);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly deferredDelete = inject(DeferredDeleteService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly datePipe = inject(DatePipe);
  private readonly sanitizer = inject(DomSanitizer);

  protected readonly Permission = Permission;
  protected readonly DocumentStatus = DocumentStatus;
  protected readonly statusVariant = dossierStatusVariant;
  protected readonly documentStatusVariant = documentStatusVariant;
  protected readonly isOfflineDossierDetail = isOfflineDossierDetail;
  protected readonly fileIcon = fileIcon;
  protected readonly formatBytes = formatBytes;

  protected readonly dossier = signal<Dossier | OfflineDossier | null>(null);
  protected readonly client = signal<Client | null>(null);
  protected readonly vehicle = signal<Vehicle | null>(null);
  /** Frozen étapes embedded on the loaded dossier (etapes_snapshot) — see DossierResource. */
  protected readonly processTemplate = computed(() => this.dossier()?.processTemplate ?? null);
  protected readonly documentTypes = signal<Map<number, DocumentType>>(new Map());
  protected readonly loading = signal(true);
  protected readonly working = signal(false);

  /** Bloc 3 PWA — true once a load falls back to the last known snapshot after a network failure. */
  protected readonly offlineMode = signal(false);
  protected readonly offlineSyncedAt = signal<Date | null>(null);
  private currentDossierId: number | null = null;

  /** Concurrent-edit detection — see reloadAfterRemoteUpdate() below. */
  private readonly remoteUpdate = inject(RemoteUpdateWatcherService).watch(this.destroyRef);
  protected readonly remoteUpdateAvailable = this.remoteUpdate.remoteUpdateAvailable;

  /** Bloc 4 PWA — true while a queued self-assignment for this dossier hasn't synced yet. */
  protected readonly hasPendingAssign = computed(() => {
    const dossier = this.dossier();
    return !!dossier && this.queue.pendingForDossier(dossier.id).some((a) => a.type === 'assignToMe');
  });

  /** Actions excluded from Bloc 4's queue (advance/cancel/reject/delete/upload/browse-library) — genuinely blocked, not deferred, whenever offline right now. */
  protected readonly writeBlocked = computed(() => this.offlineMode() || !this.networkStatus.online());

  protected readonly fileControls = new Map<number, FormControl<FileUploadValue | null>>();
  /** Optional expiry date typed by staff before validating a document (widget "Rappel de renouvellement"). */
  protected readonly expirationControls = new Map<number, FormControl<string>>();

  /** "Choisir un fichier existant" (plan Bloc 3) — picker state, scoped to whichever document slot triggered it. */
  protected readonly pickerOpen = signal(false);
  protected readonly pickerFiles = signal<Fichier[]>([]);
  protected readonly pickerMeta = signal<PaginationMeta | null>(null);
  protected readonly pickerLoading = signal(false);
  protected readonly pickerSearch = signal('');
  private pickerTarget: DossierDocument | null = null;

  // Aperçu image/PDF d'une pièce déjà attachée — même pattern que
  // FichierListComponent.openPreview() (bibliothèque de fichiers), préfixé
  // filePreview* pour ne pas entrer en collision avec d'autres aperçus futurs
  // sur cet écran déjà dense (client/véhicule).
  protected readonly filePreviewOpen = signal(false);
  protected readonly filePreviewLoading = signal(false);
  protected readonly filePreviewFichier = signal<Fichier | null>(null);
  protected readonly filePreviewMediaLoading = signal(false);
  protected readonly filePreviewMediaUrl = signal<string | SafeResourceUrl | null>(null);
  private filePreviewObjectUrl: string | null = null;
  protected readonly filePreviewKind = computed<'image' | 'pdf' | null>(() => {
    const mime = this.filePreviewFichier()?.mimeType;
    if (!mime) return null;
    if (mime.startsWith('image/')) return 'image';
    if (mime === 'application/pdf') return 'pdf';
    return null;
  });

  /** Admin-only "Aller à cette étape" selector — null means "not yet touched", falls back to defaultEtapeCode(). */
  protected readonly selectedEtapeCode = signal<string | null>(null);

  ngOnInit(): void {
    this.documentTypeService.list({ per_page: 100 }).subscribe((response) => {
      this.documentTypes.set(new Map(response.data.map((dt) => [dt.id, dt])));
    });

    this.route.paramMap.subscribe((params) => {
      const id = Number(params.get('id'));
      this.load(id);
    });

    // Bloc 4 PWA — a queued action synced while this dossier was on screen: reload so
    // the workflow state reflects it instead of staying on the pre-sync snapshot.
    this.queue.syncCompleted$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(({ dossierId }) => {
      if (dossierId === this.currentDossierId) {
        this.load(dossierId);
      }
    });
  }

  /** Bloc I — remembers the Historique box's internal scroll position for up to 10 minutes. */
  ngOnDestroy(): void {
    if (this.currentDossierId !== null && this.historyListRef) {
      this.scrollMemory.save(this.historyScrollKey(this.currentDossierId), this.historyListRef.nativeElement.scrollTop);
    }
    this.revokeFilePreviewMediaUrl();
  }

  private historyScrollKey(id: number): string {
    return `dossier-detail-history:${id}`;
  }

  protected statusLabel(status: string): string {
    return DOSSIER_STATUS_LABELS[status as keyof typeof DOSSIER_STATUS_LABELS]?.label ?? status;
  }

  protected documentStatusLabel(status: string): string {
    return DOCUMENT_STATUS_LABELS[status as keyof typeof DOCUMENT_STATUS_LABELS]?.label ?? status;
  }

  protected documentTypeLabel(documentTypeId: number): string {
    return this.documentTypes().get(documentTypeId)?.label ?? `#${documentTypeId}`;
  }

  /** Bloc 4 PWA — true while a queued action (validate/reject/detach/attach) for this exact document hasn't synced yet. */
  protected hasPendingForDocument(documentId: number): boolean {
    const dossier = this.dossier();
    return !!dossier && this.queue.hasPendingForDocument(dossier.id, documentId);
  }

  protected fileControlFor(documentId: number): FormControl<FileUploadValue | null> {
    return this.fileControls.get(documentId)!;
  }

  protected expirationControlFor(documentId: number): FormControl<string> {
    return this.expirationControls.get(documentId)!;
  }

  /** ds-process-stepper input — combines stepState()/stepEvent() into the view-ready shape the shared component renders (vertical layout here; see dossier-view.component.ts for the portail's horizontal use). */
  protected readonly processSteps = computed<ProcessStepView[]>(() => {
    const template = this.processTemplate();
    if (!template) {
      return [];
    }
    return template.etapes.map((step, i) => {
      const state = this.stepState(step, i);
      const event = this.stepEvent(step, i);
      let meta: string | undefined;
      let auteurId: number | null | undefined;
      let auteurName: string | undefined;
      if (state === 'done' && event) {
        meta = this.datePipe.transform(event.createdAt, 'd MMM') ?? undefined;
        auteurId = event.auteurId;
        auteurName = event.auteur || undefined;
      } else if (state === 'current' && event) {
        meta = `En cours depuis le ${this.datePipe.transform(event.createdAt, 'd MMM')}`;
      } else if (state === 'cancelled') {
        meta = 'Non atteinte — dossier annulé';
      } else {
        meta = 'À venir';
      }
      return { label: step.label, state, meta, auteurId, auteurName };
    });
  });

  /** Bloc 3 — étape-agnostic requirements only count at finalisation (last step), mirroring
   * DossierWorkflowController::ensureRequiredDocumentsProvided(). Reads each document's own
   * frozen obligatoire/etapeCode (set once at creation) rather than the template's live
   * documentsRequis — a requirement added to the template afterward must not retroactively
   * flag this dossier as missing something it was never asked to provide. */
  protected readonly missingRequiredDocuments = computed<string[]>(() => {
    const dossier = this.dossier();
    const template = this.processTemplate();
    if (!dossier || !template) return [];

    const steps = [...template.etapes].sort((a, b) => a.ordre - b.ordre);
    const currentIndex = steps.findIndex((s) => s.code === dossier.etapeCourante);
    const isFinalizing = currentIndex === -1 || currentIndex === steps.length - 1;

    const required = dossier.documents.filter(
      (d) => d.obligatoire && (d.etapeCode === dossier.etapeCourante || (isFinalizing && !d.etapeCode))
    );

    return required.filter((d) => d.statut !== DocumentStatus.Valide).map((d) => this.documentTypeLabel(d.documentTypeId));
  });

  /** Admin étape-picker's effective value: whatever was last chosen, or the dossier's current étape until then. */
  protected readonly defaultEtapeCode = computed(() => this.selectedEtapeCode() ?? this.dossier()?.etapeCourante ?? '');

  /** Step state for the process tracker — derived from etapeCourante's position in the template, not stored separately. */
  protected stepState(step: DossierStep, index: number): ProcessStepView['state'] {
    const dossier = this.dossier();
    const template = this.processTemplate();
    if (!dossier || !template) {
      return 'upcoming';
    }
    const currentIndex = template.etapes.findIndex((s) => s.code === dossier.etapeCourante);

    if (dossier.statut === 'annule' || dossier.statut === 'rejete') {
      return index <= currentIndex ? 'done' : 'cancelled';
    }
    if (dossier.statut === 'finalise') {
      return 'done';
    }
    if (index < currentIndex) {
      return 'done';
    }
    if (index === currentIndex) {
      return 'current';
    }
    return 'upcoming';
  }

/** Reached-on event for a step: the creation event for the first step, otherwise the matching "etape" event, if the dossier has already reached it. */
  protected stepEvent(step: DossierStep, index: number): { createdAt: string; auteur: string; auteurId?: number | null } | null {
    const dossier = this.dossier();
    if (!dossier) {
      return null;
    }
    if (index === 0) {
      const creation = dossier.historique.find((e) => e.type === 'creation');
      return creation ?? { createdAt: dossier.dateCreation, auteur: '' };
    }
    return [...dossier.historique].reverse().find((e) => e.type === 'etape' && e.libelle.includes(step.label)) ?? null;
  }

  protected advance(): void {
    if (this.blockIfOffline()) {
      return;
    }
    const dossier = this.dossier();
    if (!dossier) {
      return;
    }
    this.working.set(true);
    this.workflowService.advance(dossier.id, dossier.updatedAt).subscribe({
      next: (updated) => {
        this.applyUpdatedDossier(updated);
        this.notifications.success('Dossier avancé.');
      },
      error: (err) => {
        this.working.set(false);
        this.notifications.error(
          isNetworkFailure(err) ? 'Hors-ligne — cette action ne peut pas être mise en file d\'attente.' : (err.error?.message ?? "Impossible d'avancer ce dossier.")
        );
      },
    });
  }

  /**
   * Bloc 4 PWA — one of the 5 actions confirmed safe to queue offline. Always attempts the
   * live call first (network() can be stale — e.g. connectivity dropped mid-session without
   * a reload); only enqueues if that live attempt itself fails at the network level, so the
   * queue is a fallback for a real failure rather than a shortcut taken on a guess.
   */
  protected assignToMe(): void {
    const dossier = this.dossier();
    const me = this.authService.currentUser;
    if (!dossier || !me) {
      return;
    }
    if (!this.networkStatus.online()) {
      void this.queue.enqueue('assignToMe', dossier.id, { assigneeId: me.id });
      return;
    }
    this.working.set(true);
    this.workflowService.assign(dossier.id, me.id, dossier.updatedAt).subscribe({
      next: (updated) => {
        this.applyUpdatedDossier(updated);
        this.notifications.success('Dossier assigné.');
      },
      error: (err) => {
        this.working.set(false);
        if (isNetworkFailure(err)) {
          void this.queue.enqueue('assignToMe', dossier.id, { assigneeId: me.id });
        } else {
          this.notifications.error("Impossible d'assigner ce dossier.");
        }
      },
    });
  }

  protected cancelDossier(): void {
    if (this.blockIfOffline()) {
      return;
    }
    const dossier = this.dossier();
    if (!dossier) {
      return;
    }
    this.confirmDialog
      .confirm({ title: 'Annuler le dossier', message: 'Annuler ce dossier ?', danger: true })
      .subscribe((confirmed) => {
        if (!confirmed) return;
        this.working.set(true);
        this.workflowService.cancel(dossier.id, dossier.updatedAt).subscribe({
          next: (updated) => {
            this.applyUpdatedDossier(updated);
            this.notifications.success('Dossier annulé.');
          },
          error: (err) => {
            this.working.set(false);
            this.notifications.error(isNetworkFailure(err) ? 'Hors-ligne — cette action ne peut pas être mise en file d\'attente.' : "Impossible d'annuler ce dossier.");
          },
        });
      });
  }

  protected rejectDossier(): void {
    if (this.blockIfOffline()) {
      return;
    }
    const dossier = this.dossier();
    if (!dossier) {
      return;
    }
    const motif = window.prompt('Motif du rejet (obligatoire) :');
    if (!motif) {
      return;
    }
    this.working.set(true);
    this.workflowService.reject(dossier.id, motif, dossier.updatedAt).subscribe({
      next: (updated) => {
        this.applyUpdatedDossier(updated);
        this.notifications.success('Dossier rejeté.');
      },
      error: (err) => {
        this.working.set(false);
        this.notifications.error(isNetworkFailure(err) ? 'Hors-ligne — cette action ne peut pas être mise en file d\'attente.' : 'Impossible de rejeter ce dossier.');
      },
    });
  }

  protected onEtapeSelectionChange(code: string): void {
    this.selectedEtapeCode.set(code);
  }

  /**
   * Admin-only — jumps directly to any étape (forward, backward, or the current one on a
   * closed dossier, which reopens it). Server-side gated by hasFullAccess(); the button
   * driving this is only rendered for authService.isFullAccess in the template, this is
   * defense in depth, not the actual authorization boundary.
   */
  protected goToEtape(): void {
    if (this.blockIfOffline()) {
      return;
    }
    const dossier = this.dossier();
    const etapeCode = this.defaultEtapeCode();
    if (!dossier || !etapeCode) {
      return;
    }
    const step = this.processTemplate()?.etapes.find((s) => s.code === etapeCode);
    this.confirmDialog
      .confirm({
        title: "Changer l'étape",
        message: `Aller directement à l'étape « ${step?.label ?? etapeCode} » ?`,
        danger: false,
      })
      .subscribe((confirmed) => {
        if (!confirmed) return;
        this.working.set(true);
        this.workflowService.setEtape(dossier.id, etapeCode, dossier.updatedAt).subscribe({
          next: (updated) => {
            this.selectedEtapeCode.set(null);
            this.applyUpdatedDossier(updated);
            this.notifications.success('Étape mise à jour.');
          },
          error: (err) => {
            this.working.set(false);
            this.notifications.error(
              isNetworkFailure(err) ? "Hors-ligne — cette action ne peut pas être mise en file d'attente." : "Impossible de changer l'étape de ce dossier."
            );
          },
        });
      });
  }

  protected deleteDossier(): void {
    if (this.blockIfOffline()) {
      return;
    }
    const dossier = this.dossier();
    if (!dossier) {
      return;
    }
    this.confirmDialog
      .confirm({
        title: 'Supprimer le dossier',
        message: `Supprimer le dossier "${dossier.reference}" ?`,
        danger: true,
      })
      .subscribe((confirmed) => {
        if (!confirmed) return;
        const svc = this.dossierService;
        this.router.navigate(['/dossiers']);
        this.deferredDelete.scheduleDeletion({
          key: `dossiers:${dossier.id}`,
          message: `Dossier ${dossier.reference} supprimé.`,
          delete$: () => svc.delete(dossier.id),
          onUndo: () => this.router.navigate(['/dossiers', dossier.id]),
          onError: (err) => {
            this.notifications.error(isNetworkFailure(err) ? 'Hors-ligne — cette action ne peut pas être mise en file d\'attente.' : 'Impossible de supprimer ce dossier.');
          },
        });
      });
  }

  protected uploadDocument(doc: DossierDocument): void {
    if (this.blockIfOffline()) {
      return;
    }
    const dossier = this.dossier();
    const value = this.fileControlFor(doc.id).value;
    if (!dossier || !value) {
      return;
    }
    this.working.set(true);
    this.workflowService.uploadDocument(dossier.id, doc.id, value.file).subscribe({
      next: () => {
        this.notifications.success('Document déposé.');
        this.load(dossier.id);
      },
      error: (err) => {
        this.working.set(false);
        this.notifications.error(isNetworkFailure(err) ? "Hors-ligne — l'envoi d'un nouveau fichier n'est pas possible sans connexion." : "Impossible d'ajouter cette pièce.");
      },
    });
  }

  /** Opens the picker pre-filtered to this dossier's own client — the "plus probables à réutiliser" preselection (plan Bloc 3). */
  protected openPicker(doc: DossierDocument): void {
    if (this.blockIfOffline()) {
      return;
    }
    const dossier = this.dossier();
    if (!dossier) {
      return;
    }
    this.pickerTarget = doc;
    this.pickerSearch.set('');
    this.pickerOpen.set(true);
    this.loadPickerFiles(1);
  }

  protected closePicker(): void {
    this.pickerOpen.set(false);
    this.pickerTarget = null;
  }

  /** Aperçu d'une pièce déjà attachée — même enchaînement que FichierListComponent.openPreview() : métadonnées d'abord, puis le blob si un aperçu s'applique. */
  protected openFilePreview(doc: DossierDocument): void {
    if (!doc.fichierId) {
      return;
    }
    this.filePreviewOpen.set(true);
    this.filePreviewLoading.set(true);
    this.revokeFilePreviewMediaUrl();
    this.fichierService.get(doc.fichierId).subscribe((full) => {
      this.filePreviewFichier.set(full);
      this.filePreviewLoading.set(false);
      if (this.filePreviewKind() !== null) {
        this.filePreviewMediaLoading.set(true);
        this.fichierService.fetchBlob(full.id).subscribe({
          next: (blob) => {
            const objectUrl = URL.createObjectURL(blob);
            this.filePreviewObjectUrl = objectUrl;
            this.filePreviewMediaUrl.set(this.filePreviewKind() === 'pdf' ? this.sanitizer.bypassSecurityTrustResourceUrl(objectUrl) : objectUrl);
            this.filePreviewMediaLoading.set(false);
          },
          error: () => this.filePreviewMediaLoading.set(false),
        });
      }
    });
  }

  protected closeFilePreview(): void {
    this.filePreviewOpen.set(false);
    this.filePreviewFichier.set(null);
    this.revokeFilePreviewMediaUrl();
  }

  protected downloadPreviewFile(fichier: Fichier): void {
    this.fichierService.fetchBlob(fichier.id).subscribe((blob) => downloadBlob(blob, fichier.nomOriginal));
  }

  private revokeFilePreviewMediaUrl(): void {
    if (this.filePreviewObjectUrl) {
      URL.revokeObjectURL(this.filePreviewObjectUrl);
      this.filePreviewObjectUrl = null;
    }
    this.filePreviewMediaUrl.set(null);
    this.filePreviewMediaLoading.set(false);
  }

  protected onPickerSearch(value: string): void {
    this.pickerSearch.set(value);
    this.loadPickerFiles(1);
  }

  protected onPickerPageChange(page: number): void {
    this.loadPickerFiles(page);
  }

  /**
   * Bloc 4 PWA — queueable. In practice only reachable offline in the narrow window where the
   * picker was already open (loaded while still online) and connectivity drops before the user
   * clicks a result — openPicker() itself still blocks opening the picker offline, since
   * browsing the library needs a live search.
   */
  protected onFilePicked(fichier: Fichier): void {
    const dossier = this.dossier();
    const doc = this.pickerTarget;
    if (!dossier || !doc) {
      return;
    }
    if (!this.networkStatus.online()) {
      void this.queue.enqueue('attachDocument', dossier.id, { documentId: doc.id, fichierId: fichier.id });
      this.closePicker();
      return;
    }
    this.working.set(true);
    this.workflowService.attachDocument(dossier.id, doc.id, fichier.id).subscribe({
      next: () => {
        this.notifications.success('Fichier attaché depuis la bibliothèque.');
        this.closePicker();
        this.load(dossier.id);
      },
      error: (err) => {
        this.working.set(false);
        if (isNetworkFailure(err)) {
          void this.queue.enqueue('attachDocument', dossier.id, { documentId: doc.id, fichierId: fichier.id });
          this.closePicker();
        } else {
          this.notifications.error("Impossible d'attacher ce fichier.");
        }
      },
    });
  }

  /**
   * Removes only the Fichier↔document link — the underlying library file is
   * untouched and stays available elsewhere (plan Bloc 4's DEFAULT action on
   * a dossier; permanent deletion is only possible from the library screen).
   */
  /** Bloc 4 PWA — queueable: unlinking an already-attached file needs no new data, only server confirmation. */
  protected detachDocument(doc: DossierDocument): void {
    const dossier = this.dossier();
    if (!dossier) {
      return;
    }
    this.confirmDialog
      .confirm({
        title: 'Détacher le fichier',
        message:
          'Retirer ce fichier de cette pièce ? Le fichier reste disponible dans la bibliothèque et sur les autres dossiers qui l\'utilisent.',
      })
      .subscribe((confirmed) => {
        if (!confirmed) return;
        if (!this.networkStatus.online()) {
          void this.queue.enqueue('detachDocument', dossier.id, { documentId: doc.id });
          return;
        }
        this.working.set(true);
        this.workflowService.detachDocument(dossier.id, doc.id).subscribe({
          next: () => {
            this.notifications.success('Fichier détaché.');
            this.load(dossier.id);
          },
          error: (err) => {
            this.working.set(false);
            if (isNetworkFailure(err)) {
              void this.queue.enqueue('detachDocument', dossier.id, { documentId: doc.id });
            } else {
              this.notifications.error('Impossible de détacher ce fichier.');
            }
          },
        });
      });
  }

  private loadPickerFiles(page: number): void {
    const dossier = this.dossier();
    if (!dossier) {
      return;
    }
    this.pickerLoading.set(true);
    this.fichierService
      .list({ client_id: dossier.clientId, search: this.pickerSearch(), page })
      .subscribe((response) => {
        this.pickerFiles.set(response.data);
        this.pickerMeta.set(response.meta);
        this.pickerLoading.set(false);
      });
  }

  /** Bloc 4 PWA — queueable: validating/rejecting a document already on the server needs no new upload. */
  protected validateDocument(doc: DossierDocument, statut: DocumentStatus.Valide | DocumentStatus.Rejete): void {
    const dossier = this.dossier();
    if (!dossier) {
      return;
    }
    const commentaire =
      statut === DocumentStatus.Rejete ? (window.prompt('Motif du rejet (optionnel) :') ?? undefined) : undefined;
    const dateExpiration =
      statut === DocumentStatus.Valide ? this.expirationControls.get(doc.id)?.value || undefined : undefined;

    if (!this.networkStatus.online()) {
      void this.queue.enqueue('validateDocument', dossier.id, { documentId: doc.id, statut, commentaire, dateExpiration });
      return;
    }

    this.working.set(true);
    this.workflowService.validateDocument(dossier.id, doc.id, statut, commentaire, dateExpiration).subscribe({
      next: () => {
        this.notifications.success(statut === DocumentStatus.Valide ? 'Document validé.' : 'Document rejeté.');
        this.load(dossier.id);
      },
      error: (err) => {
        this.working.set(false);
        if (isNetworkFailure(err)) {
          void this.queue.enqueue('validateDocument', dossier.id, { documentId: doc.id, statut, commentaire, dateExpiration });
        } else {
          this.notifications.error('Impossible de traiter cette pièce.');
        }
      },
    });
  }

  protected onDossierUpdated(updated: Dossier): void {
    this.applyUpdatedDossier(updated);
  }

  private applyUpdatedDossier(updated: Dossier): void {
    this.dossier.set(updated);
    this.setupFileControls(updated.documents);
    this.working.set(false);
    this.saveOfflineSnapshot(updated);
  }

  /**
   * Bloc 3/4 PWA — explicit message rather than a silent failure. Checks real-time
   * connectivity (not just `offlineMode`, which only reflects whether the last full-page
   * *load* fell back to a snapshot) — a session that loaded live and then lost connectivity
   * without a reload would otherwise leave these buttons looking enabled.
   */
  protected blockIfOffline(): boolean {
    if (this.writeBlocked()) {
      this.notifications.error('Action indisponible hors-ligne — reconnectez-vous pour effectuer cette action.');
    }
    return this.writeBlocked();
  }

  private load(id: number): void {
    this.loading.set(true);
    this.currentDossierId = id;
    this.dossierService.get(id).subscribe({
      next: (dossier) => {
        this.dossier.set(dossier);
        this.loading.set(false);
        this.working.set(false);
        this.offlineMode.set(false);
        this.setupFileControls(dossier.documents);
        this.restoreHistoryScroll(id);
        this.remoteUpdate.start(() => this.dossierService.getUpdatedAt(id), dossier.updatedAt);
        this.clientService.get(dossier.clientId, { skipErrorHandling: true }).subscribe({
          next: (c) => {
            this.client.set(c);
            this.saveOfflineSnapshot(dossier);
          },
          error: () => {},
        });
        this.vehicleService.get(dossier.vehicleId, { skipErrorHandling: true }).subscribe({
          next: (v) => {
            this.vehicle.set(v);
            this.saveOfflineSnapshot(dossier);
          },
          error: () => {},
        });
      },
      error: (err) => {
        this.loading.set(false);
        if (!isNetworkFailure(err)) {
          return;
        }
        const snapshot = this.offlineCache.get<DossierDetailSnapshot>(this.offlineCacheKey(id));
        if (!snapshot) {
          return;
        }
        this.dossier.set(snapshot.data.dossier);
        this.client.set(snapshot.data.client);
        this.vehicle.set(snapshot.data.vehicle);
        this.setupFileControls(snapshot.data.dossier.documents);
        this.offlineMode.set(true);
        this.offlineSyncedAt.set(snapshot.syncedAt);
        this.restoreHistoryScroll(id);
      },
    });
  }

  /** "Actualiser" button on the refresh-toast — reloads the dossier and dismisses the toast. Never automatic. */
  protected reloadAfterRemoteUpdate(): void {
    this.remoteUpdate.dismiss();
    if (this.currentDossierId !== null) {
      this.load(this.currentDossierId);
    }
  }

  /** ✕ dismiss on the refresh-toast — hides it without reloading, so an in-progress edit isn't interrupted. */
  protected dismissRemoteUpdate(): void {
    this.remoteUpdate.dismiss();
  }

  private restoreHistoryScroll(id: number): void {
    const savedScrollTop = this.scrollMemory.restore(this.historyScrollKey(id));
    if (savedScrollTop === null) {
      return;
    }
    setTimeout(() => {
      if (this.historyListRef) {
        this.historyListRef.nativeElement.scrollTop = savedScrollTop;
      }
    });
  }

  /** Re-saved after every side-fetch (client/vehicle) resolves — cheap, and guarantees the snapshot used if a later fetch fails is as complete as what was actually shown on screen. processTemplate is no longer a separate field: it's embedded (frozen) on `dossier` itself. */
  private saveOfflineSnapshot(dossier: Dossier): void {
    if (dossier.id !== this.currentDossierId) {
      return;
    }
    this.offlineCache.save<DossierDetailSnapshot>(this.offlineCacheKey(dossier.id), {
      dossier: redactDossierFinancials(dossier),
      client: this.client(),
      vehicle: this.vehicle(),
    });
  }

  private offlineCacheKey(id: number): string {
    return `dossier-detail:${id}`;
  }

  private setupFileControls(documents: DossierDocument[]): void {
    this.fileControls.clear();
    this.expirationControls.clear();
    documents.forEach((doc) => {
      this.fileControls.set(doc.id, new FormControl<FileUploadValue | null>(null));
      this.expirationControls.set(doc.id, new FormControl<string>(doc.dateExpiration ?? '', { nonNullable: true }));
    });
  }
}

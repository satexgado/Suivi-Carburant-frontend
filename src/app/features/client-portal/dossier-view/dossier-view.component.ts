import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  EmptyStateComponent,
  FileUploadComponent,
  FileUploadValue,
  HelpTooltipComponent,
  FilePickerDrawerComponent,
} from '../../../shared';
import { PortalDossierService } from '../data/portal-dossier.service';
import { PortalFichierService } from '../data/portal-fichier.service';
import { PortalAgenceService, AgenceContact } from '../data/portal-agence.service';
import { NotificationService } from '../../../core/services/notification.service';
import { ConfirmDialogService } from '../../../shared/ui/confirm-dialog/confirm-dialog.service';
import { Dossier, DossierDocument, DossierEvent, DocumentStatus, DossierStatus } from '../../../core/models/dossier/dossier.model';
import { Fichier } from '../../../core/models/fichier/fichier.model';
import { PaginationMeta } from '../../../core/models/common/pagination.model';
import { DOCUMENT_STATUS_LABELS } from '../../../core/config/route-data.types';
import { documentStatusVariant } from '../../../core/utils/status-variant.util';
import { portalStatusLabel, portalStatusVariant } from '../portal-status.util';
import { estimateRemainingDays } from '../portal-estimate.util';
import { formatFcfa } from '../../../core/utils/currency.util';
import { DsCardComponent } from '../../../design-system/ui/ds-card/ds-card.component';
import { DsBadgeComponent } from '../../../design-system/ui/ds-badge/ds-badge.component';
import { DsProcessStepperComponent, ProcessStepView } from '../../../design-system/ui/ds-process-stepper/ds-process-stepper.component';
import { FacturationCardComponent } from '../../dossiers/detail/facturation-card/facturation-card.component';

@Component({
  selector: 'app-portal-dossier-view',
  imports: [
    FileUploadComponent,
    ReactiveFormsModule,
    DatePipe,
    RouterLink,
    DsCardComponent,
    DsBadgeComponent,
    DsProcessStepperComponent,
    EmptyStateComponent,
    HelpTooltipComponent,
    FacturationCardComponent,
    FilePickerDrawerComponent,
  ],
  providers: [DatePipe],
  templateUrl: './dossier-view.component.html',
  styleUrl: './dossier-view.component.scss',
})
export class DossierViewComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly portalDossierService = inject(PortalDossierService);
  private readonly portalFichierService = inject(PortalFichierService);
  private readonly portalAgenceService = inject(PortalAgenceService);
  private readonly notifications = inject(NotificationService);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly datePipe = inject(DatePipe);

  protected readonly DocumentStatus = DocumentStatus;
  protected readonly DossierStatus = DossierStatus;
  protected readonly statusVariant = portalStatusVariant;
  protected readonly documentStatusVariant = documentStatusVariant;
  protected readonly formatFcfa = formatFcfa;

  protected readonly dossier = signal<Dossier | null>(null);
  protected readonly loading = signal(true);
  protected readonly working = signal(false);

  protected readonly agence = signal<AgenceContact | null>(null);
  private readonly avgByTemplate = signal<Map<number, number>>(new Map());

  /** Widget "Estimation du délai restant" — null for terminal statuses. */
  protected readonly remainingDays = computed(() => {
    const dossier = this.dossier();
    return dossier ? estimateRemainingDays(dossier, this.avgByTemplate().get(dossier.processTemplateId)) : null;
  });

  /** "Peugeot 308" — marque+modèle only, no plate, for the hero card's subtitle line. */
  protected readonly vehicleLabel = computed(() => {
    const vehicle = this.dossier()?.vehicle;
    return vehicle ? `${vehicle.marque} ${vehicle.modele}` : '';
  });

  /** Hero info-row hint — the current step's own label, e.g. "Validation préfecture". Null once the dossier reaches a terminal state (nothing "in progress" left to describe). */
  protected readonly currentStepHint = computed(() => this.processSteps().find((s) => s.state === 'current')?.label ?? null);

  /**
   * ds-process-stepper input (horizontal layout) — same state vocabulary as the
   * back-office's dossier-detail.component.ts (done/current/upcoming/cancelled),
   * derived from etapeCourante's position instead of a stored per-step status.
   */
  protected readonly processSteps = computed<ProcessStepView[]>(() => {
    const dossier = this.dossier();
    const etapes = dossier?.processTemplate?.etapes ?? [];
    if (!dossier || etapes.length === 0) {
      return [];
    }
    const currentIndex = etapes.findIndex((s) => s.code === dossier.etapeCourante);

    return etapes.map((step, index) => {
      let state: ProcessStepView['state'];
      if (dossier.statut === DossierStatus.Annule || dossier.statut === DossierStatus.Rejete) {
        state = index <= currentIndex ? 'done' : 'cancelled';
      } else if (dossier.statut === DossierStatus.Finalise) {
        state = 'done';
      } else if (index < currentIndex) {
        state = 'done';
      } else if (index === currentIndex) {
        state = 'current';
      } else {
        state = 'upcoming';
      }

      const event =
        index === 0
          ? dossier.historique.find((e) => e.type === 'creation') ?? { createdAt: dossier.dateCreation, auteur: '' }
          : [...dossier.historique].reverse().find((e) => e.type === 'etape' && e.libelle.includes(step.label));

      let meta: string;
      if (state === 'done' && event) {
        meta = `${this.datePipe.transform(event.createdAt, 'd MMM')}${event.auteur ? ' · ' + event.auteur : ''}`;
      } else if (state === 'current' && event) {
        meta = `En cours depuis le ${this.datePipe.transform(event.createdAt, 'd MMM')}`;
      } else if (state === 'cancelled') {
        meta = 'Non atteinte — dossier annulé';
      } else {
        meta = 'À venir';
      }

      return { label: step.label, state, meta };
    });
  });

  /** WhatsApp deep link with the dossier reference pre-filled — null when not configured. */
  protected readonly whatsappHref = computed(() => {
    const number = this.agence()?.whatsapp?.replace(/\D/g, '');
    const dossier = this.dossier();
    if (!number || !dossier) {
      return null;
    }
    const text = encodeURIComponent(`Bonjour, je vous contacte au sujet de mon dossier ${dossier.reference}.`);
    return `https://wa.me/${number}?text=${text}`;
  });

  protected readonly fileControls = new Map<number, FormControl<FileUploadValue | null>>();

  /** "Choisir un fichier existant" (plan Bloc 3) — the portal picker is already scoped server-side to this client's own files. */
  protected readonly pickerOpen = signal(false);
  protected readonly pickerFiles = signal<Fichier[]>([]);
  protected readonly pickerMeta = signal<PaginationMeta | null>(null);
  protected readonly pickerLoading = signal(false);
  protected readonly pickerSearch = signal('');
  private pickerTarget: DossierDocument | null = null;

  ngOnInit(): void {
    this.route.paramMap.subscribe((params) => {
      const id = Number(params.get('id'));
      this.load(id);
    });
    this.portalAgenceService.get().subscribe((contact) => this.agence.set(contact));
    this.portalDossierService.averageDurations().subscribe((response) => {
      this.avgByTemplate.set(new Map(response.data.map((d) => [d.processTemplateId, d.avgDays])));
    });
  }

  protected statusLabel(status: DossierStatus): string {
    return portalStatusLabel(status);
  }

  protected documentStatusLabel(status: string): string {
    return DOCUMENT_STATUS_LABELS[status as keyof typeof DOCUMENT_STATUS_LABELS]?.label ?? status;
  }

  /** Plain (non-circled) icon for the compact document row — rejected documents get their own alert-bar treatment instead, see the template. */
  protected documentRowIcon(statut: DocumentStatus): string {
    switch (statut) {
      case DocumentStatus.Valide:
        return 'fas fa-check';
      case DocumentStatus.EnAttente:
        return 'fas fa-hourglass-half';
      default:
        return 'fas fa-clock';
    }
  }

  /**
   * Icon + color tone for one "Fil de suivi" timeline entry, keyed off historique.type
   * (see DossierWorkflowController/PortalDossierController/DossierDocumentController on the
   * backend for the full set of values actually recorded). 'document_validation' covers both
   * outcomes (validé/rejeté) with no separate field to distinguish them, so libelle — the exact
   * text DossierDocumentController::validateDocument() writes ("Document rejeté : ...") — is the
   * only signal available client-side.
   */
  protected historyEventIcon(event: Pick<DossierEvent, 'type' | 'libelle'>): string {
    switch (event.type) {
      case 'rejet':
      case 'annulation':
        return 'fas fa-times';
      case 'etape':
      case 'finalisation':
        return 'fas fa-paper-plane';
      case 'document_validation':
        return this.isRejectionEvent(event) ? 'fas fa-times' : 'fas fa-check';
      case 'document_upload':
      case 'document_attach':
        return 'fas fa-upload';
      case 'document_detach':
        return 'fas fa-unlink';
      case 'assignation':
      case 'desassignation':
      case 'reassignation':
        return 'fas fa-user';
      case 'creation':
        return 'fas fa-folder';
      default:
        return 'fas fa-info-circle';
    }
  }

  protected historyEventTone(event: Pick<DossierEvent, 'type' | 'libelle'>): 'danger' | 'accent' | 'success' | 'neutral' {
    switch (event.type) {
      case 'rejet':
      case 'annulation':
        return 'danger';
      case 'etape':
      case 'finalisation':
        return 'accent';
      case 'document_validation':
        return this.isRejectionEvent(event) ? 'danger' : 'success';
      default:
        return 'neutral';
    }
  }

  private isRejectionEvent(event: Pick<DossierEvent, 'type' | 'libelle'>): boolean {
    return event.libelle.startsWith('Document rejeté');
  }

  protected fileControlFor(documentId: number): FormControl<FileUploadValue | null> {
    return this.fileControls.get(documentId)!;
  }

  protected uploadDocument(doc: DossierDocument): void {
    const dossier = this.dossier();
    const value = this.fileControlFor(doc.id).value;
    if (!dossier || !value) {
      return;
    }
    this.working.set(true);
    this.portalDossierService.uploadDocument(dossier.id, doc.id, value.file).subscribe({
      next: () => {
        this.notifications.success('Document déposé.');
        this.load(dossier.id);
      },
      error: () => {
        this.working.set(false);
        this.notifications.error('Impossible de téléverser ce document.');
      },
    });
  }

  protected openPicker(doc: DossierDocument): void {
    this.pickerTarget = doc;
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
    const dossier = this.dossier();
    const doc = this.pickerTarget;
    if (!dossier || !doc) {
      return;
    }
    this.working.set(true);
    this.portalDossierService.attachDocument(dossier.id, doc.id, fichier.id).subscribe({
      next: () => {
        this.notifications.success('Fichier attaché depuis la bibliothèque.');
        this.closePicker();
        this.load(dossier.id);
      },
      error: (err) => {
        this.working.set(false);
        this.notifications.error(err?.error?.message ?? "Impossible d'attacher ce fichier.");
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

  protected cancelDossier(): void {
    const dossier = this.dossier();
    if (!dossier) {
      return;
    }
    this.confirmDialog
      .confirm({
        title: 'Annuler la demande',
        message: 'Annuler cette demande ? Cette action est irréversible.',
        danger: true,
      })
      .subscribe((confirmed) => {
        if (!confirmed) return;
        this.working.set(true);
        this.portalDossierService.cancel(dossier.id).subscribe({
          next: () => {
            this.working.set(false);
            this.notifications.success('Demande annulée.');
            this.router.navigate(['/portal/dossiers']);
          },
          error: (err) => {
            this.working.set(false);
            this.notifications.error(err?.error?.message ?? 'Impossible d\'annuler cette demande.');
          },
        });
      });
  }

  private load(id: number): void {
    this.loading.set(true);
    this.portalDossierService.get(id).subscribe({
      next: (dossier) => {
        this.dossier.set(dossier);
        this.loading.set(false);
        this.working.set(false);
        this.setupFileControls(dossier.documents);
      },
      error: () => {
        this.loading.set(false);
        this.notifications.error('Impossible de charger ce dossier.');
      },
    });
  }

  private setupFileControls(documents: DossierDocument[]): void {
    this.fileControls.clear();
    documents.forEach((doc) => this.fileControls.set(doc.id, new FormControl<FileUploadValue | null>(null)));
  }
}

import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { DatePipe } from '@angular/common';
import { DemandeCarburantService } from '../data/demande-carburant.service';
import { DecisionHooks, DemandeActionsService } from '../data/demande-actions.service';
import { DemandeNavState, DemandeNavigationService } from '../data/demande-navigation';
import { FichierService } from '../../fichiers/data/fichier.service';
import { DemandeCarburant, REJECTION_REASONS, RejectDemandePayload, StatutDemande, VALIDATION_REASONS, ValidateDemandePayload } from '../../../core/models/ravitaillement/demande-carburant.model';
import { AnomalyType } from '../../../core/models/ravitaillement/anomalie.model';
import { AuthService } from '../../../core/services/auth.service';
import { EntityPreviewService } from '../../../core/services/entity-preview.service';
import { Permission } from '../../../core/models/auth/permission.enum';
import { DsBadgeComponent, DsBadgeVariant } from '../../../design-system/ui/ds-badge/ds-badge.component';
import { DsDropdownMenuComponent } from '../../../design-system/ui/ds-dropdown-menu/ds-dropdown-menu.component';
import { RejectDemandeModalComponent } from '../../../shared/ui/reject-demande-modal/reject-demande-modal.component';
import { ValidateDemandeModalComponent } from '../../../shared/ui/validate-demande-modal/validate-demande-modal.component';
import { ImageLightboxComponent } from '../../../shared/ui/image-lightbox/image-lightbox.component';
import { DossierFiguresComponent } from '../dossier/dossier-figures/dossier-figures.component';
import { DossierAnomaliesComponent } from '../dossier/dossier-anomalies/dossier-anomalies.component';
import { DossierUnlinkedComponent } from '../dossier/dossier-unlinked/dossier-unlinked.component';
import { DossierIdentityComponent } from '../dossier/dossier-identity/dossier-identity.component';
import { DossierModificationsComponent } from '../dossier/dossier-modifications/dossier-modifications.component';
import { DossierDocumentsComponent } from '../dossier/dossier-documents/dossier-documents.component';
import { DossierActionBarComponent } from '../dossier/dossier-action-bar/dossier-action-bar.component';

/**
 * Detail page of a demande: the dossier (figures, anomalies, links, information, documents — the same bricks as the
 * Validation pane, see ../dossier) plus what only a full page has: breadcrumb, "N sur M" walk through the origin
 * list, the ⋮ menu and the sticky decision bar.
 */
@Component({
  selector: 'app-demande-detail',
  imports: [
    RouterLink,
    DatePipe,
    DsBadgeComponent,
    DsDropdownMenuComponent,
    RejectDemandeModalComponent,
    ValidateDemandeModalComponent,
    ImageLightboxComponent,
    DossierFiguresComponent,
    DossierAnomaliesComponent,
    DossierUnlinkedComponent,
    DossierIdentityComponent,
    DossierModificationsComponent,
    DossierDocumentsComponent,
    DossierActionBarComponent,
  ],
  templateUrl: './detail.component.html',
  styleUrl: './detail.component.scss',
})
export class DetailComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly demandeService = inject(DemandeCarburantService);
  private readonly demandeActions = inject(DemandeActionsService);
  private readonly navigation = inject(DemandeNavigationService);
  private readonly fichierService = inject(FichierService);
  protected readonly entityPreview = inject(EntityPreviewService);
  protected readonly authService = inject(AuthService);
  protected readonly Permission = Permission;
  protected readonly StatutDemande = StatutDemande;

  /**
   * "Retour" — sensible to the list screen the user actually came from (passed as
   * router navigation state by each of the entry points), rather than a link
   * hardcoded to /historique regardless of origin. Falls back to Historique when
   * arriving directly (bookmark, page reload — no navigation state available).
   */
  private static readonly BACK_TARGETS: Record<string, { path: string; label: string }> = {
    validation: { path: '/validation', label: 'Validation' },
    anomalies: { path: '/anomalies', label: 'Anomalies' },
    historique: { path: '/historique', label: 'Historique' },
  };
  protected readonly backTo = signal(DetailComponent.BACK_TARGETS['historique']);
  /** The origin's view/tab ("Anomalies du mois"), shown as the second breadcrumb step. */
  protected readonly originLabel = signal<string | null>(null);

  private readonly destroyRef = inject(DestroyRef);
  private currentId = 0;
  private navState: DemandeNavState | undefined;

  protected readonly demande = signal<DemandeCarburant | null>(null);
  protected readonly loading = signal(true);
  // Placeholder arrays for the shape-matched skeleton.
  protected readonly skeletonStats = Array.from({ length: 4 }, (_, i) => i);
  protected readonly skeletonCompare = Array.from({ length: 3 }, (_, i) => i);
  protected readonly skeletonFields = Array.from({ length: 6 }, (_, i) => i);
  protected readonly processing = signal(false);
  protected readonly rejectModalOpen = signal(false);
  /** A demande carrying a haute-severity anomaly is validated through the reason modal (see DemandeCarburantController::validateDemande). */
  protected readonly validateModalOpen = signal(false);
  protected readonly hasHauteAnomalie = computed(() => !!this.demande() && this.demandeActions.hasHauteAnomalie(this.demande()!));
  protected readonly photoCompteurUrl = signal<string | null>(null);
  protected readonly photoFactureUrl = signal<string | null>(null);
  protected readonly photoCompteurLoading = signal(false);
  protected readonly photoFactureLoading = signal(false);
  /** Keyed by documentTypeId — dynamic document attachments (see plan addendum 9, part B). */
  protected readonly dynamicDocumentUrls = signal<Map<number, string>>(new Map());

  protected readonly lightboxOpen = signal(false);
  protected readonly lightboxUrl = signal<string | null>(null);
  protected readonly lightboxAlt = signal('');

  // ---- Origin list context ("4 sur 23", ↑/↓, "Valider et suivante") ----
  private readonly navIds = signal<number[]>([]);
  private readonly navTotal = signal(0);
  private readonly navLimit = signal(0);
  private readonly currentIdSignal = signal(0);
  private readonly navIndex = computed(() => this.navIds().indexOf(this.currentIdSignal()));
  protected readonly hasNavigation = computed(() => this.navIndex() >= 0);
  protected readonly previousId = computed(() => (this.navIndex() > 0 ? this.navIds()[this.navIndex() - 1] : null));
  protected readonly nextId = computed(() => (this.navIndex() >= 0 && this.navIndex() < this.navIds().length - 1 ? this.navIds()[this.navIndex() + 1] : null));
  protected readonly positionLabel = computed(() => {
    if (!this.hasNavigation()) return '';
    const total = this.navTotal();
    return `${this.navIndex() + 1} sur ${total}${total > this.navLimit() ? '+' : ''}`;
  });

  protected readonly kmAlert = computed(() => (this.demande()?.anomalies ?? []).some((a) => a.type === AnomalyType.KmRegression));

  /** The bar of decisions: a pending demande and a user who can validate (the server enforces both). */
  protected readonly showActionBar = computed(
    () => this.demande()?.statut === StatutDemande.EnAttente && this.authService.hasPermission(Permission.RavitaillementValidate),
  );

  /** The frozen price can be corrected by a validator (or full access) while the demande is pending. */
  protected canEditPrixLitre(demande: DemandeCarburant): boolean {
    return (
      demande.statut === StatutDemande.EnAttente &&
      (this.authService.hasPermission(Permission.RavitaillementValidate) || this.authService.isFullAccess)
    );
  }

  /** DC-12 — the demande was just created from the Saisie: offer to enter the next one straight away. */
  protected readonly justCreated = signal(false);

  ngOnInit(): void {
    const state = history.state as DemandeNavState | undefined;
    this.navState = state ? { ...state, justCreated: undefined } : state;
    this.justCreated.set(state?.justCreated === true);
    if (state?.from === 'vehicule' && state.vehicleId) {
      this.backTo.set({ path: `/vehicles/${state.vehicleId}`, label: 'Véhicule' });
    } else if (state?.from === 'chauffeur' && state.chauffeurId) {
      this.backTo.set({ path: `/chauffeurs/${state.chauffeurId}`, label: 'Chauffeur' });
    } else if (state?.from && state.from in DetailComponent.BACK_TARGETS) {
      this.backTo.set(DetailComponent.BACK_TARGETS[state.from]);
      this.originLabel.set(state.label && state.label !== DetailComponent.BACK_TARGETS[state.from].label ? state.label : null);
    }

    // The ordered ids of the list the user came from — loaded once; ↑/↓ keep the same state, so the
    // reused component instance never needs to fetch them again.
    this.navigation
      .resolve(state)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((context) => {
        if (!context) return;
        this.navIds.set(context.ids);
        this.navTotal.set(context.total);
        this.navLimit.set(context.limit);
      });

    // paramMap (not snapshot): navigating demande → demande (Ctrl+K result, notification, ↑/↓) reuses
    // this component instance, so the id must be re-read on every change (audit B-01).
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.resetForNewDemande();
      this.load(Number(params.get('id')));
    });
  }

  private resetForNewDemande(): void {
    this.demande.set(null);
    this.rejectModalOpen.set(false);
    this.validateModalOpen.set(false);
    this.lightboxOpen.set(false);
    this.revokeUrls();
  }

  private revokeUrls(): void {
    const urls = [this.photoCompteurUrl(), this.photoFactureUrl(), ...this.dynamicDocumentUrls().values()];
    for (const url of urls) {
      if (url) URL.revokeObjectURL(url);
    }
    this.photoCompteurUrl.set(null);
    this.photoFactureUrl.set(null);
    this.photoCompteurLoading.set(false);
    this.photoFactureLoading.set(false);
    this.dynamicDocumentUrls.set(new Map());
  }

  protected statutVariant(statut: StatutDemande): DsBadgeVariant {
    switch (statut) {
      case StatutDemande.Valide:
        return 'success';
      case StatutDemande.Rejete:
        return 'danger';
      default:
        return 'info';
    }
  }

  protected statutLabel(statut: StatutDemande): string {
    switch (statut) {
      case StatutDemande.Valide:
        return 'Validée';
      case StatutDemande.Rejete:
        return 'Rejetée';
      default:
        return 'En attente';
    }
  }

  // ---- Previous / next in the origin list ----
  protected goPrevious(): void {
    this.openNeighbour(this.previousId());
  }

  protected goNext(): void {
    this.openNeighbour(this.nextId());
  }

  private openNeighbour(id: number | null): void {
    if (id === null) return;
    this.router.navigate(['/demandes', id], { state: this.navState });
  }

  /** After a decision: the next demande of the origin list, or back to that list when it was the last. */
  private continueAfterDecision(): void {
    const next = this.nextId();
    if (next !== null) {
      this.openNeighbour(next);
    } else if (this.hasNavigation()) {
      this.router.navigate([this.backTo().path]);
    }
  }

  protected redo(demande: DemandeCarburant): void {
    this.demandeActions.redo(demande);
  }

  protected edit(demande: DemandeCarburant): void {
    this.demandeActions.edit(demande);
  }

  /** "Valider et suivante": validates (through the reason modal for a haute anomaly), then opens the next demande of the origin list. */
  protected approve(): void {
    const demande = this.demande();
    if (!demande) return;
    if (this.hasHauteAnomalie()) {
      this.validateModalOpen.set(true);
      return;
    }
    this.runApprove(demande);
  }

  protected closeValidateModal(): void {
    this.validateModalOpen.set(false);
  }

  protected confirmValidate(reason: ValidateDemandePayload): void {
    const demande = this.demande();
    if (!demande) return;
    this.validateModalOpen.set(false);
    this.runApprove(demande, reason);
  }

  private runApprove(demande: DemandeCarburant, reason?: ValidateDemandePayload): void {
    const label = VALIDATION_REASONS.find((r) => r.value === reason?.motifValidation)?.label;
    this.demandeActions.validate(
      demande,
      reason,
      this.decisionHooks(demande, { statut: StatutDemande.Valide, motifValidationLabel: label, motifValidationPrecision: reason?.precision }),
    );
  }

  /**
   * A decision is held behind the « Annuler » toast (see DemandeActionsService.validate): with a list context the next
   * demande opens at once and an undo brings this one back; without one the page shows the new statut in place and
   * re-reads the demande once the request went through.
   */
  private decisionHooks(demande: DemandeCarburant, outcome: Partial<DemandeCarburant>): DecisionHooks {
    const inList = this.hasNavigation();
    const id = demande.id;
    return {
      apply: () => {
        if (inList) this.continueAfterDecision();
        else this.demande.set({ ...demande, ...outcome });
      },
      restore: () => {
        if (inList) this.router.navigate(['/demandes', id], { state: this.navState });
        else if (this.currentId === id) this.demande.set(demande);
      },
      settled: () => {
        if (!inList && this.currentId === id) this.refreshDemande(id);
      },
    };
  }

  protected reject(): void {
    this.rejectModalOpen.set(true);
  }

  /**
   * Full access only (backend enforces it too). Confirmation, then back to the origin list at once with an « Annuler »
   * toast (undo reopens this demande); once it expires the demande, its anomalies and linked notifications go for good,
   * traced in the activity log.
   */
  protected deleteDemande(demande: DemandeCarburant): void {
    this.demandeActions.remove(demande, {
      hide: () => this.router.navigate([this.backTo().path]),
      restore: () => this.router.navigate(['/demandes', demande.id], { state: this.navState }),
    });
  }

  protected closeRejectModal(): void {
    this.rejectModalOpen.set(false);
  }

  protected confirmReject(payload: RejectDemandePayload): void {
    const demande = this.demande();
    if (!demande) return;
    this.rejectModalOpen.set(false);
    const label = REJECTION_REASONS.find((r) => r.value === payload.motifRejet)?.label;
    this.demandeActions.reject(
      demande,
      payload,
      this.decisionHooks(demande, { statut: StatutDemande.Rejete, motifRejet: payload.motifRejet, motifRejetLabel: label, motifRejetPrecision: payload.precision }),
    );
  }

  protected openLightbox(image: { url: string; alt: string }): void {
    this.lightboxUrl.set(image.url);
    this.lightboxAlt.set(image.alt);
    this.lightboxOpen.set(true);
  }

  protected closeLightbox(): void {
    this.lightboxOpen.set(false);
  }

  /**
   * Re-reads the demande after an action (price edit, link, decision). The action endpoints answer with the bare
   * resource, without the show()-only data (previous reading, plafond, anomaly sentences, suggestions…), so the page
   * asks again rather than patching its copy — photos are untouched.
   */
  protected refreshDemande(id: number = this.currentId): void {
    this.demandeService.get(id).subscribe((fresh) => {
      if (this.currentId === id) this.demande.set(fresh);
    });
  }

  private load(id: number): void {
    this.currentId = id;
    this.currentIdSignal.set(id);
    this.loading.set(true);
    this.demandeService.get(id).subscribe({
      next: (demande) => {
        // Ignore a late response for a demande we already navigated away from.
        if (this.currentId !== id) return;
        this.demande.set(demande);
        this.loading.set(false);
        if (demande.photoCompteurFichierId) {
          this.photoCompteurLoading.set(true);
          this.fichierService.fetchBlob(demande.photoCompteurFichierId).subscribe((blob) => {
            if (this.currentId !== id) return;
            this.photoCompteurUrl.set(URL.createObjectURL(blob));
            this.photoCompteurLoading.set(false);
          });
        }
        if (demande.photoFactureFichierId) {
          this.photoFactureLoading.set(true);
          this.fichierService.fetchBlob(demande.photoFactureFichierId).subscribe((blob) => {
            if (this.currentId !== id) return;
            this.photoFactureUrl.set(URL.createObjectURL(blob));
            this.photoFactureLoading.set(false);
          });
        }
        for (const document of demande.documents ?? []) {
          this.fichierService.fetchBlob(document.fichierId).subscribe((blob) => {
            if (this.currentId !== id) return;
            this.dynamicDocumentUrls.update((urls) => new Map(urls).set(document.documentTypeId, URL.createObjectURL(blob)));
          });
        }
      },
      error: () => {
        if (this.currentId === id) this.loading.set(false);
      },
    });
  }
}

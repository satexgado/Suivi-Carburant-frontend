import { Component, computed, inject, input, output } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { DemandeCarburant } from '../../../../core/models/ravitaillement/demande-carburant.model';
import { DemandeNavState } from '../../../../core/models/ravitaillement/demande-nav-state.model';
import { AnomalyType } from '../../../../core/models/ravitaillement/anomalie.model';
import { EntityPreviewService } from '../../../../core/services/entity-preview.service';
import { DossierFiguresComponent } from '../../dossier/dossier-figures/dossier-figures.component';
import { DossierAnomaliesComponent } from '../../dossier/dossier-anomalies/dossier-anomalies.component';
import { DossierUnlinkedComponent } from '../../dossier/dossier-unlinked/dossier-unlinked.component';
import { DossierIdentityComponent } from '../../dossier/dossier-identity/dossier-identity.component';
import { DossierDocumentsComponent } from '../../dossier/dossier-documents/dossier-documents.component';
import { DossierActionBarComponent } from '../../dossier/dossier-action-bar/dossier-action-bar.component';

/**
 * Right pane of the Validation split view — the selected demande's dossier, built from the same bricks as the
 * detail page (see ../../dossier). Presentational: photo/blob-URL lifecycle stays owned by ValidationComponent
 * (which controls the preload cache); this component only renders whatever URLs it's given and reports the
 * decisions. The queue row (`demande`) is complete enough to show at once; the show() data (`detail`: previous
 * reading, consumption, plafond, author, "fiches proches") fills in when it arrives.
 */
@Component({
  selector: 'app-validation-folder',
  imports: [
    DatePipe,
    RouterLink,
    DossierFiguresComponent,
    DossierAnomaliesComponent,
    DossierUnlinkedComponent,
    DossierIdentityComponent,
    DossierDocumentsComponent,
    DossierActionBarComponent,
  ],
  templateUrl: './validation-folder.component.html',
  styleUrl: './validation-folder.component.scss',
})
export class ValidationFolderComponent {
  protected readonly entityPreview = inject(EntityPreviewService);

  readonly demande = input<DemandeCarburant | null>(null);
  /** GET /demandes-carburant/{id} of the same demande — null until it arrives. */
  readonly detail = input<DemandeCarburant | null>(null);
  /** Router state of "Ouvrir la fiche complète": the queue's sort/filter, so the detail page walks through the same list. */
  readonly fullState = input<DemandeNavState>({ from: 'validation', label: 'Validation' });
  readonly photoCompteurUrl = input<string | null>(null);
  readonly photoFactureUrl = input<string | null>(null);
  readonly photoCompteurLoading = input(false);
  readonly photoFactureLoading = input(false);
  readonly dynamicDocumentUrls = input<Map<number, string>>(new Map());
  readonly processing = input(false);
  /** « Valider et suivante » (queue) vs plain « Valider » (a drawer opened on one demande). */
  readonly hasNext = input(true);
  /** The decision bar (Valider / Rejeter): off for a screen that only reads or links (the requests to regularise). */
  readonly showActions = input(true);
  /** The V / R shortcut chips: only where those keys are bound (the Validation screen). */
  readonly showShortcuts = input(true);
  /** The frozen price can be corrected: a validator's right. */
  readonly canEditPrix = input(true);

  readonly approve = output<void>();
  readonly reject = output<void>();
  readonly enlarge = output<{ url: string; alt: string }>();
  /** The price was corrected or a record linked: the host re-reads the demande. */
  readonly changed = output<void>();

  /** The row, enriched with the show() data once it matches the same demande. */
  protected readonly view = computed<DemandeCarburant | null>(() => {
    const row = this.demande();
    if (!row) return null;
    const detail = this.detail();
    return detail && detail.id === row.id ? { ...row, ...detail } : row;
  });

  protected readonly detailReady = computed(() => !!this.detail() && this.detail()!.id === this.demande()?.id);
  protected readonly kmAlert = computed(() => (this.view()?.anomalies ?? []).some((a) => a.type === AnomalyType.KmRegression));
}
import { Component, inject, input } from '@angular/core';
import { DatePipe } from '@angular/common';
import { DemandeCarburant, StatutDemande } from '../../../../core/models/ravitaillement/demande-carburant.model';
import { EntityPreviewService } from '../../../../core/services/entity-preview.service';

/**
 * Information grid of a demande's dossier (detail page and Validation): chauffeur, lieu, projet, motif,
 * responsable and the decision ("En attente depuis N j", or when/why it was decided), plus the rejection reason
 * card when the demande was rejected.
 */
@Component({
  selector: 'app-dossier-identity',
  imports: [DatePipe],
  templateUrl: './dossier-identity.component.html',
  styleUrl: './dossier-identity.component.scss',
})
export class DossierIdentityComponent {
  protected readonly entityPreview = inject(EntityPreviewService);
  protected readonly StatutDemande = StatutDemande;

  readonly demande = input.required<DemandeCarburant>();

  /** "En attente depuis 2 j" — whole days since the entry. */
  protected waitingDays(demande: DemandeCarburant): number {
    const days = Math.floor((Date.now() - Date.parse(demande.createdAt)) / 86_400_000);
    return Number.isFinite(days) && days > 0 ? days : 0;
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
}
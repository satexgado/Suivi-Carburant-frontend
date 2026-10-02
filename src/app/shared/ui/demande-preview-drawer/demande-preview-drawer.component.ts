import { Component, inject, input, output } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { DemandeCarburant, StatutDemande } from '../../../core/models/ravitaillement/demande-carburant.model';
import { DemandeNavState } from '../../../core/models/ravitaillement/demande-nav-state.model';
import { AuthService } from '../../../core/services/auth.service';
import { Permission } from '../../../core/models/auth/permission.enum';
import { FIELD_LABELS } from '../../../core/config/field-labels';
import { DsBadgeComponent, DsBadgeVariant } from '../../../design-system/ui/ds-badge/ds-badge.component';
import { PreviewDrawerComponent } from '../preview-drawer/preview-drawer.component';
import { FcfaPipe } from '../../pipes/fcfa.pipe';

/**
 * Quick preview of one fuel request (Historique row action "Aperçu"): everything the list row already
 * carries — the DemandeCarburantResource is complete, anomalies included — so opening it costs no
 * request. The decision/delete/redo buttons mirror the row menu and are emitted to the page, which owns
 * the confirmations and the list refresh. Photos stay on the full detail page.
 */
@Component({
  selector: 'app-demande-preview-drawer',
  imports: [RouterLink, DatePipe, DsBadgeComponent, PreviewDrawerComponent, FcfaPipe],
  templateUrl: './demande-preview-drawer.component.html',
  styleUrl: './demande-preview-drawer.component.scss',
})
export class DemandePreviewDrawerComponent {
  protected readonly authService = inject(AuthService);
  protected readonly Permission = Permission;
  protected readonly StatutDemande = StatutDemande;
  protected readonly fieldLabels = FIELD_LABELS;

  readonly open = input(false);
  readonly demande = input<DemandeCarburant | null>(null);
  /** Offline: the actions that write are disabled. */
  readonly offline = input(false);
  /** Router state of the "Voir la demande complète" link (the list context the detail page walks through). */
  readonly detailState = input<DemandeNavState>({ from: 'historique' });

  readonly closed = output<void>();
  readonly approve = output<DemandeCarburant>();
  readonly reject = output<DemandeCarburant>();
  readonly redo = output<DemandeCarburant>();
  readonly remove = output<DemandeCarburant>();

  protected hasHauteAnomalie(demande: DemandeCarburant): boolean {
    return !!demande.anomalies?.some((a) => a.severite === 'haute');
  }

  protected statutVariant(statut: StatutDemande): DsBadgeVariant {
    switch (statut) {
      case StatutDemande.Valide:
        return 'success';
      case StatutDemande.Rejete:
        return 'danger';
      default:
        return 'neutral';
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

  protected severiteVariant(severite: 'haute' | 'moyenne'): DsBadgeVariant {
    return severite === 'haute' ? 'danger' : 'warning';
  }
}

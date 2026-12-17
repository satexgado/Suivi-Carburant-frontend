import { DemandeMateriel } from '../../../core/models/achats/demande-materiel.model';
import { DsBadgeVariant } from '../../../design-system/ui/ds-badge/ds-badge.component';

/** The badge of a request: the status, and while it waits for a decision the sub-step it is at. */
export function statutBadge(demande: Pick<DemandeMateriel, 'statut' | 'statutLabel' | 'etape' | 'etapeLabel'>): { label: string; variant: DsBadgeVariant } {
  switch (demande.statut) {
    case 'validee':
      return { label: demande.statutLabel, variant: 'success' };
    case 'rejetee':
      return { label: demande.statutLabel, variant: 'danger' };
    case 'cloturee':
      return { label: demande.statutLabel, variant: 'neutral' };
    case 'en_approvisionnement':
      return { label: demande.statutLabel, variant: 'info' };
    default:
      return { label: demande.statutLabel, variant: demande.etape === 'renvoyee' ? 'danger' : 'warning' };
  }
}

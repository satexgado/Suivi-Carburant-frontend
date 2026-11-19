import { Component, input } from '@angular/core';
import { DatePipe } from '@angular/common';
import { DemandeCarburant, DemandeFieldChange } from '../../../../core/models/ravitaillement/demande-carburant.model';
import { formatQuantity } from '../../../../core/utils/number-format.util';

/**
 * « Historique des modifications » of a demande's dossier: who changed it after its creation, when, and each field before →
 * after (DemandeRevisionRecorder). Newest first. Nothing is shown for a demande nobody has modified.
 */
@Component({
  selector: 'app-dossier-modifications',
  imports: [DatePipe],
  templateUrl: './dossier-modifications.component.html',
  styleUrl: './dossier-modifications.component.scss',
})
export class DossierModificationsComponent {
  readonly demande = input.required<DemandeCarburant>();

  /** A value as it reads: a number grouped the French way, a date as d/m/y, nothing as « — ». */
  protected show(value: DemandeFieldChange['from']): string {
    if (value === null || value === undefined || value === '') {
      return '—';
    }
    if (typeof value === 'number') {
      return formatQuantity(value);
    }
    const day = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    return day ? `${day[3]}/${day[2]}/${day[1]}` : value;
  }
}

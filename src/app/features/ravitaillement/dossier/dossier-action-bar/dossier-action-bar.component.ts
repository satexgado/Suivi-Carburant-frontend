import { Component, input, output } from '@angular/core';

/**
 * Decision bar of a demande's dossier — shown by the host only for a pending demande and a user who can validate.
 * A haute-severity anomaly requires a typed motif before "Valider et suivante" is enabled (the server enforces it
 * too). Presentational: the motif text and the actions live in the host.
 */
@Component({
  selector: 'app-dossier-action-bar',
  host: { '[class.action-bar--static]': '!sticky()' },
  templateUrl: './dossier-action-bar.component.html',
  styleUrl: './dossier-action-bar.component.scss',
})
export class DossierActionBarComponent {
  readonly requiresMotif = input(false);
  readonly motif = input('');
  readonly canApprove = input(true);
  readonly processing = input(false);
  /** "Valider et suivante" when a next demande exists in the origin list, plain "Valider" otherwise. */
  readonly hasNext = input(false);
  /** Shows the V / R keyboard-shortcut chips — only on screens where those shortcuts are really bound (Validation). */
  readonly showShortcuts = input(false);
  /** Sticks to the bottom of the window (detail page, Validation dossier); false when the bar sits inside a card (Analyse view). */
  readonly sticky = input(true);
  /** Text shown in the motif area when no motif is required (e.g. « Pas de motif requis (gravité moyenne). »). */
  readonly hint = input('');

  readonly motifChange = output<string>();
  readonly approve = output<void>();
  readonly reject = output<void>();
}

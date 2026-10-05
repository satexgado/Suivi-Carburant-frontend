import { Component, input, output, signal } from '@angular/core';
import { ModalShellComponent } from '../modal-shell/modal-shell.component';
import { VALIDATION_REASONS, ValidateDemandePayload } from '../../../core/models/ravitaillement/demande-carburant.model';

/**
 * Reason picker shown before validating a demande that carries a haute anomaly — the counterpart of
 * reject-demande-modal: one quick-pick chip (required) and an optional free-text precision. Opened from
 * validation.component.ts and detail.component.ts, which both hit the same backend endpoint.
 */
@Component({
  selector: 'app-validate-demande-modal',
  imports: [ModalShellComponent],
  templateUrl: './validate-demande-modal.component.html',
  styleUrl: './validate-demande-modal.component.scss',
})
export class ValidateDemandeModalComponent {
  readonly open = input(false);
  readonly matricule = input('');

  readonly confirmed = output<ValidateDemandePayload>();
  readonly closed = output<void>();

  protected readonly reasons = VALIDATION_REASONS;
  protected readonly selectedReason = signal<string | null>(null);
  protected readonly precision = signal('');

  protected selectReason(value: string): void {
    this.selectedReason.set(value);
  }

  protected confirm(): void {
    const motifValidation = this.selectedReason();
    if (!motifValidation) return;
    this.confirmed.emit({ motifValidation, precision: this.precision().trim() || undefined });
    this.reset();
  }

  protected cancel(): void {
    this.reset();
    this.closed.emit();
  }

  private reset(): void {
    this.selectedReason.set(null);
    this.precision.set('');
  }
}

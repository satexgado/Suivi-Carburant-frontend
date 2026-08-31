import { Component, input, output, signal } from '@angular/core';
import { ModalShellComponent } from '../modal-shell/modal-shell.component';
import { REJECTION_REASONS, RejectDemandePayload } from '../../../core/models/ravitaillement/demande-carburant.model';

/**
 * Shared rejection-reason picker — opened from both validation.component.ts (list queue)
 * and detail.component.ts (single demande), which both hit the same backend endpoint that
 * now requires a motifRejet. Quick-pick chips rather than free text so the reason stays a
 * usable Statistiques dimension (see plan "5 chantiers issus de l'audit UX" §1).
 */
@Component({
  selector: 'app-reject-demande-modal',
  imports: [ModalShellComponent],
  templateUrl: './reject-demande-modal.component.html',
  styleUrl: './reject-demande-modal.component.scss',
})
export class RejectDemandeModalComponent {
  readonly open = input(false);
  readonly matricule = input('');
  readonly chauffeur = input('');

  readonly confirmed = output<RejectDemandePayload>();
  readonly closed = output<void>();

  protected readonly reasons = REJECTION_REASONS;
  protected readonly selectedReason = signal<string | null>(null);
  protected readonly precision = signal('');

  protected selectReason(value: string): void {
    this.selectedReason.set(value);
  }

  protected confirm(): void {
    const motifRejet = this.selectedReason();
    if (!motifRejet) return;
    this.confirmed.emit({ motifRejet, precision: this.precision().trim() || undefined });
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

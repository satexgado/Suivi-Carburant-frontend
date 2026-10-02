import { Component, computed, inject, input, output, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { DemandeCarburant } from '../../../../core/models/ravitaillement/demande-carburant.model';
import { NotificationService } from '../../../../core/services/notification.service';
import { FcfaPipe } from '../../../../shared';
import { DemandeCarburantService } from '../../data/demande-carburant.service';
import { distanceParcourue, plafondPercent } from '../../data/demande-figures.util';

/**
 * The figures card of a demande's dossier (detail page and Validation): the four headline tiles (montant, litres,
 * prix du litre — editable inline while the demande is pending —, kilométrage) and the comparison row (dernier
 * relevé, consommation vs seuil, plafond). The frozen price edit is owned here: the host only learns, through
 * `prixChanged`, that it must re-read the demande (litres are recomputed server-side).
 */
@Component({
  selector: 'app-dossier-figures',
  imports: [DatePipe, DecimalPipe, FcfaPipe],
  templateUrl: './dossier-figures.component.html',
  styleUrl: './dossier-figures.component.scss',
})
export class DossierFiguresComponent {
  private readonly demandeService = inject(DemandeCarburantService);
  private readonly notifications = inject(NotificationService);

  readonly demande = input.required<DemandeCarburant>();
  /** Tints the kilométrage tile (a km_regression anomaly). */
  readonly kmAlert = input(false);
  /** The user may correct the frozen price (pending demande + validate permission) — decided by the host. */
  readonly canEditPrix = input(false);
  /** False until the show() figures (previous reading, plafond…) arrived: the comparison row shows placeholders. */
  readonly compareReady = input(true);

  readonly prixChanged = output<void>();

  protected readonly editing = signal(false);
  protected readonly editValue = signal<number | null>(null);
  protected readonly saving = signal(false);

  protected readonly distance = computed(() => distanceParcourue(this.demande(), this.demande().previousKm));
  protected readonly plafondPct = computed(() => plafondPercent(this.demande(), this.demande().plafondMontant));
  protected readonly plafondFill = computed(() => Math.min(100, Math.max(0, this.plafondPct() ?? 0)));

  protected startEdit(): void {
    this.editValue.set(this.demande().prixLitre);
    this.editing.set(true);
  }

  protected cancelEdit(): void {
    this.editing.set(false);
  }

  protected confirmEdit(): void {
    const value = this.editValue();
    if (value === null || !Number.isFinite(value) || value <= 0 || this.saving()) return;
    this.saving.set(true);
    this.demandeService.updatePrixLitre(this.demande().id, value).subscribe({
      next: () => {
        this.editing.set(false);
        this.saving.set(false);
        this.notifications.success('Prix du litre modifié.');
        this.prixChanged.emit();
      },
      error: () => this.saving.set(false),
    });
  }
}

import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, computed, inject, input, output, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, ValidatorFn, Validators } from '@angular/forms';
import { PaiementService } from '../../data/paiement.service';
import { AuthService } from '../../../../core/services/auth.service';
import { NotificationService } from '../../../../core/services/notification.service';
import { ConfirmDialogService } from '../../../../shared/ui/confirm-dialog/confirm-dialog.service';
import { UndoToastService } from '../../../../shared/ui/undo-toast/undo-toast.service';
import { DeferredDeleteService } from '../../../../core/services/deferred-delete.service';
import { Permission } from '../../../../core/models/auth/permission.enum';
import { Dossier } from '../../../../core/models/dossier/dossier.model';
import { formatFcfa } from '../../../../core/utils/currency.util';

@Component({
  selector: 'app-paiements-card',
  imports: [ReactiveFormsModule, DatePipe],
  templateUrl: './paiements-card.component.html',
  styleUrl: './paiements-card.component.scss',
})
export class PaiementsCardComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly paiementService = inject(PaiementService);
  protected readonly authService = inject(AuthService);
  private readonly notifications = inject(NotificationService);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly undoToast = inject(UndoToastService);
  private readonly deferredDelete = inject(DeferredDeleteService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly Permission = Permission;
  protected readonly formatFcfa = formatFcfa;

  readonly dossier = input.required<Dossier>();
  readonly dossierUpdated = output<Dossier>();

  protected readonly formOpen = signal(false);
  protected readonly saving = signal(false);

  protected readonly paiements = computed(() => this.dossier().paiements ?? []);

  /** Mirrors PaiementController::store()'s own resteDue check — read live off
   * the dossier() signal so it always reflects the amount actually being
   * submitted against, giving an inline error before the server ever sees it.
   * Guarded with try/catch: this validator runs as soon as the FormGroup is
   * constructed (a field initializer, i.e. before Angular has populated the
   * required `dossier` input), when reading the signal throws NG0950. */
  private readonly maxResteDueValidator: ValidatorFn = (control) => {
    let resteDue: number | undefined;
    try {
      resteDue = this.dossier()?.resteDue;
    } catch {
      return null;
    }
    if (control.value == null || resteDue == null) {
      return null;
    }
    return control.value > resteDue ? { exceedsResteDue: { max: resteDue } } : null;
  };

  protected readonly form = this.fb.group({
    montant: this.fb.control<number | null>(null, [Validators.required, Validators.min(0.01), this.maxResteDueValidator]),
    datePaiement: this.fb.control(new Date().toISOString().slice(0, 10), Validators.required),
    note: this.fb.control(''),
  });

  protected openForm(): void {
    this.form.reset({ montant: null, datePaiement: new Date().toISOString().slice(0, 10), note: '' });
    this.formOpen.set(true);
  }

  protected cancelForm(): void {
    this.formOpen.set(false);
  }

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const raw = this.form.getRawValue();
    this.saving.set(true);
    this.paiementService
      .create(this.dossier().id, {
        montant: raw.montant!,
        datePaiement: raw.datePaiement,
        note: raw.note || null,
      })
      .subscribe({
        next: (updated) => {
          this.dossierUpdated.emit(updated);
          this.notifications.success('Paiement enregistré.');
          this.saving.set(false);
          this.formOpen.set(false);
        },
        error: (err: HttpErrorResponse) => {
          this.saving.set(false);
          this.notifications.error(err.error?.message ?? "Impossible d'enregistrer ce paiement.");
        },
      });
  }

  protected deletePaiement(paiementId: number): void {
    this.confirmDialog
      .confirm({ title: 'Supprimer le paiement', message: 'Supprimer ce paiement ?', danger: true })
      .subscribe((confirmed) => {
        if (!confirmed) return;
        const dossier = this.dossier();
        const paiement = (dossier.paiements ?? []).find((p) => p.id === paiementId);
        if (!paiement) return;
        const dossierId = dossier.id;

        const optimistic: Dossier = {
          ...dossier,
          paiements: (dossier.paiements ?? []).filter((p) => p.id !== paiementId),
          totalPaye: dossier.totalPaye - paiement.montant,
          resteDue: dossier.resteDue + paiement.montant,
        };
        this.dossierUpdated.emit(optimistic);

        const svc = this.paiementService;
        const toastId = this.deferredDelete.scheduleDeletion({
          key: `paiements:${paiementId}`,
          message: 'Paiement supprimé.',
          delete$: () => svc.remove(dossierId, paiementId),
          onUndo: () => this.dossierUpdated.emit(dossier),
          onDeleted: (updated) => this.dossierUpdated.emit(updated),
          onError: () => this.notifications.error('Impossible de supprimer ce paiement.'),
        });
        // La carte peut être détruite (navigation) avant la fin de la fenêtre — l'état
        // optimiste vit dans le parent, pas ici, donc on force la suppression réelle.
        this.destroyRef.onDestroy(() => this.undoToast.commit(toastId));
      });
  }
}

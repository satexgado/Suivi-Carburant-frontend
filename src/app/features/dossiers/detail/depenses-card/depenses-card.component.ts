import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, computed, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Observable, map, tap } from 'rxjs';
import { DepenseService } from '../../data/depense.service';
import { AuthService } from '../../../../core/services/auth.service';
import { NotificationService } from '../../../../core/services/notification.service';
import { ConfirmDialogService } from '../../../../shared/ui/confirm-dialog/confirm-dialog.service';
import { UndoToastService } from '../../../../shared/ui/undo-toast/undo-toast.service';
import { DeferredDeleteService } from '../../../../core/services/deferred-delete.service';
import { Permission } from '../../../../core/models/auth/permission.enum';
import { Dossier } from '../../../../core/models/dossier/dossier.model';
import { DepenseSuggestionOption } from '../../../../core/models/depense/depense.model';
import { formatFcfa } from '../../../../core/utils/currency.util';
import { DsSearchableSelectComponent, SearchableSelectSuggestions } from '../../../../design-system/ui/ds-searchable-select/ds-searchable-select.component';

@Component({
  selector: 'app-depenses-card',
  imports: [ReactiveFormsModule, DatePipe, DsSearchableSelectComponent],
  templateUrl: './depenses-card.component.html',
  styleUrl: './depenses-card.component.scss',
})
export class DepensesCardComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly depenseService = inject(DepenseService);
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

  protected readonly depenses = computed(() => this.dossier().depenses ?? []);

  /** Composite key forces a suggestions re-fetch when either the dossier's process template
   * or its client changes — mirrors the Vehicle-scoped-by-Client precedent. */
  protected readonly suggestionsKey = computed(() => `${this.dossier().processTemplateId}:${this.dossier().clientId}`);

  private lastSuggestions: DepenseSuggestionOption[] = [];

  protected readonly depenseSuggestions = (): Observable<SearchableSelectSuggestions> => {
    const dossier = this.dossier();
    return this.depenseService.suggestions(dossier.processTemplateId, dossier.clientId).pipe(
      tap((result) => {
        this.lastSuggestions = [...result.recents, ...result.frequents, ...result.teamRecents];
      }),
      map((result) => ({
        recents: result.recents.map((o) => ({ id: o.id, label: o.label })),
        frequents: result.frequents.map((o) => ({ id: o.id, label: o.label })),
        teamRecents: result.teamRecents.map((o) => ({ id: o.id, label: o.label })),
      }))
    );
  };

  protected readonly form = this.fb.group({
    montant: this.fb.control<number | null>(null, [Validators.required, Validators.min(0.01)]),
    dateDepense: this.fb.control(new Date().toISOString().slice(0, 10), Validators.required),
    libelle: this.fb.control('', Validators.required),
  });

  constructor() {
    this.form.controls.libelle.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.onLibelleChanged());
  }

  protected openForm(): void {
    this.form.reset({ montant: null, dateDepense: new Date().toISOString().slice(0, 10), libelle: '' });
    this.formOpen.set(true);
  }

  protected cancelForm(): void {
    this.formOpen.set(false);
  }

  /** Pre-fills montant from the selected suggestion's historical average — never overwrites a
   * value the user has already touched, same guard as resolveTarif()'s prix pre-fill. */
  protected onLibelleChanged(): void {
    const libelle = this.form.controls.libelle.value;
    const match = this.lastSuggestions.find((s) => s.label === libelle);
    if (match && !this.form.controls.montant.dirty) {
      this.form.controls.montant.setValue(match.montant);
    }
  }

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const raw = this.form.getRawValue();
    this.saving.set(true);
    this.depenseService
      .create(this.dossier().id, {
        montant: raw.montant!,
        dateDepense: raw.dateDepense,
        libelle: raw.libelle,
      })
      .subscribe({
        next: (updated) => {
          this.dossierUpdated.emit(updated);
          this.notifications.success('Dépense enregistrée.');
          this.saving.set(false);
          this.formOpen.set(false);
        },
        error: (err: HttpErrorResponse) => {
          this.saving.set(false);
          this.notifications.error(err.error?.message ?? "Impossible d'enregistrer cette dépense.");
        },
      });
  }

  protected deleteDepense(depenseId: number): void {
    this.confirmDialog
      .confirm({ title: 'Supprimer la dépense', message: 'Supprimer cette dépense ?', danger: true })
      .subscribe((confirmed) => {
        if (!confirmed) return;
        const dossier = this.dossier();
        const depense = (dossier.depenses ?? []).find((d) => d.id === depenseId);
        if (!depense) return;
        const dossierId = dossier.id;

        const totalFrais = (dossier.totalFrais ?? 0) - depense.montant;
        const optimistic: Dossier = {
          ...dossier,
          depenses: (dossier.depenses ?? []).filter((d) => d.id !== depenseId),
          totalFrais,
          marge: dossier.prix !== null ? dossier.prix - totalFrais : null,
        };
        this.dossierUpdated.emit(optimistic);

        const svc = this.depenseService;
        const toastId = this.deferredDelete.scheduleDeletion({
          key: `depenses:${depenseId}`,
          message: 'Dépense supprimée.',
          delete$: () => svc.remove(dossierId, depenseId),
          onUndo: () => this.dossierUpdated.emit(dossier),
          onDeleted: (updated) => this.dossierUpdated.emit(updated),
          onError: () => this.notifications.error('Impossible de supprimer cette dépense.'),
        });
        // La carte peut être détruite (navigation) avant la fin de la fenêtre — l'état
        // optimiste vit dans le parent, pas ici, donc on force la suppression réelle.
        this.destroyRef.onDestroy(() => this.undoToast.commit(toastId));
      });
  }
}

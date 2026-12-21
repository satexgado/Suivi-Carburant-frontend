import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import { Observable } from 'rxjs';
import { DemandeCarburantService } from './demande-carburant.service';
import { DemandeCarburant, RejectDemandePayload, StatutDemande, ValidateDemandePayload } from '../../../core/models/ravitaillement/demande-carburant.model';
import { RavitaillementBadgeService } from '../../../core/services/ravitaillement-badge.service';
import { ConfirmDialogService } from '../../../shared/ui/confirm-dialog/confirm-dialog.service';
import { DeferredDeleteService } from '../../../core/services/deferred-delete.service';
import { UndoToastService } from '../../../shared/ui/undo-toast/undo-toast.service';

/** How a page reacts to a decision held behind the « Annuler » toast — see DemandeActionsService.validate(). */
export interface DecisionHooks {
  /** Show the outcome right now (new statut, next demande…). */
  apply: () => void;
  /** Undo, or the request failed: put the page back as it was. */
  restore: () => void;
  /** The request went through: re-read whatever the page shows. */
  settled: () => void;
}

/**
 * Per-demande actions shared by the detail page and the Historique (row menu + preview drawer):
 * decisions (validate / reject with an undo window), delete and redo live here once. Failures are already
 * toasted by the global HTTP error interceptor.
 */
@Injectable({ providedIn: 'root' })
export class DemandeActionsService {
  private readonly demandeService = inject(DemandeCarburantService);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly deferredDelete = inject(DeferredDeleteService);
  private readonly undoToast = inject(UndoToastService);
  private readonly badges = inject(RavitaillementBadgeService);
  private readonly router = inject(Router);

  /** True when the demande carries a haute-severity anomaly — the server then requires a `motifValidation`, picked in the validation modal. */
  hasHauteAnomalie(demande: DemandeCarburant): boolean {
    return !!demande.anomalies?.some((a) => a.severite === 'haute');
  }

  /**
   * Validates a demande the same way the Validation screen does (see ValidationComponent.scheduleDecision): the page
   * shows the outcome at once (`apply`), an « Annuler » toast keeps the real request back for a few seconds, and only
   * then is it sent. `restore` runs on undo or on a failed request (the global HTTP interceptor already toasted the
   * reason); `settled` runs once the request went through. The reason comes from the validation modal (required by
   * the server for a haute anomaly).
   */
  validate(demande: DemandeCarburant, reason: ValidateDemandePayload | undefined, hooks: DecisionHooks): void {
    this.schedule(demande, `Demande « ${demande.matricule} » validée`, () => this.demandeService.validateDemande(demande.id, reason ?? {}), hooks);
  }

  /** Rejects a demande with the same apply / undo / settle flow as validate(). */
  reject(demande: DemandeCarburant, payload: RejectDemandePayload, hooks: DecisionHooks): void {
    this.schedule(demande, `Demande « ${demande.matricule} » rejetée`, () => this.demandeService.reject(demande.id, payload), hooks);
  }

  private schedule(demande: DemandeCarburant, message: string, run: () => Observable<unknown>, hooks: DecisionHooks): void {
    hooks.apply();
    this.undoToast.showUndo({
      message,
      key: `decision:${demande.id}`,
      durationMs: 8000,
      onExpire: () => {
        run().subscribe({
          next: () => {
            this.badges.refreshPending();
            hooks.settled();
          },
          error: () => hooks.restore(),
        });
      },
      onUndo: hooks.restore,
    });
  }

  /**
   * Full access only (the server enforces it too). Same flow as the file library: confirmation, then the demande
   * leaves the screen at once (`hide`) and an « Annuler » toast keeps the real DELETE back for a few seconds —
   * `restore` brings it back on undo or on a refused delete, `done` runs once it is really gone (server side the
   * deletion is definitive and traced in the activity log). Failures are toasted by the global HTTP interceptor.
   */
  remove(demande: DemandeCarburant, hooks: { hide: () => void; restore: () => void; done?: () => void }): void {
    const statutNote = demande.statut === StatutDemande.Valide ? ' Elle est déjà validée.' : '';
    this.confirmDialog
      .confirm({
        title: 'Supprimer la demande',
        message: `Supprimer la demande de « ${demande.matricule} » (${demande.chauffeur}) du ${demande.date.split('-').reverse().join('/')} ?${statutNote} Vous pourrez annuler pendant quelques secondes ; passé ce délai la suppression est définitive et consignée dans le journal d'activité.`,
        confirmLabel: 'Supprimer',
        danger: true,
      })
      .subscribe((confirmed) => {
        if (!confirmed) return;
        hooks.hide();
        this.deferredDelete.scheduleDeletion({
          key: `demandes:${demande.id}`,
          message: `Demande de « ${demande.matricule} » supprimée.`,
          delete$: () => this.demandeService.delete(demande.id),
          onUndo: hooks.restore,
          onDeleted: () => {
            this.badges.refreshPending();
            this.badges.refreshAnomalies();
            this.badges.refreshUnlinked();
            hooks.done?.();
          },
          onError: hooks.restore,
        });
      });
  }

  /** « Modifier »: opens the Saisie form on this demande (DemandeCarburantPolicy::update decides who gets the button, `canEdit`). */
  edit(demande: Pick<DemandeCarburant, 'id'>): void {
    this.router.navigate(['/demandes', demande.id, 'modifier']);
  }

  /**
   * "Refaire cette demande" — a rejected demande stays as history; the technicien starts a NEW one with
   * everything already filled (identity, readings, amount, justificatifs) and the rejection reason shown
   * above the form: they correct what was refused, and can explain it in « Justification ».
   */
  redo(demande: DemandeCarburant): void {
    this.router.navigate(['/saisie'], {
      state: {
        redoFrom: {
          id: demande.id,
          matricule: demande.matricule,
          chauffeur: demande.chauffeur,
          regionId: demande.regionId,
          siteId: demande.siteId,
          projetId: demande.projetId,
          motif: demande.motif,
          typeCarburant: demande.typeCarburant,
          kmAvant: demande.kmAvant,
          montant: demande.montant,
          justification: demande.justification ?? null,
          photoCompteurFichierId: demande.photoCompteurFichierId ?? null,
          photoFactureFichierId: demande.photoFactureFichierId ?? null,
          documents: (demande.documents ?? []).map(({ documentTypeId, fichierId }) => ({ documentTypeId, fichierId })),
          motifRejetLabel: demande.motifRejetLabel ?? null,
          motifRejetPrecision: demande.motifRejetPrecision ?? null,
        },
      },
    });
  }
}

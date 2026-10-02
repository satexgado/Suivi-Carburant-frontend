import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, catchError, map, of, switchMap, tap } from 'rxjs';
import { DemandeCarburantService } from './demande-carburant.service';
import { DemandeCarburant, StatutDemande } from '../../../core/models/ravitaillement/demande-carburant.model';
import { NotificationService } from '../../../core/services/notification.service';
import { RavitaillementBadgeService } from '../../../core/services/ravitaillement-badge.service';
import { ConfirmDialogService } from '../../../shared/ui/confirm-dialog/confirm-dialog.service';

/**
 * Per-demande actions shared by the detail page and the Historique (row menu + preview drawer):
 * confirmation, call, toast and badge refresh live here once. Failures are already toasted by the
 * global HTTP error interceptor, so they only resolve to a "not done" result here.
 */
@Injectable({ providedIn: 'root' })
export class DemandeActionsService {
  private readonly demandeService = inject(DemandeCarburantService);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly notifications = inject(NotificationService);
  private readonly badges = inject(RavitaillementBadgeService);
  private readonly router = inject(Router);

  /** True when the demande carries a haute-severity anomaly — the server then requires a `motifValidation`. */
  hasHauteAnomalie(demande: DemandeCarburant): boolean {
    return !!demande.anomalies?.some((a) => a.severite === 'haute');
  }

  /** Resolves to the updated demande, or null when cancelled or failed. */
  approve(demande: DemandeCarburant, motifValidation?: string): Observable<DemandeCarburant | null> {
    return this.confirmDialog
      .confirm({ title: 'Valider la demande', message: `Valider la demande de « ${demande.matricule} » ? Cette décision est définitive.`, confirmLabel: 'Valider' })
      .pipe(
        switchMap((confirmed) => {
          if (!confirmed) return of(null);
          const motif = motifValidation?.trim();
          return this.demandeService.validateDemande(demande.id, motif ? { motifValidation: motif } : {}).pipe(
            tap(() => {
              this.notifications.success('Demande validée.');
              this.badges.refreshPending();
            }),
            catchError(() => of(null)),
          );
        }),
      );
  }

  /** Full access only (the server enforces it too). Definitive, traced in the activity log. Resolves to true once deleted. */
  remove(demande: DemandeCarburant): Observable<boolean> {
    const statutNote = demande.statut === StatutDemande.Valide ? ' Elle est déjà validée.' : '';
    return this.confirmDialog
      .confirm({
        title: 'Supprimer la demande',
        message: `Supprimer définitivement la demande de « ${demande.matricule} » (${demande.chauffeur}) du ${demande.date.split('-').reverse().join('/')} ?${statutNote} Cette action est irréversible ; elle sera consignée dans le journal d'activité.`,
        confirmLabel: 'Supprimer',
        danger: true,
      })
      .pipe(
        switchMap((confirmed) => {
          if (!confirmed) return of(false);
          return this.demandeService.delete(demande.id).pipe(
            tap(() => {
              this.notifications.success('Demande supprimée.');
              this.badges.refreshPending();
              this.badges.refreshAnomalies();
              this.badges.refreshUnlinked();
            }),
            map(() => true),
            catchError(() => of(false)),
          );
        }),
      );
  }

  /**
   * "Refaire cette demande" — a rejected demande stays as history; the technicien starts a NEW one
   * with the same identity fields already filled (matricule, chauffeur, lieu, projet, motif) and
   * the rejection reason shown above the form. Km, montant and photos are deliberately left empty:
   * the rejection is usually about exactly those.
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
          motifRejetLabel: demande.motifRejetLabel ?? null,
          motifRejetPrecision: demande.motifRejetPrecision ?? null,
        },
      },
    });
  }
}

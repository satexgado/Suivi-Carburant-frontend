import { UnsavedChangesService } from '../../../core/unsaved/unsaved-changes.service';
import { UnsavedGuardDirective } from '../../../core/unsaved/unsaved-guard.directive';
import { Component, OnInit, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ChauffeurService } from '../data/chauffeur.service';
import { DemandeCarburantService } from '../../ravitaillement/data/demande-carburant.service';
import { NotificationService } from '../../../core/services/notification.service';
import { RavitaillementBadgeService } from '../../../core/services/ravitaillement-badge.service';
import { Chauffeur } from '../../../core/models/chauffeur/chauffeur.model';
import { DsCardComponent } from '../../../design-system/ui/ds-card/ds-card.component';

@Component({
  selector: 'app-chauffeur-form',
  imports: [UnsavedGuardDirective, ReactiveFormsModule, RouterLink, DsCardComponent],
  templateUrl: './chauffeur-form.component.html',
  styleUrl: './chauffeur-form.component.scss',
})
export class ChauffeurFormComponent implements OnInit {
  private readonly unsaved = inject(UnsavedChangesService);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly chauffeurService = inject(ChauffeurService);
  private readonly demandeCarburantService = inject(DemandeCarburantService);
  private readonly notifications = inject(NotificationService);
  private readonly badges = inject(RavitaillementBadgeService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  protected readonly saving = signal(false);
  protected readonly editingId = signal<number | null>(null);
  /** Concurrent-edit detection — captured on load, sent as If-Unmodified-Since on submit. */
  protected readonly loadedUpdatedAt = signal<string | undefined>(undefined);

  /** Set when arriving via "Créer le chauffeur" from a demande's detail page (see detail.component.ts::createChauffeur()) — the newly created chauffeur is auto-linked back to it on success instead of just navigating to the list. */
  private returnToDemande: number | null = null;

  protected readonly form = this.fb.group({
    nom: ['', [Validators.required, Validators.maxLength(150)]],
    telephone: [''],
    actif: this.fb.control<boolean>(true),
  });

  protected invalidFieldsCount(): number {
    return Object.values(this.form.controls).filter((control) => control.invalid).length;
  }

  ngOnInit(): void {
    this.route.paramMap.subscribe((params) => {
      const idParam = params.get('id');

      if (!idParam) {
        this.editingId.set(null);

        // Arriving from a "Créer le chauffeur" action on a demande without a linked
        // Chauffeur (mirrors vehicle-form's ?immatriculation= prefill).
        const nom = this.route.snapshot.queryParamMap.get('nom');
        if (nom) {
          this.form.patchValue({ nom });
        }

        const state = history.state as { returnToDemande?: number } | undefined;
        this.returnToDemande = state?.returnToDemande ?? null;
        return;
      }

      const id = Number(idParam);
      this.editingId.set(id);
      this.chauffeurService.get(id).subscribe((chauffeur) => {
        this.patchForm(chauffeur);
        this.loadedUpdatedAt.set(chauffeur.updatedAt);
      });
    });
  }

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const raw = this.form.getRawValue();

    const payload: Partial<Chauffeur> = {
      nom: raw.nom,
      telephone: raw.telephone || undefined,
      actif: raw.actif,
    };

    this.saving.set(true);
    const id = this.editingId();
    const request = id
      ? this.chauffeurService.updateOne(id, payload, this.loadedUpdatedAt())
      : this.chauffeurService.createOne(payload);

    request.subscribe({
      next: (chauffeur) => {
        this.unsaved.markSaved();
        this.notifications.success(id ? 'Chauffeur modifié.' : 'Chauffeur créé.');
        // Creating a chauffeur can retroactively relink orphan demandes — keep the sidebar badge honest (audit B-08).
        if (!id) this.badges.refreshUnlinked();
        if (!id && this.returnToDemande) {
          const demandeId = this.returnToDemande;
          // The chauffeur's own creation may have already retroactively reattached this demande
          // (and any sibling orphan sharing the same chauffeur name — see ChauffeurController::store()) —
          // this explicit link only matters when the submitted name ended up different from the
          // demande's chauffeur string. Either way the user goes back to the demande, not the list.
          this.demandeCarburantService.linkChauffeur(demandeId, chauffeur.id, true).subscribe({
            next: () => {
              this.notifications.success('Chauffeur lié à la demande.');
              this.router.navigate(['/demandes', demandeId]);
            },
            // 422 here almost always means the chauffeur's own creation already retroactively
            // reattached this demande (matching nom) — navigate regardless so the user lands
            // back on it either way, rather than racing the navigation ahead of this call.
            error: () => this.router.navigate(['/demandes', demandeId]),
          });
          return;
        }
        this.router.navigate(['/chauffeurs']);
      },
      error: () => this.saving.set(false),
    });
  }

  private patchForm(chauffeur: Chauffeur): void {
    this.form.patchValue({
      nom: chauffeur.nom,
      telephone: chauffeur.telephone ?? '',
      actif: chauffeur.actif,
    });
  }
}

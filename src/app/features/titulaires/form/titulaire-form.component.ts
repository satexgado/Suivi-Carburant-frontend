import { Component, OnInit, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TitulaireService } from '../../vehicles/data/titulaire.service';
import { NotificationService } from '../../../core/services/notification.service';
import { Titulaire, TitulaireType } from '../../../core/models/titulaire/titulaire.model';
import { DsCardComponent } from '../../../design-system/ui/ds-card/ds-card.component';

/**
 * Edit-only — a titulaire is never created standalone (see vehicle-form's inline "renseigner
 * un nouveau titulaire" section, or the Excel import). Only reachable for a genuine
 * third-party titulaire (clientId absent): for a self-titulaire, coordinates are derived
 * from the linked Client and edited there instead — see titulaire-detail's "Voir la fiche
 * Client" button and TitulaireController::update()'s server-side 422 guard.
 */
@Component({
  selector: 'app-titulaire-form',
  imports: [ReactiveFormsModule, RouterLink, DsCardComponent],
  templateUrl: './titulaire-form.component.html',
  styleUrl: './titulaire-form.component.scss',
})
export class TitulaireFormComponent implements OnInit {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly titulaireService = inject(TitulaireService);
  private readonly notifications = inject(NotificationService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  protected readonly saving = signal(false);
  protected readonly loading = signal(true);
  protected readonly titulaireId = signal<number | null>(null);
  protected readonly titulaireTypes = Object.values(TitulaireType);
  protected readonly TitulaireType = TitulaireType;
  /** Concurrent-edit detection — captured on load, sent as If-Unmodified-Since on submit. */
  protected readonly loadedUpdatedAt = signal<string | undefined>(undefined);

  protected readonly form = this.fb.group({
    type: this.fb.control<TitulaireType | ''>(''),
    nomLegal: [''],
    nom: [''],
    prenom: [''],
    email: ['', Validators.email],
    telephone: [''],
    adresse: [''],
  });

  ngOnInit(): void {
    this.route.paramMap.subscribe((params) => {
      const id = Number(params.get('id'));
      this.titulaireId.set(id);
      this.loading.set(true);
      this.titulaireService.get(id).subscribe((titulaire) => {
        // Server-side guard for coordinate edits — a self-titulaire's own fields are
        // never read anywhere, corrections belong on the linked Client's own edit form.
        if (titulaire.clientId) {
          this.router.navigate(['/titulaires', id]);
          return;
        }
        this.patchForm(titulaire);
        this.loadedUpdatedAt.set(titulaire.updatedAt);
        this.loading.set(false);
      });
    });
  }

  protected invalidFieldsCount(): number {
    return Object.values(this.form.controls).filter((control) => control.invalid).length;
  }

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const id = this.titulaireId();
    if (!id) {
      return;
    }

    const raw = this.form.getRawValue();
    const payload: Partial<Titulaire> = {
      type: (raw.type || undefined) as TitulaireType | undefined,
      nomLegal: raw.nomLegal || undefined,
      nom: raw.nom || undefined,
      prenom: raw.prenom || undefined,
      email: raw.email || undefined,
      telephone: raw.telephone || undefined,
      adresse: raw.adresse || undefined,
    };

    this.saving.set(true);
    this.titulaireService.updateOne(id, payload, this.loadedUpdatedAt()).subscribe({
      next: () => {
        this.notifications.success('Titulaire modifié.');
        this.router.navigate(['/titulaires', id]);
      },
      error: () => this.saving.set(false),
    });
  }

  private patchForm(titulaire: Titulaire): void {
    this.form.patchValue({
      type: titulaire.type ?? '',
      nomLegal: titulaire.nomLegal ?? '',
      nom: titulaire.nom ?? '',
      prenom: titulaire.prenom ?? '',
      email: titulaire.email ?? '',
      telephone: titulaire.telephone ?? '',
      adresse: titulaire.adresse ?? '',
    });
  }
}

import { Component, OnInit, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ChauffeurService } from '../data/chauffeur.service';
import { NotificationService } from '../../../core/services/notification.service';
import { Chauffeur } from '../../../core/models/chauffeur/chauffeur.model';
import { DsCardComponent } from '../../../design-system/ui/ds-card/ds-card.component';

@Component({
  selector: 'app-chauffeur-form',
  imports: [ReactiveFormsModule, RouterLink, DsCardComponent],
  templateUrl: './chauffeur-form.component.html',
  styleUrl: './chauffeur-form.component.scss',
})
export class ChauffeurFormComponent implements OnInit {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly chauffeurService = inject(ChauffeurService);
  private readonly notifications = inject(NotificationService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  protected readonly saving = signal(false);
  protected readonly editingId = signal<number | null>(null);
  /** Concurrent-edit detection — captured on load, sent as If-Unmodified-Since on submit. */
  protected readonly loadedUpdatedAt = signal<string | undefined>(undefined);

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
      next: () => {
        this.notifications.success(id ? 'Chauffeur modifié.' : 'Chauffeur créé.');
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

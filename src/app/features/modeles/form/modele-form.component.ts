import { Component, OnInit, inject, signal } from '@angular/core';
import { ReactiveFormsModule, Validators, NonNullableFormBuilder } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ModeleService } from '../data/modele.service';
import { NotificationService } from '../../../core/services/notification.service';
import { Modele } from '../../../core/models/vehicle-reference/modele.model';
import { DsCardComponent } from '../../../design-system/ui/ds-card/ds-card.component';

@Component({
  selector: 'app-modele-form',
  imports: [ReactiveFormsModule, RouterLink, DsCardComponent],
  templateUrl: './modele-form.component.html',
  styleUrl: './modele-form.component.scss',
})
export class ModeleFormComponent implements OnInit {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly modeleService = inject(ModeleService);
  private readonly notifications = inject(NotificationService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  protected readonly saving = signal(false);
  protected readonly editingId = signal<number | null>(null);

  protected readonly form = this.fb.group({
    label: ['', [Validators.required, Validators.maxLength(100)]],
  });

  ngOnInit(): void {
    this.route.paramMap.subscribe((params) => {
      const idParam = params.get('id');

      if (!idParam) {
        this.editingId.set(null);
        this.form.reset({ label: '' });
        return;
      }

      const id = Number(idParam);
      this.editingId.set(id);
      this.modeleService.get(id).subscribe((modele) => this.patchForm(modele));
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

    const raw = this.form.getRawValue();
    const payload: Partial<Modele> = { label: raw.label };

    this.saving.set(true);
    const id = this.editingId();
    const request = id ? this.modeleService.updateOne(id, payload) : this.modeleService.createOne(payload);

    request.subscribe({
      next: () => {
        this.notifications.success(id ? 'Modèle modifié.' : 'Modèle créé.');
        this.router.navigate(['/admin/modeles']);
      },
      error: () => this.saving.set(false),
    });
  }

  private patchForm(modele: Modele): void {
    this.form.patchValue({ label: modele.label });
  }
}

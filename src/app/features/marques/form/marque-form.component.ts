import { Component, OnInit, inject, signal } from '@angular/core';
import { ReactiveFormsModule, Validators, NonNullableFormBuilder } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MarqueService } from '../data/marque.service';
import { NotificationService } from '../../../core/services/notification.service';
import { Marque } from '../../../core/models/vehicle-reference/marque.model';
import { DsCardComponent } from '../../../design-system/ui/ds-card/ds-card.component';

@Component({
  selector: 'app-marque-form',
  imports: [ReactiveFormsModule, RouterLink, DsCardComponent],
  templateUrl: './marque-form.component.html',
  styleUrl: './marque-form.component.scss',
})
export class MarqueFormComponent implements OnInit {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly marqueService = inject(MarqueService);
  private readonly notifications = inject(NotificationService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  protected readonly saving = signal(false);
  protected readonly editingId = signal<number | null>(null);

  protected readonly form = this.fb.group({
    label: ['', [Validators.required, Validators.maxLength(100)]],
  });

  ngOnInit(): void {
    // React to paramMap rather than reading route.snapshot once — Angular reuses this
    // component instance across :id/edit navigations for different ids (same route config).
    this.route.paramMap.subscribe((params) => {
      const idParam = params.get('id');

      if (!idParam) {
        this.editingId.set(null);
        this.form.reset({ label: '' });
        return;
      }

      const id = Number(idParam);
      this.editingId.set(id);
      this.marqueService.get(id).subscribe((marque) => this.patchForm(marque));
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
    const payload: Partial<Marque> = { label: raw.label };

    this.saving.set(true);
    const id = this.editingId();
    const request = id ? this.marqueService.updateOne(id, payload) : this.marqueService.createOne(payload);

    request.subscribe({
      next: () => {
        this.notifications.success(id ? 'Marque modifiée.' : 'Marque créée.');
        this.router.navigate(['/admin/marques']);
      },
      error: () => this.saving.set(false),
    });
  }

  private patchForm(marque: Marque): void {
    this.form.patchValue({ label: marque.label });
  }
}

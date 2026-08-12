import { DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { ReactiveFormsModule, Validators, NonNullableFormBuilder } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TarifBaseService } from '../data/tarif-base.service';
import { ProcessTemplateService } from '../../process-templates/data/process-template.service';
import { NotificationService } from '../../../core/services/notification.service';
import { ProcessTemplate } from '../../../core/models/process-template/process-template.model';
import { TarifBase } from '../../../core/models/tarif/tarif-base.model';
import { formatFcfa } from '../../../core/utils/currency.util';
import { DsCardComponent } from '../../../design-system/ui/ds-card/ds-card.component';
import {
  DsSearchableSelectComponent,
  SearchableSelectOption,
} from '../../../design-system/ui/ds-searchable-select/ds-searchable-select.component';

/** Create-only — tarifs_base is an append-only history, see TarifBaseController. */
@Component({
  selector: 'app-tarif-base-form',
  imports: [ReactiveFormsModule, RouterLink, DsCardComponent, DatePipe, DsSearchableSelectComponent],
  templateUrl: './tarif-base-form.component.html',
  styleUrl: './tarif-form.component.scss',
})
export class TarifBaseFormComponent implements OnInit {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly tarifBaseService = inject(TarifBaseService);
  private readonly processTemplateService = inject(ProcessTemplateService);
  private readonly notifications = inject(NotificationService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  protected readonly saving = signal(false);
  protected readonly processTemplates = signal<ProcessTemplate[]>([]);
  protected readonly formatFcfa = formatFcfa;

  /** ds-searchable-select options for Type de démarche — already fully loaded, simple client-side filtering, no suggestions. */
  protected readonly processTemplateOptions = computed<SearchableSelectOption[]>(() =>
    this.processTemplates().map((t) => ({ id: t.id, label: t.label }))
  );

  /** Currently-effective rate per template, keyed by processTemplateId — lets the form show
   * "Tarif de base actuel" for whichever type is selected without an extra request per change. */
  private currentTarifByTemplate = new Map<number, TarifBase>();
  protected readonly currentTarif = signal<TarifBase | null>(null);

  protected readonly form = this.fb.group({
    processTemplateId: this.fb.control<number | null>(null, Validators.required),
    montant: [0, [Validators.required, Validators.min(0)]],
    dateEffet: [new Date().toISOString().slice(0, 10), Validators.required],
  });

  ngOnInit(): void {
    const preselected = this.route.snapshot.queryParamMap.get('processTemplateId');
    const presetMontant = this.route.snapshot.queryParamMap.get('montant');
    if (presetMontant) {
      this.form.controls.montant.setValue(Number(presetMontant));
    }

    this.form.controls.processTemplateId.valueChanges.subscribe((id) => {
      this.currentTarif.set(id ? (this.currentTarifByTemplate.get(id) ?? null) : null);
    });

    this.processTemplateService.list({ per_page: 100 }).subscribe((response) => {
      this.processTemplates.set(response.data);

      this.tarifBaseService.list({ current: true, per_page: 200 }).subscribe((tarifResponse) => {
        this.currentTarifByTemplate = new Map(tarifResponse.data.map((t) => [t.processTemplateId, t]));

        if (preselected) {
          this.form.controls.processTemplateId.setValue(Number(preselected));
          return;
        }

        // Smart default: no explicit target passed in — most likely to be configuring
        // whichever type de démarche has no base tarif at all yet (same cross-reference
        // TarifsListComponent already does, just to pick a default here instead of a badge).
        const missing = response.data.find((t) => t.actif && !this.currentTarifByTemplate.has(t.id));
        if (missing) {
          this.form.controls.processTemplateId.setValue(missing.id);
        }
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

    const raw = this.form.getRawValue();
    this.saving.set(true);
    this.tarifBaseService
      .createOne({
        processTemplateId: raw.processTemplateId!,
        montant: raw.montant,
        dateEffet: raw.dateEffet,
      })
      .subscribe({
        next: () => {
          this.notifications.success('Tarif de base créé.');
          this.router.navigate(['/admin/tarifs']);
        },
        error: () => this.saving.set(false),
      });
  }
}

import { DatePipe } from '@angular/common';
import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { ReactiveFormsModule, Validators, NonNullableFormBuilder } from '@angular/forms';
import { ActivatedRoute, RouterLink, Router } from '@angular/router';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { TarifSpecifiqueService } from '../data/tarif-specifique.service';
import { TarifResolutionService } from '../data/tarif-resolution.service';
import { ProcessTemplateService } from '../../process-templates/data/process-template.service';
import { ClientService } from '../../clients/data/client.service';
import { NotificationService } from '../../../core/services/notification.service';
import { ProcessTemplate } from '../../../core/models/process-template/process-template.model';
import { TarifResolution } from '../../../core/models/tarif/tarif-resolution.model';
import { clientDisplayName } from '../../../core/utils/client-display-name.util';
import { formatFcfa } from '../../../core/utils/currency.util';
import { DsCardComponent } from '../../../design-system/ui/ds-card/ds-card.component';
import {
  DsSearchableSelectComponent,
  SearchableSelectOption,
  SearchableSelectSuggestions,
} from '../../../design-system/ui/ds-searchable-select/ds-searchable-select.component';
import { DraftRecoveryBannerComponent } from '../../../shared';
import { FormDraftHandle, FormDraftService } from '../../../core/services/form-draft.service';

/** Create-only — tarifs_specifiques is an append-only history, see TarifSpecifiqueController. */
@Component({
  selector: 'app-tarif-specifique-form',
  imports: [ReactiveFormsModule, RouterLink, DsCardComponent, DatePipe, DsSearchableSelectComponent, DraftRecoveryBannerComponent],
  templateUrl: './tarif-specifique-form.component.html',
  styleUrl: './tarif-form.component.scss',
})
export class TarifSpecifiqueFormComponent implements OnInit {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly tarifSpecifiqueService = inject(TarifSpecifiqueService);
  private readonly tarifResolutionService = inject(TarifResolutionService);
  private readonly processTemplateService = inject(ProcessTemplateService);
  private readonly clientService = inject(ClientService);
  private readonly notifications = inject(NotificationService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly formDraftService = inject(FormDraftService);
  private readonly destroyRef = inject(DestroyRef);
  protected draft!: FormDraftHandle;

  protected readonly saving = signal(false);
  protected readonly processTemplates = signal<ProcessTemplate[]>([]);
  protected readonly formatFcfa = formatFcfa;

  /** ds-searchable-select options for Type de démarche — already fully loaded, simple client-side filtering, no suggestions (same as the other process-template pickers). */
  protected readonly processTemplateOptions = computed<SearchableSelectOption[]>(() =>
    this.processTemplates().map((t) => ({ id: t.id, label: t.label }))
  );

  /** Client is a long/growing list — debounced server search instead of a full preload. */
  protected readonly clientSearch = (query: string): Observable<SearchableSelectOption[]> =>
    this.clientService
      .list({ search: query, per_page: 20 })
      .pipe(map((response) => response.data.map((c) => ({ id: c.id, label: clientDisplayName(c) }))));

  protected readonly clientSuggestions = (): Observable<SearchableSelectSuggestions> => this.clientService.suggestions();

  /** Display fallback for the Client field when arriving pre-filled from a "Nouveau tarif
   * pour ce client" row button (tarifs-list) — the client may not be among the first
   * search results/suggestions, so ds-searchable-select needs { id, label } directly. */
  protected readonly initialClientOption = computed<SearchableSelectOption | null>(() => {
    const id = this.route.snapshot.queryParamMap.get('clientId');
    const label = this.route.snapshot.queryParamMap.get('clientLabel');
    return id && label ? { id: Number(id), label } : null;
  });

  /** Lazy "Tous" page for the Client combobox — same alphabetical default order as the rest of the app's client list. */
  protected readonly clientLoadAll = (offset: number, limit: number): Observable<SearchableSelectOption[]> =>
    this.clientService
      .list({ page: Math.floor(offset / limit) + 1, per_page: limit })
      .pipe(map((response) => response.data.map((c) => ({ id: c.id, label: clientDisplayName(c) }))));

  /** Current rates for the selected (client, template) pair — same lookup the "Nouveau
   * dossier" form uses, shown here so the admin sees what they're about to override. */
  protected readonly resolution = signal<TarifResolution | null>(null);
  protected readonly resolvingTarif = signal(false);

  protected readonly form = this.fb.group({
    clientId: this.fb.control<number | null>(null, Validators.required),
    processTemplateId: this.fb.control<number | null>(null, Validators.required),
    montant: [0, [Validators.required, Validators.min(0)]],
    dateEffet: [new Date().toISOString().slice(0, 10), Validators.required],
  });

  ngOnInit(): void {
    this.draft = this.formDraftService.attach('tarif-specifique-form', this.form, this.destroyRef);
    this.processTemplateService.list({ per_page: 100 }).subscribe((response) => this.processTemplates.set(response.data));

    this.form.controls.clientId.valueChanges.subscribe(() => this.resolveTarif());
    this.form.controls.processTemplateId.valueChanges.subscribe(() => this.resolveTarif());

    const preselectedClientId = this.route.snapshot.queryParamMap.get('clientId');
    const preselectedTemplateId = this.route.snapshot.queryParamMap.get('processTemplateId');
    const presetMontant = this.route.snapshot.queryParamMap.get('montant');
    if (preselectedClientId) {
      this.form.controls.clientId.setValue(Number(preselectedClientId));
    }
    if (preselectedTemplateId) {
      this.form.controls.processTemplateId.setValue(Number(preselectedTemplateId));
    }
    if (presetMontant) {
      this.form.controls.montant.setValue(Number(presetMontant));
    }
  }

  private resolveTarif(): void {
    const clientId = this.form.controls.clientId.value;
    const processTemplateId = this.form.controls.processTemplateId.value;

    if (!clientId || !processTemplateId) {
      this.resolution.set(null);
      return;
    }

    this.resolvingTarif.set(true);
    this.tarifResolutionService.resolve(clientId, processTemplateId).subscribe({
      next: (resolution) => {
        this.resolution.set(resolution);
        this.resolvingTarif.set(false);
      },
      error: () => this.resolvingTarif.set(false),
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
    this.tarifSpecifiqueService
      .createOne({
        clientId: raw.clientId!,
        processTemplateId: raw.processTemplateId!,
        montant: raw.montant,
        dateEffet: raw.dateEffet,
      })
      .subscribe({
        next: () => {
          this.notifications.success('Tarif spécifique créé.');
          this.draft.clear();
          this.router.navigate(['/admin/tarifs']);
        },
        error: () => this.saving.set(false),
      });
  }
}

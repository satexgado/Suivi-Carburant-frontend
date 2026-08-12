import { DatePipe } from '@angular/common';
import { Component, DestroyRef, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { FormControl, FormGroup, NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Observable, forkJoin, of } from 'rxjs';
import { map, tap } from 'rxjs/operators';
import { DossierService } from '../data/dossier.service';
import { DossierWorkflowService } from '../data/dossier-workflow.service';
import { DepenseService } from '../data/depense.service';
import { ClientService } from '../../clients/data/client.service';
import { VehicleService } from '../../vehicles/data/vehicle.service';
import { ProcessTemplateService } from '../../process-templates/data/process-template.service';
import { DocumentTypeService } from '../../document-types/data/document-type.service';
import { TarifResolutionService } from '../../tarifs/data/tarif-resolution.service';
import { FichierService } from '../../fichiers/data/fichier.service';
import { NotificationService } from '../../../core/services/notification.service';
import { Vehicle } from '../../../core/models/vehicle/vehicle.model';
import { DocumentType } from '../../../core/models/document-type/document-type.model';
import { DossierType, ProcessTemplate } from '../../../core/models/process-template/process-template.model';
import { TarifResolutionSpecifique } from '../../../core/models/tarif/tarif-resolution.model';
import { Fichier } from '../../../core/models/fichier/fichier.model';
import { DepenseSuggestionOption } from '../../../core/models/depense/depense.model';
import { PaginationMeta } from '../../../core/models/common/pagination.model';
import { formatFcfa } from '../../../core/utils/currency.util';
import { clientDisplayName } from '../../../core/utils/client-display-name.util';
import { DsCardComponent } from '../../../design-system/ui/ds-card/ds-card.component';
import { DsBadgeComponent } from '../../../design-system/ui/ds-badge/ds-badge.component';
import {
  DsSearchableSelectComponent,
  SearchableSelectOption,
  SearchableSelectSuggestions,
} from '../../../design-system/ui/ds-searchable-select/ds-searchable-select.component';
import { DraftRecoveryBannerComponent, FilePickerDrawerComponent } from '../../../shared';
import { FormDraftHandle, FormDraftService } from '../../../core/services/form-draft.service';

type FraisRowGroup = FormGroup<{ libelle: FormControl<string>; montant: FormControl<number | null> }>;

const DOSSIER_TYPE_LABELS: Record<DossierType, string> = {
  [DossierType.CarteGrise]: 'Carte grise',
  [DossierType.Immatriculation]: 'Immatriculation',
  [DossierType.ChangementTitulaire]: 'Changement de titulaire',
  [DossierType.VehiculeImporte]: 'Véhicule importé',
};

@Component({
  selector: 'app-dossier-form',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    DatePipe,
    DsCardComponent,
    DsBadgeComponent,
    DsSearchableSelectComponent,
    FilePickerDrawerComponent,
    DraftRecoveryBannerComponent,
  ],
  templateUrl: './dossier-form.component.html',
  styleUrl: './dossier-form.component.scss',
})
export class DossierFormComponent implements OnInit {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly dossierService = inject(DossierService);
  private readonly workflowService = inject(DossierWorkflowService);
  private readonly clientService = inject(ClientService);
  private readonly vehicleService = inject(VehicleService);
  private readonly processTemplateService = inject(ProcessTemplateService);
  private readonly documentTypeService = inject(DocumentTypeService);
  private readonly tarifResolutionService = inject(TarifResolutionService);
  private readonly fichierService = inject(FichierService);
  private readonly depenseService = inject(DepenseService);
  private readonly notifications = inject(NotificationService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly formDraftService = inject(FormDraftService);
  private readonly destroyRef = inject(DestroyRef);
  protected draft!: FormDraftHandle;

  /** Reference to the Vehicle picker — used only to auto-open it when a prefilled client has several vehicles and none was explicitly chosen (see Bloc 8 prefill). */
  private readonly vehicleSelect = viewChild<DsSearchableSelectComponent>('vehicleSelect');

  protected readonly saving = signal(false);
  protected readonly vehicles = signal<Vehicle[]>([]);
  protected readonly vehiclesLoading = signal(false);
  protected readonly processTemplates = signal<ProcessTemplate[]>([]);
  protected readonly documentTypes = signal<DocumentType[]>([]);
  protected readonly selectedTemplate = signal<ProcessTemplate | null>(null);
  protected readonly montantBase = signal<number | null>(null);
  protected readonly tarifSpecifique = signal<TarifResolutionSpecifique | null>(null);
  protected readonly resolvingTarif = signal(false);
  protected readonly formatFcfa = formatFcfa;

  /** Edit-mode-style display fallback for a prefilled Client (Bloc 8: arriving from a Véhicule/Client/Dossier/Fichier shortcut link) — same pattern as vehicle-form.component.ts/admin-user-form.component.ts. */
  protected readonly clientInitialOption = signal<SearchableSelectOption | null>(null);

  /** Fichier arriving via "Bibliothèque de fichiers → Attacher à un nouveau dossier" (Bloc 8 #6) — its clientId drives the Client prefill above, its usage history drives autoAttachFromPrefillFichier(). */
  protected readonly prefillFichier = signal<Fichier | null>(null);

  /** ds-searchable-select options for Véhicule — loaded per-client (small, bounded set), so plain client-side filtering suffices; no per-keystroke server search needed. */
  protected readonly vehicleOptions = computed<SearchableSelectOption[]>(() =>
    this.vehicles().map((v) => ({ id: v.id, label: `${v.marque} ${v.modele} · ${v.immatriculation || 'sans plaque'}` }))
  );

  /** Selected vehicle's titulaire, only when it differs from the managing client — mirrors vehicle-detail/vehicle-list's same "only when different" rule. */
  protected selectedVehicleTitulaire(): { displayName: string } | null {
    const vehicle = this.vehicles().find((v) => v.id === this.form.controls.vehicleId.value);
    if (!vehicle?.titulaire || vehicle.titulaire.clientId === vehicle.clientId) {
      return null;
    }
    return vehicle.titulaire;
  }

  /** ds-searchable-select options for Modèle de processus — already fully loaded (max 100, sorted by usage), simple client-side filtering, no suggestions (plan Bloc 3 decision). */
  protected readonly processTemplateOptions = computed<SearchableSelectOption[]>(() =>
    this.processTemplates().map((t) => ({
      id: t.id,
      label: `${t.label} · ${this.dossierTypeLabel(t.dossierType)}${this.isMostUsedTemplate(t) ? ' (le plus utilisé)' : ''}`,
    }))
  );

  /** Client is a long/growing list — debounced server search instead of a full preload. */
  protected readonly clientSearch = (query: string): Observable<SearchableSelectOption[]> =>
    this.clientService
      .list({ search: query, per_page: 20 })
      .pipe(map((response) => response.data.map((c) => ({ id: c.id, label: clientDisplayName(c) }))));

  protected readonly clientSuggestions = (): Observable<SearchableSelectSuggestions> => this.clientService.suggestions();

  /** Lazy "Tous" page for the Client combobox — same alphabetical default order as the rest of the app's client list. */
  protected readonly clientLoadAll = (offset: number, limit: number): Observable<SearchableSelectOption[]> =>
    this.clientService
      .list({ page: Math.floor(offset / limit) + 1, per_page: limit })
      .pipe(map((response) => response.data.map((c) => ({ id: c.id, label: clientDisplayName(c) }))));

  /** Scoped to whichever client is currently selected — see suggestionsKey binding in the template for why this needs cache-busting. */
  protected readonly vehicleSuggestions = (): Observable<SearchableSelectSuggestions> => {
    const clientId = this.form.controls.clientId.value;
    return clientId ? this.vehicleService.suggestions(clientId) : of({ recents: [], frequents: [] });
  };

  /** Lazy "Tous" page for the Vehicle combobox, scoped to the selected client — same alphabetical-by-marque default order as the rest of the app's vehicle list. */
  protected readonly vehicleLoadAll = (offset: number, limit: number): Observable<SearchableSelectOption[]> => {
    const clientId = this.form.controls.clientId.value;
    if (!clientId) {
      return of([]);
    }
    return this.vehicleService
      .list({ client_id: clientId, page: Math.floor(offset / limit) + 1, per_page: limit })
      .pipe(map((response) => response.data.map((v) => ({ id: v.id, label: `${v.marque} ${v.modele} · ${v.immatriculation || 'sans plaque'}` }))));
  };

  /**
   * "Choisir un fichier existant" per pièce requise (plan Bloc 3/8) — one
   * optional preselected library file per documentTypeId, attached in a
   * chain right after dossier creation so it can be born with pieces
   * already provided, without any upload.
   */
  protected readonly preselectedFiles = signal<Map<number, Fichier>>(new Map());
  protected readonly pickerOpen = signal(false);
  protected readonly pickerFiles = signal<Fichier[]>([]);
  protected readonly pickerMeta = signal<PaginationMeta | null>(null);
  protected readonly pickerLoading = signal(false);
  protected readonly pickerSearch = signal('');
  private pickerTargetDocumentTypeId: number | null = null;

  protected readonly form = this.fb.group({
    clientId: this.fb.control<number | null>(null, Validators.required),
    vehicleId: this.fb.control<number | null>(null, Validators.required),
    processTemplateId: this.fb.control<number | null>(null, Validators.required),
    prix: this.fb.control<number | null>(null, [Validators.required, Validators.min(0)]),
  });

  /** Optional "Frais initiaux" ledger — the dossier doesn't exist yet at validation time, so
   * these rows are submitted as separate depenseService.create() calls after dossierService
   * .createOne() succeeds (same forkJoin-chaining pattern as attachPreselectedFiles()). */
  protected readonly fraisInitiaux = this.fb.array<FraisRowGroup>([]);

  /** Composite key forces suggestions to re-fetch when either the process template or the
   * client changes — mirrors the Vehicle-scoped-by-Client precedent. Deliberately a plain
   * method (not `computed()`, which only tracks signal reads) — same pattern as
   * `selectedVehicleTitulaire()` above for deriving from a plain FormControl value, called
   * directly from the template on every change-detection pass. */
  protected fraisSuggestionsKey(): string {
    return `${this.form.controls.processTemplateId.value}:${this.form.controls.clientId.value}`;
  }

  private lastFraisSuggestions: DepenseSuggestionOption[] = [];

  protected readonly fraisSuggestions = (): Observable<SearchableSelectSuggestions> => {
    const processTemplateId = this.form.controls.processTemplateId.value;
    const clientId = this.form.controls.clientId.value;
    return this.depenseService.suggestions(processTemplateId, clientId).pipe(
      tap((result) => {
        this.lastFraisSuggestions = [...result.recents, ...result.frequents, ...result.teamRecents];
      }),
      map((result) => ({
        recents: result.recents.map((o) => ({ id: o.id, label: o.label })),
        frequents: result.frequents.map((o) => ({ id: o.id, label: o.label })),
        teamRecents: result.teamRecents.map((o) => ({ id: o.id, label: o.label })),
      }))
    );
  };

  private buildFraisRow(): FraisRowGroup {
    const row = this.fb.group({
      libelle: this.fb.control('', Validators.required),
      montant: this.fb.control<number | null>(null, [Validators.required, Validators.min(0.01)]),
    });
    row.controls.libelle.valueChanges.subscribe(() => {
      const libelle = row.controls.libelle.value;
      const match = this.lastFraisSuggestions.find((s) => s.label === libelle);
      if (match && !row.controls.montant.dirty) {
        row.controls.montant.setValue(match.montant);
      }
    });
    return row;
  }

  protected addFraisRow(): void {
    this.fraisInitiaux.push(this.buildFraisRow());
  }

  protected removeFraisRow(index: number): void {
    this.fraisInitiaux.removeAt(index);
  }

  ngOnInit(): void {
    this.draft = this.formDraftService.attach('dossier-form', this.form, this.destroyRef);
    this.processTemplateService.listSortedByUsage({ per_page: 100 }).subscribe((templates) => this.processTemplates.set(templates));
    this.documentTypeService.list({ per_page: 100 }).subscribe((response) => this.documentTypes.set(response.data));

    // Prefill from a shortcut link (Bloc 8 — Véhicule/Client/Dossier/Fichier "Créer un dossier"),
    // same query-param idiom as the portal's dossier-request.component.ts. `consumePrefill` scopes
    // both the explicit vehicleId selection and the "open the picker, ambiguous" fallback below
    // to just the first vehicle-list resolution after a prefilled client — a later manual
    // client change by the user falls back to the normal (unprefilled) behaviour.
    const queryClientId = Number(this.route.snapshot.queryParamMap.get('clientId')) || null;
    let prefillVehicleId = Number(this.route.snapshot.queryParamMap.get('vehicleId')) || null;
    const prefillFichierId = Number(this.route.snapshot.queryParamMap.get('fichierId')) || null;
    let consumePrefill = !!queryClientId || !!prefillFichierId;

    this.form.controls.clientId.valueChanges.subscribe((clientId) => {
      this.form.controls.vehicleId.setValue(null);
      this.vehicles.set([]);
      // Preselected files are scoped to the previous client's library — stale once the client changes.
      this.preselectedFiles.set(new Map());
      if (clientId) {
        this.vehiclesLoading.set(true);
        this.vehicleService
          .list({ client_id: clientId, per_page: 100 })
          .subscribe({
            next: (response) => {
              this.vehicles.set(response.data);
              this.vehiclesLoading.set(false);
              if (consumePrefill && prefillVehicleId && response.data.some((v) => v.id === prefillVehicleId)) {
                // Explicit prefill wins over the "single vehicle" smart default below.
                this.form.controls.vehicleId.setValue(prefillVehicleId);
              } else if (response.data.length === 1) {
                // Smart default: a single vehicle for this client is almost certainly the
                // one being registered — pre-select it, but leave it fully editable.
                this.form.controls.vehicleId.setValue(response.data[0].id);
              } else if (consumePrefill && !prefillVehicleId && response.data.length > 1) {
                // Arrived via a Client-only shortcut with several vehicles to choose from —
                // open the picker instead of leaving the choice silently unset. Deferred: the
                // picker's [uiDisabled] binding (tied to vehiclesLoading()) hasn't flushed to
                // the child yet at this point in a zoneless app — calling openPanel()
                // synchronously here would see the stale "still disabled" value and no-op.
                setTimeout(() => this.vehicleSelect()?.openPanel());
              }
              consumePrefill = false;
              prefillVehicleId = null;
            },
            error: () => this.vehiclesLoading.set(false),
          });
      }
      this.resolveTarif();
    });

    this.form.controls.processTemplateId.valueChanges.subscribe((id) => {
      // Native <select> change events hand back the option's DOM value as a string
      // (e.g. "3"), not the numeric FormControl value — coerce before comparing.
      const numericId = id === null ? null : Number(id);
      this.selectedTemplate.set(this.processTemplates().find((t) => t.id === numericId) ?? null);
      this.autoAttachFromPrefillFichier();
      this.resolveTarif();
    });

    if (queryClientId) {
      this.form.controls.clientId.setValue(queryClientId);
      this.clientService.get(queryClientId).subscribe((c) => {
        this.clientInitialOption.set({ id: c.id, label: clientDisplayName(c) });
      });
    } else if (prefillFichierId) {
      // Bibliothèque de fichiers → "Attacher à un nouveau dossier" (Bloc 8 #6) — Client is
      // derived from the file (a Fichier always belongs to exactly one client), never passed
      // as its own query param. Fetched via clientService (not fichier.clientNom) to reuse the
      // same clientDisplayName() formatting as every other prefill entry point.
      this.fichierService.get(prefillFichierId).subscribe((f) => {
        this.prefillFichier.set(f);
        this.form.controls.clientId.setValue(f.clientId);
        this.clientService.get(f.clientId).subscribe((c) => {
          this.clientInitialOption.set({ id: c.id, label: clientDisplayName(c) });
        });
      });
    }
  }

  /** Draft restore can't be a plain `form.patchValue()` (the default `FormDraftHandle.restore()`
   * behavior) — clientId is a raw id, and the Client searchable select needs it resolved via
   * clientService.get() or it'd render the fallback "id as label" (a bare number) instead of the
   * client's actual name. Same fix as vehicle-form's restoreDraft(). */
  protected restoreDraft(): void {
    this.draft.restore((value) => {
      const draftValue = value as { clientId?: number | null } & Record<string, unknown>;
      this.form.patchValue(draftValue);
      if (draftValue.clientId) {
        this.clientService.get(draftValue.clientId).subscribe((c) => {
          this.clientInitialOption.set({ id: c.id, label: clientDisplayName(c) });
        });
      }
    });
  }

  /**
   * Auto-attaches the prefilled Fichier (Bloc 8 #6) to any pièce of the just-chosen template
   * whose documentTypeId matches one of the file's past usages — reuses `preselectedFiles`/
   * `attachPreselectedFiles()` exactly as the manual "Choisir un fichier existant" picker does,
   * so submission needs no special-casing. Guarded per-slot (`!next.has(...)`) so it never
   * overwrites a slot the user already picked by hand; safe to re-run on every template change.
   */
  private autoAttachFromPrefillFichier(): void {
    const fichier = this.prefillFichier();
    const template = this.selectedTemplate();
    if (!fichier || !template) {
      return;
    }
    this.preselectedFiles.update((map) => {
      const next = new Map(map);
      for (const doc of template.documentsRequis) {
        if (!next.has(doc.documentTypeId) && fichier.usages?.some((u) => u.documentTypeId === doc.documentTypeId)) {
          next.set(doc.documentTypeId, fichier);
        }
      }
      return next;
    });
  }

  /**
   * Preview only — CreateDossierAction re-resolves the same rates server-side at
   * submit time. Skips overwriting `prix` once the admin has edited it by hand
   * (control.dirty is only set by user interaction, never by our own setValue calls).
   */
  private resolveTarif(): void {
    const clientId = this.form.controls.clientId.value;
    const processTemplateId = this.form.controls.processTemplateId.value;

    if (!clientId || !processTemplateId) {
      this.montantBase.set(null);
      this.tarifSpecifique.set(null);
      return;
    }

    this.resolvingTarif.set(true);
    this.tarifResolutionService.resolve(Number(clientId), Number(processTemplateId)).subscribe({
      next: (resolution) => {
        this.montantBase.set(resolution.montantBase);
        this.tarifSpecifique.set(resolution.tarifSpecifique);
        if (!this.form.controls.prix.dirty) {
          const suggested = resolution.tarifSpecifique?.montant ?? resolution.montantBase;
          this.form.controls.prix.setValue(suggested ?? null);
        }
        this.resolvingTarif.set(false);
      },
      error: () => this.resolvingTarif.set(false),
    });
  }

  protected invalidFieldsCount(): number {
    return Object.values(this.form.controls).filter((control) => control.invalid).length;
  }

  protected dossierTypeLabel(type: DossierType): string {
    return DOSSIER_TYPE_LABELS[type] ?? type;
  }

  protected documentTypeLabel(documentTypeId: number): string {
    return this.documentTypes().find((d) => d.id === documentTypeId)?.label ?? `#${documentTypeId}`;
  }

  protected totalDelaiJours(template: ProcessTemplate): number {
    return template.etapes.reduce((sum, e) => sum + (e.delaiJours ?? 0), 0);
  }

  /** Anchoring reference point — flags only the single top entry (list is already sorted
   * by usage), and only when it has genuinely been used at least once. */
  protected isMostUsedTemplate(template: ProcessTemplate): boolean {
    const top = this.processTemplates()[0];
    return !!top && top.id === template.id && (top.dossiersCount ?? 0) > 0;
  }

  protected preselectedFor(documentTypeId: number): Fichier | undefined {
    return this.preselectedFiles().get(documentTypeId);
  }

  protected openPicker(documentTypeId: number): void {
    if (!this.form.controls.clientId.value) {
      return;
    }
    this.pickerTargetDocumentTypeId = documentTypeId;
    this.pickerSearch.set('');
    this.pickerOpen.set(true);
    this.loadPickerFiles(1);
  }

  protected closePicker(): void {
    this.pickerOpen.set(false);
    this.pickerTargetDocumentTypeId = null;
  }

  protected onPickerSearch(value: string): void {
    this.pickerSearch.set(value);
    this.loadPickerFiles(1);
  }

  protected onPickerPageChange(page: number): void {
    this.loadPickerFiles(page);
  }

  protected onFilePicked(fichier: Fichier): void {
    const documentTypeId = this.pickerTargetDocumentTypeId;
    if (documentTypeId === null) {
      return;
    }
    this.preselectedFiles.update((map) => {
      const next = new Map(map);
      next.set(documentTypeId, fichier);
      return next;
    });
    this.closePicker();
  }

  protected removePreselected(documentTypeId: number): void {
    this.preselectedFiles.update((map) => {
      const next = new Map(map);
      next.delete(documentTypeId);
      return next;
    });
  }

  private loadPickerFiles(page: number): void {
    const clientId = this.form.controls.clientId.value;
    if (!clientId) {
      return;
    }
    this.pickerLoading.set(true);
    // Scoped to the client only, not document_type_id: that filter only matches files
    // already USED on that document type elsewhere, which would hide a freshly
    // uploaded, not-yet-categorized file — exactly the file most likely to be reused here.
    this.fichierService
      .list({ client_id: clientId, search: this.pickerSearch(), page })
      .subscribe((response) => {
        this.pickerFiles.set(response.data);
        this.pickerMeta.set(response.meta);
        this.pickerLoading.set(false);
      });
  }

  protected submit(): void {
    if (this.form.invalid || this.fraisInitiaux.invalid) {
      this.form.markAllAsTouched();
      this.fraisInitiaux.markAllAsTouched();
      return;
    }

    const raw = this.form.getRawValue();
    this.saving.set(true);
    this.dossierService
      .createOne({
        clientId: raw.clientId!,
        vehicleId: raw.vehicleId!,
        processTemplateId: raw.processTemplateId!,
        prix: raw.prix,
      })
      .subscribe({
        next: (dossier) => {
          forkJoin([
            this.attachPreselectedFiles(dossier.id, dossier.documents),
            this.submitFraisInitiaux(dossier.id),
          ]).subscribe({
            next: () => {
              this.notifications.success('Dossier créé.');
              this.draft.clear();
              this.router.navigate(['/dossiers', dossier.id]);
            },
            error: () => {
              this.saving.set(false);
              this.notifications.error(
                "Dossier créé, mais certaines pièces jointes ou dépenses initiales n'ont pas pu être enregistrées."
              );
              this.draft.clear();
              this.router.navigate(['/dossiers', dossier.id]);
            },
          });
        },
        error: () => this.saving.set(false),
      });
  }

  /** Same forkJoin-chaining pattern as attachPreselectedFiles() — the dossier doesn't exist
   * yet at form-validation time, so each "Frais initiaux" row is submitted as its own
   * depenseService.create() call right after the dossier itself is created. */
  private submitFraisInitiaux(dossierId: number): Observable<unknown> {
    const calls = this.fraisInitiaux.controls.map((row) =>
      this.depenseService.create(dossierId, {
        libelle: row.controls.libelle.value,
        montant: row.controls.montant.value!,
        dateDepense: new Date().toISOString().slice(0, 10),
      })
    );
    return calls.length > 0 ? forkJoin(calls) : of(null);
  }

  /** Chains an attachDocument call per preselected slot — a pre-filled dossier is born with those pieces already provided, no upload involved (plan Bloc 3/8). */
  private attachPreselectedFiles(dossierId: number, documents: { id: number; documentTypeId: number }[]): Observable<unknown> {
    const preselected = this.preselectedFiles();
    const calls = documents
      .filter((doc) => preselected.has(doc.documentTypeId))
      .map((doc) => this.workflowService.attachDocument(dossierId, doc.id, preselected.get(doc.documentTypeId)!.id));

    return calls.length > 0 ? forkJoin(calls) : of(null);
  }
}

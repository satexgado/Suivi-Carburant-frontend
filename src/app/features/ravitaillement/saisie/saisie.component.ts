import { UnsavedChangesService } from '../../../core/unsaved/unsaved-changes.service';
import { UnsavedGuardDirective } from '../../../core/unsaved/unsaved-guard.directive';
import { Component, DestroyRef, Injector, OnInit, Signal, computed, inject, signal, untracked } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { FormControl, NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Observable, merge, of } from 'rxjs';
import { catchError, debounceTime, distinctUntilChanged, map, switchMap, tap } from 'rxjs/operators';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { DemandeCarburantService } from '../data/demande-carburant.service';
import { ReferenceDataService } from '../data/reference-data.service';
import { VehicleService } from '../../vehicles/data/vehicle.service';
import { TypeCarburant, Vehicle } from '../../../core/models/vehicle/vehicle.model';
import { ChauffeurService } from '../../chauffeurs/data/chauffeur.service';
import { MotifService } from '../../admin/reference-data/data/motif.service';
import { SiteService } from '../../admin/reference-data/data/site.service';
import { NotificationService } from '../../../core/services/notification.service';
import { RavitaillementBadgeService } from '../../../core/services/ravitaillement-badge.service';
import { AuthService } from '../../../core/services/auth.service';
import { Permission } from '../../../core/models/auth/permission.enum';
import { Anomalie, AnomalyType } from '../../../core/models/ravitaillement/anomalie.model';
import { DemandeCarburant, StatutDemande } from '../../../core/models/ravitaillement/demande-carburant.model';
import { ApiError } from '../../../core/models/common/api-response.model';
import { SaisieContext } from '../../../core/models/ravitaillement/saisie-context.model';
import { FichierService } from '../../fichiers/data/fichier.service';
import { DocumentTypeDynamique, ReferenceData } from '../../../core/models/ravitaillement/reference-data.model';
import { DsCardComponent } from '../../../design-system/ui/ds-card/ds-card.component';
import { DsBadgeComponent, DsBadgeVariant } from '../../../design-system/ui/ds-badge/ds-badge.component';
import { DsProcessStepperComponent, ProcessStepView } from '../../../design-system/ui/ds-process-stepper/ds-process-stepper.component';
import {
  DsSearchableSelectComponent,
  SearchableSelectOption,
  SearchableSelectSuggestions,
} from '../../../design-system/ui/ds-searchable-select/ds-searchable-select.component';
import { DraftRecoveryBannerComponent, FileUploadComponent, FileUploadValue, FcfaPipe } from '../../../shared';
import { FormDraftHandle, FormDraftService } from '../../../core/services/form-draft.service';
import { FIELD_LABELS } from '../../../core/config/field-labels';

const STEP_LABELS = ['Véhicule et mission', 'Relevés et montant', 'Justificatifs'] as const;

/** Which of the 3 named groups (S1/étape 5) a given form field lives in — drives which
 * mobile step focusFirstInvalidField() must jump to before it can focus/scroll to the field. */
/** Fields carried over from a rejected demande — see detail.component.ts::redo(). */
interface RedoSource {
  id: number;
  matricule: string;
  chauffeur: string;
  regionId: number;
  siteId: number;
  projetId: number;
  motif: string;
  typeCarburant: TypeCarburant | null;
  motifRejetLabel: string | null;
  motifRejetPrecision: string | null;
  kmAvant?: number;
  montant?: number;
  justification?: string | null;
  photoCompteurFichierId?: number | null;
  photoFactureFichierId?: number | null;
  documents?: { documentTypeId: number; fichierId: number }[];
}

/** The fields the history can pre-select, in the order they are applied (région before site — a site brings its région). */
type AutofillField = 'chauffeur' | 'regionId' | 'siteId' | 'projetId' | 'motif';
/** Where a pre-selected value comes from; a higher rank may replace a lower one while the user has not touched the field. */
type AutofillSource = 'derniere' | 'chauffeur' | 'vehicule';
const AUTOFILL_FIELDS: AutofillField[] = ['chauffeur', 'regionId', 'siteId', 'projetId', 'motif'];
const AUTOFILL_RANK: Record<AutofillSource, number> = { derniere: 1, chauffeur: 2, vehicule: 3 };
const AUTOFILL_HINTS: Record<AutofillSource, string> = {
  vehicule: 'habituel pour ce véhicule',
  chauffeur: 'habituel pour ce chauffeur',
  derniere: 'repris de votre dernière saisie',
};

const FIELD_STEP: Record<string, 0 | 1 | 2> = {
  date: 0,
  matricule: 0,
  typeCarburant: 0,
  chauffeur: 0,
  regionId: 0,
  siteId: 0,
  projetId: 0,
  motif: 0,
  justification: 1,
  kmAvant: 1,
  montant: 1,
};

@Component({
  selector: 'app-saisie',
  imports: [RouterLink, UnsavedGuardDirective, 
    ReactiveFormsModule,
    NgTemplateOutlet,
    DsCardComponent,
    DsBadgeComponent,
    DsSearchableSelectComponent,
    FileUploadComponent,
    DraftRecoveryBannerComponent,
    DsProcessStepperComponent,
    FcfaPipe,
  ],
  templateUrl: './saisie.component.html',
  styleUrl: './saisie.component.scss',
})
export class SaisieComponent implements OnInit {
  private readonly unsaved = inject(UnsavedChangesService);
  private readonly fichiers = inject(FichierService);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly demandeService = inject(DemandeCarburantService);
  private readonly referenceDataService = inject(ReferenceDataService);
  private readonly vehicleService = inject(VehicleService);
  private readonly chauffeurService = inject(ChauffeurService);
  private readonly motifService = inject(MotifService);
  private readonly siteService = inject(SiteService);
  private readonly notifications = inject(NotificationService);
  private readonly badges = inject(RavitaillementBadgeService);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly formDraftService = inject(FormDraftService);
  private readonly injector = inject(Injector);
  protected draft!: FormDraftHandle;

  protected readonly saving = signal(false);
  protected readonly referenceData = signal<ReferenceData | null>(null);

  // ---- Modification of an existing demande (route demandes/:id/modifier) ----
  // The same form, pre-filled with the demande: an administrator may modify any demande, its author while it is pending (the
  // server decides — DemandeCarburantPolicy::update — and says so through `canEdit`). Nothing is a draft here, nothing is autofilled,
  // and a photo already attached is kept unless a new file is chosen.
  /** Id of the demande being modified; null on the creation form. */
  protected readonly editingId: number | null = (() => {
    const id = this.route.snapshot.paramMap.get('id');
    return id ? Number(id) : null;
  })();
  protected readonly isEditing = this.editingId !== null;
  protected readonly editingDemande = signal<DemandeCarburant | null>(null);
  protected readonly editingLoading = signal(this.isEditing);
  protected readonly editLoadFailed = signal(false);
  /** The server refused the save because the demande changed or was decided meanwhile: the screen says so and offers to reload it. */
  protected readonly editConflict = signal<string | null>(null);
  /** What the demande already has: those justificatifs count as given (the required-photo checks) and are kept on save. */
  protected readonly existingAttachments = signal<{ compteur: boolean; facture: boolean; documents: number[] }>({ compteur: false, facture: false, documents: [] });

  protected readonly editNotice = computed(() => {
    const demande = this.editingDemande();
    if (!demande) return '';
    return demande.statut === StatutDemande.EnAttente
      ? 'Cette demande est en attente de validation. Vos modifications sont enregistrées à votre nom, et les responsables en sont prévenus.'
      : `Cette demande est déjà ${demande.statut === StatutDemande.Valide ? 'validée' : 'rejetée'} : seul un administrateur peut la modifier. Son statut ne change pas ; la modification est enregistrée à votre nom et l'auteur en est prévenu.`;
  });

  protected readonly photoCompteurControl = this.fb.control<FileUploadValue | null>(null);
  protected readonly photoFactureControl = this.fb.control<FileUploadValue | null>(null);

  // Progress meter (see progressCompleted/progressTotal below) needs these as real signals
  // — same reason as siteIdValue/formValue further down: a plain FormControl.value read
  // inside a computed() never re-runs on its own.
  private readonly photoCompteurValue = toSignal(this.photoCompteurControl.valueChanges, {
    initialValue: this.photoCompteurControl.value,
  });
  private readonly photoFactureValue = toSignal(this.photoFactureControl.valueChanges, {
    initialValue: this.photoFactureControl.value,
  });

  // The 2 fixed justificatifs follow the admin's setting on their DocumentType ("Types de documents"): asked or not (actif),
  // required or not (obligatoire). Until the reference data is loaded — or when an older server does not send it — both are
  // asked and required, as they always were (audit B-10: sending without them used to be possible, only flagged as an
  // anomaly). The server-side "manquante" anomalies stay in every case: an absent photo is always visible to the responsable.
  protected readonly photoCompteurAsked = computed(() => this.referenceData()?.photosFixes?.photo_compteur.actif ?? true);
  protected readonly photoFactureAsked = computed(() => this.referenceData()?.photosFixes?.photo_facture.actif ?? true);
  protected readonly photoCompteurRequired = computed(
    () => this.photoCompteurAsked() && (this.referenceData()?.photosFixes?.photo_compteur.obligatoire ?? true),
  );
  protected readonly photoFactureRequired = computed(
    () => this.photoFactureAsked() && (this.referenceData()?.photosFixes?.photo_facture.obligatoire ?? true),
  );
  protected readonly photoCompteurMissing = computed(() => this.photoCompteurRequired() && !this.photoCompteurValue() && !this.existingAttachments().compteur);
  protected readonly photoFactureMissing = computed(() => this.photoFactureRequired() && !this.photoFactureValue() && !this.existingAttachments().facture);
  protected readonly photosMissing = computed(() => this.photoCompteurMissing() || this.photoFactureMissing());

  /** Added document types set to "Obligatoire" that still have no file: they block the sending like the fixed photos do. */
  protected readonly dynamicRequiredMissing = computed(() =>
    (this.referenceData()?.documentTypesDynamiques ?? []).filter(
      (d) => d.obligatoire && !this.dynamicDocumentValues.get(d.id)?.() && !this.existingAttachments().documents.includes(d.id),
    ),
  );
  /** Reads the signal-backed list (not the control's plain `.value`) so the template updates as soon as a file is chosen. */
  protected isDynamicDocumentMissing(docTypeId: number): boolean {
    return this.dynamicRequiredMissing().some((d) => d.id === docTypeId);
  }

  /** True when at least one justificatif is asked but not required — the form's subtitle then says so. */
  protected readonly hasOptionalDocuments = computed(
    () =>
      (this.photoCompteurAsked() && !this.photoCompteurRequired()) ||
      (this.photoFactureAsked() && !this.photoFactureRequired()) ||
      (this.referenceData()?.documentTypesDynamiques ?? []).some((d) => !d.obligatoire),
  );
  /** Any required justificatif (fixed photo or added type) still missing. */
  protected readonly documentsMissing = computed(() => this.photosMissing() || this.dynamicRequiredMissing().length > 0);

  // One independent FileUploadValue control per active, non-locked DocumentType — appears/
  // disappears on the form as referenceData()'s documentTypesDynamiques changes (an admin
  // (de)activating a type), same "outside the reactive FormGroup" pattern as the 2 fixed
  // photo controls above. Created lazily so the same control instance is reused across
  // change-detection passes (a fresh instance per render would drop the user's selection).
  private readonly dynamicDocumentControls = new Map<number, FormControl<FileUploadValue | null>>();
  // Signal counterpart of the map above, same lazy-creation reason as photoCompteurValue —
  // documentControlFor() is first called from the template (not an injection context), so
  // toSignal() here needs the injector captured in the constructor above, and runs inside
  // untracked() because the template executes in a reactive context (NG0602 otherwise).
  private readonly dynamicDocumentValues = new Map<number, Signal<FileUploadValue | null>>();

  protected documentControlFor(docTypeId: number): FormControl<FileUploadValue | null> {
    let control = this.dynamicDocumentControls.get(docTypeId);
    if (!control) {
      control = this.fb.control<FileUploadValue | null>(null);
      this.dynamicDocumentControls.set(docTypeId, control);
      this.dynamicDocumentValues.set(
        docTypeId,
        untracked(() => toSignal(control!.valueChanges, { initialValue: null, injector: this.injector }))
      );
    }
    return control;
  }

  protected acceptFor(docType: DocumentTypeDynamique): string {
    return docType.extensionsAutorisees.map((ext) => `.${ext}`).join(',');
  }

  /** A1 — replaces the unconditional 🔴 that used to render regardless of the anomaly's
   * actual severite, an accuracy bug fixed as a byproduct of this accessibility pass. */
  protected severiteVariant(severite: 'haute' | 'moyenne'): DsBadgeVariant {
    return severite === 'haute' ? 'danger' : 'warning';
  }

  protected readonly form = this.fb.group({
    date: [new Date().toISOString().slice(0, 10), Validators.required],
    matricule: this.fb.control<string>('', Validators.required),
    // No static Validators.required — obligation is conditional (only when the matricule
    // doesn't resolve to a real active Vehicle) and toggled dynamically, see the matricule
    // resolution pipeline in ngOnInit() below.
    typeCarburant: this.fb.control<string>(''),
    chauffeur: this.fb.control<string>('', Validators.required),
    regionId: this.fb.control<number | null>(null, Validators.required),
    // number = picked site, string = typed name (allowFreeText) — see sitePayload().
    siteId: this.fb.control<number | string | null>(null, Validators.required),
    projetId: this.fb.control<number | null>(null, Validators.required),
    motif: this.fb.control<string>('', Validators.required),
    kmAvant: this.fb.control<number | null>(null, [Validators.required, Validators.min(0)]),
    montant: this.fb.control<number | null>(null, [Validators.required, Validators.min(0.01)]),
    justification: this.fb.control<string>('', Validators.maxLength(500)),
  });

  // FormControl.value is a plain property, not a signal — computed() can't tell it changed
  // on its own, so a control read by a computed() is exposed as a real signal first (see
  // siteIdValue below). Failure mode of the typeCarburant control: once
  // typeCarburant is disabled() (vehicle recognized, see the matricule resolution
  // pipeline below), Angular's FormGroup.value/valueChanges EXCLUDES it — so reading it
  // via formValue() (below) would see it vanish the moment it's auto-filled. A control's
  // own valueChanges keeps firing regardless of its disabled state, so this dedicated
  // signal is what formHasBasics/estimatedLitres/progressCompleted must read instead.
  protected readonly typeCarburantValue = toSignal(this.form.controls.typeCarburant.valueChanges, {
    initialValue: this.form.controls.typeCarburant.value,
  });

  // Resolved once the typed matricule matches a real active Vehicle — drives the
  // typeCarburant field's auto-fill/lock (see ngOnInit()) and the "Référence véhicule"
  // panel's recognition note.
  protected readonly resolvedVehicle = signal<Vehicle | null>(null);
  /** True once the lookup for the CURRENT matricule text has finished (false while typing / pending). */
  private readonly matriculeResolutionDone = signal(false);
  /** A matricule is typed, its lookup finished and matched no active vehicle. */
  protected readonly unknownMatriculeChecked = computed(() => this.matriculeResolutionDone() && !this.resolvedVehicle());

  // ---- Smart autofill (see SaisieContextBuilder on the backend) ----
  // History of the chosen vehicle / chauffeur and the user's own last demande: pre-selects the likely chauffeur,
  // région, site, projet and motif and ranks the pickers. A field is only ever filled while the user has not touched
  // it (control.dirty) and it is empty or still holds an earlier autofill — never over a typed, draft-restored or
  // « Refaire » value.
  protected readonly autofillSources = signal<Partial<Record<AutofillField, AutofillSource>>>({});
  protected readonly vehicleContext = signal<SaisieContext | null>(null);
  /** True while the history of the typed matricule is being fetched. */
  private readonly vehicleContextLoading = signal(false);
  /** DC-06 — a matricule is typed and the vehicle lookup / its history has not answered yet: the « Référence véhicule » panel says so instead of announcing « non reconnu » or « aucun historique ». */
  protected readonly vehicleChecking = computed(() => !!this.formValue().matricule && (!this.matriculeResolutionDone() || this.vehicleContextLoading()));
  protected readonly chauffeurContext = signal<SaisieContext | null>(null);
  private readonly contextCache = new Map<string, SaisieContext>();
  /** Re-arms the pickers' suggestions (ds-searchable-select's suggestionsKey) whenever the context they rank by changes. */
  protected readonly contextKey = computed(() => `${this.vehicleContext()?.vehicle?.matricule ?? ''}|${this.chauffeurContext()?.chauffeur?.nom ?? ''}`);
  /** The context that ranks région / projet / site / motif: the vehicle's history when it has one, else the chauffeur's. */
  private readonly activeContext = computed(() => (this.vehicleContext()?.vehicle ? this.vehicleContext() : this.chauffeurContext()));
  private readonly activeContextLabel = computed(() =>
    this.vehicleContext()?.vehicle ? 'de ce véhicule' : `de ${this.chauffeurContext()?.chauffeur?.nom ?? 'ce chauffeur'}`,
  );

  protected readonly probableRegions = computed(() => {
    const regions = this.referenceData()?.regions ?? [];
    return (this.activeContext()?.regions ?? []).slice(0, 3).map((r) => regions.find((x) => x.id === r.id)).filter((r): r is NonNullable<typeof r> => !!r);
  });
  protected readonly probableProjets = computed(() => {
    const projets = this.referenceData()?.projets ?? [];
    return (this.activeContext()?.projets ?? []).slice(0, 3).map((p) => projets.find((x) => x.id === p.id)).filter((p): p is NonNullable<typeof p> => !!p);
  });

  /** Km / montant aids: what history knows about the chosen vehicle (nothing is filled in automatically). */
  protected readonly lastKnownKm = computed(() => this.vehicleContext()?.vehicle?.lastKm ?? null);
  protected readonly lastKnownKmDate = computed(() => this.vehicleContext()?.vehicle?.lastDate ?? null);
  protected readonly kmBelowLastKnown = computed(() => {
    const km = this.formValue().kmAvant;
    const last = this.lastKnownKm();
    return km != null && last != null && km < last;
  });
  protected readonly usualMontant = computed(() => {
    const v = this.vehicleContext()?.vehicle;
    if (!v) return null;
    return { typical: v.typicalMontant != null ? Math.round(v.typicalMontant) : null, last: Math.round(v.lastMontant) };
  });

  /** Set when this form was opened from a rejected demande ("Refaire cette demande"). */
  protected readonly redoSource = signal<RedoSource | null>(null);
  /** « Justification » is offered on a redo and an edit; it also stays when it already holds a text (restored draft). */
  protected readonly justificationAsked = signal(false);

  // S1 mobile / S2 — 3-step wizard, only active under the md breakpoint (768px,
  // _breakpoints.scss); desktop always renders all 3 saisie-group sections at once.
  protected readonly isMobile = signal(false);
  protected readonly currentStep = signal<0 | 1 | 2>(0);
  protected readonly stepLabels = STEP_LABELS;
  protected readonly fieldLabels = FIELD_LABELS;

  // S8 — deferred validation: a step only turns red after a first failed submit attempt,
  // never pre-emptively while the user is still filling the form.
  protected readonly submitAttempted = signal(false);

  protected readonly stepViews = computed<ProcessStepView[]>(() => {
    const step = this.currentStep();
    const attempted = this.submitAttempted();
    return STEP_LABELS.map((label, index) => {
      if (attempted && this.invalidFieldsCountForStep(index as 0 | 1 | 2) > 0) {
        return { label, state: 'error' as const };
      }
      // DC-01 — a step is only « done » when it really is complete: a passed step that still has
      // required fields (draft restored, field cleared afterwards) goes back to « upcoming ».
      if (index < step) {
        return { label, state: this.invalidFieldsCountForStep(index as 0 | 1 | 2) === 0 ? ('done' as const) : ('upcoming' as const) };
      }
      return { label, state: index === step ? 'current' : ('upcoming' as const) };
    });
  });

  /** S8 — which step (in order) currently has invalid fields, for the mobile footer's
   * "N champ(s) à corriger à l'étape X" message. null once every step is valid. */
  protected readonly firstErrorStep = computed<0 | 1 | 2 | null>(() => {
    if (!this.submitAttempted()) return null;
    for (const step of [0, 1, 2] as const) {
      if (this.invalidFieldsCountForStep(step) > 0) return step;
    }
    return null;
  });

  // S2 — sticky mobile banner, collapsed by default (a full inline panel would compete
  // with the fields for space on a small screen); expanding it reuses the exact same
  // #controlPanelContent template as the desktop side column below.
  protected readonly controlPanelExpanded = signal(false);

  protected readonly controlPanelSummary = computed(() => {
    if (!this.formHasBasics()) {
      const remaining = this.requiredFieldsChecklist().filter((f) => !f.done).length;
      return `${remaining} champ${remaining > 1 ? 's' : ''} requis restant${remaining > 1 ? 's' : ''}`;
    }
    if (this.previewLoading()) return 'Vérification…';
    const count = this.previewAlerts().length;
    const photos = this.previewPhotoTodos().length;
    if (count === 0) return photos > 0 ? `Aucune anomalie · ${photos} photo${photos > 1 ? 's' : ''} à joindre` : 'Aucune anomalie détectée';
    return `${count} anomalie${count > 1 ? 's' : ''} détectée${count > 1 ? 's' : ''}`;
  });

  // Site Mode 3 (search over ALL sites, label "Site · Région") — what we know about a site id
  // (label + région), fed by the reference data already loaded and by every search/page/
  // suggestions result, so picking a site can fill the région and a programmatic value
  // (draft, "reprise véhicule", "Refaire") can display its label.
  private readonly knownSites = new Map<number, { label: string; regionId: number }>();
  private readonly knownSitesVersion = signal(0);
  private readonly siteIdValue = toSignal(this.form.controls.siteId.valueChanges, {
    initialValue: this.form.controls.siteId.value,
  });

  protected readonly siteInitialOption = computed<SearchableSelectOption | null>(() => {
    this.knownSitesVersion();
    const site = this.siteIdValue();
    const known = typeof site === 'number' ? this.knownSites.get(site) : undefined;
    return known ? { id: site as number, label: known.label } : null;
  });

  private rememberSites(sites: { id: number | string; label: string; regionId?: number }[]): void {
    for (const s of sites) {
      if (typeof s.id === 'number' && s.regionId !== undefined) {
        this.knownSites.set(s.id, { label: s.label, regionId: s.regionId });
      }
    }
    this.knownSitesVersion.update((v) => v + 1);
  }

  private siteOptions(sites: { id: number; nom: string; regionId: number; regionNom: string; label?: string }[]): SearchableSelectOption[] {
    const rows = sites.map((s) => ({ id: s.id, label: s.label ?? `${s.nom} · ${s.regionNom}`, regionId: s.regionId }));
    this.rememberSites(rows);
    return rows.map(({ id, label }) => ({ id, label }));
  }

  protected readonly siteSearch = (query: string): Observable<SearchableSelectOption[]> =>
    this.siteService.listPaginated({ search: query, per_page: 20 }).pipe(map((response) => this.siteOptions(response.data)));

  protected readonly siteGetSuggestions = (): Observable<SearchableSelectSuggestions> => {
    const sites = (this.activeContext()?.sites ?? []).slice(0, 6);
    const contextual = sites.map((site) => ({ id: site.id, label: `${site.nom} · ${site.regionNom}`, hint: this.usageHint(site) }));
    this.rememberSites(sites.map((site, i) => ({ id: site.id, label: contextual[i].label, regionId: site.regionId })));
    return this.siteService.suggestions().pipe(
      tap((s) => this.rememberSites([...s.recents, ...s.frequents, ...(s.teamRecents ?? [])])),
      map((s) => (contextual.length ? { ...s, contextual: { label: `Sites habituels ${this.activeContextLabel()}`, options: contextual } } : s)),
    );
  };

  protected readonly siteLoadPage = (offset: number, limit: number): Observable<SearchableSelectOption[]> =>
    this.siteService.listPaginated({ page: offset / limit + 1, per_page: limit }).pipe(map((response) => this.siteOptions(response.data)));

  // A write-only account (ravitaillement:write without vehicles:read / chauffeurs:read / ravitaillement:read) types its
  // matricule and chauffeur as free text: the lookups below are skipped for it instead of 403-ing into error toasts.
  private readonly canReadVehicles = this.authService.hasPermission(Permission.VehiclesRead);
  // GET /chauffeurs/suggestions also accepts ravitaillement:write (this form's picker); the full list does not.
  private readonly canReadChauffeurs = this.authService.hasAnyPermission([Permission.ChauffeursRead, Permission.ChauffeursManage]);
  private readonly canSuggestChauffeurs = this.canReadChauffeurs || this.authService.hasPermission(Permission.RavitaillementWrite);

  protected readonly vehicleSearch = (query: string): Observable<SearchableSelectOption[]> =>
    !this.canReadVehicles ? of([]) : this.vehicleService
      .list({ search: query, per_page: 20, actif: true })
      .pipe(
        map((response) =>
          response.data
            .filter((v) => !!v.immatriculation)
            .map((v) => ({ id: v.immatriculation!, label: `${v.immatriculation} · ${v.marque} ${v.modele}` }))
        )
      );

  protected readonly chauffeurSearch = (query: string): Observable<SearchableSelectOption[]> =>
    !this.canReadChauffeurs ? of([]) : this.chauffeurService
      .list({ search: query, per_page: 20, actif: true })
      .pipe(map((response) => response.data.map((c) => ({ id: c.nom, label: c.nom }))));

  // Mode 3 (see design-system-page.component.ts) — "Récents"/"Fréquents"/"Tous" shown
  // when the field opens with an empty query, alongside the xSearch functions above
  // which stay in charge once the user types. loadPage translates (offset, limit) to
  // page/per_page — always exact since ALL_PAGE_SIZE (100) equals per_page's max, so
  // offset is always a multiple of limit.
  protected readonly vehicleGetSuggestions = (): Observable<SearchableSelectSuggestions> => {
    const base$: Observable<SearchableSelectSuggestions> = this.canReadVehicles ? this.vehicleService.suggestions() : of({ recents: [], frequents: [] });
    const ctx = this.chauffeurContext();
    const contextual = (ctx?.vehicles ?? []).slice(0, 6).map((v) => ({ id: v.matricule, label: v.matricule, hint: this.usageHint(v) }));
    return base$.pipe(
      map((s) => (contextual.length ? { ...s, contextual: { label: `Véhicules habituels de ${ctx?.chauffeur?.nom}`, options: contextual } } : s)),
    );
  };

  protected readonly vehicleLoadPage = (offset: number, limit: number): Observable<SearchableSelectOption[]> =>
    !this.canReadVehicles ? of([]) : this.vehicleService
      .list({ page: offset / limit + 1, per_page: limit, actif: true })
      .pipe(
        map((response) =>
          response.data
            .filter((v) => !!v.immatriculation)
            .map((v) => ({ id: v.immatriculation!, label: `${v.immatriculation} · ${v.marque} ${v.modele}` }))
        )
      );

  protected readonly chauffeurGetSuggestions = (): Observable<SearchableSelectSuggestions> => {
    const base$: Observable<SearchableSelectSuggestions> = this.canSuggestChauffeurs ? this.chauffeurService.suggestions() : of({ recents: [], frequents: [] });
    const contextual = (this.vehicleContext()?.chauffeurs ?? []).slice(0, 8).map((c) => ({ id: c.nom, label: c.nom, hint: this.usageHint(c) }));
    return base$.pipe(map((s) => (contextual.length ? { ...s, contextual: { label: 'Ont déjà conduit ce véhicule', options: contextual } } : s)));
  };

  protected readonly chauffeurLoadPage = (offset: number, limit: number): Observable<SearchableSelectOption[]> =>
    !this.canReadChauffeurs ? of([]) : this.chauffeurService
      .list({ page: offset / limit + 1, per_page: limit, actif: true })
      .pipe(map((response) => response.data.map((c) => ({ id: c.nom, label: c.nom }))));

  protected readonly motifSearch = (query: string): Observable<SearchableSelectOption[]> =>
    this.motifService
      .listPaginated({ search: query, per_page: 20 })
      .pipe(map((response) => response.data.map((m) => ({ id: m.nom, label: m.nom }))));

  protected readonly motifGetSuggestions = (): Observable<SearchableSelectSuggestions> => {
    const contextual = (this.activeContext()?.motifs ?? []).slice(0, 6).map((m) => ({ id: m.nom, label: m.nom, hint: this.usageHint(m) }));
    return this.motifService
      .suggestions()
      .pipe(map((s) => (contextual.length ? { ...s, contextual: { label: `Motifs habituels ${this.activeContextLabel()}`, options: contextual } } : s)));
  };

  /** « 12 fois · dernier 03/10 » — what an option of a contextual section says about its history. */
  private usageHint(item: { count: number; lastDate: string | null }): string {
    if (item.count === 0) return '';
    return `${item.count} fois${item.lastDate ? ` · dernier ${this.shortDate(item.lastDate)}` : ''}`;
  }

  protected shortDate(iso: string, withYear = false): string {
    const [year, month, day] = iso.split('-');
    return withYear ? `${day}/${month}/${year}` : `${day}/${month}`;
  }

  protected readonly motifLoadPage = (offset: number, limit: number): Observable<SearchableSelectOption[]> =>
    this.motifService
      .listPaginated({ page: offset / limit + 1, per_page: limit })
      .pipe(map((response) => response.data.map((m) => ({ id: m.nom, label: m.nom }))));

  // "Contrôle automatique" live preview.
  protected readonly previewAnomalies = signal<Anomalie[]>([]);
  /** DC-07 — real signals (régression, plafond, doublon…): what the user can do nothing about by filling the form further. */
  protected readonly previewAlerts = computed(() => this.previewAnomalies().filter((a) => !this.isMissingPhotoAnomaly(a)));
  /** DC-07 — a photo not attached yet is a task, not an anomaly: listed apart, in neutral colours. */
  protected readonly previewPhotoTodos = computed(() =>
    this.previewAnomalies()
      .filter((a) => this.isMissingPhotoAnomaly(a))
      .map((a) => (a.type === AnomalyType.MissingInvoice ? 'la photo de la facture' : 'la photo du compteur')),
  );
  protected readonly previewLoading = signal(false);
  protected readonly previousKm = signal<number | null>(null);

  // Same bug class as siteIdValue above (computed() can't see plain FormGroup
  // value changes on its own) — formHasBasics was permanently stuck at its
  // initial `false`, so the "Contrôle automatique" panel never left its
  // "Renseignez…" placeholder even once matricule/date/kmAvant were filled in
  // (audit finding — the live anomaly preview itself worked, only this gate
  // never updated to reveal it).
  private readonly formValue = toSignal(this.form.valueChanges, { initialValue: this.form.getRawValue() });

  // C3 — single source of truth for "what does the automatic control need before it can
  // run", shared by requiredFieldsChecklist (the progressive checklist below) and
  // buildPreviewRequest()'s own guard. Before this helper existed, the two kept their own
  // independent copies of this same field list that had to be manually kept in sync (see
  // the historical comment that used to sit on buildPreviewRequest() warning about exactly
  // that) — a real risk, not just a style nit: a mismatch means either the preview never
  // fires when the checklist says it's complete, or a false-positive "clean" result renders
  // while a required field is still empty.
  private requiredFieldsFrom(
    raw: { matricule?: string; date?: string; kmAvant?: number | null; montant?: number | null },
    typeCarburantReady: boolean
  ): { label: string; done: boolean }[] {
    return [
      { label: 'Matricule', done: !!raw.matricule },
      { label: 'Type de carburant', done: typeCarburantReady },
      { label: 'Date', done: !!raw.date },
      { label: FIELD_LABELS.kmCompteur, done: !!raw.kmAvant },
      { label: FIELD_LABELS.montant, done: !!raw.montant },
    ];
  }

  protected readonly requiredFieldsChecklist = computed(() => {
    const raw = this.formValue();
    const typeCarburantReady = !!this.resolvedVehicle() || !!this.typeCarburantValue();
    return this.requiredFieldsFrom(raw, typeCarburantReady);
  });

  // Must match buildPreviewRequest()'s own guard below: if this fires on fewer
  // fields, the "Vérification…" panel falls through to "Aucune anomalie
  // détectée" while montant is still empty and no check ever ran
  // (audit finding — a false-positive "clean" result).
  protected readonly formHasBasics = computed(() => this.requiredFieldsChecklist().every((f) => f.done));

  // Litres is no longer user-entered — server-computed from montant/prix_du_litre at
  // creation time (see plan §Suite module carburant, phase C ; prix_du_litre split into
  // essence/gasoil per plan §Suite module carburant — scission prix du litre). This
  // purely-informative client-side preview mirrors the exact same formula (picking the
  // price matching the resolved or manually-chosen fuel type) so the user sees an estimate
  // before submitting; the authoritative value is always recomputed server-side.
  protected readonly estimatedLitres = computed(() => {
    const data = this.referenceData();
    const typeCarburant = this.typeCarburantValue();
    const montant = this.formValue().montant;
    if (!data || !typeCarburant || !montant || montant <= 0) return null;
    const prixLitre = typeCarburant === 'essence' ? data.prixLitreEssence : data.prixLitreGasoil;
    return prixLitre ? Math.round((montant / prixLitre) * 100) / 100 : null;
  });

  /** S6 — distance since the last known reading, for the inline hint under "Km au
   * compteur". Reuses previousKm() (already fetched via the live anomaly preview) rather
   * than a new call. */
  protected readonly kmSincePreviousReading = computed(() => {
    const prev = this.previousKm();
    const km = this.formValue().kmAvant;
    if (prev == null || km == null) return null;
    return km - prev;
  });

  /**
   * Progress meter denominator: the 10 required FormGroup fields (9 + the Type de
   * carburant field) + the 2 fixed photo slots + every currently-active dynamic
   * DocumentType flagged obligatoire — the same set the subtitle above already promises
   * ("tous les champs sont obligatoires"), so the total tracks whatever an admin has
   * configured rather than a number hardcoded here.
   */
  protected readonly progressTotal = computed(() => {
    const dynamicRequired = (this.referenceData()?.documentTypesDynamiques ?? []).filter((d) => d.obligatoire).length;
    return 10 + (this.photoCompteurRequired() ? 1 : 0) + (this.photoFactureRequired() ? 1 : 0) + dynamicRequired;
  });

  protected readonly progressCompleted = computed(() => {
    const raw = this.formValue();
    let completed = 0;

    if (raw.date) completed++;
    if (raw.matricule) completed++;
    if (this.typeCarburantValue()) completed++;
    if (raw.chauffeur) completed++;
    if (raw.regionId !== null) completed++;
    if (raw.siteId !== null) completed++;
    if (raw.projetId !== null) completed++;
    if (raw.motif) completed++;
    if (raw.kmAvant !== null) completed++;
    if (raw.montant !== null) completed++;

    // Only the required justificatifs count: an optional photo, filled or not, is outside the total.
    if (this.photoCompteurRequired() && (this.photoCompteurValue() || this.existingAttachments().compteur)) completed++;
    if (this.photoFactureRequired() && (this.photoFactureValue() || this.existingAttachments().facture)) completed++;

    for (const docType of this.referenceData()?.documentTypesDynamiques ?? []) {
      if (docType.obligatoire && (this.dynamicDocumentValues.get(docType.id)?.() || this.existingAttachments().documents.includes(docType.id))) {
        completed++;
      }
    }

    return completed;
  });

  /** DC-08 — what is left to do (a blank form already counts its pre-filled fields as « complétés », which flattered the progress). */
  protected readonly progressRemaining = computed(() => Math.max(0, this.progressTotal() - this.progressCompleted()));

  protected readonly progressPercent = computed(() => {
    const total = this.progressTotal();
    return total > 0 ? Math.round((this.progressCompleted() / total) * 100) : 0;
  });

  ngOnInit(): void {
    this.referenceDataService.get().subscribe((data) => {
      // The signals of the added document types are created BEFORE the data is published: the required-document
      // computations read them, and a computed that ran first would never see a signal created later by the template.
      data.documentTypesDynamiques.forEach((docType) => this.documentControlFor(docType.id));
      this.referenceData.set(data);
      // The complete site list is already here: feeds knownSites (région of a picked site, label of a restored one).
      const regionNom = new Map(data.regions.map((r) => [r.id, r.nom]));
      this.rememberSites(
        Object.entries(data.sitesByRegion).flatMap(([regionId, sites]) =>
          sites.map((s) => ({ id: s.id, label: `${s.nom} · ${regionNom.get(Number(regionId)) ?? ''}`, regionId: Number(regionId) })),
        ),
      );
    });
    // Picking a site fills its région (the région select's own (change) event doesn't fire on setValue,
    // so onRegionChange() never clears the site we just picked); a typed name leaves the région alone.
    this.form.controls.siteId.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((site) => {
      const regionId = typeof site === 'number' ? this.knownSites.get(site)?.regionId : undefined;
      if (regionId !== undefined && regionId !== this.form.controls.regionId.value) {
        this.form.controls.regionId.setValue(regionId);
      }
    });
    if (this.isEditing) {
      this.loadDemandeToEdit();
    } else {
      this.draft = this.formDraftService.attach('saisie-form', this.form, this.destroyRef);
      this.applyRedoFromNavigation();
    }

    const mobileQuery = window.matchMedia('(max-width: 768px)');
    this.isMobile.set(mobileQuery.matches);
    const onMobileChange = (event: MediaQueryListEvent) => this.isMobile.set(event.matches);
    mobileQuery.addEventListener('change', onMobileChange);
    this.destroyRef.onDestroy(() => mobileQuery.removeEventListener('change', onMobileChange));

    // Resolves the typed matricule against a real active Vehicle (debounced, dedicated
    // pipeline — scoped only to matricule so it doesn't re-fire on every unrelated
    // keystroke elsewhere in the form, unlike the broader preview pipeline below). When
    // resolved, the vehicle's own fuel type is trusted and the field is locked; the
    // server applies the exact same trust rule independently (see
    // DemandeCarburantController::resolveTypeCarburantAndPrixLitre()) so this is a UX
    // convenience, not the security boundary. No exact-match lookup endpoint exists, so
    // this filters a fuzzy search client-side for an exact (case-insensitive) plate match.
    // Any keystroke invalidates the previous lookup result until the debounced one below lands.
    this.form.controls.matricule.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.matriculeResolutionDone.set(false));

    this.form.controls.matricule.valueChanges
      .pipe(
        debounceTime(400),
        takeUntilDestroyed(this.destroyRef),
        switchMap((matricule) => {
          if (!matricule || !this.canReadVehicles) return of(null);
          return this.vehicleService.list({ search: matricule, per_page: 20, actif: true }).pipe(
            map((response) => response.data.find((v) => v.immatriculation?.toLowerCase() === matricule.toLowerCase()) ?? null),
            catchError(() => of(null))
          );
        })
      )
      .subscribe((vehicle) => {
        this.resolvedVehicle.set(vehicle);
        this.matriculeResolutionDone.set(!!this.form.controls.matricule.value);
        const control = this.form.controls.typeCarburant;
        if (vehicle) {
          // Not {emitEvent:false} — typeCarburantValue and the preview pipeline below both
          // need this change to propagate (unlike vehicle-form's Marque→Modèle cascade,
          // nothing here listens to typeCarburant's own valueChanges to react to it).
          control.setValue(vehicle.typeCarburant);
          control.disable();
          control.clearValidators();
        } else {
          control.enable();
          control.setValidators(Validators.required);
        }
        control.updateValueAndValidity();

        // Smart autofill: history of this matricule (whether or not it is a known vehicle).
        this.refreshVehicleContext(this.form.controls.matricule.value);
      });

    // Reverse direction: the chauffeur chosen first ranks his usual vehicles and pre-selects his usual places.
    this.form.controls.chauffeur.valueChanges
      .pipe(
        debounceTime(300),
        distinctUntilChanged(),
        switchMap((nom) => (nom ? this.fetchContext({ chauffeur: nom }) : of(null))),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((ctx) => {
        this.chauffeurContext.set(ctx);
        this.rememberContextSites(ctx);
        this.applyContext(ctx, 'chauffeur');
      });

    // An autofilled field the user then edits (or that gets emptied) is no longer « pré-rempli ».
    for (const field of AUTOFILL_FIELDS) {
      const control = this.form.controls[field] as FormControl<string | number | null>;
      control.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((value) => {
        if (this.autofillSources()[field] && (control.dirty || value === null || value === '')) this.dropAutofillMark(field);
      });
    }

    // The user's own last demande: defaults for a form opened with nothing else to go on (not when modifying one).
    if (!this.isEditing) {
      this.loadMine();
    }

    merge(this.form.valueChanges, this.photoCompteurControl.valueChanges, this.photoFactureControl.valueChanges)
      .pipe(debounceTime(400), takeUntilDestroyed(this.destroyRef), switchMap(() => this.buildPreviewRequest()))
      .subscribe((result) => {
        if (result) {
          this.previewAnomalies.set(result.anomalies);
          this.previousKm.set(result.previousKm);
        } else {
          this.previewAnomalies.set([]);
          this.previousKm.set(null);
        }
        this.previewLoading.set(false);
      });
  }

  /** Reads the demande to modify and fills the form with it; a demande the user may no longer modify sends them back to its page. */
  private loadDemandeToEdit(): void {
    this.editingLoading.set(true);
    this.editLoadFailed.set(false);
    // A failure is toasted once by the global HTTP interceptor; the screen keeps a way back.
    this.demandeService.get(this.editingId!).subscribe({
      next: (demande) => {
        this.editingLoading.set(false);
        if (!demande.canEdit) {
          this.notifications.error('Cette demande ne peut plus être modifiée.');
          this.leaveEdit(demande.id);
          return;
        }
        this.applyDemandeToForm(demande);
      },
      error: () => {
        this.editingLoading.set(false);
        this.editLoadFailed.set(true);
      },
    });
  }

  private applyDemandeToForm(demande: DemandeCarburant): void {
    this.editingDemande.set(demande);
    this.existingAttachments.set({
      compteur: !!demande.photoCompteurFichierId,
      facture: !!demande.photoFactureFichierId,
      documents: (demande.documents ?? []).map((document) => document.documentTypeId),
    });
    // The site picker shows a label it already knows: this one, with its région, is known from the demande itself.
    if (demande.siteId && demande.site) {
      this.rememberSites([{ id: demande.siteId, label: `${demande.site} · ${demande.region ?? ''}`, regionId: demande.regionId }]);
    }
    this.form.patchValue({
      date: demande.date,
      matricule: demande.matricule,
      chauffeur: demande.chauffeur,
      regionId: demande.regionId,
      projetId: demande.projetId,
      motif: demande.motif,
      kmAvant: demande.kmAvant,
      montant: demande.montant,
      justification: demande.justification ?? '',
    });
    this.justificationAsked.set(true);
    this.form.controls.siteId.setValue(demande.siteId);
    // A recognized matricule re-locks the fuel type from its vehicle (matricule pipeline); an unknown one keeps the stored value.
    if (demande.typeCarburant) {
      this.form.controls.typeCarburant.setValue(demande.typeCarburant);
    }
    this.form.markAsPristine();
  }

  /** Back to the demande's page — or, when the account cannot open it, to the form of a new demande. */
  private leaveEdit(id: number): void {
    this.router.navigate(['/demandes', id]);
  }

  protected cancelEdit(): void {
    this.leaveEdit(this.editingId!);
  }

  /** « Recharger »: the form is filled again from the server's version (what the user typed is dropped, which the button says). */
  protected reloadEditing(): void {
    this.editConflict.set(null);
    this.loadDemandeToEdit();
  }

  /** A save refused because the demande changed (409) or was decided meanwhile (422/403) is a conflict to show, not a field error. */
  private onEditError(error: ApiError): void {
    this.saving.set(false);
    if (error?.status === 409 || error?.status === 403 || (error?.status === 422 && /déjà été traitée/.test(error.message ?? ''))) {
      this.editConflict.set(error.message);
    }
  }

  /**
   * "Refaire cette demande" (detail.component.ts::redo) lands here with the rejected demande's
   * identity fields in the navigation state. Same field set and ordering as applyResume() (site
   * only after région). The rejection reason is kept in redoSource() and shown above the form.
   */
  private applyRedoFromNavigation(): void {
    const redo = (history.state as { redoFrom?: RedoSource } | undefined)?.redoFrom;
    if (!redo) return;
    this.redoSource.set(redo);
    this.form.patchValue({
      matricule: redo.matricule,
      chauffeur: redo.chauffeur,
      regionId: redo.regionId,
      projetId: redo.projetId,
      motif: redo.motif,
      kmAvant: redo.kmAvant ?? null,
      montant: redo.montant ?? null,
      justification: redo.justification ?? '',
    });
    this.justificationAsked.set(true);
    this.form.controls.siteId.setValue(redo.siteId);
    this.reprendreJustificatifs(redo);
    // A matricule that matched no vehicle keeps a manually chosen fuel type; a recognized one
    // gets it from the vehicle (matricule pipeline below), which overrides this.
    if (redo.typeCarburant) {
      this.form.controls.typeCarburant.setValue(redo.typeCarburant);
    }
  }

  /** The photos and documents of the rejected demande, put back in their fields (never over a file picked meanwhile). */
  private reprendreJustificatifs(redo: RedoSource): void {
    const reprendre = (fichierId: number | null | undefined, nom: string, control: FormControl<FileUploadValue | null>) => {
      if (!fichierId) return;
      this.fichiers.fetchBlob(fichierId).subscribe({
        next: (blob) => {
          if (this.redoSource()?.id !== redo.id || control.value) return;
          // Neither a picture nor a PDF (a damaged file): better asked again than sent back.
          if (!/^(image\/|application\/pdf)/.test(blob.type)) return;
          const name = `${nom}.${blob.type.split('/')[1] ?? 'jpg'}`;
          const file = new File([blob], name, { type: blob.type });
          control.setValue({ file, name, size: file.size, type: file.type });
        },
        // A file that cannot be read back is simply asked again (the interceptor has said why).
        error: () => undefined,
      });
    };
    reprendre(redo.photoCompteurFichierId, 'photo-compteur', this.photoCompteurControl);
    reprendre(redo.photoFactureFichierId, 'photo-facture', this.photoFactureControl);
    for (const document of redo.documents ?? []) {
      reprendre(document.fichierId, `document-${document.documentTypeId}`, this.documentControlFor(document.documentTypeId));
    }
  }

  private buildPreviewRequest() {
    const raw = this.form.getRawValue();
    // Must match previewAnomalies()'s server-side required fields exactly (date,
    // matricule, kmAvant, montant — see DemandeCarburantController; litres is
    // server-computed from montant/prix_du_litre, no longer sent by the client). Also
    // requires typeCarburant to be resolvable (vehicle recognized, or manually filled)
    // exactly like formHasBasics above — otherwise the server's own abort_if(typeCarburant
    // === null, 422, ...) would get silently swallowed by the catchError() below, the same
    // false-negative-preview bug class already fixed once in this file (montant/litres 0).
    // Shares requiredFieldsFrom() with formHasBasics/requiredFieldsChecklist — see that
    // helper's own comment for why this used to be two independently-maintained copies.
    const typeCarburantReady = !!this.resolvedVehicle() || !!raw.typeCarburant;
    if (!this.requiredFieldsFrom(raw, typeCarburantReady).every((f) => f.done)) {
      return of(null);
    }
    this.previewLoading.set(true);
    return this.demandeService
      .previewAnomalies({
        date: raw.date,
        matricule: raw.matricule,
        regionId: raw.regionId ?? undefined,
        ...this.sitePayload(raw.siteId),
        // Non-null: guaranteed by the requiredFieldsFrom(...).every(f => f.done) guard
        // above, which TypeScript can't narrow through since it's a helper call rather
        // than an inline check.
        kmAvant: raw.kmAvant!,
        montant: raw.montant!,
        typeCarburant: (raw.typeCarburant as 'essence' | 'gasoil') || undefined,
        hasPhotoCompteur: !!this.photoCompteurControl.value || this.existingAttachments().compteur,
        hasPhotoFacture: !!this.photoFactureControl.value || this.existingAttachments().facture,
        excludeDemandeId: this.editingId ?? undefined,
      })
      .pipe(
        // Belt-and-braces: any other unexpected error (network hiccup, etc.) must
        // not propagate through switchMap either, or it would terminate this
        // ngOnInit-lifetime subscription the same way — no further form change
        // would ever re-trigger a preview for the rest of the session.
        catchError(() => {
          this.previewLoading.set(false);
          return of(null);
        })
      );
  }

  /** A picked site goes as an id, a typed name as `siteNom` (resolved/linked server-side without duplicates). */
  private sitePayload(site: number | string | null): { siteId?: number; siteNom?: string } {
    if (typeof site === 'number') return { siteId: site };
    if (typeof site === 'string' && site.trim()) return { siteNom: site.trim() };
    return {};
  }

  /** Changing the région by hand drops a picked site that belongs to another région; a typed name stays (it's resolved at submit). */
  protected onRegionChange(): void {
    const site = this.form.controls.siteId.value;
    if (typeof site === 'number' && this.knownSites.get(site)?.regionId !== this.form.controls.regionId.value) {
      this.form.controls.siteId.setValue(null);
    }
  }

  protected restoreDraft(): void {
    this.draft.restore();
    // The restored values are the user's own: they are no longer « pré-remplis ».
    this.autofillSources.set({});
  }

  protected invalidFieldsCount(): number {
    return (
      Object.values(this.form.controls).filter((control) => control.invalid).length +
      (this.photoCompteurMissing() ? 1 : 0) +
      (this.photoFactureMissing() ? 1 : 0) +
      this.dynamicRequiredMissing().length
    );
  }

  protected readonly AnomalyType = AnomalyType;

  /** " : <motif> — <précision>" for the redo banner, or "" when the rejection carried no reason. */
  protected redoReason(redo: RedoSource): string {
    if (!redo.motifRejetLabel) return '';
    return ` : ${redo.motifRejetLabel}${redo.motifRejetPrecision ? ` — ${redo.motifRejetPrecision}` : ''}`;
  }

  /** Live preview flag for one anomaly type — drives the inline warning right under its field. */
  protected hasPreviewAnomaly(type: AnomalyType): boolean {
    return this.previewAnomalies().some((anomalie) => anomalie.type === type);
  }

  protected isMissingPhotoAnomaly(anomalie: Anomalie): boolean {
    return anomalie.type === AnomalyType.MissingInvoice || anomalie.type === AnomalyType.MissingOdometerPhoto;
  }

  /** True once a submit was attempted and something (a field or a justificatif) still blocks it. */
  protected hasBlockingErrors(): boolean {
    return this.submitAttempted() && (this.form.invalid || this.documentsMissing());
  }

  /** S8 — reads formValue() purely to force computed() dependents (stepViews/firstErrorStep)
   * to re-evaluate on every form change; same bug class as formHasBasics/siteIdValue above
   * — computed() can't otherwise see a plain FormGroup control's .invalid flip on its own. */
  protected invalidFieldsCountForStep(step: 0 | 1 | 2): number {
    this.formValue();
    const invalidFields = (Object.keys(FIELD_STEP) as (keyof typeof this.form.controls)[]).filter(
      (name) => FIELD_STEP[name] === step && this.form.controls[name].invalid
    ).length;
    // Step 2 ("Justificatifs") holds the required photos and documents, which live outside the FormGroup.
    return step === 2
      ? invalidFields + (this.photoCompteurMissing() ? 1 : 0) + (this.photoFactureMissing() ? 1 : 0) + this.dynamicRequiredMissing().length
      : invalidFields;
  }

  protected nextStep(): void {
    // DC-01 — « Suivant » no longer lets a step through while its required fields are empty: the
    // errors of the current step show up and the first one takes focus.
    const current = this.currentStep();
    if (this.invalidFieldsCountForStep(current) > 0) {
      (Object.keys(FIELD_STEP) as (keyof typeof this.form.controls)[])
        .filter((name) => FIELD_STEP[name] === current)
        .forEach((name) => this.form.controls[name].markAsTouched());
      this.focusFirstErrorInStep(current);
      return;
    }
    this.currentStep.update((step) => (step < 2 ? ((step + 1) as 0 | 1 | 2) : step));
  }

  protected prevStep(): void {
    this.currentStep.update((step) => (step > 0 ? ((step - 1) as 0 | 1 | 2) : step));
  }

  protected goToStep(step: 0 | 1 | 2): void {
    this.currentStep.set(step);
  }

  // ---- Smart autofill engine ----

  private fetchContext(params: { matricule?: string; chauffeur?: string }): Observable<SaisieContext | null> {
    const key = JSON.stringify(params);
    const hit = this.contextCache.get(key);
    if (hit) return of(hit);
    return this.demandeService.context(params).pipe(
      tap((context) => this.contextCache.set(key, context)),
      catchError(() => of(null)),
    );
  }

  /** The places of a context are known sites: their label and région let a pre-selected site display and fill its région. */
  private rememberContextSites(ctx: SaisieContext | null): void {
    if (!ctx) return;
    this.rememberSites(ctx.sites.map((s) => ({ id: s.id, label: `${s.nom} · ${s.regionNom}`, regionId: s.regionId })));
  }

  private refreshVehicleContext(matricule: string): void {
    if (!matricule) {
      this.vehicleContextLoading.set(false);
      this.vehicleContext.set(null);
      this.applyContext(null, 'vehicule');
      return;
    }
    this.vehicleContextLoading.set(true);
    this.fetchContext({ matricule })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((ctx) => {
        // The matricule changed again while the history was loading: that answer is stale.
        if (this.form.controls.matricule.value !== matricule) return;
        this.vehicleContextLoading.set(false);
        this.vehicleContext.set(ctx);
        this.rememberContextSites(ctx);
        if (this.applyContext(ctx, 'vehicule')) this.focusNextEmpty();
      });
  }

  private loadMine(): void {
    this.fetchContext({})
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((ctx) => {
        const mine = ctx?.mine;
        if (!mine?.duJour) return;
        this.rememberSites([{ id: mine.siteId, label: `${mine.siteNom} · ${mine.regionNom}`, regionId: mine.regionId }]);
        this.applyField('regionId', mine.regionId, 'derniere');
        this.applyField('siteId', mine.siteId, 'derniere');
        this.applyField('projetId', mine.projetId, 'derniere');
      });
  }

  /**
   * Applies a context's suggestions (région before site) and drops what an earlier context of the same source had
   * pre-selected and this one no longer suggests. Returns true when something was filled in.
   */
  private applyContext(ctx: SaisieContext | null, source: AutofillSource): boolean {
    let applied = false;
    for (const field of AUTOFILL_FIELDS) {
      // A chauffeur's own history never pre-selects the chauffeur.
      const suggestion = source === 'chauffeur' && field === 'chauffeur' ? undefined : ctx?.suggested[field];
      if (this.autofillSources()[field] === source && !suggestion) this.clearAutofilled(field);
      if (suggestion) applied = this.applyField(field, suggestion.value, source) || applied;
    }
    return applied;
  }

  private applyField(field: AutofillField, value: string | number, source: AutofillSource): boolean {
    // A demande being modified keeps its own values: the history never pre-selects over them.
    if (this.isEditing) return false;
    const control = this.form.controls[field] as FormControl<string | number | null>;
    if (control.dirty) return false;
    const current = this.autofillSources()[field];
    const empty = control.value === null || control.value === '';
    // Filled by « Refaire », a restored draft or a typed value that was not flagged: not ours to replace.
    if (!empty && !current) return false;
    if (current && AUTOFILL_RANK[current] > AUTOFILL_RANK[source]) return false;
    const changed = control.value !== value;
    if (changed) control.setValue(value);
    this.autofillSources.update((marks) => ({ ...marks, [field]: source }));
    return changed;
  }

  private clearAutofilled(field: AutofillField): void {
    const control = this.form.controls[field] as FormControl<string | number | null>;
    this.dropAutofillMark(field);
    if (!control.dirty) control.setValue(field === 'chauffeur' || field === 'motif' ? '' : null);
  }

  private dropAutofillMark(field: AutofillField): void {
    this.autofillSources.update((marks) => {
      const { [field]: _dropped, ...rest } = marks;
      return rest;
    });
  }

  protected autofillHint(field: AutofillField): string | null {
    const marks = this.autofillSources();
    const source = marks[field];
    if (!source) return null;
    // DC-07 — the origin is said once per origin (on the first pre-filled field in reading order); the others just say « Pré-rempli ».
    const firstOfSource = AUTOFILL_FIELDS.find((f) => marks[f] === source);
    return firstOfSource === field ? `Pré-rempli · ${AUTOFILL_HINTS[source]}` : 'Pré-rempli';
  }

  /** The history gives no value, the field is a one-click away: the usual montant of the vehicle. */
  protected useMontant(value: number): void {
    const control = this.form.controls.montant;
    control.setValue(value);
    control.markAsDirty();
  }

  /** After a vehicle autofill, the cursor goes to the first required field still empty — in practice the km reading. */
  private focusNextEmpty(): void {
    setTimeout(() => {
      const active = document.activeElement as HTMLElement | null;
      const matriculeField = document.getElementById('matricule');
      // The user has already moved on to another field: never steal the focus.
      if (active && active !== document.body && active !== matriculeField) return;
      const order = ['chauffeur', 'regionId', 'siteId', 'projetId', 'motif', 'kmAvant', 'montant'] as const;
      const next = order.find((name) => {
        const value = this.form.controls[name].value;
        const empty = value === null || value === '';
        return empty && (!this.isMobile() || FIELD_STEP[name] === this.currentStep());
      });
      if (next) document.getElementById(next)?.focus();
    }, 60);
  }

  protected onProgressClick(): void {
    if (this.form.valid && this.documentsMissing()) {
      this.focusPhotos();
      return;
    }
    this.focusFirstInvalidField();
  }

  protected toggleControlPanel(): void {
    this.controlPanelExpanded.update((expanded) => !expanded);
  }

  /** S4 — replaces a plain markAllAsTouched() so an invalid submit scrolls/focuses the
   * actual problem instead of leaving an inert button with no visible next step. */
  private focusFirstInvalidField(): void {
    const order = Object.keys(FIELD_STEP) as (keyof typeof this.form.controls)[];
    const firstInvalidName = order.find((name) => this.form.controls[name].invalid);
    if (!firstInvalidName) return;

    if (this.isMobile()) {
      this.currentStep.set(FIELD_STEP[firstInvalidName]);
    }

    // Wait for the step switch (if any) to render before the target field exists in the DOM.
    setTimeout(() => {
      const field = document.getElementById(firstInvalidName);
      field?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      field?.focus();
    });
  }

  private focusPhotos(): void {
    if (this.isMobile()) {
      this.currentStep.set(2);
    }
    setTimeout(() => document.querySelector('.form-grid--photos')?.scrollIntoView({ block: 'center', behavior: 'smooth' }));
  }

  /** S8 — "Corriger" link in the mobile footer's error message: jumps to the named step
   * and focuses its first invalid field, same scroll/focus behavior as
   * focusFirstInvalidField() but scoped to one step instead of the globally-first one. */
  protected focusFirstErrorInStep(step: 0 | 1 | 2): void {
    this.currentStep.set(step);
    const order = Object.keys(FIELD_STEP) as (keyof typeof this.form.controls)[];
    const firstInvalidName = order.find((name) => FIELD_STEP[name] === step && this.form.controls[name].invalid);
    if (!firstInvalidName) {
      if (step === 2 && this.documentsMissing()) this.focusPhotos();
      return;
    }
    setTimeout(() => {
      const field = document.getElementById(firstInvalidName);
      field?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      field?.focus();
    });
  }

  /** The fills sent one after the other with « Envoyer et saisir un autre plein ». */
  protected readonly serie = signal<{ id: number; matricule: string; montant: number }[]>([]);
  private keepForNext = false;
  protected readonly peutOuvrirDemande = this.authService.hasAnyPermission([Permission.RavitaillementRead, Permission.RavitaillementValidate]);

  /** Same checks as « Envoyer »; the mission stays on screen for the next vehicle. */
  protected submitAndContinue(): void {
    this.keepForNext = true;
    this.submit();
    // Refused by the form's own checks: nothing was sent.
    if (!this.saving()) this.keepForNext = false;
  }

  /**
   * After a fill of a series: an empty form, except what the next one shares. The kept values are not « pré-rempli », so
   * the next vehicle's history leaves them alone; the two photos are asked again for every fill.
   */
  private startNextOfSeries(kept: { date: string; chauffeur: string; regionId: number | null; siteId: number | string | null; projetId: number | null; motif: string }): void {
    this.resetForm();
    this.redoSource.set(null);
    this.form.patchValue(kept);
    setTimeout(() => {
      const field = document.getElementById('matricule');
      field?.scrollIntoView({ block: 'center' });
      field?.focus();
    });
  }

  protected submit(): void {
    if (this.form.invalid || this.documentsMissing()) {
      this.form.markAllAsTouched();
      this.submitAttempted.set(true);
      if (this.form.invalid) {
        this.focusFirstInvalidField();
      } else {
        this.focusPhotos();
      }
      return;
    }

    const raw = this.form.getRawValue();
    this.saving.set(true);
    this.editConflict.set(null);

    const payload = {
      date: raw.date,
      matricule: raw.matricule,
      chauffeur: raw.chauffeur,
      regionId: raw.regionId!,
      ...this.sitePayload(raw.siteId),
      projetId: raw.projetId!,
      motif: raw.motif,
      kmAvant: raw.kmAvant!,
      montant: raw.montant!,
      justification: raw.justification.trim(),
      typeCarburant: (raw.typeCarburant as TypeCarburant) || undefined,
      photoCompteur: this.photoCompteurControl.value?.file,
      photoFacture: this.photoFactureControl.value?.file,
      documents: (this.referenceData()?.documentTypesDynamiques ?? [])
        .map((docType) => ({ documentTypeId: docType.id, file: this.documentControlFor(docType.id).value?.file }))
        .filter((d): d is { documentTypeId: number; file: File } => !!d.file),
    };

    if (this.isEditing) {
      this.demandeService.updateOne(this.editingId!, payload, this.editingDemande()?.updatedAt).subscribe({
        next: (demande) => {
          this.saving.set(false);
          this.unsaved.markSaved();
          this.notifications.success('Demande modifiée.');
          if (this.authService.hasPermission(Permission.RavitaillementValidate)) {
            this.badges.refreshPending();
          }
          if (this.authService.hasPermission(Permission.AnomaliesRead)) {
            this.badges.refreshAnomalies();
          }
          this.leaveEdit(demande.id);
        },
        error: (error: ApiError) => this.onEditError(error),
      });
      return;
    }

    this.demandeService
      .createOne(payload)
      .subscribe({
        next: (demande) => {
          this.notifications.success(`Demande envoyée pour validation.`);
          this.saving.set(false);
          this.draft.clear();
          const continuer = this.keepForNext;
          this.keepForNext = false;
          if (continuer) {
            this.serie.update((sent) => [...sent, { id: demande.id, matricule: raw.matricule, montant: raw.montant! }]);
            this.startNextOfSeries({ date: raw.date, chauffeur: raw.chauffeur, regionId: raw.regionId, siteId: raw.siteId, projetId: raw.projetId, motif: raw.motif });
          } else {
            this.serie.set([]);
            this.resetForm();
          }
          // Gated individually — refreshAll() would 403 (and toast "Accès interdit") for a
          // technicien-shaped account, which typically holds neither RavitaillementValidate
          // nor AnomaliesRead (confirmed live: the exact same bug found on the dashboard).
          if (this.authService.hasPermission(Permission.RavitaillementValidate)) {
            this.badges.refreshPending();
          }
          if (this.authService.hasPermission(Permission.AnomaliesRead)) {
            this.badges.refreshAnomalies();
          }
          // Opening the new demande needs to be allowed to read it; a write-only account stays on the (now empty) form.
          if (!continuer && this.peutOuvrirDemande) {
            this.router.navigate(['/demandes', demande.id], { state: { justCreated: true } });
          }
        },
        error: () => {
          this.keepForNext = false;
          this.saving.set(false);
        },
      });
  }

  private resetForm(): void {
    this.form.reset({
      date: new Date().toISOString().slice(0, 10),
      matricule: '',
      typeCarburant: '',
      chauffeur: '',
      regionId: null,
      siteId: null,
      projetId: null,
      motif: '',
      kmAvant: null,
      montant: null,
      justification: '',
    });
    this.justificationAsked.set(false);
    // form.reset() doesn't reliably restore a manually-disabled child control's enabled
    // state, so the matricule-resolution lock is undone explicitly here.
    this.resolvedVehicle.set(null);
    this.form.controls.typeCarburant.enable();
    this.form.controls.typeCarburant.setValidators(Validators.required);
    this.form.controls.typeCarburant.updateValueAndValidity();
    this.photoCompteurControl.setValue(null);
    this.photoFactureControl.setValue(null);
    this.dynamicDocumentControls.forEach((control) => control.setValue(null));
    this.previewAnomalies.set([]);
    this.previousKm.set(null);
    this.autofillSources.set({});
    this.vehicleContext.set(null);
    this.chauffeurContext.set(null);
    // The demande just sent changes the history: read it again.
    this.contextCache.clear();
    this.loadMine();
    this.currentStep.set(0);
    this.submitAttempted.set(false);
  }
}

import { Component, DestroyRef, Injector, OnInit, Signal, computed, inject, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { FormControl, NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { Observable, merge, of } from 'rxjs';
import { catchError, debounceTime, map, switchMap, tap } from 'rxjs/operators';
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
import { DemandeCarburant } from '../../../core/models/ravitaillement/demande-carburant.model';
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
import { VehicleResumeBannerComponent } from './vehicle-resume-banner/vehicle-resume-banner.component';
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
}

const FIELD_STEP: Record<string, 0 | 1 | 2> = {
  date: 0,
  matricule: 0,
  typeCarburant: 0,
  chauffeur: 0,
  regionId: 0,
  siteId: 0,
  projetId: 0,
  motif: 0,
  kmAvant: 1,
  montant: 1,
};

@Component({
  selector: 'app-saisie',
  imports: [
    ReactiveFormsModule,
    NgTemplateOutlet,
    DsCardComponent,
    DsBadgeComponent,
    DsSearchableSelectComponent,
    FileUploadComponent,
    DraftRecoveryBannerComponent,
    VehicleResumeBannerComponent,
    DsProcessStepperComponent,
    FcfaPipe,
  ],
  templateUrl: './saisie.component.html',
  styleUrl: './saisie.component.scss',
})
export class SaisieComponent implements OnInit {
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
  private readonly destroyRef = inject(DestroyRef);
  private readonly formDraftService = inject(FormDraftService);
  private readonly injector = inject(Injector);
  protected draft!: FormDraftHandle;

  protected readonly saving = signal(false);
  protected readonly referenceData = signal<ReferenceData | null>(null);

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

  // The 2 justificatifs are mandatory: sending without them used to be possible (only flagged as
  // an anomaly), contradicting "tous les champs sont obligatoires" (audit B-10). The server-side
  // "manquante" anomalies stay as the backstop for a client bypass.
  protected readonly photoCompteurMissing = computed(() => !this.photoCompteurValue());
  protected readonly photoFactureMissing = computed(() => !this.photoFactureValue());
  protected readonly photosMissing = computed(() => this.photoCompteurMissing() || this.photoFactureMissing());

  // One independent FileUploadValue control per active, non-locked DocumentType — appears/
  // disappears on the form as referenceData()'s documentTypesDynamiques changes (an admin
  // (de)activating a type), same "outside the reactive FormGroup" pattern as the 2 fixed
  // photo controls above. Created lazily so the same control instance is reused across
  // change-detection passes (a fresh instance per render would drop the user's selection).
  private readonly dynamicDocumentControls = new Map<number, FormControl<FileUploadValue | null>>();
  // Signal counterpart of the map above, same lazy-creation reason as photoCompteurValue —
  // documentControlFor() is first called from the template (not an injection context), so
  // toSignal() here needs the injector captured in the constructor above.
  private readonly dynamicDocumentValues = new Map<number, Signal<FileUploadValue | null>>();

  protected documentControlFor(docTypeId: number): FormControl<FileUploadValue | null> {
    let control = this.dynamicDocumentControls.get(docTypeId);
    if (!control) {
      control = this.fb.control<FileUploadValue | null>(null);
      this.dynamicDocumentControls.set(docTypeId, control);
      this.dynamicDocumentValues.set(
        docTypeId,
        toSignal(control.valueChanges, { initialValue: null, injector: this.injector })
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

  // S5 — "reprise" banner: the vehicle's own last demande, offered as a région/site/
  // projet/motif prefill once resolvedVehicle() resolves. Server call, not local
  // storage (contrast with FormDraftService's own restore banner above).
  protected readonly lastDemandeForVehicle = signal<DemandeCarburant | null>(null);
  protected readonly showResumeBanner = signal(false);

  /** Set when this form was opened from a rejected demande ("Refaire cette demande"). */
  protected readonly redoSource = signal<RedoSource | null>(null);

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
      return { label, state: index === step ? 'current' : index < step ? 'done' : ('upcoming' as const) };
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
    const count = this.previewAnomalies().length;
    if (count === 0) return 'Aucune anomalie détectée';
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

  protected readonly siteGetSuggestions = (): Observable<SearchableSelectSuggestions> =>
    this.siteService.suggestions().pipe(
      tap((s) => this.rememberSites([...s.recents, ...s.frequents, ...(s.teamRecents ?? [])])),
    );

  protected readonly siteLoadPage = (offset: number, limit: number): Observable<SearchableSelectOption[]> =>
    this.siteService.listPaginated({ page: offset / limit + 1, per_page: limit }).pipe(map((response) => this.siteOptions(response.data)));

  // A write-only account (ravitaillement:write without vehicles:read / chauffeurs:read / ravitaillement:read) types its
  // matricule and chauffeur as free text: the lookups below are skipped for it instead of 403-ing into error toasts.
  private readonly canReadVehicles = this.authService.hasPermission(Permission.VehiclesRead);
  // GET /chauffeurs/suggestions also accepts ravitaillement:write (this form's picker); the full list does not.
  private readonly canReadChauffeurs = this.authService.hasAnyPermission([Permission.ChauffeursRead, Permission.ChauffeursManage]);
  private readonly canSuggestChauffeurs = this.canReadChauffeurs || this.authService.hasPermission(Permission.RavitaillementWrite);
  private readonly canReadDemandes = this.authService.hasAnyPermission([Permission.RavitaillementRead, Permission.RavitaillementValidate]);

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
  protected readonly vehicleGetSuggestions = (): Observable<SearchableSelectSuggestions> =>
    this.canReadVehicles ? this.vehicleService.suggestions() : of({ recents: [], frequents: [] });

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

  protected readonly chauffeurGetSuggestions = (): Observable<SearchableSelectSuggestions> =>
    this.canSuggestChauffeurs ? this.chauffeurService.suggestions() : of({ recents: [], frequents: [] });

  protected readonly chauffeurLoadPage = (offset: number, limit: number): Observable<SearchableSelectOption[]> =>
    !this.canReadChauffeurs ? of([]) : this.chauffeurService
      .list({ page: offset / limit + 1, per_page: limit, actif: true })
      .pipe(map((response) => response.data.map((c) => ({ id: c.nom, label: c.nom }))));

  protected readonly motifSearch = (query: string): Observable<SearchableSelectOption[]> =>
    this.motifService
      .listPaginated({ search: query, per_page: 20 })
      .pipe(map((response) => response.data.map((m) => ({ id: m.nom, label: m.nom }))));

  protected readonly motifGetSuggestions = (): Observable<SearchableSelectSuggestions> => this.motifService.suggestions();

  protected readonly motifLoadPage = (offset: number, limit: number): Observable<SearchableSelectOption[]> =>
    this.motifService
      .listPaginated({ page: offset / limit + 1, per_page: limit })
      .pipe(map((response) => response.data.map((m) => ({ id: m.nom, label: m.nom }))));

  // "Contrôle automatique" live preview.
  protected readonly previewAnomalies = signal<Anomalie[]>([]);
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
    return 10 + 2 + dynamicRequired;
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

    if (this.photoCompteurValue()) completed++;
    if (this.photoFactureValue()) completed++;

    for (const docType of this.referenceData()?.documentTypesDynamiques ?? []) {
      if (docType.obligatoire && this.dynamicDocumentValues.get(docType.id)?.()) {
        completed++;
      }
    }

    return completed;
  });

  protected readonly progressPercent = computed(() => {
    const total = this.progressTotal();
    return total > 0 ? Math.round((this.progressCompleted() / total) * 100) : 0;
  });

  ngOnInit(): void {
    this.referenceDataService.get().subscribe((data) => {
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
    this.draft = this.formDraftService.attach('saisie-form', this.form, this.destroyRef);
    this.applyRedoFromNavigation();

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

        // S5 — offer to prefill région/site/projet/motif from this vehicle's own last
        // demande (existing endpoint, no new backend route needed).
        if (vehicle && this.canReadDemandes) {
          this.demandeService.list({ vehicle_id: vehicle.id, per_page: 1 }).subscribe((response) => {
            const last = response.data[0] ?? null;
            this.lastDemandeForVehicle.set(last);
            this.showResumeBanner.set(!!last);
          });
        } else {
          this.lastDemandeForVehicle.set(null);
          this.showResumeBanner.set(false);
        }
      });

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
    });
    this.form.controls.siteId.setValue(redo.siteId);
    // A matricule that matched no vehicle keeps a manually chosen fuel type; a recognized one
    // gets it from the vehicle (matricule pipeline below), which overrides this.
    if (redo.typeCarburant) {
      this.form.controls.typeCarburant.setValue(redo.typeCarburant);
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
        hasPhotoCompteur: !!this.photoCompteurControl.value,
        hasPhotoFacture: !!this.photoFactureControl.value,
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
  }

  protected invalidFieldsCount(): number {
    return (
      Object.values(this.form.controls).filter((control) => control.invalid).length +
      (this.photoCompteurMissing() ? 1 : 0) +
      (this.photoFactureMissing() ? 1 : 0)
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
    return this.submitAttempted() && (this.form.invalid || this.photosMissing());
  }

  /** S8 — reads formValue() purely to force computed() dependents (stepViews/firstErrorStep)
   * to re-evaluate on every form change; same bug class as formHasBasics/siteIdValue above
   * — computed() can't otherwise see a plain FormGroup control's .invalid flip on its own. */
  protected invalidFieldsCountForStep(step: 0 | 1 | 2): number {
    this.formValue();
    const invalidFields = (Object.keys(FIELD_STEP) as (keyof typeof this.form.controls)[]).filter(
      (name) => FIELD_STEP[name] === step && this.form.controls[name].invalid
    ).length;
    // Step 2 ("Justificatifs") holds the 2 mandatory photos, which live outside the FormGroup.
    return step === 2 ? invalidFields + (this.photoCompteurMissing() ? 1 : 0) + (this.photoFactureMissing() ? 1 : 0) : invalidFields;
  }

  protected nextStep(): void {
    this.currentStep.update((step) => (step < 2 ? ((step + 1) as 0 | 1 | 2) : step));
  }

  protected prevStep(): void {
    this.currentStep.update((step) => (step > 0 ? ((step - 1) as 0 | 1 | 2) : step));
  }

  protected goToStep(step: 0 | 1 | 2): void {
    this.currentStep.set(step);
  }

  protected applyResume(): void {
    const last = this.lastDemandeForVehicle();
    if (!last) return;
    this.form.patchValue({ regionId: last.regionId, projetId: last.projetId, motif: last.motif });
    this.form.controls.siteId.setValue(last.siteId);
    this.showResumeBanner.set(false);
  }

  protected ignoreResume(): void {
    this.showResumeBanner.set(false);
  }

  protected onProgressClick(): void {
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
      if (step === 2 && this.photosMissing()) this.focusPhotos();
      return;
    }
    setTimeout(() => {
      const field = document.getElementById(firstInvalidName);
      field?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      field?.focus();
    });
  }

  protected submit(): void {
    if (this.form.invalid || this.photosMissing()) {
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

    this.demandeService
      .createOne({
        date: raw.date,
        matricule: raw.matricule,
        chauffeur: raw.chauffeur,
        regionId: raw.regionId!,
        ...this.sitePayload(raw.siteId),
        projetId: raw.projetId!,
        motif: raw.motif,
        kmAvant: raw.kmAvant!,
        montant: raw.montant!,
        typeCarburant: (raw.typeCarburant as TypeCarburant) || undefined,
        photoCompteur: this.photoCompteurControl.value?.file,
        photoFacture: this.photoFactureControl.value?.file,
        documents: (this.referenceData()?.documentTypesDynamiques ?? [])
          .map((docType) => ({ documentTypeId: docType.id, file: this.documentControlFor(docType.id).value?.file }))
          .filter((d): d is { documentTypeId: number; file: File } => !!d.file),
      })
      .subscribe({
        next: (demande) => {
          this.notifications.success(`Demande envoyée pour validation.`);
          this.saving.set(false);
          this.draft.clear();
          this.resetForm();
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
          if (this.authService.hasAnyPermission([Permission.RavitaillementRead, Permission.RavitaillementValidate])) {
            this.router.navigate(['/demandes', demande.id]);
          }
        },
        error: () => this.saving.set(false),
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
    });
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
    this.lastDemandeForVehicle.set(null);
    this.showResumeBanner.set(false);
    this.currentStep.set(0);
    this.submitAttempted.set(false);
  }
}

import { Component, DestroyRef, Injector, OnInit, Signal, computed, inject, signal } from '@angular/core';
import { FormControl, NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { Observable, merge, of } from 'rxjs';
import { catchError, debounceTime, map, switchMap } from 'rxjs/operators';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { DemandeCarburantService } from '../data/demande-carburant.service';
import { ReferenceDataService } from '../data/reference-data.service';
import { VehicleService } from '../../vehicles/data/vehicle.service';
import { ChauffeurService } from '../../chauffeurs/data/chauffeur.service';
import { MotifService } from '../../admin/reference-data/data/motif.service';
import { NotificationService } from '../../../core/services/notification.service';
import { RavitaillementBadgeService } from '../../../core/services/ravitaillement-badge.service';
import { AuthService } from '../../../core/services/auth.service';
import { Permission } from '../../../core/models/auth/permission.enum';
import { Anomalie } from '../../../core/models/ravitaillement/anomalie.model';
import { DocumentTypeDynamique, ReferenceData, ReferenceDataOption } from '../../../core/models/ravitaillement/reference-data.model';
import { DsCardComponent } from '../../../design-system/ui/ds-card/ds-card.component';
import {
  DsSearchableSelectComponent,
  SearchableSelectOption,
  SearchableSelectSuggestions,
} from '../../../design-system/ui/ds-searchable-select/ds-searchable-select.component';
import { DraftRecoveryBannerComponent, FileUploadComponent, FileUploadValue } from '../../../shared';
import { FormDraftHandle, FormDraftService } from '../../../core/services/form-draft.service';

@Component({
  selector: 'app-saisie',
  imports: [ReactiveFormsModule, DsCardComponent, DsSearchableSelectComponent, FileUploadComponent, DraftRecoveryBannerComponent],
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
  // — same reason as regionIdValue/formValue further down: a plain FormControl.value read
  // inside a computed() never re-runs on its own.
  private readonly photoCompteurValue = toSignal(this.photoCompteurControl.valueChanges, {
    initialValue: this.photoCompteurControl.value,
  });
  private readonly photoFactureValue = toSignal(this.photoFactureControl.valueChanges, {
    initialValue: this.photoFactureControl.value,
  });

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

  protected readonly form = this.fb.group({
    date: [new Date().toISOString().slice(0, 10), Validators.required],
    matricule: this.fb.control<string>('', Validators.required),
    chauffeur: this.fb.control<string>('', Validators.required),
    regionId: this.fb.control<number | null>(null, Validators.required),
    siteId: this.fb.control<number | null>(null, Validators.required),
    projetId: this.fb.control<number | null>(null, Validators.required),
    motif: this.fb.control<string>('', Validators.required),
    kmAvant: this.fb.control<number | null>(null, [Validators.required, Validators.min(0)]),
    kmAParcourir: this.fb.control<number | null>(null, [Validators.required, Validators.min(0)]),
    montant: this.fb.control<number | null>(null, [Validators.required, Validators.min(0.01)]),
  });

  // FormControl.value is a plain property, not a signal — computed() can't tell it changed
  // on its own, so regionId's live value is exposed as a real signal here first (bug: the
  // Site select stayed empty forever otherwise, since sitesForRegion only ever recomputed
  // once, at initial load, when regionId.value was still null).
  private readonly regionIdValue = toSignal(this.form.controls.regionId.valueChanges, {
    initialValue: this.form.controls.regionId.value,
  });

  protected readonly sitesForRegion = computed<ReferenceDataOption[]>(() => {
    const data = this.referenceData();
    const regionId = this.regionIdValue();
    if (!data || !regionId) return [];
    return data.sitesByRegion[regionId] ?? [];
  });

  protected readonly vehicleSearch = (query: string): Observable<SearchableSelectOption[]> =>
    this.vehicleService
      .list({ search: query, per_page: 20, actif: true })
      .pipe(
        map((response) =>
          response.data
            .filter((v) => !!v.immatriculation)
            .map((v) => ({ id: v.immatriculation!, label: `${v.marque} ${v.modele} · ${v.immatriculation}` }))
        )
      );

  protected readonly chauffeurSearch = (query: string): Observable<SearchableSelectOption[]> =>
    this.chauffeurService
      .list({ search: query, per_page: 20, actif: true })
      .pipe(map((response) => response.data.map((c) => ({ id: c.nom, label: c.nom }))));

  // Mode 3 (see design-system-page.component.ts) — "Récents"/"Fréquents"/"Tous" shown
  // when the field opens with an empty query, alongside the xSearch functions above
  // which stay in charge once the user types. loadPage translates (offset, limit) to
  // page/per_page — always exact since ALL_PAGE_SIZE (100) equals per_page's max, so
  // offset is always a multiple of limit.
  protected readonly vehicleGetSuggestions = (): Observable<SearchableSelectSuggestions> => this.vehicleService.suggestions();

  protected readonly vehicleLoadPage = (offset: number, limit: number): Observable<SearchableSelectOption[]> =>
    this.vehicleService
      .list({ page: offset / limit + 1, per_page: limit, actif: true })
      .pipe(
        map((response) =>
          response.data
            .filter((v) => !!v.immatriculation)
            .map((v) => ({ id: v.immatriculation!, label: `${v.marque} ${v.modele} · ${v.immatriculation}` }))
        )
      );

  protected readonly chauffeurGetSuggestions = (): Observable<SearchableSelectSuggestions> => this.chauffeurService.suggestions();

  protected readonly chauffeurLoadPage = (offset: number, limit: number): Observable<SearchableSelectOption[]> =>
    this.chauffeurService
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

  // Same bug class as regionIdValue above (computed() can't see plain FormGroup
  // value changes on its own) — formHasBasics was permanently stuck at its
  // initial `false`, so the "Contrôle automatique" panel never left its
  // "Renseignez…" placeholder even once matricule/date/kmAvant were filled in
  // (audit finding — the live anomaly preview itself worked, only this gate
  // never updated to reveal it).
  private readonly formValue = toSignal(this.form.valueChanges, { initialValue: this.form.getRawValue() });

  // Must match buildPreviewRequest()'s own guard below: if this fires on fewer
  // fields, the "Vérification…" panel falls through to "Aucune anomalie
  // détectée" while montant is still empty and no check ever ran
  // (audit finding — a false-positive "clean" result).
  protected readonly formHasBasics = computed(() => {
    const raw = this.formValue();
    return !!(raw.matricule && raw.date && raw.kmAvant && raw.montant);
  });

  // Litres is no longer user-entered — server-computed from montant/prix_du_litre at
  // creation time (see plan §Suite module carburant, phase C). This purely-informative
  // client-side preview mirrors the exact same formula so the user sees an estimate
  // before submitting; the authoritative value is always recomputed server-side.
  protected readonly estimatedLitres = computed(() => {
    const prixLitre = this.referenceData()?.prixLitre;
    const montant = this.formValue().montant;
    return prixLitre && montant ? Math.round((montant / prixLitre) * 100) / 100 : null;
  });

  /**
   * Progress meter denominator: the 10 required FormGroup fields + the 2 fixed photo
   * slots + every currently-active dynamic DocumentType flagged obligatoire — the same
   * set the subtitle above already promises ("tous les champs sont obligatoires"), so the
   * total tracks whatever an admin has configured rather than a number hardcoded here.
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
    if (raw.chauffeur) completed++;
    if (raw.regionId !== null) completed++;
    if (raw.siteId !== null) completed++;
    if (raw.projetId !== null) completed++;
    if (raw.motif) completed++;
    if (raw.kmAvant !== null) completed++;
    if (raw.kmAParcourir !== null) completed++;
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
    this.referenceDataService.get().subscribe((data) => this.referenceData.set(data));
    this.draft = this.formDraftService.attach('saisie-form', this.form, this.destroyRef);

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

  private buildPreviewRequest() {
    const raw = this.form.getRawValue();
    // Must match previewAnomalies()'s server-side required fields exactly (date,
    // matricule, kmAvant, montant — see DemandeCarburantController; litres is
    // server-computed from montant/prix_du_litre, no longer sent by the client).
    if (!raw.matricule || !raw.date || !raw.kmAvant || !raw.montant) {
      return of(null);
    }
    this.previewLoading.set(true);
    return this.demandeService
      .previewAnomalies({
        date: raw.date,
        matricule: raw.matricule,
        regionId: raw.regionId ?? undefined,
        siteId: raw.siteId ?? undefined,
        kmAvant: raw.kmAvant,
        montant: raw.montant,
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

  protected onRegionChange(): void {
    this.form.controls.siteId.setValue(null);
  }

  protected restoreDraft(): void {
    this.draft.restore();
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

    this.demandeService
      .createOne({
        date: raw.date,
        matricule: raw.matricule,
        chauffeur: raw.chauffeur,
        regionId: raw.regionId!,
        siteId: raw.siteId!,
        projetId: raw.projetId!,
        motif: raw.motif,
        kmAvant: raw.kmAvant!,
        kmAParcourir: raw.kmAParcourir!,
        montant: raw.montant!,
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
          this.router.navigate(['/demandes', demande.id]);
        },
        error: () => this.saving.set(false),
      });
  }

  private resetForm(): void {
    this.form.reset({
      date: new Date().toISOString().slice(0, 10),
      matricule: '',
      chauffeur: '',
      regionId: null,
      siteId: null,
      projetId: null,
      motif: '',
      kmAvant: null,
      kmAParcourir: null,
      montant: null,
    });
    this.photoCompteurControl.setValue(null);
    this.photoFactureControl.setValue(null);
    this.dynamicDocumentControls.forEach((control) => control.setValue(null));
    this.previewAnomalies.set([]);
    this.previousKm.set(null);
  }
}

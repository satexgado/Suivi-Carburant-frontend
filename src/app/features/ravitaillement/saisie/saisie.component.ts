import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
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
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly formDraftService = inject(FormDraftService);
  protected draft!: FormDraftHandle;

  protected readonly saving = signal(false);
  protected readonly referenceData = signal<ReferenceData | null>(null);

  protected readonly photoCompteurControl = this.fb.control<FileUploadValue | null>(null);
  protected readonly photoFactureControl = this.fb.control<FileUploadValue | null>(null);

  // One independent FileUploadValue control per active, non-locked DocumentType — appears/
  // disappears on the form as referenceData()'s documentTypesDynamiques changes (an admin
  // (de)activating a type), same "outside the reactive FormGroup" pattern as the 2 fixed
  // photo controls above. Created lazily so the same control instance is reused across
  // change-detection passes (a fresh instance per render would drop the user's selection).
  private readonly dynamicDocumentControls = new Map<number, FormControl<FileUploadValue | null>>();

  protected documentControlFor(docTypeId: number): FormControl<FileUploadValue | null> {
    let control = this.dynamicDocumentControls.get(docTypeId);
    if (!control) {
      control = this.fb.control<FileUploadValue | null>(null);
      this.dynamicDocumentControls.set(docTypeId, control);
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
    domaineActiviteId: this.fb.control<number | null>(null, Validators.required),
    motif: this.fb.control<string>('', Validators.required),
    kmAvant: this.fb.control<number | null>(null, [Validators.required, Validators.min(0)]),
    montant: this.fb.control<number | null>(null, [Validators.required, Validators.min(0.01)]),
    litres: this.fb.control<number | null>(null, [Validators.required, Validators.min(0.01)]),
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
  // détectée" while montant/litres are still empty and no check ever ran
  // (audit finding — a false-positive "clean" result).
  protected readonly formHasBasics = computed(() => {
    const raw = this.formValue();
    return !!(raw.matricule && raw.date && raw.kmAvant && raw.montant && raw.litres);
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
    // matricule, kmAvant, montant, litres — see DemandeCarburantController). This
    // used to only check matricule/date/kmAvant, so filling the form in its own
    // field order (matricule → … → kmAvant, litres comes after) sent litres: 0,
    // which fails the backend's min:0.01 rule — a 422 with no error handler on
    // the subscribe() below, silently killing the live preview for the rest of
    // the session (audit finding).
    if (!raw.matricule || !raw.date || !raw.kmAvant || !raw.montant || !raw.litres) {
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
        litres: raw.litres,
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
        domaineActiviteId: raw.domaineActiviteId!,
        motif: raw.motif,
        kmAvant: raw.kmAvant!,
        montant: raw.montant!,
        litres: raw.litres!,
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
          this.badges.refreshAll();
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
      domaineActiviteId: null,
      motif: '',
      kmAvant: null,
      montant: null,
      litres: null,
    });
    this.photoCompteurControl.setValue(null);
    this.photoFactureControl.setValue(null);
    this.dynamicDocumentControls.forEach((control) => control.setValue(null));
    this.previewAnomalies.set([]);
    this.previousKm.set(null);
  }
}

import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { Observable, merge, of } from 'rxjs';
import { debounceTime, map, switchMap } from 'rxjs/operators';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DemandeCarburantService } from '../data/demande-carburant.service';
import { ReferenceDataService } from '../data/reference-data.service';
import { VehicleService } from '../../vehicles/data/vehicle.service';
import { ChauffeurService } from '../../chauffeurs/data/chauffeur.service';
import { NotificationService } from '../../../core/services/notification.service';
import { RavitaillementBadgeService } from '../../../core/services/ravitaillement-badge.service';
import { Anomalie } from '../../../core/models/ravitaillement/anomalie.model';
import { ReferenceData, ReferenceDataOption } from '../../../core/models/ravitaillement/reference-data.model';
import { DsCardComponent } from '../../../design-system/ui/ds-card/ds-card.component';
import {
  DsSearchableSelectComponent,
  SearchableSelectOption,
  SearchableSelectSuggestions,
} from '../../../design-system/ui/ds-searchable-select/ds-searchable-select.component';
import { FileUploadComponent, FileUploadValue } from '../../../shared';

@Component({
  selector: 'app-saisie',
  imports: [ReactiveFormsModule, DsCardComponent, DsSearchableSelectComponent, FileUploadComponent],
  templateUrl: './saisie.component.html',
  styleUrl: './saisie.component.scss',
})
export class SaisieComponent implements OnInit {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly demandeService = inject(DemandeCarburantService);
  private readonly referenceDataService = inject(ReferenceDataService);
  private readonly vehicleService = inject(VehicleService);
  private readonly chauffeurService = inject(ChauffeurService);
  private readonly notifications = inject(NotificationService);
  private readonly badges = inject(RavitaillementBadgeService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly saving = signal(false);
  protected readonly referenceData = signal<ReferenceData | null>(null);

  protected readonly photoCompteurControl = this.fb.control<FileUploadValue | null>(null);
  protected readonly photoFactureControl = this.fb.control<FileUploadValue | null>(null);

  protected readonly form = this.fb.group({
    date: [new Date().toISOString().slice(0, 10), Validators.required],
    matricule: this.fb.control<string>('', Validators.required),
    chauffeur: this.fb.control<string>('', Validators.required),
    regionId: this.fb.control<number | null>(null, Validators.required),
    siteId: this.fb.control<number | null>(null, Validators.required),
    motif: this.fb.control<string>('', Validators.required),
    kmAvant: this.fb.control<number | null>(null, [Validators.required, Validators.min(0)]),
    montant: this.fb.control<number | null>(null, [Validators.required, Validators.min(0.01)]),
    litres: this.fb.control<number | null>(null, [Validators.required, Validators.min(0.01)]),
  });

  protected readonly sitesForRegion = computed<ReferenceDataOption[]>(() => {
    const data = this.referenceData();
    const regionId = this.form.controls.regionId.value;
    if (!data || !regionId) return [];
    return data.sitesByRegion[regionId] ?? [];
  });

  protected readonly vehicleSearch = (query: string): Observable<SearchableSelectOption[]> =>
    this.vehicleService
      .list({ search: query, per_page: 20 })
      .pipe(
        map((response) =>
          response.data
            .filter((v) => !!v.immatriculation)
            .map((v) => ({ id: v.immatriculation!, label: `${v.marque} ${v.modele} · ${v.immatriculation}` }))
        )
      );

  protected readonly chauffeurSearch = (query: string): Observable<SearchableSelectOption[]> =>
    this.chauffeurService
      .list({ search: query, per_page: 20 })
      .pipe(map((response) => response.data.map((c) => ({ id: c.nom, label: c.nom }))));

  // Mode 3 (see design-system-page.component.ts) — "Récents"/"Fréquents"/"Tous" shown
  // when the field opens with an empty query, alongside the xSearch functions above
  // which stay in charge once the user types. loadPage translates (offset, limit) to
  // page/per_page — always exact since ALL_PAGE_SIZE (100) equals per_page's max, so
  // offset is always a multiple of limit.
  protected readonly vehicleGetSuggestions = (): Observable<SearchableSelectSuggestions> => this.vehicleService.suggestions();

  protected readonly vehicleLoadPage = (offset: number, limit: number): Observable<SearchableSelectOption[]> =>
    this.vehicleService
      .list({ page: offset / limit + 1, per_page: limit })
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
      .list({ page: offset / limit + 1, per_page: limit })
      .pipe(map((response) => response.data.map((c) => ({ id: c.nom, label: c.nom }))));

  // "Contrôle automatique" live preview.
  protected readonly previewAnomalies = signal<Anomalie[]>([]);
  protected readonly previewLoading = signal(false);
  protected readonly previousKm = signal<number | null>(null);

  protected readonly formHasBasics = computed(() => {
    const raw = this.form.getRawValue();
    return !!(raw.matricule && raw.date && raw.kmAvant);
  });

  ngOnInit(): void {
    this.referenceDataService.get().subscribe((data) => this.referenceData.set(data));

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
    if (!raw.matricule || !raw.date || !raw.kmAvant) {
      return of(null);
    }
    this.previewLoading.set(true);
    return this.demandeService.previewAnomalies({
      date: raw.date,
      matricule: raw.matricule,
      regionId: raw.regionId ?? undefined,
      siteId: raw.siteId ?? undefined,
      kmAvant: raw.kmAvant,
      montant: raw.montant ?? 0,
      litres: raw.litres ?? 0,
      hasPhotoCompteur: !!this.photoCompteurControl.value,
      hasPhotoFacture: !!this.photoFactureControl.value,
    });
  }

  protected onRegionChange(): void {
    this.form.controls.siteId.setValue(null);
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
        motif: raw.motif,
        kmAvant: raw.kmAvant!,
        montant: raw.montant!,
        litres: raw.litres!,
        photoCompteur: this.photoCompteurControl.value?.file,
        photoFacture: this.photoFactureControl.value?.file,
      })
      .subscribe({
        next: (demande) => {
          this.notifications.success(`Demande envoyée pour validation.`);
          this.saving.set(false);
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
      motif: '',
      kmAvant: null,
      montant: null,
      litres: null,
    });
    this.photoCompteurControl.setValue(null);
    this.photoFactureControl.setValue(null);
    this.previewAnomalies.set([]);
    this.previousKm.set(null);
  }
}

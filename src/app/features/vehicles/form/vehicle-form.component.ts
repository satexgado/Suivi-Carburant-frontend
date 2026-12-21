import { UnsavedChangesService } from '../../../core/unsaved/unsaved-changes.service';
import { UnsavedGuardDirective } from '../../../core/unsaved/unsaved-guard.directive';
import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { FormControl, NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { toSignal, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { VehicleService } from '../data/vehicle.service';
import { DemandeCarburantService } from '../../ravitaillement/data/demande-carburant.service';
import { TypeVehiculeService } from '../../admin/reference-data/data/type-vehicule.service';
import { MarqueService } from '../../admin/reference-data/data/marque.service';
import { ModeleService } from '../../admin/reference-data/data/modele.service';
import { NotificationService } from '../../../core/services/notification.service';
import { RavitaillementBadgeService } from '../../../core/services/ravitaillement-badge.service';
import { Vehicle } from '../../../core/models/vehicle/vehicle.model';
import { DsCardComponent } from '../../../design-system/ui/ds-card/ds-card.component';
import {
  DsSearchableSelectComponent,
  SearchableSelectOption,
  SearchableSelectSuggestions,
} from '../../../design-system/ui/ds-searchable-select/ds-searchable-select.component';
import { DraftRecoveryBannerComponent } from '../../../shared';
import { FormDraftHandle, FormDraftService } from '../../../core/services/form-draft.service';

@Component({
  selector: 'app-vehicle-form',
  imports: [UnsavedGuardDirective, ReactiveFormsModule, RouterLink, DsCardComponent, DsSearchableSelectComponent, DraftRecoveryBannerComponent],
  templateUrl: './vehicle-form.component.html',
  styleUrl: './vehicle-form.component.scss',
})
export class VehicleFormComponent implements OnInit {
  private readonly unsaved = inject(UnsavedChangesService);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly vehicleService = inject(VehicleService);
  private readonly demandeCarburantService = inject(DemandeCarburantService);
  private readonly typeVehiculeService = inject(TypeVehiculeService);
  private readonly marqueService = inject(MarqueService);
  private readonly modeleService = inject(ModeleService);
  private readonly notifications = inject(NotificationService);
  private readonly badges = inject(RavitaillementBadgeService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly formDraftService = inject(FormDraftService);
  private readonly destroyRef = inject(DestroyRef);
  protected draft!: FormDraftHandle;

  /** Set when arriving via "Créer le véhicule" from a demande's detail page (see detail.component.ts::createVehicle()) — the newly created vehicle is auto-linked back to it on success instead of just navigating to the list. */
  private returnToDemande: number | null = null;

  protected readonly saving = signal(false);
  protected readonly editingId = signal<number | null>(null);
  /** Concurrent-edit detection — captured on load, sent as If-Unmodified-Since on submit. */
  protected readonly loadedUpdatedAt = signal<string | undefined>(undefined);

  protected readonly form = this.fb.group({
    immatriculation: [''],
    puissance: new FormControl<number | null>(null, [Validators.min(1), Validators.max(2000)]),
    marque: ['', [Validators.required, Validators.maxLength(100)]],
    modele: ['', [Validators.required, Validators.maxLength(100)]],
    dateMiseEnCirculation: [''],
    type: this.fb.control<string>('', Validators.required),
    typeCarburant: this.fb.control<string>('', Validators.required),
    actif: this.fb.control<boolean>(true),
  });

  // Mode 3 (see design-system-page.component.ts) — "Récents"/"Fréquents"/"Tous" shown
  // when the field opens with an empty query, same pattern as Motif on the Saisie form.
  protected readonly typeSearch = (query: string): Observable<SearchableSelectOption[]> =>
    this.typeVehiculeService
      .listPaginated({ search: query, per_page: 20 })
      .pipe(map((response) => response.data.map((t) => ({ id: t.nom, label: t.nom }))));

  protected readonly typeGetSuggestions = (): Observable<SearchableSelectSuggestions> => this.typeVehiculeService.suggestions();

  protected readonly typeLoadPage = (offset: number, limit: number): Observable<SearchableSelectOption[]> =>
    this.typeVehiculeService
      .listPaginated({ page: offset / limit + 1, per_page: limit })
      .pipe(map((response) => response.data.map((t) => ({ id: t.nom, label: t.nom }))));

  // Marque — same Mode 3 shape as Type, global frequency (nothing selected yet to bias it by).
  protected readonly marqueSearch = (query: string): Observable<SearchableSelectOption[]> =>
    this.marqueService
      .listPaginated({ search: query, per_page: 20 })
      .pipe(map((response) => response.data.map((m) => ({ id: m.nom, label: m.nom }))));

  protected readonly marqueGetSuggestions = (): Observable<SearchableSelectSuggestions> => this.marqueService.suggestions();

  protected readonly marqueLoadPage = (offset: number, limit: number): Observable<SearchableSelectOption[]> =>
    this.marqueService
      .listPaginated({ page: offset / limit + 1, per_page: limit })
      .pipe(map((response) => response.data.map((m) => ({ id: m.nom, label: m.nom }))));

  /** Reactive view of the Marque control — drives Modèle's [uiDisabled]/[suggestionsKey]
   * (re-arms its suggestions/"Tous" cache — a server refetch, not a client refilter — every
   * time Marque changes, see plan §G) and is read live inside modeleSearch/modeleLoadPage below. */
  protected readonly marqueValue = toSignal(this.form.controls.marque.valueChanges, {
    initialValue: this.form.controls.marque.value,
  });

  // Modèle — scoped to the currently selected Marque (real (marque, modele) combination
  // frequency, not modèle alone). marqueSearch/modeleSearch etc. always read the control's
  // live value, so a fresh keystroke on Modèle already reflects whichever Marque is current.
  protected readonly modeleSearch = (query: string): Observable<SearchableSelectOption[]> =>
    this.modeleService
      .listPaginated({ search: query, per_page: 20, marque: this.form.controls.marque.value })
      .pipe(map((response) => response.data.map((m) => ({ id: m.nom, label: m.nom }))));

  protected readonly modeleGetSuggestions = (): Observable<SearchableSelectSuggestions> =>
    this.modeleService.suggestions(this.form.controls.marque.value);

  protected readonly modeleLoadPage = (offset: number, limit: number): Observable<SearchableSelectOption[]> =>
    this.modeleService
      .listPaginated({ page: offset / limit + 1, per_page: limit, marque: this.form.controls.marque.value })
      .pipe(map((response) => response.data.map((m) => ({ id: m.nom, label: m.nom }))));

  protected invalidFieldsCount(): number {
    return Object.values(this.form.controls).filter((control) => control.invalid).length;
  }

  ngOnInit(): void {
    // A previously-picked Modèle likely doesn't belong to a newly-picked Marque — clear it
    // (mirrors Saisie's Région→Site onRegionChange()). Programmatic patches below pass
    // {emitEvent:false} so loading an existing vehicle doesn't spuriously trigger this.
    this.form.controls.marque.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.form.controls.modele.setValue('');
    });

    this.route.paramMap.subscribe((params) => {
      const idParam = params.get('id');

      if (!idParam) {
        this.editingId.set(null);
        this.resetForm();
        this.draft = this.formDraftService.attach('vehicle-form', this.form, this.destroyRef);

        const dupId = this.route.snapshot.queryParamMap.get('dup');
        if (dupId) {
          this.vehicleService.get(Number(dupId)).subscribe((vehicle) => this.patchFormForDuplicate(vehicle));
        }

        // Arriving from a "Créer le véhicule" action on a demande without a linked
        // Vehicle (see plan §F) — prefill just the plate, nothing else to guess.
        const immatriculation = this.route.snapshot.queryParamMap.get('immatriculation');
        if (immatriculation) {
          this.form.patchValue({ immatriculation });
        }

        const state = history.state as { returnToDemande?: number; typeCarburant?: string | null } | undefined;
        this.returnToDemande = state?.returnToDemande ?? null;
        // The fuel typed on that demande: still a choice, just not an empty one.
        if (state?.typeCarburant) {
          this.form.patchValue({ typeCarburant: state.typeCarburant });
        }
        return;
      }

      const id = Number(idParam);
      this.editingId.set(id);
      this.draft = this.formDraftService.attach(`vehicle-form:edit:${id}`, this.form, this.destroyRef);
      this.vehicleService.get(id).subscribe((vehicle) => {
        this.patchForm(vehicle);
        this.loadedUpdatedAt.set(vehicle.updatedAt);
      });
    });
  }

  protected restoreDraft(): void {
    this.draft.restore();
  }

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const raw = this.form.getRawValue();

    const payload: Partial<Vehicle> = {
      immatriculation: raw.immatriculation || undefined,
      puissance: raw.puissance ?? undefined,
      marque: raw.marque,
      modele: raw.modele,
      dateMiseEnCirculation: raw.dateMiseEnCirculation || undefined,
      type: raw.type,
      typeCarburant: raw.typeCarburant as Vehicle['typeCarburant'],
      actif: raw.actif,
    };

    this.saving.set(true);
    const id = this.editingId();
    const request = id ? this.vehicleService.updateOne(id, payload, this.loadedUpdatedAt()) : this.vehicleService.createOne(payload);

    request.subscribe({
      next: (vehicle) => {
        this.unsaved.markSaved();
        this.notifications.success(id ? 'Véhicule modifié.' : 'Véhicule créé.');
        this.draft.clear();
        // Creating a vehicle can retroactively relink orphan demandes — keep the sidebar badge honest (audit B-08).
        if (!id) this.badges.refreshUnlinked();
        if (!id && this.returnToDemande) {
          const demandeId = this.returnToDemande;
          // The vehicle's own creation may have already retroactively reattached this demande
          // (and any sibling orphan sharing the same matricule string — see CreateVehicleAction) —
          // this explicit link only matters when the submitted plate ended up different from the
          // demande's matricule. Either way the user goes back to the demande, not the list.
          this.demandeCarburantService.linkVehicle(demandeId, vehicle.id, true).subscribe({
            next: () => {
              this.notifications.success('Véhicule lié à la demande.');
              this.router.navigate(['/demandes', demandeId]);
            },
            // 422 here almost always means the vehicle's own creation already retroactively
            // reattached this demande (matching matricule) — navigate regardless so the user
            // lands back on it either way, rather than racing the navigation ahead of this call.
            error: () => this.router.navigate(['/demandes', demandeId]),
          });
          return;
        }
        this.router.navigate(['/vehicles']);
      },
      error: () => this.saving.set(false),
    });
  }

  private resetForm(): void {
    this.form.reset({
      immatriculation: '',
      puissance: null,
      marque: '',
      modele: '',
      dateMiseEnCirculation: '',
      type: '',
      typeCarburant: '',
      actif: true,
    });
  }

  private patchForm(vehicle: Vehicle): void {
    // emitEvent:false — the marque.valueChanges subscription above clears modele on every
    // genuine user edit; loading an existing vehicle's own marque/modele isn't one.
    this.form.patchValue(
      {
        immatriculation: vehicle.immatriculation ?? '',
        puissance: vehicle.puissance ?? null,
        marque: vehicle.marque,
        modele: vehicle.modele,
        dateMiseEnCirculation: vehicle.dateMiseEnCirculation ?? '',
        type: vehicle.type,
        typeCarburant: vehicle.typeCarburant,
        actif: vehicle.actif,
      },
      { emitEvent: false }
    );
  }

  /** "Dupliquer" — prefills marque/modele/type/typeCarburant/puissance (a model spec, not a per-vehicle identifier), leaves the physical vehicle's unique identifiers (immatriculation, dateMiseEnCirculation) empty. */
  private patchFormForDuplicate(vehicle: Vehicle): void {
    this.form.patchValue(
      {
        marque: vehicle.marque,
        modele: vehicle.modele,
        type: vehicle.type,
        typeCarburant: vehicle.typeCarburant,
        puissance: vehicle.puissance ?? null,
      },
      { emitEvent: false }
    );
  }
}

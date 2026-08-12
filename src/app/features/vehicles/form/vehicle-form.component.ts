import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { VehicleService } from '../data/vehicle.service';
import { TitulaireService } from '../data/titulaire.service';
import { ClientService } from '../../clients/data/client.service';
import { MarqueService } from '../../marques/data/marque.service';
import { ModeleService } from '../../modeles/data/modele.service';
import { NotificationService } from '../../../core/services/notification.service';
import { Vehicle, VehicleType } from '../../../core/models/vehicle/vehicle.model';
import { TitulaireType } from '../../../core/models/titulaire/titulaire.model';
import { clientDisplayName } from '../../../core/utils/client-display-name.util';
import { DsCardComponent } from '../../../design-system/ui/ds-card/ds-card.component';
import {
  DsSearchableSelectComponent,
  SearchableSelectOption,
  SearchableSelectSuggestions,
} from '../../../design-system/ui/ds-searchable-select/ds-searchable-select.component';
import { DraftRecoveryBannerComponent } from '../../../shared';
import { FormDraftHandle, FormDraftService } from '../../../core/services/form-draft.service';
import { vibrateTap } from '../../../core/utils/haptics.util';

@Component({
  selector: 'app-vehicle-form',
  imports: [ReactiveFormsModule, RouterLink, DsCardComponent, DsSearchableSelectComponent, DraftRecoveryBannerComponent],
  templateUrl: './vehicle-form.component.html',
  styleUrl: './vehicle-form.component.scss',
})
export class VehicleFormComponent implements OnInit {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly vehicleService = inject(VehicleService);
  private readonly clientService = inject(ClientService);
  private readonly titulaireService = inject(TitulaireService);
  private readonly marqueService = inject(MarqueService);
  private readonly modeleService = inject(ModeleService);
  private readonly notifications = inject(NotificationService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly formDraftService = inject(FormDraftService);
  private readonly destroyRef = inject(DestroyRef);
  protected draft!: FormDraftHandle;

  protected readonly saving = signal(false);
  protected readonly editingId = signal<number | null>(null);
  /** Concurrent-edit detection — captured on load, sent as If-Unmodified-Since on submit. */
  protected readonly loadedUpdatedAt = signal<string | undefined>(undefined);
  protected readonly vehicleTypes = Object.values(VehicleType);
  protected readonly titulaireTypes = Object.values(TitulaireType);

  /** Edit mode (or query-param preselect) fallback label — the client picked isn't
   * necessarily among the last search results/suggestions the searchable select has seen. */
  protected readonly clientInitialOption = signal<SearchableSelectOption | null>(null);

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

  /** Same edit-mode fallback-label need as clientInitialOption, but for the "Titulaire existant" select. */
  protected readonly titulaireInitialOption = signal<SearchableSelectOption | null>(null);

  protected readonly titulaireSearch = (query: string): Observable<SearchableSelectOption[]> =>
    this.titulaireService
      .list({ search: query, per_page: 20 })
      .pipe(map((response) => response.data.map((t) => ({ id: t.id, label: t.displayName }))));

  protected readonly titulaireSuggestions = (): Observable<SearchableSelectSuggestions> => this.titulaireService.suggestions();

  protected readonly titulaireLoadAll = (offset: number, limit: number): Observable<SearchableSelectOption[]> =>
    this.titulaireService
      .list({ page: Math.floor(offset / limit) + 1, per_page: limit })
      .pipe(map((response) => response.data.map((t) => ({ id: t.id, label: t.displayName }))));

  // Marque/Modèle — "sélectionner ou saisir librement" (ds-searchable-select allowFreeText).
  // Option id === label (never the Marque/Modele row's numeric id): vehicles.marque/modele
  // stay plain strings, so the value emitted here — whether picked from the list or typed —
  // must directly be the string the form (and the backend) expects. No [initialOption]
  // needed either: resolveOptionLabel()'s fallback already displays any string id as itself.
  protected readonly marqueSearch = (query: string): Observable<SearchableSelectOption[]> =>
    this.marqueService
      .list({ search: query, per_page: 20 })
      .pipe(map((response) => response.data.map((m) => ({ id: m.label, label: m.label }))));

  protected readonly marqueSuggestions = (): Observable<SearchableSelectSuggestions> => this.marqueService.suggestions();

  protected readonly marqueLoadAll = (offset: number, limit: number): Observable<SearchableSelectOption[]> =>
    this.marqueService
      .list({ page: Math.floor(offset / limit) + 1, per_page: limit })
      .pipe(map((response) => response.data.map((m) => ({ id: m.label, label: m.label }))));

  protected readonly modeleSearch = (query: string): Observable<SearchableSelectOption[]> =>
    this.modeleService
      .list({ search: query, per_page: 20 })
      .pipe(map((response) => response.data.map((m) => ({ id: m.label, label: m.label }))));

  /** Scoped to the currently selected Marque (co-occurrence bias) — same [suggestionsKey] pattern validated in the design-system demo. */
  protected readonly modeleSuggestions = (): Observable<SearchableSelectSuggestions> =>
    this.modeleService.suggestions(this.form.controls.marque.value);

  protected readonly modeleLoadAll = (offset: number, limit: number): Observable<SearchableSelectOption[]> =>
    this.modeleService
      .list({ page: Math.floor(offset / limit) + 1, per_page: limit })
      .pipe(map((response) => response.data.map((m) => ({ id: m.label, label: m.label }))));

  /** 17 alphanumeric characters, excluding I/O/Q (ISO 3779) — matches the hint text next to the field. Optional: Validators.pattern only fires on a non-empty value. */
  private static readonly VIN_PATTERN = /^[A-HJ-NPR-Z0-9]{17}$/i;

  protected readonly form = this.fb.group({
    clientId: this.fb.control<number | null>(null, Validators.required),
    immatriculation: [''],
    vin: ['', Validators.pattern(VehicleFormComponent.VIN_PATTERN)],
    marque: ['', [Validators.required, Validators.maxLength(100)]],
    modele: ['', [Validators.required, Validators.maxLength(100)]],
    dateMiseEnCirculation: [''],
    type: this.fb.control<VehicleType | ''>('', Validators.required),
    // Le client est-il aussi le titulaire (propriétaire légal) du véhicule ? Cas par défaut/le plus fréquent.
    estTitulaire: this.fb.control<boolean>(true),
    titulaireId: this.fb.control<number | null>(null),
    titulaireType: this.fb.control<TitulaireType | ''>(''),
    titulaireNom: [''],
    titulairePrenom: [''],
    titulaireNomLegal: [''],
    titulaireEmail: ['', Validators.email],
    titulaireTelephone: [''],
    titulaireAdresse: [''],
  });

  /** True once the user has unchecked "le client est le titulaire" but neither picked an existing titulaire nor filled the new-tiers fields. */
  protected readonly titulaireIncomplete = signal(false);

  protected invalidFieldsCount(): number {
    return Object.values(this.form.controls).filter((control) => control.invalid).length;
  }

  ngOnInit(): void {
    this.route.paramMap.subscribe((params) => {
      const idParam = params.get('id');

      if (!idParam) {
        this.editingId.set(null);
        this.resetForm();
        this.draft = this.formDraftService.attach('vehicle-form', this.form, this.destroyRef);

        const preselectedClientId = this.route.snapshot.queryParamMap.get('clientId');
        if (preselectedClientId) {
          const clientId = Number(preselectedClientId);
          this.form.patchValue({ clientId });
          this.loadClientInitialOption(clientId);
        }

        const dupId = this.route.snapshot.queryParamMap.get('dup');
        if (dupId) {
          this.vehicleService.get(Number(dupId)).subscribe((vehicle) => this.patchFormForDuplicate(vehicle));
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

  /** Fallback label for the searchable select's edit-mode/preselect display — see `clientInitialOption` doc above. */
  private loadClientInitialOption(clientId: number): void {
    this.clientService.get(clientId).subscribe((client) => {
      this.clientInitialOption.set({ id: client.id, label: clientDisplayName(client) });
    });
  }

  /** Same fallback-label need as loadClientInitialOption, for the "Titulaire existant" select. */
  private loadTitulaireInitialOption(titulaireId: number): void {
    this.titulaireService.get(titulaireId).subscribe((titulaire) => {
      this.titulaireInitialOption.set({ id: titulaire.id, label: titulaire.displayName });
    });
  }

  /** Draft restore can't be a plain `form.patchValue()` (the default `FormDraftHandle.restore()`
   * behavior) — clientId/titulaireId are raw ids, and the searchable selects need their id→label
   * resolved via loadClientInitialOption/loadTitulaireInitialOption or they'd render the fallback
   * "id as label" (a bare number) instead of the client/titulaire's actual name. */
  protected restoreDraft(): void {
    this.draft.restore((value) => {
      const draftValue = value as { clientId?: number | null; titulaireId?: number | null } & Record<string, unknown>;
      this.form.patchValue(draftValue);
      if (draftValue.clientId) {
        this.loadClientInitialOption(draftValue.clientId);
      }
      if (draftValue.titulaireId) {
        this.loadTitulaireInitialOption(draftValue.titulaireId);
      }
    });
  }

  protected toggleEstTitulaire(): void {
    vibrateTap();
    const estTitulaire = !this.form.controls.estTitulaire.value;
    this.form.controls.estTitulaire.setValue(estTitulaire);
    if (estTitulaire) {
      // Retour au cas par défaut : on efface toute sélection/saisie de titulaire tiers.
      this.form.patchValue({
        titulaireId: null,
        titulaireType: '',
        titulaireNom: '',
        titulairePrenom: '',
        titulaireNomLegal: '',
        titulaireEmail: '',
        titulaireTelephone: '',
        titulaireAdresse: '',
      });
      this.titulaireInitialOption.set(null);
      this.titulaireIncomplete.set(false);
    }
  }

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const raw = this.form.getRawValue();

    if (!raw.estTitulaire && !raw.titulaireId && !raw.titulaireNom && !raw.titulaireNomLegal) {
      this.titulaireIncomplete.set(true);
      return;
    }
    this.titulaireIncomplete.set(false);

    const payload: Partial<Vehicle> & Record<string, unknown> = {
      clientId: raw.clientId!,
      immatriculation: raw.immatriculation || undefined,
      vin: raw.vin || undefined,
      marque: raw.marque,
      modele: raw.modele,
      dateMiseEnCirculation: raw.dateMiseEnCirculation || undefined,
      type: raw.type as VehicleType,
      estTitulaire: raw.estTitulaire,
    };

    if (!raw.estTitulaire) {
      if (raw.titulaireId) {
        payload['titulaireId'] = raw.titulaireId;
      } else {
        payload['titulaireType'] = raw.titulaireType || undefined;
        payload['titulaireNom'] = raw.titulaireNom || undefined;
        payload['titulairePrenom'] = raw.titulairePrenom || undefined;
        payload['titulaireNomLegal'] = raw.titulaireNomLegal || undefined;
        payload['titulaireEmail'] = raw.titulaireEmail || undefined;
        payload['titulaireTelephone'] = raw.titulaireTelephone || undefined;
        payload['titulaireAdresse'] = raw.titulaireAdresse || undefined;
      }
    }

    this.saving.set(true);
    const id = this.editingId();
    const request = id ? this.vehicleService.updateOne(id, payload, this.loadedUpdatedAt()) : this.vehicleService.createOne(payload);

    request.subscribe({
      next: () => {
        this.notifications.success(id ? 'Véhicule modifié.' : 'Véhicule créé.');
        this.draft.clear();
        this.router.navigate(['/vehicles']);
      },
      error: () => this.saving.set(false),
    });
  }

  private resetForm(): void {
    this.form.reset({
      clientId: null,
      immatriculation: '',
      vin: '',
      marque: '',
      modele: '',
      dateMiseEnCirculation: '',
      type: '',
      estTitulaire: true,
      titulaireId: null,
      titulaireType: '',
      titulaireNom: '',
      titulairePrenom: '',
      titulaireNomLegal: '',
      titulaireEmail: '',
      titulaireTelephone: '',
      titulaireAdresse: '',
    });
    this.titulaireInitialOption.set(null);
    this.titulaireIncomplete.set(false);
  }

  private patchForm(vehicle: Vehicle): void {
    // Édition : ne préremplit jamais les champs "nouveau tiers" avec les données d'un titulaire
    // existant (potentiellement partagé par d'autres véhicules) — seul un changement de titulaire
    // sélectionné (via recherche, ou retour à "le client est le titulaire") est possible ici.
    const estTitulaire = !vehicle.titulaire || vehicle.titulaire.clientId === vehicle.clientId;

    this.form.patchValue({
      clientId: vehicle.clientId,
      immatriculation: vehicle.immatriculation ?? '',
      vin: vehicle.vin ?? '',
      marque: vehicle.marque,
      modele: vehicle.modele,
      dateMiseEnCirculation: vehicle.dateMiseEnCirculation ?? '',
      type: vehicle.type,
      estTitulaire,
      titulaireId: !estTitulaire ? (vehicle.titulaireId ?? null) : null,
    });
    this.loadClientInitialOption(vehicle.clientId);

    if (!estTitulaire && vehicle.titulaire) {
      this.titulaireInitialOption.set({ id: vehicle.titulaire.id, label: vehicle.titulaire.displayName });
    }
  }

  /**
   * "Dupliquer" — prefills everything except the physical vehicle's unique
   * identifiers (immatriculation, vin, dateMiseEnCirculation stay empty).
   * Vehicle.titulaire only carries {id, clientId, displayName} (display-only
   * shape) — the new-tiers detail fields need a full Titulaire fetch.
   */
  private patchFormForDuplicate(vehicle: Vehicle): void {
    const estTitulaire = !vehicle.titulaire || vehicle.titulaire.clientId === vehicle.clientId;

    this.form.patchValue({
      clientId: vehicle.clientId,
      marque: vehicle.marque,
      modele: vehicle.modele,
      type: vehicle.type,
      estTitulaire,
      titulaireId: !estTitulaire ? (vehicle.titulaireId ?? null) : null,
    });
    this.loadClientInitialOption(vehicle.clientId);

    if (!estTitulaire && vehicle.titulaire) {
      this.titulaireInitialOption.set({ id: vehicle.titulaire.id, label: vehicle.titulaire.displayName });

      if (!vehicle.titulaire.clientId) {
        this.titulaireService.get(vehicle.titulaire.id).subscribe((titulaire) => {
          this.form.patchValue({
            titulaireType: titulaire.type ?? '',
            titulaireNom: titulaire.nom ?? '',
            titulairePrenom: titulaire.prenom ?? '',
            titulaireNomLegal: titulaire.nomLegal ?? '',
            titulaireEmail: titulaire.email ?? '',
            titulaireTelephone: titulaire.telephone ?? '',
            titulaireAdresse: titulaire.adresse ?? '',
          });
        });
      }
    }
  }
}

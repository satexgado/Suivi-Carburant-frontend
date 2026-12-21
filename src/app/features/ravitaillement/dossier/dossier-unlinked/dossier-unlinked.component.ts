import { Component, computed, inject, input, output, signal } from '@angular/core';
import { Router } from '@angular/router';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { Observable, map } from 'rxjs';
import { DemandeCarburant } from '../../../../core/models/ravitaillement/demande-carburant.model';
import { Permission } from '../../../../core/models/auth/permission.enum';
import { AuthService } from '../../../../core/services/auth.service';
import { NotificationService } from '../../../../core/services/notification.service';
import { RavitaillementBadgeService } from '../../../../core/services/ravitaillement-badge.service';
import { ConfirmDialogService } from '../../../../shared/ui/confirm-dialog/confirm-dialog.service';
import { DsSearchableSelectComponent, SearchableSelectOption } from '../../../../design-system/ui/ds-searchable-select/ds-searchable-select.component';
import { VehicleService } from '../../../vehicles/data/vehicle.service';
import { ChauffeurService } from '../../../chauffeurs/data/chauffeur.service';
import { DemandeCarburantService } from '../../data/demande-carburant.service';

/**
 * "Chauffeur non lié" / "Véhicule non lié" card of a demande's dossier (detail page and Validation): the typed name
 * matches no record. Offers the "fiches proches" (one click links), a search to pick another record, and "Créer"
 * (the new record is linked back on return — `returnToDemande`). Self-contained: confirmation, request and
 * toasts live here; the host only re-reads the demande on `linked`. Rendered only for whoever may link
 * (vehicles:write / chauffeurs:manage), which is also who receives the suggestions.
 */
@Component({
  selector: 'app-dossier-unlinked',
  imports: [ReactiveFormsModule, DsSearchableSelectComponent],
  templateUrl: './dossier-unlinked.component.html',
  styleUrl: './dossier-unlinked.component.scss',
})
export class DossierUnlinkedComponent {
  private readonly router = inject(Router);
  private readonly authService = inject(AuthService);
  private readonly demandeService = inject(DemandeCarburantService);
  private readonly notifications = inject(NotificationService);
  private readonly badges = inject(RavitaillementBadgeService);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly vehicleService = inject(VehicleService);
  private readonly chauffeurService = inject(ChauffeurService);

  readonly demande = input.required<DemandeCarburant>();
  readonly kind = input.required<'chauffeur' | 'vehicle'>();

  readonly linked = output<void>();

  protected readonly picking = signal(false);
  protected readonly saving = signal(false);
  protected readonly pickControl = new FormControl<number | null>(null);

  /** The card shows only for a missing link the current user is allowed to fix. */
  protected readonly visible = computed(() => {
    const d = this.demande();
    return this.kind() === 'chauffeur'
      ? !d.chauffeurId && this.authService.hasPermission(Permission.ChauffeursManage)
      : !d.vehicleId && this.authService.hasPermission(Permission.VehiclesWrite);
  });

  protected readonly title = computed(() => (this.kind() === 'chauffeur' ? 'Chauffeur non lié' : 'Véhicule non lié'));
  protected readonly typed = computed(() => (this.kind() === 'chauffeur' ? this.demande().chauffeur : this.demande().matricule));

  protected readonly suggestions = computed<{ id: number; label: string }[]>(() => {
    const suggestions = this.demande().suggestions;
    if (this.kind() === 'chauffeur') {
      return (suggestions?.chauffeurs ?? []).map((s) => ({ id: s.id, label: s.region ? `${s.nom} (${s.region})` : s.nom }));
    }
    return (suggestions?.vehicles ?? []).map((s) => ({
      id: s.id,
      label: s.marque || s.modele ? `${s.immatriculation} (${[s.marque, s.modele].filter(Boolean).join(' ')})` : s.immatriculation,
    }));
  });

  protected readonly search = (query: string): Observable<SearchableSelectOption[]> =>
    this.kind() === 'chauffeur'
      ? this.chauffeurService.list({ search: query, per_page: 20, actif: true }).pipe(map((r) => r.data.map((c) => ({ id: c.id, label: c.nom }))))
      : this.vehicleService
          .list({ search: query, per_page: 20, actif: true })
          .pipe(map((r) => r.data.map((v) => ({ id: v.id, label: `${v.immatriculation} · ${v.marque} ${v.modele}` }))));

  // No « Récents / Fréquents » section here: those endpoints serve the Saisie text fields, so their option `id` is the
  // plate / the name, not the record id the link endpoints need (picking one used to send "FK 650 BZ" as vehicleId → 422).
  // The "fiches proches" chips above, the search and the paginated « Tous » list all carry real ids.

  protected readonly loadPage = (offset: number, limit: number): Observable<SearchableSelectOption[]> =>
    this.kind() === 'chauffeur'
      ? this.chauffeurService.list({ page: offset / limit + 1, per_page: limit, actif: true }).pipe(map((r) => r.data.map((c) => ({ id: c.id, label: c.nom }))))
      : this.vehicleService
          .list({ page: offset / limit + 1, per_page: limit, actif: true })
          .pipe(map((r) => r.data.map((v) => ({ id: v.id, label: `${v.immatriculation} · ${v.marque} ${v.modele}` }))));

  protected cancelPick(): void {
    this.picking.set(false);
    this.pickControl.reset();
  }

  protected confirmPick(): void {
    const id = this.pickControl.value;
    if (id) this.link(id);
  }

  /** Links an existing record (picked in the search or suggested as a "fiche proche"), after a confirmation. */
  protected link(id: number): void {
    const demande = this.demande();
    const isChauffeur = this.kind() === 'chauffeur';
    this.confirmDialog
      .confirm({
        title: isChauffeur ? 'Lier le chauffeur' : 'Lier le véhicule',
        message: isChauffeur
          ? `Lier ce chauffeur à la demande de « ${demande.matricule} » ? Toute autre demande non liée portant le même nom de chauffeur sera aussi mise à jour.`
          : `Lier ce véhicule à la demande de « ${demande.matricule} » ? Toute autre demande non liée portant le même matricule sera aussi mise à jour.`,
        confirmLabel: 'Lier',
      })
      .subscribe((confirmed) => {
        if (!confirmed) return;
        this.saving.set(true);
        const request = isChauffeur ? this.demandeService.linkChauffeur(demande.id, id) : this.demandeService.linkVehicle(demande.id, id);
        request.subscribe({
          next: () => {
            this.saving.set(false);
            this.picking.set(false);
            this.pickControl.reset();
            this.notifications.success(isChauffeur ? 'Chauffeur lié à la demande.' : 'Véhicule lié à la demande.');
            this.badges.refreshUnlinked();
            this.linked.emit();
          },
          error: () => this.saving.set(false),
        });
      });
  }

  /**
   * Same navigation target/permission gate as the removed Historique row action — see plan §H point 5.
   * `returnToDemande` state lets the vehicle/chauffeur form auto-link the newly created record back to this demande
   * on success, instead of just navigating to the list.
   */
  protected create(): void {
    const demande = this.demande();
    if (this.kind() === 'chauffeur') {
      this.router.navigate(['/chauffeurs/new'], { queryParams: { nom: demande.chauffeur }, state: { returnToDemande: demande.id } });
    } else {
      this.router.navigate(['/vehicles/new'], { queryParams: { immatriculation: demande.matricule }, state: { returnToDemande: demande.id, typeCarburant: demande.typeCarburant } });
    }
  }
}
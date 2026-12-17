import { LoadErrorComponent } from '../../../shared/ui/load-error/load-error.component';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MotifService } from './data/motif.service';
import { ProjetService } from './data/projet.service';
import { TypeVehiculeService } from './data/type-vehicule.service';
import { AdminProjet, AdminMotif, AdminTypeVehicule } from '../../../core/models/admin/reference-data-admin.model';
import { NotificationService } from '../../../core/services/notification.service';
import { ConfirmDialogService } from '../../../shared/ui/confirm-dialog/confirm-dialog.service';
import { DeferredDeleteService } from '../../../core/services/deferred-delete.service';
import { UndoToastService } from '../../../shared/ui/undo-toast/undo-toast.service';
import { DsCardComponent } from '../../../design-system/ui/ds-card/ds-card.component';

/**
 * Admin CRUD for the Saisie form's Motif/Projet/Type de véhicule
 * dropdowns (see plan §9, addendum 2, addendum 11 ; Projet renamed from "Domaine
 * d'activité" — see plan §Suite module carburant, phase A) — split off from the
 * former combined "Régions, sites, motifs, domaines d'activité et types de
 * véhicule" screen. Régions/Sites now live on their own screen (see
 * ReferenceDataComponent).
 *
 * Rename is an inline edit directly in the row, same pattern as
 * ReferenceDataComponent (see that file's doc comment for the rationale).
 */
@Component({
  selector: 'app-reference-data-motifs',
  imports: [LoadErrorComponent, FormsModule, DsCardComponent],
  templateUrl: './reference-data-motifs.component.html',
  styleUrl: './reference-data-motifs.component.scss',
})
export class ReferenceDataMotifsComponent implements OnInit {
  private readonly motifService = inject(MotifService);
  private readonly projetsService = inject(ProjetService);
  private readonly typeVehiculeService = inject(TypeVehiculeService);
  private readonly notifications = inject(NotificationService);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly deferredDelete = inject(DeferredDeleteService);
  private readonly undoToast = inject(UndoToastService);

  protected readonly motifs = signal<AdminMotif[]>([]);
  protected readonly projets = signal<AdminProjet[]>([]);
  protected readonly typesVehicule = signal<AdminTypeVehicule[]>([]);
  protected readonly loading = signal(true);
  protected readonly loadFailed = signal(false);

  protected readonly newMotifName = signal('');
  protected readonly newProjetName = signal('');
  protected readonly newTypeVehiculeName = signal('');

  protected readonly editingMotifId = signal<number | null>(null);
  protected readonly editMotifName = signal('');
  protected readonly editingProjetId = signal<number | null>(null);
  protected readonly editProjetName = signal('');
  protected readonly editingTypeVehiculeId = signal<number | null>(null);
  protected readonly editTypeVehiculeName = signal('');

  ngOnInit(): void {
    this.reload();
  }

  protected reload(): void {
    this.loading.set(true);
    this.loadFailed.set(false);
    this.motifService.list().subscribe({
      next: (motifs) => {
        this.motifs.set(motifs.filter((m) => !this.undoToast.isPending(`motifs:${m.id}`)));
        this.loading.set(false);
      },
      error: () => {
        this.loadFailed.set(true);
        this.loading.set(false);
      },
    });
    this.projetsService.list().subscribe((projets) => this.projets.set(projets.filter((p) => !this.undoToast.isPending(`projets:${p.id}`))));
    this.typeVehiculeService
      .list()
      .subscribe((typesVehicule) => this.typesVehicule.set(typesVehicule.filter((t) => !this.undoToast.isPending(`vehicle-types:${t.id}`))));
  }

  protected addMotif(): void {
    const nom = this.newMotifName().trim();
    if (!nom) return;
    this.motifService.createOne(nom).subscribe({
      next: () => {
        this.newMotifName.set('');
        this.notifications.success(`Motif « ${nom} » créé.`);
        this.reload();
      },
      error: () => this.notifications.error('Impossible de créer ce motif.'),
    });
  }

  protected startEditMotif(motif: AdminMotif): void {
    this.editMotifName.set(motif.nom);
    this.editingMotifId.set(motif.id);
  }

  protected cancelEditMotif(): void {
    this.editingMotifId.set(null);
  }

  protected confirmEditMotif(motif: AdminMotif): void {
    const nom = this.editMotifName().trim();
    if (!nom || nom === motif.nom) {
      this.editingMotifId.set(null);
      return;
    }
    this.motifService.updateOne(motif.id, nom).subscribe({
      next: () => {
        this.notifications.success('Motif renommé.');
        this.editingMotifId.set(null);
        this.reload();
      },
      error: () => this.notifications.error('Impossible de renommer ce motif.'),
    });
  }

  protected deleteMotif(motif: AdminMotif): void {
    this.confirmDialog
      .confirm({ title: 'Supprimer le motif', message: `Supprimer le motif « ${motif.nom} » ?`, danger: true })
      .subscribe((confirmed) => {
        if (!confirmed) return;
        const svc = this.motifService;
        this.deferredDelete.scheduleListDeletion({
          rows: this.motifs,
          match: (m) => m.id === motif.id,
          key: `motifs:${motif.id}`,
          message: `Motif « ${motif.nom} » supprimé.`,
          delete$: () => svc.delete(motif.id),
          onDeleted: () => this.reload(),
        });
      });
  }

  protected addProjet(): void {
    const nom = this.newProjetName().trim();
    if (!nom) return;
    this.projetsService.createOne(nom).subscribe({
      next: () => {
        this.newProjetName.set('');
        this.notifications.success(`Projet « ${nom} » créé.`);
        this.reload();
      },
      error: () => this.notifications.error('Impossible de créer ce projet.'),
    });
  }

  protected startEditProjet(projet: AdminProjet): void {
    this.editProjetName.set(projet.nom);
    this.editingProjetId.set(projet.id);
  }

  protected cancelEditProjet(): void {
    this.editingProjetId.set(null);
  }

  protected confirmEditProjet(projet: AdminProjet): void {
    const nom = this.editProjetName().trim();
    if (!nom || nom === projet.nom) {
      this.editingProjetId.set(null);
      return;
    }
    this.projetsService.updateOne(projet.id, nom).subscribe({
      next: () => {
        this.notifications.success('Projet renommé.');
        this.editingProjetId.set(null);
        this.reload();
      },
      error: () => this.notifications.error('Impossible de renommer ce projet.'),
    });
  }

  protected deleteProjet(projet: AdminProjet): void {
    this.confirmDialog
      .confirm({ title: 'Supprimer le projet', message: `Supprimer le projet « ${projet.nom} » ?`, danger: true })
      .subscribe((confirmed) => {
        if (!confirmed) return;
        const svc = this.projetsService;
        this.deferredDelete.scheduleListDeletion({
          rows: this.projets,
          match: (p) => p.id === projet.id,
          key: `projets:${projet.id}`,
          message: `Projet « ${projet.nom} » supprimé.`,
          delete$: () => svc.delete(projet.id),
          onDeleted: () => this.reload(),
        });
      });
  }

  protected addTypeVehicule(): void {
    const nom = this.newTypeVehiculeName().trim();
    if (!nom) return;
    this.typeVehiculeService.createOne(nom).subscribe({
      next: () => {
        this.newTypeVehiculeName.set('');
        this.notifications.success(`Type de véhicule « ${nom} » créé.`);
        this.reload();
      },
      error: () => this.notifications.error('Impossible de créer ce type de véhicule.'),
    });
  }

  protected startEditTypeVehicule(typeVehicule: AdminTypeVehicule): void {
    this.editTypeVehiculeName.set(typeVehicule.nom);
    this.editingTypeVehiculeId.set(typeVehicule.id);
  }

  protected cancelEditTypeVehicule(): void {
    this.editingTypeVehiculeId.set(null);
  }

  protected confirmEditTypeVehicule(typeVehicule: AdminTypeVehicule): void {
    const nom = this.editTypeVehiculeName().trim();
    if (!nom || nom === typeVehicule.nom) {
      this.editingTypeVehiculeId.set(null);
      return;
    }
    this.typeVehiculeService.updateOne(typeVehicule.id, nom).subscribe({
      next: () => {
        this.notifications.success('Type de véhicule renommé.');
        this.editingTypeVehiculeId.set(null);
        this.reload();
      },
      error: () => this.notifications.error('Impossible de renommer ce type de véhicule.'),
    });
  }

  protected deleteTypeVehicule(typeVehicule: AdminTypeVehicule): void {
    this.confirmDialog
      .confirm({ title: 'Supprimer le type de véhicule', message: `Supprimer le type de véhicule « ${typeVehicule.nom} » ?`, danger: true })
      .subscribe((confirmed) => {
        if (!confirmed) return;
        const svc = this.typeVehiculeService;
        this.deferredDelete.scheduleListDeletion({
          rows: this.typesVehicule,
          match: (t) => t.id === typeVehicule.id,
          key: `vehicle-types:${typeVehicule.id}`,
          message: `Type de véhicule « ${typeVehicule.nom} » supprimé.`,
          delete$: () => svc.delete(typeVehicule.id),
          onDeleted: () => this.reload(),
        });
      });
  }
}

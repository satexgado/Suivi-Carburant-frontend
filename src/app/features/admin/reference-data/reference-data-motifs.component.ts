import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MotifService } from './data/motif.service';
import { DomaineActiviteService } from './data/domaine-activite.service';
import { TypeVehiculeService } from './data/type-vehicule.service';
import { AdminDomaineActivite, AdminMotif, AdminTypeVehicule } from '../../../core/models/admin/reference-data-admin.model';
import { NotificationService } from '../../../core/services/notification.service';
import { ConfirmDialogService } from '../../../shared/ui/confirm-dialog/confirm-dialog.service';
import { DsCardComponent } from '../../../design-system/ui/ds-card/ds-card.component';

/**
 * Admin CRUD for the Saisie form's Motif/Domaine d'activité/Type de véhicule
 * dropdowns (see plan §9, addendum 2, addendum 11) — split off from the former
 * combined "Régions, sites, motifs, domaines d'activité et types de véhicule"
 * screen. Régions/Sites now live on their own screen (see ReferenceDataComponent).
 *
 * Rename is an inline edit directly in the row, same pattern as
 * ReferenceDataComponent (see that file's doc comment for the rationale).
 */
@Component({
  selector: 'app-reference-data-motifs',
  imports: [FormsModule, DsCardComponent],
  templateUrl: './reference-data-motifs.component.html',
  styleUrl: './reference-data-motifs.component.scss',
})
export class ReferenceDataMotifsComponent implements OnInit {
  private readonly motifService = inject(MotifService);
  private readonly domaineActiviteService = inject(DomaineActiviteService);
  private readonly typeVehiculeService = inject(TypeVehiculeService);
  private readonly notifications = inject(NotificationService);
  private readonly confirmDialog = inject(ConfirmDialogService);

  protected readonly motifs = signal<AdminMotif[]>([]);
  protected readonly domainesActivite = signal<AdminDomaineActivite[]>([]);
  protected readonly typesVehicule = signal<AdminTypeVehicule[]>([]);
  protected readonly loading = signal(true);

  protected readonly newMotifName = signal('');
  protected readonly newDomaineActiviteName = signal('');
  protected readonly newTypeVehiculeName = signal('');

  protected readonly editingMotifId = signal<number | null>(null);
  protected readonly editMotifName = signal('');
  protected readonly editingDomaineActiviteId = signal<number | null>(null);
  protected readonly editDomaineActiviteName = signal('');
  protected readonly editingTypeVehiculeId = signal<number | null>(null);
  protected readonly editTypeVehiculeName = signal('');

  ngOnInit(): void {
    this.reload();
  }

  private reload(): void {
    this.loading.set(true);
    this.motifService.list().subscribe({
      next: (motifs) => {
        this.motifs.set(motifs);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
    this.domaineActiviteService.list().subscribe((domainesActivite) => this.domainesActivite.set(domainesActivite));
    this.typeVehiculeService.list().subscribe((typesVehicule) => this.typesVehicule.set(typesVehicule));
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
        this.motifService.delete(motif.id).subscribe({
          next: () => {
            this.notifications.success('Motif supprimé.');
            this.reload();
          },
          error: () => this.notifications.error('Impossible de supprimer ce motif.'),
        });
      });
  }

  protected addDomaineActivite(): void {
    const nom = this.newDomaineActiviteName().trim();
    if (!nom) return;
    this.domaineActiviteService.createOne(nom).subscribe({
      next: () => {
        this.newDomaineActiviteName.set('');
        this.notifications.success(`Domaine d'activité « ${nom} » créé.`);
        this.reload();
      },
      error: () => this.notifications.error("Impossible de créer ce domaine d'activité."),
    });
  }

  protected startEditDomaineActivite(domaine: AdminDomaineActivite): void {
    this.editDomaineActiviteName.set(domaine.nom);
    this.editingDomaineActiviteId.set(domaine.id);
  }

  protected cancelEditDomaineActivite(): void {
    this.editingDomaineActiviteId.set(null);
  }

  protected confirmEditDomaineActivite(domaine: AdminDomaineActivite): void {
    const nom = this.editDomaineActiviteName().trim();
    if (!nom || nom === domaine.nom) {
      this.editingDomaineActiviteId.set(null);
      return;
    }
    this.domaineActiviteService.updateOne(domaine.id, nom).subscribe({
      next: () => {
        this.notifications.success("Domaine d'activité renommé.");
        this.editingDomaineActiviteId.set(null);
        this.reload();
      },
      error: () => this.notifications.error("Impossible de renommer ce domaine d'activité."),
    });
  }

  protected deleteDomaineActivite(domaine: AdminDomaineActivite): void {
    this.confirmDialog
      .confirm({ title: "Supprimer le domaine d'activité", message: `Supprimer le domaine d'activité « ${domaine.nom} » ?`, danger: true })
      .subscribe((confirmed) => {
        if (!confirmed) return;
        this.domaineActiviteService.delete(domaine.id).subscribe({
          next: () => {
            this.notifications.success("Domaine d'activité supprimé.");
            this.reload();
          },
          error: (err) => this.notifications.error(err?.error?.message ?? "Impossible de supprimer ce domaine d'activité."),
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
        this.typeVehiculeService.delete(typeVehicule.id).subscribe({
          next: () => {
            this.notifications.success('Type de véhicule supprimé.');
            this.reload();
          },
          error: () => this.notifications.error('Impossible de supprimer ce type de véhicule.'),
        });
      });
  }
}

import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MarqueService } from './data/marque.service';
import { ModeleService } from './data/modele.service';
import { AdminMarque, AdminModele } from '../../../core/models/admin/reference-data-admin.model';
import { NotificationService } from '../../../core/services/notification.service';
import { ConfirmDialogService } from '../../../shared/ui/confirm-dialog/confirm-dialog.service';
import { DsCardComponent } from '../../../design-system/ui/ds-card/ds-card.component';

/**
 * Admin CRUD for the Vehicle form's Marque/Modèle dropdowns (see plan §G) — same
 * inline-edit-in-row pattern and flat-list-with-parent-meta layout as
 * ReferenceDataComponent (Régions/Sites), just Marque↔Région and Modèle↔Site.
 * Unlike Régions/Sites, this dictionary is also auto-populated from real Vehicle
 * submissions (Modele::resolveFor()), not just admin-curated entries.
 */
@Component({
  selector: 'app-reference-data-marques',
  imports: [FormsModule, DsCardComponent],
  templateUrl: './reference-data-marques.component.html',
  styleUrl: './reference-data-marques.component.scss',
})
export class ReferenceDataMarquesComponent implements OnInit {
  private readonly marqueService = inject(MarqueService);
  private readonly modeleService = inject(ModeleService);
  private readonly notifications = inject(NotificationService);
  private readonly confirmDialog = inject(ConfirmDialogService);

  protected readonly marques = signal<AdminMarque[]>([]);
  protected readonly modeles = signal<AdminModele[]>([]);
  protected readonly loading = signal(true);

  protected readonly newMarqueName = signal('');
  protected readonly newModeleName = signal('');
  protected readonly newModeleMarqueId = signal<number | null>(null);

  protected readonly editingMarqueId = signal<number | null>(null);
  protected readonly editMarqueName = signal('');
  protected readonly editingModeleId = signal<number | null>(null);
  protected readonly editModeleName = signal('');

  ngOnInit(): void {
    this.reload();
  }

  private reload(): void {
    this.loading.set(true);
    this.marqueService.list().subscribe({
      next: (marques) => {
        this.marques.set(marques);
        this.newModeleMarqueId.set(this.newModeleMarqueId() ?? marques[0]?.id ?? null);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
    this.modeleService.list().subscribe((modeles) => this.modeles.set(modeles));
  }

  protected addMarque(): void {
    const nom = this.newMarqueName().trim();
    if (!nom) return;
    this.marqueService.createOne(nom).subscribe({
      next: () => {
        this.newMarqueName.set('');
        this.notifications.success(`Marque « ${nom} » créée.`);
        this.reload();
      },
      error: () => this.notifications.error('Impossible de créer cette marque.'),
    });
  }

  protected startEditMarque(marque: AdminMarque): void {
    this.editMarqueName.set(marque.nom);
    this.editingMarqueId.set(marque.id);
  }

  protected cancelEditMarque(): void {
    this.editingMarqueId.set(null);
  }

  protected confirmEditMarque(marque: AdminMarque): void {
    const nom = this.editMarqueName().trim();
    if (!nom || nom === marque.nom) {
      this.editingMarqueId.set(null);
      return;
    }
    this.marqueService.updateOne(marque.id, nom).subscribe({
      next: () => {
        this.notifications.success('Marque renommée.');
        this.editingMarqueId.set(null);
        this.reload();
      },
      error: () => this.notifications.error('Impossible de renommer cette marque.'),
    });
  }

  protected deleteMarque(marque: AdminMarque): void {
    this.confirmDialog
      .confirm({ title: 'Supprimer la marque', message: `Supprimer la marque « ${marque.nom} » ?`, danger: true })
      .subscribe((confirmed) => {
        if (!confirmed) return;
        this.marqueService.delete(marque.id).subscribe({
          next: () => {
            this.notifications.success('Marque supprimée.');
            this.reload();
          },
          error: (err) => this.notifications.error(err?.error?.message ?? 'Impossible de supprimer cette marque.'),
        });
      });
  }

  protected addModele(): void {
    const nom = this.newModeleName().trim();
    const marqueId = this.newModeleMarqueId();
    if (!nom || !marqueId) return;
    this.modeleService.createOne(nom, marqueId).subscribe({
      next: () => {
        this.newModeleName.set('');
        this.notifications.success(`Modèle « ${nom} » créé.`);
        this.reload();
      },
      error: () => this.notifications.error('Impossible de créer ce modèle.'),
    });
  }

  protected startEditModele(modele: AdminModele): void {
    this.editModeleName.set(modele.nom);
    this.editingModeleId.set(modele.id);
  }

  protected cancelEditModele(): void {
    this.editingModeleId.set(null);
  }

  protected confirmEditModele(modele: AdminModele): void {
    const nom = this.editModeleName().trim();
    if (!nom || nom === modele.nom) {
      this.editingModeleId.set(null);
      return;
    }
    this.modeleService.updateOne(modele.id, nom, modele.marqueId).subscribe({
      next: () => {
        this.notifications.success('Modèle renommé.');
        this.editingModeleId.set(null);
        this.reload();
      },
      error: () => this.notifications.error('Impossible de renommer ce modèle.'),
    });
  }

  protected deleteModele(modele: AdminModele): void {
    this.confirmDialog
      .confirm({ title: 'Supprimer le modèle', message: `Supprimer le modèle « ${modele.nom} » ?`, danger: true })
      .subscribe((confirmed) => {
        if (!confirmed) return;
        this.modeleService.delete(modele.id).subscribe({
          next: () => {
            this.notifications.success('Modèle supprimé.');
            this.reload();
          },
          error: (err) => this.notifications.error(err?.error?.message ?? 'Impossible de supprimer ce modèle.'),
        });
      });
  }
}

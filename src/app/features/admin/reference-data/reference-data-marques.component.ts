import { LoadErrorComponent } from '../../../shared/ui/load-error/load-error.component';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MarqueService } from './data/marque.service';
import { ModeleService } from './data/modele.service';
import { AdminMarque, AdminModele } from '../../../core/models/admin/reference-data-admin.model';
import { PaginationMeta, PaginationParams } from '../../../core/models/common/pagination.model';
import { NotificationService } from '../../../core/services/notification.service';
import { ConfirmDialogService } from '../../../shared/ui/confirm-dialog/confirm-dialog.service';
import { DeferredDeleteService } from '../../../core/services/deferred-delete.service';
import { UndoToastService } from '../../../shared/ui/undo-toast/undo-toast.service';
import { DsCardComponent } from '../../../design-system/ui/ds-card/ds-card.component';
import { DsPaginationComponent } from '../../../design-system/ui/ds-pagination/ds-pagination.component';
import { PluralPipe } from '../../../shared/pipes/plural.pipe';

/**
 * Admin CRUD for the Vehicle form's Marque/Modèle dropdowns (see plan §G) — same
 * inline-edit-in-row pattern and flat-list-with-parent-meta layout as
 * ReferenceDataComponent (Régions/Sites), just Marque↔Région and Modèle↔Site.
 * Unlike Régions/Sites, this dictionary is also auto-populated from real Vehicle
 * submissions (Modele::resolveFor()), not just admin-curated entries.
 *
 * Modèles in particular can grow into the hundreds (auto-populated on every new
 * marque/modèle combination submitted on Saisie) — both lists are independently
 * searchable/sortable/paginated (see plan Lot 2 §5), mirroring document-type-list's
 * pattern. `marqueOptions` stays a full, unpaginated list — it feeds the "Ajouter un
 * modèle" dropdown, which must offer every marque regardless of which page of the
 * Marques list is currently showing.
 */
@Component({
  selector: 'app-reference-data-marques',
  imports: [LoadErrorComponent, PluralPipe, FormsModule, DsCardComponent, DsPaginationComponent],
  templateUrl: './reference-data-marques.component.html',
  styleUrl: './reference-data-marques.component.scss',
})
export class ReferenceDataMarquesComponent implements OnInit {
  private readonly marqueService = inject(MarqueService);
  private readonly modeleService = inject(ModeleService);
  private readonly notifications = inject(NotificationService);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly deferredDelete = inject(DeferredDeleteService);
  private readonly undoToast = inject(UndoToastService);

  protected readonly marques = signal<AdminMarque[]>([]);
  protected readonly marquesMeta = signal<PaginationMeta | null>(null);
  protected readonly marquesLoading = signal(true);
  protected readonly marquesFailed = signal(false);
  protected readonly modelesFailed = signal(false);
  protected readonly marqueSearch = signal('');
  protected readonly marqueSortField = signal<string | null>(null);
  protected readonly marqueSortDirection = signal<'asc' | 'desc'>('asc');
  private marqueFilter: PaginationParams = { page: 1, per_page: 10 };

  /** Full, unpaginated list — feeds the "Ajouter un modèle" marque dropdown. */
  protected readonly marqueOptions = signal<AdminMarque[]>([]);

  protected readonly modeles = signal<AdminModele[]>([]);
  protected readonly modelesMeta = signal<PaginationMeta | null>(null);
  protected readonly modelesLoading = signal(true);
  protected readonly modeleSearch = signal('');
  protected readonly modeleSortField = signal<string | null>(null);
  protected readonly modeleSortDirection = signal<'asc' | 'desc'>('asc');
  private modeleFilter: PaginationParams = { page: 1, per_page: 10 };

  protected readonly newMarqueName = signal('');
  protected readonly newModeleName = signal('');
  protected readonly newModeleMarqueId = signal<number | null>(null);

  protected readonly editingMarqueId = signal<number | null>(null);
  protected readonly editMarqueName = signal('');
  protected readonly editingModeleId = signal<number | null>(null);
  protected readonly editModeleName = signal('');

  ngOnInit(): void {
    this.loadMarques();
    this.loadMarqueOptions();
    this.loadModeles();
  }

  protected onMarqueSearch(value: string): void {
    this.marqueSearch.set(value);
    this.marqueFilter = { ...this.marqueFilter, search: value, page: 1 };
    this.loadMarques();
  }

  protected onMarqueSortFieldChange(field: string): void {
    this.marqueSortField.set(field || null);
    this.marqueSortDirection.set('asc');
    this.marqueFilter = { ...this.marqueFilter, sort: field || undefined, direction: field ? 'asc' : undefined, page: 1 };
    this.loadMarques();
  }

  protected toggleMarqueSortDirection(): void {
    const next = this.marqueSortDirection() === 'asc' ? 'desc' : 'asc';
    this.marqueSortDirection.set(next);
    this.marqueFilter = { ...this.marqueFilter, direction: next };
    this.loadMarques();
  }

  protected onMarquePageChange(page: number): void {
    this.marqueFilter = { ...this.marqueFilter, page };
    this.loadMarques();
  }

  protected onModeleSearch(value: string): void {
    this.modeleSearch.set(value);
    this.modeleFilter = { ...this.modeleFilter, search: value, page: 1 };
    this.loadModeles();
  }

  protected onModeleSortFieldChange(field: string): void {
    this.modeleSortField.set(field || null);
    this.modeleSortDirection.set('asc');
    this.modeleFilter = { ...this.modeleFilter, sort: field || undefined, direction: field ? 'asc' : undefined, page: 1 };
    this.loadModeles();
  }

  protected toggleModeleSortDirection(): void {
    const next = this.modeleSortDirection() === 'asc' ? 'desc' : 'asc';
    this.modeleSortDirection.set(next);
    this.modeleFilter = { ...this.modeleFilter, direction: next };
    this.loadModeles();
  }

  protected onModelePageChange(page: number): void {
    this.modeleFilter = { ...this.modeleFilter, page };
    this.loadModeles();
  }

  protected loadMarques(): void {
    this.marquesLoading.set(true);
    this.marquesFailed.set(false);
    this.marqueService.listPaginated(this.marqueFilter).subscribe({
      next: (response) => {
        this.marques.set(response.data.filter((m) => !this.undoToast.isPending(`marques:${m.id}`)));
        this.marquesMeta.set(response.meta);
        this.marquesLoading.set(false);
      },
      error: () => {
        this.marquesFailed.set(true);
        this.marquesLoading.set(false);
      },
    });
  }

  private loadMarqueOptions(): void {
    this.marqueService.list().subscribe((marques) => {
      this.marqueOptions.set(marques);
      this.newModeleMarqueId.set(this.newModeleMarqueId() ?? marques[0]?.id ?? null);
    });
  }

  protected loadModeles(): void {
    this.modelesLoading.set(true);
    this.modelesFailed.set(false);
    this.modeleService.listPaginated(this.modeleFilter).subscribe({
      next: (response) => {
        this.modeles.set(response.data.filter((m) => !this.undoToast.isPending(`modeles:${m.id}`)));
        this.modelesMeta.set(response.meta);
        this.modelesLoading.set(false);
      },
      error: () => {
        this.modelesFailed.set(true);
        this.modelesLoading.set(false);
      },
    });
  }

  private reloadAll(): void {
    this.loadMarques();
    this.loadMarqueOptions();
    this.loadModeles();
  }

  protected addMarque(): void {
    const nom = this.newMarqueName().trim();
    if (!nom) return;
    this.marqueService.createOne(nom).subscribe({
      next: () => {
        this.newMarqueName.set('');
        this.notifications.success(`Marque « ${nom} » créée.`);
        this.reloadAll();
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
        this.reloadAll();
      },
      error: () => this.notifications.error('Impossible de renommer cette marque.'),
    });
  }

  protected deleteMarque(marque: AdminMarque): void {
    this.confirmDialog
      .confirm({ title: 'Supprimer la marque', message: `Supprimer la marque « ${marque.nom} » ?`, danger: true })
      .subscribe((confirmed) => {
        if (!confirmed) return;
        const svc = this.marqueService;
        this.deferredDelete.scheduleListDeletion({
          rows: this.marques,
          match: (m) => m.id === marque.id,
          key: `marques:${marque.id}`,
          message: `Marque « ${marque.nom} » supprimée.`,
          delete$: () => svc.delete(marque.id),
          onDeleted: () => this.reloadAll(),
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
        this.reloadAll();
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
        this.loadModeles();
      },
      error: () => this.notifications.error('Impossible de renommer ce modèle.'),
    });
  }

  protected deleteModele(modele: AdminModele): void {
    this.confirmDialog
      .confirm({ title: 'Supprimer le modèle', message: `Supprimer le modèle « ${modele.nom} » ?`, danger: true })
      .subscribe((confirmed) => {
        if (!confirmed) return;
        const svc = this.modeleService;
        this.deferredDelete.scheduleListDeletion({
          rows: this.modeles,
          match: (m) => m.id === modele.id,
          key: `modeles:${modele.id}`,
          message: `Modèle « ${modele.nom} » supprimé.`,
          delete$: () => svc.delete(modele.id),
          onDeleted: () => this.reloadAll(),
        });
      });
  }
}

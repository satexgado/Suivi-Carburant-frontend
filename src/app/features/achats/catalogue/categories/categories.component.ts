import { LoadErrorComponent } from '../../../../shared/ui/load-error/load-error.component';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CatalogueService } from '../catalogue.service';
import { AchatCategorie } from '../../../../core/models/achats/article.model';
import { NotificationService } from '../../../../core/services/notification.service';
import { ConfirmDialogService } from '../../../../shared/ui/confirm-dialog/confirm-dialog.service';
import { DsCardComponent } from '../../../../design-system/ui/ds-card/ds-card.component';

/**
 * Catégories d'articles de « Achats et matériel » (Administration, `materiel:catalogue`) — its own page, apart from the catalogue
 * of articles. A category that still holds articles cannot be deleted (the server refuses too).
 */
@Component({
  selector: 'app-achats-categories',
  imports: [LoadErrorComponent, FormsModule, DsCardComponent],
  templateUrl: './categories.component.html',
  styleUrl: './categories.component.scss',
})
export class CategoriesArticlesComponent implements OnInit {
  private readonly service = inject(CatalogueService);
  private readonly notifications = inject(NotificationService);
  private readonly confirmDialog = inject(ConfirmDialogService);

  protected readonly categories = signal<AchatCategorie[]>([]);
  protected readonly loading = signal(true);
  protected readonly loadFailed = signal(false);
  protected readonly newCategorie = signal('');
  protected readonly renamingId = signal<number | null>(null);
  protected readonly renameValue = signal('');

  ngOnInit(): void {
    this.reload();
  }

  protected reload(): void {
    this.loadFailed.set(false);
    this.service.categories().subscribe({
      next: (categories) => {
        this.categories.set(categories);
        this.loading.set(false);
      },
      error: () => {
        this.loadFailed.set(true);
        this.loading.set(false);
      },
    });
  }

  protected addCategorie(): void {
    const nom = this.newCategorie().trim();
    if (!nom) return;
    this.service.createCategorie(nom).subscribe({
      next: () => {
        this.newCategorie.set('');
        this.notifications.success(`Catégorie « ${nom} » créée.`);
        this.reload();
      },
    });
  }

  protected startRename(categorie: AchatCategorie): void {
    this.renameValue.set(categorie.nom);
    this.renamingId.set(categorie.id);
  }

  protected confirmRename(categorie: AchatCategorie): void {
    const nom = this.renameValue().trim();
    if (!nom || nom === categorie.nom) {
      this.renamingId.set(null);
      return;
    }
    this.service.renameCategorie(categorie.id, nom).subscribe({
      next: () => {
        this.renamingId.set(null);
        this.notifications.success('Catégorie renommée.');
        this.reload();
      },
    });
  }

  protected deleteCategorie(categorie: AchatCategorie): void {
    this.confirmDialog
      .confirm({ title: 'Supprimer la catégorie', message: `Supprimer la catégorie « ${categorie.nom} » ?`, danger: true })
      .subscribe((confirmed) => {
        if (!confirmed) return;
        this.service.deleteCategorie(categorie.id).subscribe({
          next: () => {
            this.notifications.success(`Catégorie « ${categorie.nom} » supprimée.`);
            this.reload();
          },
        });
      });
  }
}

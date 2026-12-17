import { Component, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NotificationService } from '../../../core/services/notification.service';
import { PreviewDrawerComponent } from '../../../shared/ui/preview-drawer/preview-drawer.component';
import { Fournisseur, FournisseurSaisie, FournisseursService } from './fournisseurs.service';

const VIDE: FournisseurSaisie = { nom: '', contact: '', telephone: '', actif: true, categorieIds: [] };

/** The create / edit form of a supplier, shared by the directory and the supplier's page. */
@Component({
  selector: 'app-fournisseur-form-drawer',
  imports: [FormsModule, PreviewDrawerComponent],
  templateUrl: './fournisseur-form-drawer.component.html',
  styleUrl: './fournisseur-form-drawer.component.scss',
})
export class FournisseurFormDrawerComponent {
  private readonly service = inject(FournisseursService);
  private readonly notifications = inject(NotificationService);

  readonly categories = input.required<{ id: number; nom: string }[]>();
  readonly enregistre = output<void>();

  /** `null` = closed, `0` = a new fiche, else the id being edited. */
  protected readonly editing = signal<number | null>(null);
  protected readonly saisie = signal<FournisseurSaisie>(VIDE);
  protected readonly saving = signal(false);
  protected readonly nomInvalide = signal(false);

  ouvrir(f: Fournisseur | null): void {
    this.saisie.set(f ? { nom: f.nom, contact: f.contact ?? '', telephone: f.telephone ?? '', actif: f.actif, categorieIds: f.categories.map((c) => c.id) } : { ...VIDE, categorieIds: [] });
    this.nomInvalide.set(false);
    this.editing.set(f?.id ?? 0);
  }

  protected set(champ: Partial<FournisseurSaisie>): void {
    this.saisie.update((s) => ({ ...s, ...champ }));
  }

  /** « 2 sélectionnées » beside the chips: the choice stays readable without counting them. */
  protected compte(): string {
    const n = this.saisie().categorieIds.length;
    return n === 0 ? 'Aucune sélectionnée' : `${n} sélectionnée${n > 1 ? 's' : ''}`;
  }

  protected toutesCochees(): boolean {
    const choisies = this.saisie().categorieIds;
    return this.categories().length > 0 && this.categories().every((c) => choisies.includes(c.id));
  }

  /** One button for both directions: everything, or nothing once everything is already chosen. */
  protected toutCocher(): void {
    this.set({ categorieIds: this.toutesCochees() ? [] : this.categories().map((c) => c.id) });
  }

  protected cocher(id: number, coche: boolean): void {
    const ids = this.saisie().categorieIds.filter((x) => x !== id);
    this.set({ categorieIds: coche ? [...ids, id] : ids });
  }

  protected enregistrer(): void {
    const id = this.editing();
    if (id === null || this.saving()) return;
    if (!this.saisie().nom.trim()) {
      this.nomInvalide.set(true);
      return;
    }
    this.saving.set(true);
    this.service.enregistrer(id || null, this.saisie()).subscribe({
      next: () => {
        this.saving.set(false);
        this.editing.set(null);
        this.notifications.success(id ? 'Fournisseur modifié.' : 'Fournisseur créé.');
        this.enregistre.emit();
      },
      // The refusal (a name already taken) is toasted by the global interceptor; the form stays open.
      error: () => this.saving.set(false),
    });
  }

}

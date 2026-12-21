import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Equipe, EquipePersonne } from '../../../core/models/admin/equipe.model';
import { NotificationService } from '../../../core/services/notification.service';
import { ApiError } from '../../../core/models/common/api-response.model';
import { ConfirmDialogService } from '../../../shared/ui/confirm-dialog/confirm-dialog.service';
import { LoadErrorComponent } from '../../../shared/ui/load-error/load-error.component';
import { PreviewDrawerComponent } from '../../../shared/ui/preview-drawer/preview-drawer.component';
import { DsCardComponent } from '../../../design-system/ui/ds-card/ds-card.component';
import { EquipeService } from './equipe.service';

/**
 * Administration › Équipes. A team is a named group with a leader and members; a person may be in several. The leader follows the
 * equipment of the members (« Mon équipe »). Only holders of `equipes:gerer` land here — composing a team is what gives the leader
 * sight of other people's equipment, so a leader cannot do it for themselves.
 */
@Component({
  selector: 'app-equipes',
  imports: [FormsModule, LoadErrorComponent, PreviewDrawerComponent, DsCardComponent],
  templateUrl: './equipes.component.html',
  styleUrl: './equipes.component.scss',
})
export class EquipesComponent implements OnInit {
  private readonly service = inject(EquipeService);
  private readonly notifications = inject(NotificationService);
  private readonly confirmDialog = inject(ConfirmDialogService);

  protected readonly equipes = signal<Equipe[]>([]);
  protected readonly personnes = signal<EquipePersonne[]>([]);
  protected readonly loading = signal(true);
  protected readonly loadFailed = signal(false);

  /** The form: `null` = closed, `0` = new team, otherwise the id of the team being edited. */
  protected readonly edition = signal<number | null>(null);
  protected readonly nom = signal('');
  protected readonly responsableId = signal<number | null>(null);
  protected readonly membreIds = signal<ReadonlySet<number>>(new Set());
  protected readonly recherche = signal('');
  protected readonly saving = signal(false);
  protected readonly erreur = signal<string | null>(null);

  protected readonly titre = computed(() => (this.edition() === 0 ? 'Nouvelle équipe' : 'Modifier l’équipe'));
  protected readonly valide = computed(() => this.nom().trim().length > 0 && this.responsableId() !== null);
  protected readonly personnesVisibles = computed(() => {
    const q = this.recherche().trim().toLowerCase();
    return q ? this.personnes().filter((p) => p.name.toLowerCase().includes(q)) : this.personnes();
  });

  ngOnInit(): void {
    this.reload();
  }

  protected reload(): void {
    this.loading.set(true);
    this.loadFailed.set(false);
    this.service.list().subscribe({
      next: (equipes) => {
        this.equipes.set(equipes);
        this.loading.set(false);
      },
      error: () => {
        this.loadFailed.set(true);
        this.loading.set(false);
      },
    });
    this.service.personnes().subscribe((p) => this.personnes.set(p));
  }

  protected nouvelle(): void {
    this.nom.set('');
    this.responsableId.set(null);
    this.membreIds.set(new Set());
    this.ouvrir(0);
  }

  protected modifier(equipe: Equipe): void {
    this.nom.set(equipe.nom);
    this.responsableId.set(equipe.responsable.id);
    this.membreIds.set(new Set(equipe.membres.map((m) => m.id)));
    this.ouvrir(equipe.id);
  }

  private ouvrir(id: number): void {
    this.erreur.set(null);
    this.recherche.set('');
    this.edition.set(id);
  }

  protected fermer(): void {
    this.edition.set(null);
  }

  protected noms(equipe: Equipe): string {
    // A big team shows its first names and the count of the others (the full list is in the edit panel).
    const MAX = 5;
    const noms = equipe.membres.slice(0, MAX).map((m) => m.name).join(', ');
    return equipe.membres.length > MAX ? `${noms} et ${equipe.membres.length - MAX} autres` : noms;
  }

  protected estMembre(id: number): boolean {
    return this.membreIds().has(id);
  }

  protected basculer(id: number, coche: boolean): void {
    const suivant = new Set(this.membreIds());
    if (coche) suivant.add(id);
    else suivant.delete(id);
    this.membreIds.set(suivant);
  }

  protected enregistrer(): void {
    const responsableId = this.responsableId();
    const id = this.edition();
    if (!this.valide() || responsableId === null || id === null || this.saving()) return;
    const body = { nom: this.nom().trim(), responsableId, membreIds: [...this.membreIds()] };
    this.saving.set(true);
    this.erreur.set(null);
    const requete = id === 0 ? this.service.createOne(body) : this.service.updateOne(id, body);
    requete.subscribe({
      next: () => {
        this.saving.set(false);
        this.notifications.success(id === 0 ? `Équipe « ${body.nom} » créée.` : 'Équipe enregistrée.');
        this.edition.set(null);
        this.reload();
      },
      error: (e: ApiError) => {
        this.saving.set(false);
        this.erreur.set((e.validationErrors?.['nom']?.[0] ?? e.message) || 'Impossible d’enregistrer l’équipe.');
      },
    });
  }

  protected supprimer(equipe: Equipe): void {
    this.confirmDialog
      .confirm({
        title: 'Supprimer l’équipe',
        message: `Supprimer l’équipe « ${equipe.nom} » ? Le matériel ne bouge pas : le responsable ne verra simplement plus ces personnes.`,
        confirmLabel: 'Supprimer',
        danger: true,
      })
      .subscribe((ok) => {
        if (!ok) return;
        this.service.delete(equipe.id).subscribe({
          next: () => {
            this.notifications.success(`Équipe « ${equipe.nom} » supprimée.`);
            this.reload();
          },
          error: () => this.notifications.error('Impossible de supprimer cette équipe.'),
        });
      });
  }
}

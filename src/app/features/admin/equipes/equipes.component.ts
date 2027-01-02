import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CdkTrapFocus } from '@angular/cdk/a11y';
import { CdkDrag, CdkDragDrop, CdkDragPlaceholder, CdkDropList } from '@angular/cdk/drag-drop';
import { EquipeMembre, EquipePersonne, EquipesAffichage, EquipesVue, VueEquipe, VueSuivi } from '../../../core/models/admin/equipe.model';
import { NotificationService } from '../../../core/services/notification.service';
import { WorkspaceProfileService } from '../../../core/services/workspace-profile.service';
import { ApiError } from '../../../core/models/common/api-response.model';
import { ConfirmDialogService } from '../../../shared/ui/confirm-dialog/confirm-dialog.service';
import { LoadErrorComponent } from '../../../shared/ui/load-error/load-error.component';
import { UndoToastService } from '../../../shared/ui/undo-toast/undo-toast.service';
import { PreviewDrawerComponent } from '../../../shared/ui/preview-drawer/preview-drawer.component';
import { DsCardComponent } from '../../../design-system/ui/ds-card/ds-card.component';
import { EquipeService } from './equipe.service';
import {
  ModeDeplacement,
  autresEquipes,
  equipesApresDepot,
  equipesMembre,
  estMembreDe,
  estResponsableDe,
  filtrerVue,
  libellePieces,
  personnesVisibles,
  phraseDeplacement,
  sansEquipe,
} from './equipes.util';

/** A drop waiting for the administrator's choice: move the person, or add them to the other team as well. */
interface Depot {
  personne: VueSuivi;
  depuis: VueEquipe;
  vers: VueEquipe;
  mode: ModeDeplacement;
}

/**
 * Administration › Équipes. A team is a named group with a leader and members; a person may be in several. The leader follows the
 * equipment of the members (« Matériel par équipe »). Only holders of `equipes:gerer` land here — composing a team is what gives the leader
 * sight of other people's equipment, so a leader cannot do it for themselves. Three layouts of the same data: « simple » (one card
 * per team), « tableau » (one column per team, drag and drop) and « liste » (one row per person, several at once).
 */
@Component({
  selector: 'app-equipes',
  imports: [FormsModule, CdkTrapFocus, CdkDropList, CdkDrag, CdkDragPlaceholder, LoadErrorComponent, PreviewDrawerComponent, DsCardComponent],
  templateUrl: './equipes.component.html',
  styleUrl: './equipes.component.scss',
})
export class EquipesComponent implements OnInit {
  private readonly service = inject(EquipeService);
  private readonly notifications = inject(NotificationService);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly undoToast = inject(UndoToastService);
  private readonly workspaceProfile = inject(WorkspaceProfileService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly vue = signal<EquipesVue>({ equipes: [], personnes: [], masques: 0 });
  protected readonly personnes = signal<EquipePersonne[]>([]);
  protected readonly loading = signal(true);
  protected readonly loadFailed = signal(false);

  protected readonly mode = signal<EquipesAffichage>(this.workspaceProfile.equipesViewMode());
  protected readonly recherchePersonne = signal('');
  protected readonly avecMasques = signal(false);
  /** Phone: drag and drop is off, a tap opens « Ses équipes ». */
  protected readonly compact = signal(typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(max-width: 767px)').matches);
  /** Phone, « tableau »: the one column shown (a team id, 0 = nobody's). */
  protected readonly colonne = signal<number | null>(null);
  /** « liste »: the team filter (null = everybody, 0 = in no team) and the people ticked. */
  protected readonly filtreListe = signal<number | null>(null);
  protected readonly selection = signal<ReadonlySet<number>>(new Set());
  protected readonly selectionActive = signal(false);
  protected readonly equipeLot = signal<number | null>(null);
  protected readonly menuOuvert = signal<number | null>(null);

  /** The team form: `null` = closed, `0` = new team, otherwise the id of the team being edited. */
  protected readonly edition = signal<number | null>(null);
  protected readonly nom = signal('');
  protected readonly responsableId = signal<number | null>(null);
  protected readonly membreIds = signal<ReadonlySet<number>>(new Set());
  protected readonly recherche = signal('');
  protected readonly saving = signal(false);
  protected readonly erreur = signal<string | null>(null);

  /** « Ses équipes »: the person whose teams are being changed, and the ticked teams. */
  protected readonly ouverte = signal<VueSuivi | null>(null);
  protected readonly coches = signal<ReadonlySet<number>>(new Set());
  protected readonly depot = signal<Depot | null>(null);

  protected readonly libellePieces = libellePieces;
  protected readonly autresEquipes = autresEquipes;
  protected readonly estResponsableDe = estResponsableDe;
  protected readonly estMembreDe = estMembreDe;
  protected readonly phrase = phraseDeplacement;

  protected readonly titre = computed(() => (this.edition() === 0 ? 'Nouvelle équipe' : 'Modifier l’équipe'));
  protected readonly valide = computed(() => this.nom().trim().length > 0 && this.responsableId() !== null);
  protected readonly personnesVisiblesForm = computed(() => {
    const q = this.recherche().trim().toLowerCase();
    return q ? this.personnes().filter((p) => p.name.toLowerCase().includes(q)) : this.personnes();
  });

  /** What the page shows once the search is applied (a team name keeps the whole team; a person's name keeps the people). */
  private readonly filtre = computed(() => filtrerVue(this.vue(), this.recherchePersonne()));
  protected readonly equipes = computed(() => this.filtre().equipes);
  protected readonly listeSansEquipe = computed(() => {
    const gens = sansEquipe(this.vue(), this.avecMasques());
    if (!this.recherchePersonne().trim()) return gens;
    const gardes = new Set(this.filtre().personnes.map((p) => p.id));
    return gens.filter((p) => gardes.has(p.id));
  });
  protected readonly masquesRestants = computed(() => (this.avecMasques() ? 0 : this.vue().personnes.filter((p) => p.masque && p.equipes.length === 0).length));
  private readonly parId = computed(() => new Map(this.vue().personnes.map((p) => [p.id, p])));
  protected readonly cheminsDrop = computed(() => ['eq-0', ...this.vue().equipes.map((e) => `eq-${e.id}`)]);
  protected readonly nbSansEquipe = computed(() => sansEquipe(this.vue(), false).length);

  protected readonly lignes = computed(() => {
    const garde = new Set(this.filtre().personnes.map((p) => p.id));
    const f = this.filtreListe();
    return personnesVisibles(this.vue(), this.avecMasques()).filter(
      (p) => garde.has(p.id) && (f === null || (f === 0 ? p.equipes.length === 0 : p.equipes.some((e) => e.id === f))),
    );
  });
  protected readonly compteurs = computed(() => {
    const gens = personnesVisibles(this.vue(), this.avecMasques());
    return { tous: gens.length, aucune: gens.filter((p) => p.equipes.length === 0).length };
  });
  protected readonly colonneAffichee = computed(() => {
    const c = this.colonne();
    return c ?? this.vue().equipes[0]?.id ?? 0;
  });

  ngOnInit(): void {
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      const mq = window.matchMedia('(max-width: 767px)');
      const suivre = (e: MediaQueryListEvent) => this.compact.set(e.matches);
      mq.addEventListener('change', suivre);
      this.destroyRef.onDestroy(() => mq.removeEventListener('change', suivre));
    }
    this.reload();
  }

  protected reload(): void {
    this.loading.set(true);
    this.loadFailed.set(false);
    this.service.vue().subscribe({
      next: (vue) => {
        this.vue.set(vue);
        this.loading.set(false);
        this.selection.set(new Set());
      },
      error: () => {
        this.loadFailed.set(true);
        this.loading.set(false);
      },
    });
    this.service.personnes().subscribe((p) => this.personnes.set(p));
  }

  protected changerMode(mode: EquipesAffichage): void {
    if (this.mode() === mode) return;
    this.mode.set(mode);
    this.workspaceProfile.updateEquipesViewMode(mode).subscribe({
      error: () => this.notifications.error('Impossible d’enregistrer votre préférence d’affichage.'),
    });
  }

  // ---- the team form (new / edit) ----
  protected nouvelle(): void {
    this.nom.set('');
    this.responsableId.set(null);
    this.membreIds.set(new Set());
    this.ouvrir(0);
  }

  protected modifier(equipe: { id: number; nom: string; responsable: EquipeMembre; membres: EquipeMembre[] }): void {
    this.nom.set(equipe.nom);
    this.responsableId.set(equipe.responsable.id);
    this.membreIds.set(new Set(equipe.membres.map((m) => m.id)));
    this.menuOuvert.set(null);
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

  protected noms(equipe: VueEquipe): string {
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

  protected supprimer(equipe: VueEquipe): void {
    this.menuOuvert.set(null);
    this.confirmDialog
      .confirm({
        title: 'Supprimer l’équipe',
        message: `Supprimer l’équipe « ${equipe.nom} » ? Le matériel ne bouge pas : le chef d’équipe ne verra simplement plus ces personnes.`,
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

  protected basculerMenu(id: number): void {
    this.menuOuvert.set(this.menuOuvert() === id ? null : id);
  }

  // ---- one person's teams ----
  private enregistrerEquipesDe(p: VueSuivi, ids: number[], message: string): void {
    this.service.equipesDe(p.id, ids).subscribe({
      next: () => {
        this.notifications.success(message);
        this.reload();
      },
      error: (e: ApiError) => this.notifications.error(e.message || 'Impossible de modifier les équipes de cette personne.'),
    });
  }

  /** Space activates a card that plays a button (as Enter does), but only when it is the card itself that has the focus:
   * from the checkbox inside, Space belongs to the checkbox. */
  protected surEspace(event: Event, p: VueSuivi): void {
    if (event.target !== event.currentTarget) return;
    event.preventDefault();
    this.ouvrirPersonne(p);
  }

  protected ouvrirPersonne(p: VueSuivi): void {
    this.ouverte.set(p);
    this.coches.set(new Set(equipesMembre(p)));
  }

  protected fermerPersonne(): void {
    this.ouverte.set(null);
  }

  protected cocher(id: number, coche: boolean): void {
    const suivant = new Set(this.coches());
    if (coche) suivant.add(id);
    else suivant.delete(id);
    this.coches.set(suivant);
  }

  protected equipesChangees(p: VueSuivi): boolean {
    const avant = equipesMembre(p);
    const apres = this.coches();
    return avant.length !== apres.size || avant.some((id) => !apres.has(id));
  }

  protected estAjoutee(p: VueSuivi, id: number): boolean {
    return this.coches().has(id) && !estMembreDe(p, id);
  }

  protected enregistrerPersonne(): void {
    const p = this.ouverte();
    if (!p) return;
    this.ouverte.set(null);
    this.enregistrerEquipesDe(p, [...this.coches()], `Équipes de ${p.name} enregistrées.`);
  }

  /**
   * Removing someone from a team cuts them off from its discussion and from the team's equipment follow-up, so it is
   * offered back for a few seconds (undo rather than a confirmation): the removal is applied at once, « Annuler » puts the person back.
   */
  protected retirerDe(p: VueSuivi, equipeId: number): void {
    const avant = equipesMembre(p);
    const nom = p.equipes.find((e) => e.id === equipeId)?.nom;
    this.service.equipesDe(p.id, avant.filter((id) => id !== equipeId)).subscribe({
      next: () => {
        this.reload();
        this.undoToast.showUndo({
          message: `${p.name} retiré(e)${nom ? ` de « ${nom} »` : ' de l’équipe'}.`,
          onExpire: () => undefined,
          onUndo: () =>
            this.service.equipesDe(p.id, avant).subscribe({
              next: () => {
                this.notifications.success(`${p.name} est de retour${nom ? ` dans « ${nom} »` : ' dans l’équipe'}.`);
                this.reload();
              },
              error: (e: ApiError) => this.notifications.error(e.message || 'Impossible de remettre cette personne dans l’équipe.'),
            }),
        });
      },
      error: (e: ApiError) => this.notifications.error(e.message || 'Impossible de modifier les équipes de cette personne.'),
    });
  }

  protected ajouterPersonneA(p: VueSuivi, equipeId: number | null): void {
    if (equipeId === null) return;
    this.enregistrerEquipesDe(p, equipesApresDepot(p, null, equipeId, 'ajouter'), `${p.name} ajouté(e) à l’équipe.`);
  }

  /** The members of a team as full people (with the teams they are in). */
  protected membresDe(equipe: VueEquipe): VueSuivi[] {
    const index = this.parId();
    return equipe.membres.map((m) => index.get(m.id)).filter((p): p is VueSuivi => p !== undefined);
  }

  /** The teams a person could still be added to (not already in, not leading). */
  protected equipesPossibles(p: VueSuivi): VueEquipe[] {
    return this.vue().equipes.filter((e) => !p.equipes.some((x) => x.id === e.id));
  }

  // ---- drag and drop (« tableau ») ----
  protected deposer(event: CdkDragDrop<number, number, VueSuivi>, versId: number): void {
    const depuisId = event.previousContainer.data;
    const personne = event.item.data;
    if (depuisId === versId || !personne) return;
    const equipes = this.vue().equipes;
    const vers = equipes.find((e) => e.id === versId);
    const depuis = equipes.find((e) => e.id === depuisId);
    if (versId === 0 && depuis) {
      // Dropped on « Dans aucune équipe »: leaves that team.
      this.retirerDe(personne, depuis.id);
      return;
    }
    if (!vers) return;
    if (estResponsableDe(personne, vers.id)) {
      this.notifications.error(`${personne.name} est déjà chef d’équipe de cette équipe.`);
      return;
    }
    if (!depuis) {
      this.enregistrerEquipesDe(personne, equipesApresDepot(personne, null, vers.id, 'ajouter'), `${personne.name} ajouté(e) à « ${vers.nom} ».`);
      return;
    }
    this.depot.set({ personne, depuis, vers, mode: 'deplacer' });
  }

  protected choisirMode(mode: ModeDeplacement): void {
    const d = this.depot();
    if (d) this.depot.set({ ...d, mode });
  }

  protected confirmerDepot(): void {
    const d = this.depot();
    if (!d) return;
    this.depot.set(null);
    this.enregistrerEquipesDe(
      d.personne,
      equipesApresDepot(d.personne, d.depuis.id, d.vers.id, d.mode),
      d.mode === 'deplacer' ? `${d.personne.name} déplacé(e) vers « ${d.vers.nom} ».` : `${d.personne.name} ajouté(e) à « ${d.vers.nom} ».`,
    );
  }

  protected annulerDepot(): void {
    this.depot.set(null);
  }

  // ---- several people at once (« liste ») ----
  protected basculerSelection(id: number, coche: boolean): void {
    const suivant = new Set(this.selection());
    if (coche) suivant.add(id);
    else suivant.delete(id);
    this.selection.set(suivant);
  }

  protected basculerSelectionActive(): void {
    this.selectionActive.set(!this.selectionActive());
    this.selection.set(new Set());
  }

  protected lot(action: 'ajouter' | 'retirer'): void {
    const equipeId = this.equipeLot();
    const ids = [...this.selection()];
    if (equipeId === null || ids.length === 0) return;
    this.service.membresLot(ids, equipeId, action).subscribe({
      next: (r) => {
        const nom = this.vue().equipes.find((e) => e.id === equipeId)?.nom ?? '';
        const base = action === 'ajouter' ? `${ids.length - r.ignores} personne(s) ajoutée(s) à « ${nom} ».` : `${ids.length} personne(s) retirée(s) de « ${nom} ».`;
        this.notifications.success(r.ignores > 0 ? `${base} Le chef d’équipe n’est pas ajouté à sa propre équipe.` : base);
        this.selection.set(new Set());
        this.reload();
      },
      error: (e: ApiError) => this.notifications.error(e.message || 'Impossible de modifier les équipes.'),
    });
  }

  protected tout(coche: boolean): void {
    this.selection.set(coche ? new Set(this.lignes().map((p) => p.id)) : new Set());
  }

  protected initiales(nom: string): string {
    const mots = nom.trim().split(/\s+/);
    return ((mots[0]?.[0] ?? '') + (mots.length > 1 ? (mots[mots.length - 1][0] ?? '') : '')).toUpperCase();
  }

  /** A stable tint per person, so the same avatar keeps the same colour on every view. */
  protected teinte(id: number): number {
    return id % 3;
  }
}

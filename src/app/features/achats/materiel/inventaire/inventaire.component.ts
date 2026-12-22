import { LoadErrorComponent } from '../../../../shared/ui/load-error/load-error.component';
import { ScrollHintDirective } from '../../../../shared/directives/scroll-hint.directive';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ApercuService } from '../../apercu/apercu.service';
import { ApercuLinkDirective } from '../../apercu/apercu-link.directive';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Observable } from 'rxjs';
import { DatePipe } from '@angular/common';
import { MaterielService } from '../materiel.service';
import { AuthService } from '../../../../core/services/auth.service';
import { Permission } from '../../../../core/models/auth/permission.enum';
import { downloadBlob } from '../../../../core/utils/download-blob.util';
import { Destinataire, InventaireFilters, InventaireResponse, Materiel, Mouvement, SiteOption, StockLigne, TableauMateriel } from '../../../../core/models/achats/materiel.model';
import { DsBadgeComponent } from '../../../../design-system/ui/ds-badge/ds-badge.component';
import { DsCardComponent } from '../../../../design-system/ui/ds-card/ds-card.component';
import { EmptyStateComponent } from '../../../../shared/ui/empty-state/empty-state.component';
import { DsFilterPopoverComponent } from '../../../../design-system/ui/ds-filter-popover/ds-filter-popover.component';
import { DsPaginationComponent } from '../../../../design-system/ui/ds-pagination/ds-pagination.component';
import { PaginationMeta } from '../../../../core/models/common/pagination.model';
import { MouvementFormComponent } from '../mouvement-form/mouvement-form.component';
import { UtilisationDrawerComponent } from '../utilisation-drawer/utilisation-drawer.component';
import { NotificationService } from '../../../../core/services/notification.service';
import { dernierMouvementLabel, sansReponseLabel, etatVariant, RETARD_HEURES } from '../materiel.util';
import { uniteAccordee } from '../materiel.util';

type Onglet = 'unite' | 'consommables' | 'attente';
type ActionStock = 'menu' | 'remise' | 'transfert' | 'retour';
type Tuile = 'parc' | 'attente' | 'mauvais' | 'stock';

/**
 * « Inventaire » — where each piece is, with whom and in what state. The figures of the fleet on top, then one card: the two kinds
 * of equipment (followed one by one / consumables in quantity), the filters, the pieces waiting for an answer, the table and the
 * Excel export. The purchasing side hands pieces and quantities over from here (consumables) or from the file of a piece.
 */
@Component({
  selector: 'app-inventaire-materiel',
  imports: [LoadErrorComponent, ScrollHintDirective, ApercuLinkDirective, FormsModule, RouterLink, DsBadgeComponent, DsCardComponent, EmptyStateComponent, MouvementFormComponent, DsFilterPopoverComponent, DsPaginationComponent, UtilisationDrawerComponent, DatePipe],
  templateUrl: './inventaire.component.html',
  styleUrls: ['../materiel.shared.scss', './inventaire.component.scss'],
})
export class InventaireComponent implements OnInit {
  private readonly service = inject(MaterielService);
  private readonly route = inject(ActivatedRoute);
  protected readonly auth = inject(AuthService);
  private readonly notifications = inject(NotificationService);

  protected readonly rows = signal<Materiel[]>([]);
  protected readonly stocks = signal<StockLigne[]>([]);
  protected readonly projets = signal<{ id: number; nom: string }[]>([]);
  protected readonly detenteurs = signal<Destinataire[]>([]);
  protected readonly tableau = signal<TableauMateriel | null>(null);
  protected readonly total = signal(0);
  protected readonly meta = signal<PaginationMeta | null>(null);
  protected readonly loading = signal(true);
  protected readonly loadFailed = signal(false);
  protected readonly exporting = signal(false);
  /** Narrow card only (DC-28): the selects fold behind one « Filtres » button. */
  protected readonly filtersOpen = signal(false);

  protected readonly onglet = signal<Onglet>('unite');
  protected readonly search = signal('');
  protected readonly horsService = signal(false);
  protected readonly sansReponse = signal(false);
  protected readonly enReparation = signal(false);
  protected readonly garantieBientot = signal(false);
  protected readonly etat = signal<'' | 'bon' | 'moyen' | 'mauvais'>('');
  protected readonly projetId = signal<number | ''>('');
  protected readonly detenteur = signal('');
  /** Coming from « Projets × catégories »: the inventory opens on one category (its name is only for the chip). */
  protected readonly categorieId = signal<number | ''>('');
  protected readonly categorieNom = signal('');
  protected readonly page = signal(1);

  /** The item being handed over from the stock. */
  protected readonly remiseOuverte = signal<number | null>(null);

  protected readonly canManage = computed(() => this.auth.hasAnyPermission([Permission.MaterielApprovisionner, Permission.MaterielGerer]));
  /** Acts in the holders' place: the menu of a consumable line, and the movements nobody answered. */
  protected readonly canGerer = computed(() => this.auth.hasPermission(Permission.MaterielGerer));
  protected readonly enAttente = signal<NonNullable<InventaireResponse['enAttente']>>([]);
  protected readonly sites = signal<SiteOption[]>([]);
  protected readonly action = signal<ActionStock>('menu');
  protected readonly uniteAccordee = uniteAccordee;
  protected readonly utilisationPour = signal<StockLigne | null>(null);
  protected readonly busy = signal(false);
  /** The waiting movement being refused: its reason is asked on the spot. */
  protected readonly refus = signal<number | null>(null);
  protected readonly motifRefus = signal('');
  /** Filters behind the button (the search box and the quick chips stay visible, so they are not counted). */
  protected readonly selectFilterCount = computed(() => [this.projetId(), this.categorieId(), this.onglet() === 'unite' ? this.detenteur() : '', this.onglet() === 'unite' ? this.etat() : ''].filter((v) => !!v).length);
  protected readonly hasFilters = computed(() => !!(this.search() || this.etat() || this.projetId() || this.detenteur() || this.categorieId() || this.horsService() || this.sansReponse() || this.enReparation() || this.garantieBientot()));

  protected dernier = dernierMouvementLabel;
  protected sansReponseLabel = sansReponseLabel;

  private searchTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    inject(ApercuService)
      .changed$.pipe(takeUntilDestroyed())
      .subscribe(() => {
      this.reload();
      this.loadTableau();
    });
  }

  ngOnInit(): void {
    const query = this.route.snapshot.queryParamMap;
    const projet = Number(query.get('projet_id'));
    const categorie = Number(query.get('categorie_id'));
    if (projet > 0) this.projetId.set(projet);
    if (categorie > 0) {
      this.categorieId.set(categorie);
      this.categorieNom.set(query.get('categorie') ?? '');
    }
    this.reload();
    this.loadTableau();
  }

  protected loadTableau(): void {
    this.service.tableau().subscribe((t) => this.tableau.set(t));
  }

  private filters(): InventaireFilters {
    return {
      search: this.search().trim(),
      statut: this.horsService() ? 'hors_service' : this.enReparation() ? 'reparation' : this.garantieBientot() ? '' : this.etat() === 'mauvais' ? 'actif' : 'en_service',
      garantie: this.garantieBientot() ? 'bientot' : '',
      etat: this.etat(),
      projet_id: this.projetId(),
      categorie_id: this.categorieId(),
      detenteur: this.detenteur(),
      sans_reponse: this.sansReponse() ? true : '',
      page: this.page(),
    };
  }

  protected reload(): void {
    this.loading.set(true);
    this.loadFailed.set(false);
    this.service.inventaire(this.filters()).subscribe({
      next: (r) => {
        this.rows.set(r.data);
        this.stocks.set(r.stocks);
        this.projets.set(r.projets);
        this.detenteurs.set(r.detenteurs);
        this.enAttente.set(r.enAttente ?? []);
        this.sites.set(r.sites ?? []);
        this.total.set(r.meta.total);
        this.meta.set(r.meta);
        this.loading.set(false);
      },
      error: () => {
        this.loadFailed.set(true);
        this.loading.set(false);
      },
    });
  }

  protected apply(): void {
    this.page.set(1);
    this.reload();
  }

  /** The figure whose list is on screen (its tile then shows as pressed). */
  protected readonly tuile = computed<Tuile | null>(() => {
    if (this.onglet() === 'attente') return 'attente';
    if (this.onglet() !== 'unite') return null;
    if (this.search() || this.projetId() || this.categorieId() || this.horsService() || this.enReparation() || this.garantieBientot()) return null;
    const etat = this.etat();
    const detenteur = this.detenteur();
    if (this.sansReponse()) return null;
    if (etat === 'mauvais' && !detenteur) return 'mauvais';
    if (detenteur === 'stock' && !etat) return 'stock';
    return !etat && !detenteur ? 'parc' : null;
  });

  /** A figure opens the list it counts: the other filters are dropped so that the list and the number agree. */
  protected ouvrirTuile(tuile: Tuile): void {
    if (tuile === 'attente') {
      this.onglet.set('attente');
      return;
    }
    this.onglet.set('unite');
    this.clearFilters();
    if (tuile === 'mauvais') this.etat.set('mauvais');
    if (tuile === 'stock') this.detenteur.set('stock');
    this.apply();
  }

  protected setOnglet(onglet: Onglet): void {
    if (onglet === this.onglet()) return;
    this.onglet.set(onglet);
  }

  /** The row whose « Remettre » panel is open: its form exists only then (the panel itself asks before dropping what was typed). */
  protected setRemise(stockId: number, ouvert: boolean): void {
    this.action.set('menu');
    this.remiseOuverte.update((courant) => (ouvert ? stockId : courant === stockId ? null : courant));
  }

  /** A click inside the panel that replaces its own content must not count as a click beside it. */
  protected choisir(event: Event, action: ActionStock): void {
    event.stopPropagation();
    this.action.set(action);
  }

  protected declarer(stock: StockLigne): void {
    this.utilisationPour.set(stock);
  }

  protected repondre(m: Mouvement, accepter: boolean): void {
    if (!accepter && !this.motifRefus().trim()) return;
    this.agir(this.service.repondre(m.id, accepter, accepter ? null : this.motifRefus().trim()), accepter ? 'Accepté à sa place.' : 'Refusé à sa place.');
  }

  protected annulerMouvement(m: Mouvement): void {
    this.agir(this.service.annuler(m.id), 'Proposition annulée.');
  }

  protected ouvrirRefus(id: number): void {
    this.motifRefus.set('');
    this.refus.set(this.refus() === id ? null : id);
  }

  private agir(request$: Observable<Mouvement>, message: string): void {
    this.busy.set(true);
    const suite = () => {
      this.busy.set(false);
      this.refus.set(null);
      this.reload();
      this.loadTableau();
    };
    request$.subscribe({
      next: () => {
        this.notifications.success(message);
        suite();
      },
      error: suite, // answered or cancelled meanwhile
    });
  }

  protected onSearch(value: string): void {
    this.search.set(value);
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => this.apply(), 300);
  }

  protected toggleSansReponse(): void {
    this.sansReponse.update((v) => !v);
    this.apply();
  }

  protected toggleReparation(): void {
    this.enReparation.update((v) => !v);
    if (this.enReparation()) this.horsService.set(false);
    this.apply();
  }

  protected toggleGarantie(): void {
    this.garantieBientot.update((v) => !v);
    this.apply();
  }

  protected toggleHorsService(): void {
    this.horsService.update((v) => !v);
    if (this.horsService()) this.enReparation.set(false);
    this.apply();
  }

  protected reset(): void {
    this.clearFilters();
    this.detenteur.set('');
    this.apply();
  }

  private clearFilters(): void {
    this.search.set('');
    this.horsService.set(false);
    this.enReparation.set(false);
    this.garantieBientot.set(false);
    this.sansReponse.set(false);
    this.etat.set('');
    this.projetId.set('');
    this.categorieId.set('');
    this.categorieNom.set('');
  }

  protected goTo(page: number): void {
    this.page.set(page);
    this.reload();
  }

  protected remiseDone(): void {
    this.reload();
    this.loadTableau();
  }

  protected readonly etatVariant = etatVariant;
  protected readonly retardHeures = RETARD_HEURES;

  protected exportXlsx(): void {
    this.exporting.set(true);
    this.service.exportXlsx({ ...this.filters(), page: undefined }).subscribe({
      next: (blob) => {
        this.exporting.set(false);
        downloadBlob(blob, `inventaire-materiel-${new Date().toISOString().slice(0, 10)}.xlsx`);
      },
      error: () => this.exporting.set(false),
    });
  }
}

import { UnsavedChangesService } from '../../../../core/unsaved/unsaved-changes.service';
import { LoadErrorComponent } from '../../../../shared/ui/load-error/load-error.component';
import { ScrollHintDirective } from '../../../../shared/directives/scroll-hint.directive';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ApercuService } from '../../apercu/apercu.service';
import { ApercuLinkDirective } from '../../apercu/apercu-link.directive';
import { Component, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { MaterielService } from '../materiel.service';
import { AuthService } from '../../../../core/services/auth.service';
import { Permission } from '../../../../core/models/auth/permission.enum';
import { downloadBlob } from '../../../../core/utils/download-blob.util';
import { Destinataire, InventaireFilters, Materiel, StockLigne, TableauMateriel } from '../../../../core/models/achats/materiel.model';
import { DsBadgeComponent, DsBadgeVariant } from '../../../../design-system/ui/ds-badge/ds-badge.component';
import { DsCardComponent } from '../../../../design-system/ui/ds-card/ds-card.component';
import { EmptyStateComponent } from '../../../../shared/ui/empty-state/empty-state.component';
import { MouvementFormComponent } from '../mouvement-form/mouvement-form.component';
import { dernierMouvementLabel, sansReponseLabel } from '../materiel.util';

type Onglet = 'unite' | 'consommables';

/**
 * « Inventaire » — where each piece is, with whom and in what state. The figures of the fleet on top, then one card: the two kinds
 * of equipment (followed one by one / consumables in quantity), the filters, the pieces waiting for an answer, the table and the
 * Excel export. The purchasing side hands pieces and quantities over from here (consumables) or from the file of a piece.
 */
@Component({
  selector: 'app-inventaire-materiel',
  imports: [LoadErrorComponent, ScrollHintDirective, ApercuLinkDirective, FormsModule, RouterLink, DsBadgeComponent, DsCardComponent, EmptyStateComponent, MouvementFormComponent],
  templateUrl: './inventaire.component.html',
  styleUrls: ['../materiel.shared.scss', './inventaire.component.scss'],
})
export class InventaireComponent implements OnInit {
  private readonly service = inject(MaterielService);
  private readonly route = inject(ActivatedRoute);
  protected readonly auth = inject(AuthService);

  protected readonly rows = signal<Materiel[]>([]);
  protected readonly stocks = signal<StockLigne[]>([]);
  protected readonly projets = signal<{ id: number; nom: string }[]>([]);
  protected readonly detenteurs = signal<Destinataire[]>([]);
  protected readonly tableau = signal<TableauMateriel | null>(null);
  protected readonly total = signal(0);
  protected readonly lastPage = signal(1);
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
  protected readonly remise = signal<{ materiel: Materiel | null; stock: StockLigne | null } | null>(null);
  private readonly saisieRemise = viewChild(MouvementFormComponent);
  private readonly unsaved = inject(UnsavedChangesService);

  protected readonly canManage = computed(() => this.auth.hasPermission(Permission.MaterielApprovisionner));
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
      statut: this.horsService() ? 'hors_service' : this.enReparation() ? 'reparation' : this.garantieBientot() ? '' : 'en_service',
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
        this.total.set(r.meta.total);
        this.lastPage.set(r.meta.last_page);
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

  protected setOnglet(onglet: Onglet): void {
    if (onglet === this.onglet()) return;
    this.sansPerdreLaSaisie(() => {
      this.onglet.set(onglet);
      this.remise.set(null);
    });
  }

  protected remettreStock(stock: StockLigne): void {
    if (this.remise()?.stock?.id === stock.id) return;
    this.sansPerdreLaSaisie(() => this.remise.set({ materiel: null, stock }));
  }

  /** What was typed in the hand-over form is for one line: asks before another one takes its place. */
  private sansPerdreLaSaisie(suite: () => void): void {
    const saisie = this.saisieRemise();
    if (!saisie?.isDirty()) {
      suite();
      return;
    }
    this.unsaved.askDiscard().subscribe((oui) => {
      if (!oui) return;
      saisie.discard();
      suite();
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
    this.search.set('');
    this.horsService.set(false);
    this.enReparation.set(false);
    this.garantieBientot.set(false);
    this.sansReponse.set(false);
    this.etat.set('');
    this.projetId.set('');
    this.categorieId.set('');
    this.categorieNom.set('');
    this.detenteur.set('');
    this.apply();
  }

  protected goTo(page: number): void {
    this.page.set(page);
    this.reload();
  }

  protected remiseDone(): void {
    this.remise.set(null);
    this.reload();
    this.loadTableau();
  }

  protected etatVariant(etat: string): DsBadgeVariant {
    return etat === 'bon' ? 'success' : etat === 'moyen' ? 'warning' : 'danger';
  }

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

import { CrumbsComponent } from '../../../../shared/ui/crumbs/crumbs.component';
import { LoadErrorComponent } from '../../../../shared/ui/load-error/load-error.component';
import { DecimalPipe } from '@angular/common';
import { Component, DestroyRef, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { isRefusal } from '../../../../core/utils/is-refusal.util';
import { ApercuService } from '../../apercu/apercu.service';
import { Permission } from '../../../../core/models/auth/permission.enum';
import { AuthService } from '../../../../core/services/auth.service';
import { NotificationService } from '../../../../core/services/notification.service';
import { DsAvatarComponent } from '../../../../design-system/ui/ds-avatar/ds-avatar.component';
import { DsBadgeComponent } from '../../../../design-system/ui/ds-badge/ds-badge.component';
import { DsCardComponent } from '../../../../design-system/ui/ds-card/ds-card.component';
import { FournisseurFormDrawerComponent } from '../fournisseur-form-drawer.component';
import { FournisseurPanneauxComponent } from '../fournisseur-panneaux.component';
import { ecartLabel, ecartVariant, jour, livraisonLabel, livraisonVariant, resume } from '../fournisseur.util';
import { FicheFournisseur, FournisseursService } from '../fournisseurs.service';

const APERCU = 5;

/**
 * A supplier's page: who to call, three figures, its orders, and side panels (order, articles, documents, fiche). Amounts and
 * documents are only there when the server sent them (`materiel:prix`); writing needs `materiel:catalogue`.
 */
@Component({
  selector: 'app-fiche-fournisseur',
  imports: [CrumbsComponent, LoadErrorComponent, DecimalPipe, RouterLink, DsAvatarComponent, DsBadgeComponent, DsCardComponent, FournisseurFormDrawerComponent, FournisseurPanneauxComponent],
  templateUrl: './fiche-fournisseur.component.html',
  styleUrl: './fiche-fournisseur.component.scss',
})
export class FicheFournisseurComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly service = inject(FournisseursService);
  private readonly notifications = inject(NotificationService);
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly formulaire = viewChild.required(FournisseurFormDrawerComponent);
  protected readonly panneaux = viewChild.required(FournisseurPanneauxComponent);

  protected readonly canWrite = this.auth.hasPermission(Permission.MaterielCatalogue);
  protected readonly canSeePrices = this.auth.hasPermission(Permission.MaterielPrix);

  protected readonly fiche = signal<FicheFournisseur | null>(null);
  protected readonly failed = signal(false);
  protected readonly panne = signal(false);
  protected readonly categories = signal<{ id: number; nom: string }[]>([]);
  protected readonly toutesCommandes = signal(false);
  protected readonly saving = signal(false);

  protected readonly commandes = computed(() => {
    const toutes = this.fiche()?.commandes ?? [];
    return this.toutesCommandes() ? toutes : toutes.slice(0, APERCU);
  });
  protected readonly ecartLabel = ecartLabel;
  protected readonly ecartVariant = ecartVariant;
  protected readonly jour = jour;
  protected readonly livraisonLabel = livraisonLabel;
  protected readonly livraisonVariant = livraisonVariant;
  protected readonly resume = resume;

  private readonly apercu = inject(ApercuService);
  private id = 0;

  ngOnInit(): void {
    this.apercu.changed$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.reload());
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.id = Number(params.get('id'));
      this.fiche.set(null);
      this.reload();
    });
    if (this.canWrite) {
      this.service.categories().subscribe((c) => this.categories.set(c));
    }
  }

  protected reload(): void {
    this.failed.set(false);
    this.panne.set(false);
    this.service.fiche(this.id).subscribe({ next: (f) => this.fiche.set(f), error: (e) => (isRefusal(e) ? this.failed : this.panne).set(true) });
  }

  protected ecartTexte(ecart: number): string {
    return ecart > 0 ? 'payé au-dessus de l’estimé' : ecart < 0 ? 'payé en dessous de l’estimé' : 'payé au prix estimé';
  }

  protected modifier(): void {
    this.formulaire().ouvrir(this.fiche()!.fournisseur);
  }

  protected basculerActif(): void {
    const f = this.fiche()!.fournisseur;
    if (this.saving()) return;
    this.saving.set(true);
    const saisie = { nom: f.nom, contact: f.contact ?? '', telephone: f.telephone ?? '', actif: !f.actif, categorieIds: f.categories.map((c) => c.id) };
    this.service.enregistrer(f.id, saisie).subscribe({
      next: () => {
        this.saving.set(false);
        this.notifications.success(f.actif ? 'Fournisseur désactivé.' : 'Fournisseur réactivé.');
        this.reload();
      },
      error: () => this.saving.set(false),
    });
  }
}

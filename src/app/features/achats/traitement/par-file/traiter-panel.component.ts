import { Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { DatePipe, DecimalPipe, LowerCasePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Observable } from 'rxjs';
import { DemandesService } from '../../demandes/demandes.service';
import { DemandeAction, DemandeActionDrawerComponent } from '../../demandes/drawers/demande-action-drawer.component';
import { DemandeMateriel, LigneDemande, URGENCE_LABELS } from '../../../../core/models/achats/demande-materiel.model';
import { NotificationService } from '../../../../core/services/notification.service';
import { ConfirmDialogService } from '../../../../shared/ui/confirm-dialog/confirm-dialog.service';
import { FcfaPipe } from '../../../../shared/pipes/fcfa.pipe';
import { actionKind } from '../traitement.util';


/**
 * The form of the step a request waits on, in the compact shape of « Par file »: estimate the prices, decide the need or the price,
 * place the order with the real prices, register the deliveries. Each ends with « … et suivante »: the parent moves on. Every
 * action is gated by the `can` flags the SERVER computed — the screen never re-derives who may do what.
 */
@Component({
  selector: 'app-traiter-panel',
  imports: [FormsModule, DatePipe, DecimalPipe, LowerCasePipe, FcfaPipe, DemandeActionDrawerComponent],
  templateUrl: './traiter-panel.component.html',
  styleUrl: './traiter-panel.component.scss',
})
export class TraiterPanelComponent {
  private readonly service = inject(DemandesService);
  private readonly notifications = inject(NotificationService);
  private readonly confirmDialog = inject(ConfirmDialogService);

  readonly demande = input.required<DemandeMateriel>();
  /** The step was done: emits the request as the server returned it (the parent moves on to the next one). */
  readonly done = output<DemandeMateriel>();
  /** A change that does not finish the step (a question asked, a delivery half registered). */
  readonly changed = output<DemandeMateriel>();
  readonly skip = output<void>();

  protected readonly urgenceLabels = URGENCE_LABELS;
  protected readonly today = new Date().toISOString().slice(0, 10);
  protected readonly busy = signal(false);
  protected readonly commentaire = signal('');
  protected readonly prices = signal<Record<number, string>>({});
  protected readonly reels = signal<Record<number, string>>({});
  protected readonly precisionOpen = signal(false);
  protected readonly precision = signal('');
  /** The side panel of the reception (shared with the request's file and « Par demande »). */
  protected readonly drawer = signal<DemandeAction | null>(null);
  protected readonly drawerLigne = signal<number | null>(null);

  protected readonly kind = computed(() => actionKind(this.demande()));
  protected readonly showPrices = computed(() => this.demande().totalEstime !== undefined);
  protected readonly primaryLabel = computed(
    () => ({ estimer: 'Envoyer à la direction et suivante', besoin: 'Valider le besoin et suivante', prix: 'Valider le prix et suivante', commande: 'Commander et suivante', livraison: 'Réceptionner' })[this.kind() ?? 'estimer'],
  );
  /** Lines still to receive: nothing received yet, received in part, or declared « non livré » but still expected. */
  protected readonly pending = computed(() => this.demande().lignes.filter((l) => l.livraison === 'en_attente' || l.livraison === 'partiel' || (l.livraison === 'non_livre' && l.resteOuvert)));

  /** Consumables typed freely: they must be tied to a catalogue article (stock identity), which the estimation panel of the file offers. */
  protected readonly freeConsumables = computed(() => this.demande().lignes.filter((l) => l.nouvelArticle && l.modeSuivi === 'quantite'));

  protected readonly canSubmit = computed(() => {
    if (this.busy()) return false;
    const d = this.demande();
    switch (this.kind()) {
      case 'estimer':
        return d.lignes.every((l) => this.number(this.prices()[l.id]) !== null) && this.freeConsumables().length === 0;
      case 'besoin':
      case 'prix':
        return true;
      case 'commande':
        return d.lignes.some((l) => this.number(this.reels()[l.id]) !== null);
      case 'livraison':
        return this.pending().length > 0;
      default:
        return false;
    }
  });

  /** The same rule the server enforces at the closing, shown in advance so the button is not a trap. */
  protected readonly canClose = computed(() => {
    const d = this.demande();
    return d.can.cloturer && !this.busy() && d.lignes.every((l) => l.livraison !== 'en_attente' && l.livraison !== 'partiel' && !(l.livraison === 'non_livre' && l.resteOuvert) && !(l.livraison === 'livre' && l.prixReel == null));
  });

  protected readonly totalDraft = computed(() => {
    let total = 0;
    for (const l of this.demande().lignes) {
      const p = this.number(this.prices()[l.id]);
      if (p === null) return null;
      total += p * l.quantite;
    }
    return total;
  });

  constructor() {
    // Another request (or a fresh copy after an action): the working fields start over.
    effect(() => {
      const d = this.demande();
      this.commentaire.set('');
      this.precision.set('');
      this.precisionOpen.set(false);
      this.drawer.set(null);
      this.prices.set(Object.fromEntries(d.lignes.map((l) => [l.id, l.prixEstime != null ? String(l.prixEstime) : ''])));
      this.reels.set(Object.fromEntries(d.lignes.map((l) => [l.id, l.prixReel != null ? String(l.prixReel) : ''])));
    });
  }

  private number(value: string | undefined): number | null {
    const n = parseFloat(value ?? '');
    return Number.isNaN(n) || n < 0 ? null : n;
  }

  protected lineTotal(l: LigneDemande): number | null {
    const p = this.number(this.prices()[l.id]);
    return p === null ? null : p * l.quantite;
  }

  protected setPrice(id: number, value: string): void {
    this.prices.update((all) => ({ ...all, [id]: value }));
  }

  protected setReel(id: number, value: string): void {
    this.reels.update((all) => ({ ...all, [id]: value }));
  }

  /** Opens the reception panel on a line (the first one still to receive when none is given). */
  protected openReception(ligneId: number | null = null): void {
    this.drawerLigne.set(ligneId ?? this.pending()[0]?.id ?? null);
    this.drawer.set('livraison');
  }

  /** What the panel registered (a reception, a cancellation, a remainder given up): the parent refreshes, the step stays open. */
  protected onDrawerChanged(updated: DemandeMateriel): void {
    this.changed.emit(updated);
  }

  protected livraisonLabel(l: LigneDemande): string {
    if (l.livraison === 'partiel') return `Reçu ${l.quantiteRecue} sur ${l.quantite}`;
    if (l.livraison === 'livre' && l.resteAbandonne) return `Reçu ${l.quantiteRecue} sur ${l.quantite} · reste abandonné`;
    if (l.livraison === 'livre') return `Livré le ${new Date(l.livreLe + 'T00:00:00').toLocaleDateString('fr-FR')}`;
    if (l.livraison === 'non_livre') return l.resteOuvert ? 'Non livré · attendu' : 'Non livré';
    return 'À livrer';
  }

  // ---- actions ----

  private run(request$: Observable<DemandeMateriel>, success: string, finishes = true): void {
    this.busy.set(true);
    request$.subscribe({
      next: (updated) => {
        this.busy.set(false);
        this.notifications.success(success);
        if (finishes) this.done.emit(updated);
        else this.changed.emit(updated);
      },
      error: () => this.busy.set(false),
    });
  }

  /** Ctrl+Enter and the main button. */
  submit(): void {
    if (!this.canSubmit()) return;
    const d = this.demande();
    switch (this.kind()) {
      case 'estimer':
        this.run(
          this.service.estimer(
            d.id,
            d.lignes.map((l) => ({ id: l.id, prixEstime: this.number(this.prices()[l.id])!, fournisseur: l.fournisseur ?? null, articleId: null })),
          ),
          'Prix envoyés au directeur général.',
        );
        break;
      case 'besoin':
        this.run(this.service.decideBesoin(d.id, 'valider', this.commentaire().trim()), 'Besoin validé : l’achat va estimer les prix.');
        break;
      case 'prix':
        this.run(this.service.decidePrix(d.id, 'valider', this.commentaire().trim()), 'Prix validé : la demande passe à l’approvisionnement.');
        break;
      case 'commande':
        this.run(
          this.service.saisirPrixReels(
            d.id,
            d.lignes.filter((l) => this.number(this.reels()[l.id]) !== null).map((l) => ({ id: l.id, prixReel: this.number(this.reels()[l.id])! })),
          ),
          'Commande passée : prix réels enregistrés.',
        );
        break;
      case 'livraison':
        this.openReception();
        break;
    }
  }

  /** Reject (comment mandatory) from the need or the price step. */
  reject(): void {
    const d = this.demande();
    const comment = this.commentaire().trim();
    if (!comment) {
      this.notifications.error(d.can.decideBesoin ? 'Dites pourquoi vous rejetez ce besoin.' : 'Dites pourquoi vous rejetez cette demande.');
      return;
    }
    this.run(d.can.decideBesoin ? this.service.decideBesoin(d.id, 'rejeter', comment) : this.service.decidePrix(d.id, 'rejeter', comment), 'Demande rejetée.');
  }

  sendBack(): void {
    const comment = this.commentaire().trim();
    if (!comment) {
      this.notifications.error('Dites à l’achat ce qu’il doit revoir.');
      return;
    }
    this.run(this.service.decidePrix(this.demande().id, 'renvoyer', comment), 'Demande renvoyée à l’achat.');
  }

  askPrecision(): void {
    const message = this.precision().trim();
    if (message.length < 3) return;
    this.run(this.service.demanderPrecision(this.demande().id, message), 'Précision demandée au demandeur.', false);
  }

  close(): void {
    const d = this.demande();
    this.confirmDialog
      .confirm({ title: 'Clôturer la demande', message: `Clôturer ${d.numero} ? Plus aucune livraison ni aucun prix ne pourra être modifié.` })
      .subscribe((confirmed) => confirmed && this.run(this.service.cloturer(d.id), 'Demande clôturée.'));
  }
}

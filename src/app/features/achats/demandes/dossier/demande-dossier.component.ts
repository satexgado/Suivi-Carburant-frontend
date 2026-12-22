import { DiscussionDrawerComponent } from '../../../messagerie/discussion-drawer/discussion-drawer.component';
import { Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { DecimalPipe, LowerCasePipe } from '@angular/common';
import { DemandesService } from '../demandes.service';
import { FichierService } from '../../../fichiers/data/fichier.service';
import { DemandeMateriel, EvenementDemande, LigneDemande, URGENCE_LABELS } from '../../../../core/models/achats/demande-materiel.model';
import { NotificationService } from '../../../../core/services/notification.service';
import { ConfirmDialogService } from '../../../../shared/ui/confirm-dialog/confirm-dialog.service';
import { FcfaPipe } from '../../../../shared/pipes/fcfa.pipe';
import { DsBadgeComponent, DsBadgeVariant } from '../../../../design-system/ui/ds-badge/ds-badge.component';
import { DsCardComponent } from '../../../../design-system/ui/ds-card/ds-card.component';
import { downloadBlob } from '../../../../core/utils/download-blob.util';
import { statutBadge } from '../statut.util';
import { DemandeAction, DemandeActionDrawerComponent } from '../drawers/demande-action-drawer.component';

interface Step {
  label: string;
  state: 'done' | 'current' | 'todo' | 'stopped';
  /** Under the label: the date (and who) of a finished step, « en cours », « 2 / 3 articles »… */
  sub: string;
}

interface HistoryEntry {
  id: number;
  auteur: string;
  role: string | null;
  action: string;
  comment: string | null;
  when: string;
}

const day = (iso: string | null | undefined): string => (iso ? new Date(iso.length === 10 ? iso + 'T00:00:00' : iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }) : '');
const dayTime = (iso: string): string => `${day(iso)} · ${new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`;

/**
 * The file of one request: its summary, its steps, its lines, the history, and — the one panel that changes with the step and with
 * the caller's permissions — the action to take. Every action is gated by the `can` flags the SERVER computed (policy + state): the
 * screen never re-derives who may do what. Shared by the page « Dossier » and by the queue « Traitement ».
 */
@Component({
  selector: 'app-demande-dossier',
  imports: [DecimalPipe, LowerCasePipe, FcfaPipe, DsBadgeComponent, DsCardComponent, DemandeActionDrawerComponent, DiscussionDrawerComponent],
  templateUrl: './demande-dossier.component.html',
  styleUrl: './demande-dossier.component.scss',
})
export class DemandeDossierComponent {
  private readonly service = inject(DemandesService);
  private readonly fichiers = inject(FichierService);
  private readonly notifications = inject(NotificationService);
  private readonly confirmDialog = inject(ConfirmDialogService);

  readonly demande = input.required<DemandeMateriel>();
  /** Full-page host: a bigger title (its page owns the breadcrumb and the pager; the queue « Traitement » embeds the file without them). */
  readonly page = input(false);
  /** Emits the request as the server returned it after an action (the parent replaces its copy). */
  readonly changed = output<DemandeMateriel>();
  /** Emits after a decision that takes the request out of the caller's queue (« Valider et suivante »). */
  readonly decided = output<DemandeMateriel>();

  protected readonly urgenceLabels = URGENCE_LABELS;
  protected readonly busy = signal(false);
  /** The side panel open on this request (estimate, decide, real prices, delivery…). */
  protected readonly drawer = signal<DemandeAction | null>(null);

  /** Opens one of the action forms from outside (the side panel's action bar). */
  ouvrirAction(action: NonNullable<DemandeAction>): void {
    this.drawer.set(action);
  }

  /** The bar of the page exists only when the server lets the caller act (`can`). */
  protected readonly peutAgir = computed(() => {
    const can = this.demande().can;
    return can.decideBesoin || can.estimer || can.decidePrix || can.approvisionner;
  });

  protected readonly badge = computed<{ label: string; variant: DsBadgeVariant }>(() => statutBadge(this.demande()));
  protected readonly showPrices = computed(() => this.demande().totalEstime !== undefined);

  protected readonly steps = computed<Step[]>(() => this.buildSteps(this.demande()));

  constructor() {
    // A different request (or a fresh copy after an action) closes the side panel.
    effect(() => {
      this.demande();
      untracked(() => this.drawer.set(null));
    });
  }

  private eventDay(d: DemandeMateriel, type: string): string {
    const found = [...(d.evenements ?? [])].reverse().find((e) => e.type === type);
    return found ? day(found.createdAt) : '';
  }

  private buildSteps(d: DemandeMateriel): Step[] {
    const labels = ['Soumise', 'Besoin validé', 'Prix estimés', 'Prix validé', 'Approvisionnement', 'Livraison', 'Clôturée'];
    const handled = d.lignes.filter((l) => l.livraison !== 'en_attente').length;
    // Index of the step the request is waiting on (labels.length once everything is done).
    let current: number;
    switch (d.statut) {
      case 'cloturee':
        current = labels.length;
        break;
      case 'en_approvisionnement':
      case 'validee':
        current = 4;
        break;
      case 'rejetee':
        current = d.evenements?.some((e) => e.type === 'prix_rejete') ? 3 : 1;
        break;
      default:
        current = d.etape === 'besoin_a_valider' ? 1 : d.etape === 'prix_a_valider' ? 3 : 2;
    }
    const done = (i: number): string =>
      [
        d.createdAt ? day(d.createdAt) : '',
        `${this.eventDay(d, 'besoin_valide')} · direction`,
        `${this.eventDay(d, 'prix_estimes')} · achat`,
        `${this.eventDay(d, 'prix_valide')} · direction`,
        this.eventDay(d, 'prix_reels'),
        `${d.livraison.livrees} / ${d.livraison.total} articles${d.livraison.partielles ? ` · ${d.livraison.partielles} partiel${d.livraison.partielles > 1 ? 's' : ''}` : ''}`,
        d.clotureeLe ? day(d.clotureeLe) : this.eventDay(d, 'cloturee'),
      ][i];
    return labels.map((label, i): Step => {
      if (d.statut === 'rejetee') return { label, state: i < current ? 'done' : i === current ? 'stopped' : 'todo', sub: i < current ? done(i) : '' };
      // Procurement and delivery run side by side: both are « en cours » until the closing.
      if (i === 5 && d.statut === 'en_approvisionnement' && handled > 0) return { label, state: 'current', sub: done(5) };
      if (i < current) return { label, state: 'done', sub: done(i) };
      if (i === current) return { label, state: 'current', sub: i === 4 ? (d.statut === 'validee' ? 'à lancer' : 'en cours') : '' };
      return { label, state: 'todo', sub: '' };
    });
  }

  private static readonly ACTIONS: Record<string, string> = {
    soumise: 'a soumis la demande',
    besoin_valide: 'a validé le besoin',
    besoin_rejete: 'a rejeté le besoin',
    prix_estimes: 'a estimé les prix',
    precision_demandee: 'a demandé une précision au demandeur',
    prix_valide: 'a validé le prix',
    prix_renvoye: 'a renvoyé la demande à l’achat',
    prix_rejete: 'a rejeté le prix',
    prix_reels: 'a passé la commande',
    cloturee: 'a clôturé la demande',
  };

  /** « Name (role) a … » — newest first. Amounts are never in the story (the server keeps it amount-free). */
  protected readonly history = computed<HistoryEntry[]>(() =>
    [...(this.demande().evenements ?? [])].reverse().map((e) => ({
      id: e.id,
      auteur: e.auteur ?? '—',
      role: e.auteurRole ?? null,
      action: this.actionOf(e),
      comment: e.commentaire,
      when: dayTime(e.createdAt),
    })),
  );

  private actionOf(e: EvenementDemande): string {
    if (e.type === 'livraison') {
      const data = e.donnees ?? {};
      const ligne = data['ligne'] ? ` de « ${data['ligne']} »` : '';
      if (data['statut'] === 'reception') return `a enregistré une réception${ligne}${data['quantite'] ? ` : ${data['quantite']}` : ''}${data['motif'] ? ` (${data['motif']})` : ''}`;
      if (data['statut'] === 'reception_annulee') return `a annulé une réception${ligne}`;
      if (data['statut'] === 'reste_abandonne') return `a abandonné le reste${ligne}${data['motif'] ? ` — ${data['motif']}` : ''}`;
      return data['statut'] === 'non_livre' ? `a déclaré non livré${data['ligne'] ? ` « ${data['ligne']} »` : ' un article'}${data['motif'] ? ` — ${data['motif']}` : ''}` : `a enregistré la livraison${ligne}`;
    }
    return DemandeDossierComponent.ACTIONS[e.type] ?? e.label;
  }

  /** Who estimated / validated, as in the header of the table: « Estimé par l'achat le 10 déc., validé par la direction le 11 déc. ». */
  protected readonly priceStory = computed(() => {
    const d = this.demande();
    const parts: string[] = [];
    const est = this.eventDay(d, 'prix_estimes');
    const val = this.eventDay(d, 'prix_valide');
    if (est) parts.push(`Estimé par l’achat le ${est}`);
    if (val) parts.push(`${est ? 'validé' : 'Validé'} par la direction le ${val}`);
    return parts.join(', ');
  });

  /** Lines with a real price = the purchased ones: the real total and the gap only cover them. */
  protected readonly bought = computed(() => this.demande().lignes.filter((l) => l.prixReel != null));
  protected readonly totals = computed(() => {
    const lines = this.bought();
    const estime = lines.reduce((t, l) => t + (l.prixEstime ?? 0) * l.quantite, 0);
    const reel = lines.reduce((t, l) => t + (l.prixReel ?? 0) * this.qteFacturee(l), 0);
    const missing = this.demande().lignes.filter((l) => l.prixReel == null);
    const missingEstime = missing.reduce((t, l) => t + (l.prixEstime ?? 0) * l.quantite, 0);
    return { estime, reel, ecart: reel - estime, pourcent: estime ? ((reel - estime) / estime) * 100 : null, missing: missing.length, missingEstime };
  });
  protected readonly needFrozen = computed(() => {
    const d = this.demande();
    return d.statut !== 'rejetee' && !(d.statut === 'en_attente' && d.etape === 'besoin_a_valider');
  });
  /** The same rule the server enforces at closing, shown in advance so the button is not a trap. */
  protected readonly canClose = computed(() => {
    const d = this.demande();
    return (
      d.can.cloturer &&
      !this.busy() &&
      // The order number is required to close (only known to who holds the price right: the server decides for the others).
      (d.commande === undefined || !!d.commande.numero) &&
      d.lignes.every((l) => l.livraison !== 'en_attente' && l.livraison !== 'partiel' && !(l.livraison === 'non_livre' && l.resteOuvert) && !(l.livraison === 'livre' && l.prixReel == null))
    );
  });

  protected day = day;

  protected readonly justificatifsActifs = computed(() => (this.demande().justificatifs ?? []).filter((j) => !j.archive));
  protected readonly justificatifsArchives = computed(() => (this.demande().justificatifs ?? []).filter((j) => j.archive));
  /** What arrived in bad state across the receptions that stand. */
  protected mauvaisRecu(l: LigneDemande): number {
    return l.receptions.filter((r) => !r.annulee).reduce((t, r) => t + r.mauvais, 0);
  }

  /** What is paid for: the ordered quantity, or only what arrived once the remainder is given up. */
  protected qteFacturee(l: LigneDemande): number {
    return l.resteAbandonne ? l.quantiteRecue : l.quantite;
  }

  protected unitPrice(l: LigneDemande, which: 'estime' | 'reel'): number | null {
    return (which === 'estime' ? l.prixEstime : l.prixReel) ?? null;
  }

  protected ecartLigne(l: LigneDemande): number | null {
    return l.prixReel != null && l.prixEstime != null ? l.prixReel * this.qteFacturee(l) - l.prixEstime * l.quantite : null;
  }

  // ---- helpers for the template ----

  protected prixLigne(ligne: LigneDemande): number | null {
    const prix = ligne.prixReel ?? ligne.prixEstime ?? null;
    return prix === null ? null : prix * (ligne.prixReel != null ? this.qteFacturee(ligne) : ligne.quantite);
  }

  protected livraisonLabel(ligne: LigneDemande): string {
    if (ligne.livraison === 'partiel') return `Reçu ${ligne.quantiteRecue} sur ${ligne.quantite}`;
    if (ligne.livraison === 'livre' && ligne.resteAbandonne) return `Reçu ${ligne.quantiteRecue} sur ${ligne.quantite} — reste abandonné`;
    if (ligne.livraison === 'livre') return `Livré le ${new Date(ligne.livreLe + 'T00:00:00').toLocaleDateString('fr-FR')}`;
    if (ligne.livraison === 'non_livre') return ligne.resteOuvert ? `Non livré · attendu — ${ligne.motifNonLivre}` : `Non livré — ${ligne.motifNonLivre}`;
    return 'À livrer';
  }

  protected openFile(fichierId: number, nom: string | null): void {
    this.fichiers.fetchBlob(fichierId).subscribe((blob) => {
      if (blob.type.startsWith('image/') || blob.type === 'application/pdf') {
        window.open(URL.createObjectURL(blob), '_blank');
      } else {
        downloadBlob(blob, nom ?? 'piece-jointe');
      }
    });
  }

  // ---- actions ----

  private run(request$: ReturnType<DemandesService['get']>, success: string, decided = false): void {
    this.busy.set(true);
    request$.subscribe({
      next: (updated) => {
        this.busy.set(false);
        this.notifications.success(success);
        this.changed.emit(updated);
        if (decided) this.decided.emit(updated);
      },
      error: () => this.busy.set(false),
    });
  }

  protected cloturer(): void {
    const d = this.demande();
    this.confirmDialog
      .confirm({ title: 'Clôturer la demande', message: `Clôturer ${d.numero} ? Plus aucune livraison ni aucun prix ne pourra être modifié.` })
      .subscribe((confirmed) => confirmed && this.run(this.service.cloturer(d.id), 'Demande clôturée.'));
  }
}

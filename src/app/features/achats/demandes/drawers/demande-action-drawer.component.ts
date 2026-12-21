import { Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { of } from 'rxjs';
import { DsSearchableSelectComponent, SearchableSelectOption, SearchableSelectSuggestions } from '../../../../design-system/ui/ds-searchable-select/ds-searchable-select.component';
import { suggestionsArticles } from './article-suggestions.util';
import { DemandesService } from '../demandes.service';
import { CatalogueService } from '../../catalogue/catalogue.service';
import { FournisseursService } from '../../fournisseurs/fournisseurs.service';
import { DemandeMateriel, LigneDemande } from '../../../../core/models/achats/demande-materiel.model';
import { AchatArticle } from '../../../../core/models/achats/article.model';
import { NotificationService } from '../../../../core/services/notification.service';
import { FcfaPipe } from '../../../../shared/pipes/fcfa.pipe';
import { DrawerWalkComponent } from '../../../../shared/ui/drawer-walk/drawer-walk.component';
import { PreviewDrawerComponent } from '../../../../shared/ui/preview-drawer/preview-drawer.component';

/** The actions of a request that open in a side panel (the file of the request and « Traitement » › Par demande share them). */
export type DemandeAction = 'estimation' | 'besoin' | 'prix' | 'prix-reels' | 'livraison' | 'precision' | 'justificatif';

interface LigneDraft {
  prix: string;
  fournisseur: string;
  articleId: number | null;
}

const TITLES: Record<DemandeAction, string> = {
  estimation: 'Estimer les prix',
  besoin: 'Décision sur le besoin',
  prix: 'Décision sur le prix',
  'prix-reels': 'Saisir les prix réels',
  livraison: 'Enregistrer une livraison',
  precision: 'Demander une précision',
  justificatif: 'Joindre un document',
};

/**
 * The side panel of every action on a request: estimate the prices, decide on the need, decide on the price, enter the real prices,
 * record a delivery (partial receptions, each with the state of what arrived), ask for a precision. The caller passes the request and the action; the SERVER decides who may (the `can` flags
 * only hide what would be refused) and its answer — the request as it is afterwards — comes back through `changed`.
 */
@Component({
  selector: 'app-demande-action-drawer',
  imports: [DsSearchableSelectComponent, FormsModule, DatePipe, DecimalPipe, FcfaPipe, PreviewDrawerComponent, DrawerWalkComponent],
  templateUrl: './demande-action-drawer.component.html',
  styleUrl: './demande-action-drawer.component.scss',
})
export class DemandeActionDrawerComponent {
  private readonly service = inject(DemandesService);
  private readonly catalogue = inject(CatalogueService);
  private readonly annuaire = inject(FournisseursService);
  private readonly notifications = inject(NotificationService);

  readonly demande = input<DemandeMateriel | null>(null);
  readonly action = input<DemandeAction | null>(null);
  /** For the delivery: the line to open on (the first one still to receive when none is given). */
  readonly ligne = input<number | null>(null);

  /** When the request is one of a queue: where it stands (« 2 / 5 »), and the walk to the neighbours. Only shown when there is more than one. */
  readonly position = input<{ index: number; total: number } | null>(null);
  readonly previous = output<void>();
  readonly next = output<void>();

  readonly closed = output<void>();
  /** The request as the server returned it after the action. */
  readonly changed = output<DemandeMateriel>();
  /** After a decision that takes the request out of the caller's queue. */
  readonly decided = output<DemandeMateriel>();
  /** The host walks a queue: after a decision the panel stays open and the host hands it the next request. */
  readonly chained = input(false);

  protected readonly titles = TITLES;
  protected readonly busy = signal(false);
  protected readonly commentaire = signal('');
  protected readonly precision = signal('');
  protected readonly drafts = signal<Record<number, LigneDraft>>({});
  protected readonly reels = signal<Record<number, string>>({});
  // The order: number, real supplier, date, purchase order document — and the documents joined later (invoice).
  protected readonly cmdNumero = signal('');
  protected readonly cmdFournisseur = signal('');
  protected readonly cmdDate = signal('');
  protected readonly bonCommande = signal<File | null>(null);
  protected readonly docType = signal<'bon_commande' | 'facture'>('facture');
  protected readonly docFichier = signal<File | null>(null);
  protected readonly docNumero = signal('');
  protected readonly docDate = signal('');
  protected readonly catalogueArticles = signal<AchatArticle[]>([]);
  protected readonly articleOptions = computed<SearchableSelectOption[]>(() => this.catalogueArticles().map((a) => ({ id: a.id, label: a.nom, hint: a.code, keywords: a.code })));
  /** Per free-typed line, what the picker proposes before anything is typed: the articles whose name looks like it. */
  protected readonly suggestionsFor = computed(() => {
    const options = this.articleOptions();
    return new Map(
      (this.demande()?.lignes ?? []).map((ligne) => {
        const vide: SearchableSelectSuggestions = { recents: [], frequents: [], contextual: { label: `Proches de « ${ligne.libelle} »`, options: suggestionsArticles(ligne.libelle, options) } };
        return [ligne.id, () => of(vide)] as const;
      }),
    );
  });
  /** Suggestions for the two supplier fields; any other name can still be typed. */
  protected readonly fournisseursConnus = signal<string[]>([]);
  protected readonly livraisonLigne = signal<number | null>(null);
  protected readonly livraisonMode = signal<'reception' | 'abandon'>('reception');
  protected readonly livraisonDate = signal(new Date().toISOString().slice(0, 10));
  protected readonly livraisonMotif = signal('');
  protected readonly recQuantite = signal<string | number | null>('');
  protected readonly recBon = signal<string | number | null>('');
  protected readonly recMoyen = signal<string | number | null>('0');
  protected readonly recMauvais = signal<string | number | null>('0');
  protected readonly recNote = signal('');
  /** Warranty announced by the supplier, in months (optional: each piece of this reception gets its end date). */
  protected readonly recGarantie = signal<string | number | null>('');
  protected readonly today = new Date().toISOString().slice(0, 10);

  protected readonly open = computed(() => this.action() !== null && this.demande() !== null);

  protected readonly canSendEstimate = computed(() => {
    const d = this.demande();
    return !!d && d.lignes.every((l) => !Number.isNaN(parseFloat(this.drafts()[l.id]?.prix ?? '')) && !this.needsArticle(l)) && !this.busy();
  });
  /** Why « Envoyer à la direction » is greyed out — said next to the button instead of leaving a dead button. */
  protected readonly estimateBlocker = computed(() => {
    const d = this.demande();
    if (!d || this.busy()) return null;
    const missingPrice = d.lignes.filter((l) => Number.isNaN(parseFloat(this.drafts()[l.id]?.prix ?? ''))).length;
    if (missingPrice > 0) return `Il manque le prix unitaire de ${missingPrice} ${missingPrice > 1 ? 'lignes' : 'ligne'}.`;
    if (d.lignes.some((l) => this.needsArticle(l))) return 'Rattachez d’abord chaque article libre au catalogue.';
    return null;
  });
  protected readonly canSendReels = computed(() => {
    const d = this.demande();
    return !!d && d.lignes.some((l) => !Number.isNaN(parseFloat(this.reels()[l.id] ?? ''))) && !this.busy();
  });

  constructor() {
    // A different request or action starts from the request's own values.
    effect(() => {
      const d = this.demande();
      const action = this.action();
      if (!d || !action) return;
      untracked(() => this.reset(d, action));
    });
  }

  private reset(d: DemandeMateriel, action: DemandeAction): void {
    this.busy.set(false);
    this.commentaire.set('');
    this.precision.set('');
    const drafts: Record<number, LigneDraft> = {};
    const reels: Record<number, string> = {};
    for (const ligne of d.lignes) {
      drafts[ligne.id] = { prix: ligne.prixEstime != null ? String(ligne.prixEstime) : '', fournisseur: ligne.fournisseur ?? '', articleId: ligne.articleId };
      reels[ligne.id] = ligne.prixReel != null ? String(ligne.prixReel) : '';
    }
    this.drafts.set(drafts);
    this.reels.set(reels);
    this.cmdNumero.set(d.commande?.numero ?? '');
    this.cmdFournisseur.set(d.commande?.fournisseur ?? '');
    this.cmdDate.set(d.commande?.date ?? '');
    this.bonCommande.set(null);
    this.docType.set('facture');
    this.docFichier.set(null);
    this.docNumero.set('');
    this.docDate.set('');
    if (action === 'livraison') {
      const first = d.lignes.find((l) => l.id === (this.ligne() ?? this.livraisonLigne())) ?? d.lignes.find((l) => this.reste(l) > 0) ?? d.lignes[0];
      if (first) this.openLivraison(first);
    }
    if ((action === 'estimation' || action === 'prix-reels') && this.fournisseursConnus().length === 0) {
      this.annuaire.noms().subscribe({ next: (noms) => this.fournisseursConnus.set(noms), error: () => undefined });
    }
    if (action === 'estimation' && this.catalogueArticles().length === 0) {
      // The estimating role reads the catalogue (read gate = every participant of the cycle).
      this.catalogue.articles({ actif: '1', per_page: 100 }).subscribe({ next: (r) => this.catalogueArticles.set(r.data), error: () => undefined });
    }
  }

  protected close(): void {
    this.closed.emit();
  }

  // ---- helpers for the template ----

  protected setDraft(ligneId: number, patch: Partial<LigneDraft>): void {
    this.drafts.update((all) => ({ ...all, [ligneId]: { ...all[ligneId], ...patch } }));
  }

  protected setReel(ligneId: number, value: string): void {
    this.reels.update((all) => ({ ...all, [ligneId]: value }));
  }

  /** A consumable typed freely must be tied to a catalogue article: its stock is identified by it. */
  protected needsArticle(l: LigneDemande): boolean {
    return l.nouvelArticle && l.modeSuivi === 'quantite' && !this.drafts()[l.id]?.articleId;
  }

  protected totalEstimeDraft(): number | null {
    const d = this.demande();
    if (!d) return null;
    let total = 0;
    for (const ligne of d.lignes) {
      const prix = parseFloat(this.drafts()[ligne.id]?.prix ?? '');
      if (Number.isNaN(prix)) return null;
      total += prix * ligne.quantite;
    }
    return total;
  }

  // ---- delivery: receptions with the state of what arrived ----

  protected reste(l: LigneDemande): number {
    return Math.max(0, Math.round((l.quantite - l.quantiteRecue) * 100) / 100);
  }

  protected readonly ligneActive = computed(() => this.demande()?.lignes.find((l) => l.id === this.livraisonLigne()) ?? null);

  protected openLivraison(ligne: LigneDemande): void {
    const reste = this.reste(ligne);
    this.livraisonLigne.set(ligne.id);
    this.livraisonMode.set('reception');
    this.livraisonDate.set(this.today);
    this.livraisonMotif.set('');
    this.recQuantite.set(String(reste));
    this.recBon.set(String(reste));
    this.recMoyen.set('0');
    this.recMauvais.set('0');
    this.recNote.set('');
    this.recGarantie.set('');
  }

  protected pickLivraisonLigne(id: number): void {
    const ligne = this.demande()?.lignes.find((l) => l.id === id);
    if (ligne) this.openLivraison(ligne);
  }

  protected statutLabel(l: LigneDemande): string {
    if (l.livraison === 'partiel') return ` · reçu ${l.quantiteRecue}/${l.quantite}`;
    if (l.livraison === 'livre') return l.resteAbandonne ? ` · reçu ${l.quantiteRecue}/${l.quantite}, reste abandonné` : ' · livré';
    if (l.livraison === 'non_livre') return ' · non livré';
    return '';
  }

  /** A number field gives a number (or null when emptied), a typed test value a string. */
  protected num(value: string | number | null): number {
    const n = typeof value === 'number' ? value : parseFloat(String(value ?? '').replace(',', '.'));
    return Number.isNaN(n) ? 0 : n;
  }

  /** A new quantity: everything arrived in good state until the breakdown is changed. */
  protected setQuantite(value: string | number | null): void {
    this.recQuantite.set(value);
    this.recBon.set(String(Math.max(0, Math.round((this.num(value) - this.num(this.recMoyen()) - this.num(this.recMauvais())) * 100) / 100)));
  }

  protected readonly totalEtats = computed(() => Math.round((this.num(this.recBon()) + this.num(this.recMoyen()) + this.num(this.recMauvais())) * 100) / 100);

  /** Why the reception cannot be saved yet (null when it can): shown under the form. */
  protected readonly receptionProbleme = computed<string | null>(() => {
    const l = this.ligneActive();
    if (!l) return 'Choisissez un article.';
    if (l.modeSuivi === null) return 'Nouvel article : son mode de suivi doit d’abord être renseigné par un administrateur du catalogue (Catalogue → Rattacher).';
    const q = this.num(this.recQuantite());
    if (q <= 0) return 'Indiquez la quantité reçue.';
    if (q > this.reste(l)) return `Il ne reste que ${this.reste(l)} ${l.unite} à recevoir.`;
    if (l.modeSuivi === 'unite' && [q, this.num(this.recBon()), this.num(this.recMoyen()), this.num(this.recMauvais())].some((n) => n !== Math.floor(n))) return 'Une pièce suivie à l’unité se reçoit en nombre entier.';
    if (this.totalEtats() !== q) return `L’état des articles reçus doit totaliser ${q} (actuellement ${this.totalEtats()}).`;
    if (this.num(this.recMauvais()) > 0 && !this.recNote().trim()) return 'Expliquez ce qui ne va pas sur ce qui est reçu en mauvais état.';
    return null;
  });

  protected readonly canSaveLivraison = computed(() => {
    const l = this.ligneActive();
    if (!l || this.busy() || this.reste(l) <= 0) return false;
    return this.livraisonMode() === 'abandon' ? this.livraisonMotif().trim().length >= 3 : this.receptionProbleme() === null && !!this.livraisonDate();
  });

  protected annulerReception(l: LigneDemande, receptionId: number): void {
    this.busy.set(true);
    this.service.annulerReception(this.demande()!.id, l.id, receptionId).subscribe({
      next: (updated) => {
        this.busy.set(false);
        this.notifications.success('Réception annulée : le matériel reçu est retiré de l’inventaire.');
        this.changed.emit(updated);
      },
      error: () => this.busy.set(false),
    });
  }

  // ---- actions ----

  private run(request$: ReturnType<DemandesService['get']>, success: string, decided = false): void {
    this.busy.set(true);
    request$.subscribe({
      next: (updated) => {
        this.notifications.success(success);
        this.changed.emit(updated);
        // Chained: stays busy until the next request arrives, so the decided one can't be sent twice.
        const next = decided && this.chained();
        if (!next) this.busy.set(false);
        if (decided) this.decided.emit(updated);
        if (!next) this.closed.emit();
      },
      error: () => this.busy.set(false),
    });
  }

  protected decideBesoin(decision: 'valider' | 'rejeter'): void {
    const comment = this.commentaire().trim();
    if (decision === 'rejeter' && !comment) {
      this.notifications.error('Dites pourquoi vous rejetez ce besoin.');
      return;
    }
    this.run(this.service.decideBesoin(this.demande()!.id, decision, comment), decision === 'valider' ? 'Besoin validé : l’achat va estimer les prix.' : 'Demande rejetée.', true);
  }

  protected decidePrix(decision: 'valider' | 'renvoyer' | 'rejeter'): void {
    const comment = this.commentaire().trim();
    if (decision !== 'valider' && !comment) {
      this.notifications.error(decision === 'renvoyer' ? 'Dites à l’achat ce qu’il doit revoir.' : 'Dites pourquoi vous rejetez cette demande.');
      return;
    }
    const message = { valider: 'Prix validé : la demande passe à l’approvisionnement.', renvoyer: 'Demande renvoyée à l’achat.', rejeter: 'Demande rejetée.' }[decision];
    this.run(this.service.decidePrix(this.demande()!.id, decision, comment), message, true);
  }

  protected sendEstimate(): void {
    const d = this.demande()!;
    const lignes = d.lignes.map((l) => {
      const draft = this.drafts()[l.id];
      return { id: l.id, prixEstime: parseFloat(draft.prix), fournisseur: draft.fournisseur.trim() || null, articleId: l.nouvelArticle ? draft.articleId : null };
    });
    this.run(this.service.estimer(d.id, lignes), 'Prix envoyés au directeur général.', true);
  }

  protected askPrecision(): void {
    const message = this.precision().trim();
    if (message.length < 3) {
      this.notifications.error('Écrivez votre question au demandeur.');
      return;
    }
    this.run(this.service.demanderPrecision(this.demande()!.id, message), 'Précision demandée au demandeur.');
  }

  protected saveReels(): void {
    const d = this.demande()!;
    const lignes = d.lignes
      .filter((l) => !Number.isNaN(parseFloat(this.reels()[l.id] ?? '')))
      .map((l) => ({ id: l.id, prixReel: parseFloat(this.reels()[l.id]) }));
    this.run(
      this.service.saisirPrixReels(d.id, lignes, {
        numero: this.cmdNumero().trim() || null,
        fournisseur: this.cmdFournisseur().trim() || null,
        date: this.cmdDate() || null,
        bonCommande: this.bonCommande(),
      }),
      'Prix réels enregistrés.',
    );
  }

  /** A PDF or a photo, 10 MB at most (the server checks the content again). */
  protected pickFile(event: Event, target: 'bon' | 'doc'): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    if (file && file.size > 10 * 1024 * 1024) {
      this.notifications.error('Ce fichier dépasse 10 Mo.');
      input.value = '';
      return;
    }
    (target === 'bon' ? this.bonCommande : this.docFichier).set(file);
  }

  protected saveJustificatif(): void {
    const file = this.docFichier();
    if (!file) return;
    this.run(
      this.service.ajouterJustificatif(this.demande()!.id, { type: this.docType(), fichier: file, numero: this.docNumero().trim() || null, date: this.docDate() || null }),
      this.docType() === 'facture' ? 'Facture jointe.' : 'Bon de commande joint.',
    );
  }

  protected saveLivraison(): void {
    const l = this.ligneActive();
    if (!l || !this.canSaveLivraison()) return;
    const id = this.demande()!.id;
    if (this.livraisonMode() === 'abandon') {
      this.run(this.service.abandonnerReste(id, l.id, this.livraisonMotif().trim()), 'Le reste est abandonné.');
      return;
    }
    this.run(
      this.service.recevoir(id, l.id, {
        date: this.livraisonDate(),
        quantite: this.num(this.recQuantite()),
        bon: this.num(this.recBon()),
        moyen: this.num(this.recMoyen()),
        mauvais: this.num(this.recMauvais()),
        note: this.recNote().trim() || null,
        garantie_mois: this.num(this.recGarantie()) > 0 ? Math.floor(this.num(this.recGarantie())) : null,
      }),
      this.num(this.recMauvais()) > 0 ? 'Réception enregistrée : l’achat est prévenu de ce qui est en mauvais état.' : 'Réception enregistrée.',
    );
  }
}

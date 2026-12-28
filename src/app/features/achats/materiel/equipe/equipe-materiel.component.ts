import { DsFilterPopoverComponent } from '../../../../design-system/ui/ds-filter-popover/ds-filter-popover.component';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { LoadErrorComponent } from '../../../../shared/ui/load-error/load-error.component';
import { PreviewDrawerComponent } from '../../../../shared/ui/preview-drawer/preview-drawer.component';
import { DsBadgeComponent } from '../../../../design-system/ui/ds-badge/ds-badge.component';
import { NotificationService } from '../../../../core/services/notification.service';
import { downloadBlob } from '../../../../core/utils/download-blob.util';
import { Destinataire, Materiel, MonMateriel, StockLigne } from '../../../../core/models/achats/materiel.model';
import { ConsommableEquipe, EquipeMateriel, PieceEquipe } from '../../../../core/models/achats/equipe-materiel.model';
import { ApercuLinkDirective } from '../../apercu/apercu-link.directive';
import { MaterielService } from '../materiel.service';
import { EtatDrawerComponent } from '../etat-drawer/etat-drawer.component';
import { UtilisationDrawerComponent } from '../utilisation-drawer/utilisation-drawer.component';
import { ReparationDrawerComponent, ReparationMode } from '../reparation-drawer/reparation-drawer.component';
import { TransfertDrawerComponent, initials } from '../transfert-drawer/transfert-drawer.component';
import { shortDate, etatVariant, RETARD_HEURES } from '../materiel.util';
import {
  PASTILLE_LABEL,
  aSurveiller,
  articlesDe,
  descriptionPastilles,
  cleArticle,
  POINTS_MAX,
  Pastille,
  VueEquipe,
  consommableDe,
  filtrer,
  nbConsommables,
  pastille,
  pastillesDe,
  pastillesPersonne,
  piecesDe,
  pluriel,
  proposesDe,
  resumePersonne,
  sections,
  SectionEquipe,
  totalConsommable,
  totalPieces,
} from './equipe.util';

/** The cell (a person × an article) whose pieces are shown in the side panel. */
interface Cellule {
  personneId: number;
  /** The article, or null for everything the person holds (the grouped columns). */
  cle: string | null;
  libelle: string;
}

/**
 * « Matériel par équipe » — what the members of the teams I lead hold: pieces followed one by one (a dot per piece, coloured by its state) and
 * consumables (the quantity left). Desktop: a table person × article; phone: cards « Par personne / Par article ». A cell opens the
 * panel of its pieces, where the leader reports a state, asks for a repair or the warranty, gets a piece back or hands it to somebody
 * else — every move waits for the answer of the person concerned. The list is read-only about prices and notes: none are sent.
 */
@Component({
  selector: 'app-equipe-materiel',
  imports: [FormsModule, DsFilterPopoverComponent, LoadErrorComponent, PreviewDrawerComponent, DsBadgeComponent, ApercuLinkDirective, EtatDrawerComponent, ReparationDrawerComponent, TransfertDrawerComponent, UtilisationDrawerComponent],
  templateUrl: './equipe-materiel.component.html',
  styleUrls: ['../materiel.shared.scss', './equipe-materiel.component.scss'],
})
export class EquipeMaterielComponent implements OnInit {
  private readonly service = inject(MaterielService);
  private readonly notifications = inject(NotificationService);

  protected readonly data = signal<EquipeMateriel | null>(null);
  protected readonly loading = signal(true);
  protected readonly loadFailed = signal(false);

  // Filters.
  protected readonly equipeId = signal<number | null>(null);
  protected readonly projetId = signal<number | null>(null);
  protected readonly surveiller = signal(false);
  protected readonly recherche = signal('');
  protected readonly articleCle = signal<string | null>(null);
  /** Phone cards folded or unfolded by hand; absent = the default (a short list is open, a long one is folded). */
  protected readonly depliees = signal<Record<string, boolean>>({});
  /** Phone only: the cards by person or by article. */
  protected readonly mode = signal<'personne' | 'article'>('personne');
  /** The grouped columns « Pièces » and « Consommables » open into one column per article. An article filter opens them. */
  protected readonly piecesDepliees = signal(false);
  protected readonly consoDepliees = signal(false);
  protected readonly depliePieces = computed(() => this.piecesDepliees() || this.articleCle() !== null);
  protected readonly deplieConso = computed(() => this.consoDepliees() || this.articleCle() !== null);
  /** Teams folded by hand (several teams led). A content filter opens them all: nothing important stays hidden. */
  protected readonly equipesRepliees = signal<Record<number, boolean>>({});
  protected readonly filtreContenu = computed(() => this.surveiller() || this.articleCle() !== null || this.recherche().trim() !== '');

  protected readonly vue = computed<VueEquipe | null>(() => {
    const d = this.data();
    return d ? filtrer(d, { equipeId: this.equipeId(), projetId: this.projetId(), surveiller: this.surveiller(), recherche: this.recherche(), articleCle: this.articleCle() }) : null;
  });
  protected readonly groupes = computed<SectionEquipe[]>(() => {
    const d = this.data();
    const v = this.vue();
    return d && v ? sections(d, v, d.equipes.length > 1 && this.equipeId() === null) : [];
  });
  protected readonly plusieursEquipes = computed(() => this.groupes().some((g) => g.equipe !== null));
  protected readonly toutReplie = computed(() => this.groupes().every((g) => g.equipe === null || !!this.equipesRepliees()[g.equipe.id]));
  /** Columns under the team headers: person, to watch, then one or several per group. */
  protected readonly nbColonnes = computed(() => {
    const v = this.vue();
    if (!v) return 2;
    const n = (colonnes: number, ouvert: boolean) => (colonnes === 0 ? 0 : ouvert ? colonnes : 1);
    return 2 + n(v.colonnesPieces.length, this.depliePieces()) + n(v.colonnesConsommables.length, this.deplieConso());
  });
  protected readonly nbFiltres = computed(() => (this.equipeId() !== null ? 1 : 0) + (this.projetId() !== null ? 1 : 0) + (this.articleCle() !== null ? 1 : 0));
  protected readonly articles = computed(() => (this.data() ? articlesDe(this.data()!) : []));
  /** The red figure of « À surveiller »: it follows the team, project and search, not the button itself. */
  protected readonly nbSurveiller = computed(() => {
    const d = this.data();
    return d ? filtrer(d, { equipeId: this.equipeId(), projetId: this.projetId(), surveiller: false, recherche: this.recherche(), articleCle: this.articleCle() }).pieces.filter(aSurveiller).length : 0;
  });
  protected readonly resultat = computed(() => {
    const v = this.vue();
    if (!v) return '';
    const n = v.personnes.length;
    const p = v.pieces.length;
    return `${n} ${n > 1 ? 'personnes' : 'personne'} · ${p} ${p > 1 ? 'pièces' : 'pièce'}`;
  });
  protected readonly filtresActifs = computed(() => {
    const d = this.data();
    const liste: { cle: 'equipe' | 'projet' | 'article' | 'surveiller' | 'recherche'; label: string }[] = [];
    const equipe = d?.equipes.find((e) => e.id === this.equipeId());
    if (equipe) liste.push({ cle: 'equipe', label: equipe.nom });
    const projet = d?.projets.find((p) => p.id === this.projetId());
    if (projet) liste.push({ cle: 'projet', label: `Projet ${projet.nom}` });
    const article = this.articles().find((a) => a.cle === this.articleCle());
    if (article) liste.push({ cle: 'article', label: article.libelle });
    if (this.surveiller()) liste.push({ cle: 'surveiller', label: 'À surveiller' });
    if (this.recherche().trim()) liste.push({ cle: 'recherche', label: `« ${this.recherche().trim()} »` });
    return liste;
  });
  protected readonly aucuneEquipe = computed(() => (this.data()?.equipes.length ?? 0) === 0);
  protected readonly rienDuTout = computed(() => {
    const v = this.vue();
    return !!v && v.pieces.length === 0 && v.consommables.length === 0 && v.proposes.length === 0;
  });

  // Panel of a cell.
  protected readonly cellule = signal<Cellule | null>(null);
  protected readonly piecesCellule = computed(() => {
    const c = this.cellule();
    const v = this.vue();
    if (!c || !v) return [];
    const pieces = piecesDe(v, c.personneId, c.cle);
    // Everything the person holds: grouped by article, then by code.
    return c.cle === null ? [...pieces].sort((x, y) => x.libelle.localeCompare(y.libelle, 'fr') || x.code.localeCompare(y.code)) : pieces;
  });
  /** The consumables of the person, read-only, in the panel of the grouped cells. */
  protected readonly consommablesCellule = computed(() => {
    const c = this.cellule();
    const v = this.vue();
    return c && c.cle === null && v ? v.consommables.filter((q) => q.personneId === c.personneId) : [];
  });
  protected readonly personneCellule = computed(() => this.data()?.personnes.find((p) => p.id === this.cellule()?.personneId) ?? null);
  protected readonly proposesCellule = computed(() => {
    const c = this.cellule();
    const v = this.vue();
    return c && v ? proposesDe(v, c.personneId, c.cle) : [];
  });

  // Actions on a piece.
  protected readonly etatPour = signal<Materiel | null>(null);
  protected readonly utilisationPour = signal<StockLigne | null>(null);
  protected readonly reparation = signal<{ materiel: Materiel; mode: ReparationMode } | null>(null);
  protected readonly recuperationPour = signal<number | null>(null);
  protected readonly recuperationMotif = signal('');
  protected readonly busy = signal(false);
  /** The waiting movement being refused in somebody's place: its reason is asked on the spot. */
  protected readonly refus = signal<number | null>(null);
  protected readonly motifRefus = signal('');

  // « Réaffecter … à ».
  protected readonly destinataires = signal<Destinataire[]>([]);
  protected readonly reaffecterPiece = signal<number | null>(null);
  protected readonly reaffecterVers = signal<number | null>(null);
  protected readonly reaffectables = computed(() => this.piecesCellule().filter((p) => p.can.reaffecter));
  protected readonly cibles = computed(() => {
    const c = this.cellule();
    return this.destinataires().filter((d) => d.id !== c?.personneId);
  });

  // « Confier une pièce »: the pieces I hold myself.
  protected readonly mien = signal<MonMateriel | null>(null);
  protected readonly confier = signal(false);

  ngOnInit(): void {
    this.reload();
    this.service.destinataires().subscribe({ next: (r) => this.destinataires.set(r.data), error: () => undefined });
  }

  protected reload(): void {
    this.loading.set(true);
    this.loadFailed.set(false);
    this.service.equipe().subscribe({
      next: (d) => {
        this.data.set(d);
        this.loading.set(false);
        // A filter pointing at something that no longer exists is dropped.
        if (this.equipeId() && !d.equipes.some((e) => e.id === this.equipeId())) this.equipeId.set(null);
        if (this.projetId() && !d.projets.some((p) => p.id === this.projetId())) this.projetId.set(null);
        if (this.articleCle() && !articlesDe(d).some((a) => a.cle === this.articleCle())) this.articleCle.set(null);
        if (this.cellule() && this.piecesCellule().length === 0 && this.proposesCellule().length === 0 && this.consommablesCellule().length === 0) this.cellule.set(null);
      },
      error: () => {
        this.loadFailed.set(true);
        this.loading.set(false);
      },
    });
  }

  // ---- reading the table ----
  protected readonly pointsMax = POINTS_MAX;
  protected readonly pastilleLabel = PASTILLE_LABEL;
  protected readonly legende: Pastille[] = ['bon', 'moyen', 'mauvais', 'reparation', 'propose'];
  protected readonly initials = initials;
  protected readonly pluriel = pluriel;
  protected readonly shortDate = shortDate;

  protected piecesDe(personneId: number, cle: string): PieceEquipe[] {
    return piecesDe(this.vue()!, personneId, cle);
  }

  protected readonly descriptionPastilles = descriptionPastilles;

  protected pastillesPersonne(personneId: number): Pastille[] {
    return pastillesPersonne(this.vue()!, personneId);
  }

  protected nbConsommables(personneId: number): number {
    return nbConsommables(this.vue()!, personneId);
  }

  // ---- teams folded or open (several teams led) ----
  protected repliee(g: SectionEquipe): boolean {
    return g.equipe !== null && !this.filtreContenu() && !!this.equipesRepliees()[g.equipe.id];
  }

  protected basculerEquipe(id: number): void {
    this.equipesRepliees.update((r) => ({ ...r, [id]: !r[id] }));
  }

  protected toutBasculer(): void {
    const replier = !this.toutReplie();
    const r: Record<number, boolean> = {};
    for (const g of this.groupes()) if (g.equipe) r[g.equipe.id] = replier;
    this.equipesRepliees.set(r);
  }

  /** « aussi dans B »: the other teams of a person, when the table is split by team. */
  protected autresEquipes(personneId: number, g: SectionEquipe): string {
    if (!g.equipe) return '';
    return (this.data()?.equipes ?? []).filter((e) => e.id !== g.equipe!.id && e.membreIds.includes(personneId)).map((e) => e.nom).join(', ');
  }

  /** Jumps to the consumables (far to the right of the table) or back to the first column. */
  protected defiler(zone: HTMLElement, versConsommables: boolean): void {
    const doux = typeof matchMedia === 'function' && !matchMedia('(prefers-reduced-motion: reduce)').matches;
    const cible = versConsommables ? zone.querySelector<HTMLElement>('.eq-groupe--conso') : null;
    zone.scrollTo({ left: cible ? cible.offsetLeft - 200 : 0, behavior: doux ? 'smooth' : 'auto' });
  }

  protected pastillesCase(personneId: number, cle: string): Pastille[] {
    const v = this.vue()!;
    return pastillesDe(piecesDe(v, personneId, cle), proposesDe(v, personneId, cle));
  }

  protected consommable(personneId: number, cle: string): { quantite: number; unite: string } | null {
    const lignes = consommableDe(this.vue()!, personneId, cle);
    return lignes.length ? { quantite: lignes.reduce((s, l) => s + l.quantite, 0), unite: lignes[0].unite } : null;
  }

  protected totalPieces(cle: string): number {
    return totalPieces(this.vue()!, cle);
  }

  protected totalConsommable(cle: string): { quantite: number; unite: string } {
    return totalConsommable(this.vue()!, cle);
  }

  protected resume(personneId: number) {
    return resumePersonne(this.vue()!, personneId);
  }

  /** People holding an article, for the « Par article » cards. */
  protected detenteursDe(cle: string): { id: number; name: string; role: string }[] {
    const v = this.vue()!;
    return v.personnes.filter((p) => piecesDe(v, p.id, cle).length > 0 || proposesDe(v, p.id, cle).length > 0);
  }

  protected ouverte(cle: string, total: number): boolean {
    return this.depliees()[cle] ?? total <= 6;
  }

  protected basculer(cle: string, total: number): void {
    const courant = this.ouverte(cle, total);
    this.depliees.update((d) => ({ ...d, [cle]: !courant }));
  }

  /** Pieces of a person (or of an article) that need a look: the number shown on a folded card. */
  protected aSurveillerDe(personneId: number | null, articleCle: string | null): number {
    return this.vue()!.pieces.filter((p) => (personneId === null || p.detenteurId === personneId) && (articleCle === null || cleArticle(p.libelle) === articleCle) && aSurveiller(p)).length;
  }

  protected nombrePieces(personneId: number): number {
    return this.vue()!.pieces.filter((p) => p.detenteurId === personneId).length;
  }

  protected consommablesDe(personneId: number) {
    return this.vue()!.consommables.filter((c) => c.personneId === personneId);
  }

  protected libelleProjet(): string {
    return this.data()?.projets.find((p) => p.id === this.projetId())?.nom ?? '';
  }

  protected readonly etatVariant = etatVariant;
  protected readonly retardHeures = RETARD_HEURES;

  protected pastilleDe(p: PieceEquipe): Pastille {
    return pastille(p);
  }

  protected garantieTexte(p: PieceEquipe): string | null {
    const g = p.garantie;
    if (!g) return null;
    if (g.statut === 'expiree') return 'Garantie expirée';
    return g.bientot ? `Garantie : se termine dans ${g.joursRestants} j` : `Sous garantie (${g.joursRestants} j)`;
  }

  // ---- filters ----
  protected choisirEquipe(id: number | null): void {
    this.equipeId.set(id);
  }

  protected choisirProjet(id: number | null): void {
    this.projetId.set(id);
  }

  protected retirerFiltre(cle: 'equipe' | 'projet' | 'article' | 'surveiller' | 'recherche'): void {
    if (cle === 'equipe') this.equipeId.set(null);
    else if (cle === 'projet') this.projetId.set(null);
    else if (cle === 'article') this.articleCle.set(null);
    else if (cle === 'surveiller') this.surveiller.set(false);
    else this.recherche.set('');
  }

  protected toutEffacer(): void {
    this.equipeId.set(null);
    this.projetId.set(null);
    this.articleCle.set(null);
    this.surveiller.set(false);
    this.recherche.set('');
  }

  protected reinitialiserFiltres(): void {
    this.equipeId.set(null);
    this.projetId.set(null);
    this.articleCle.set(null);
  }

  // ---- panel of a cell ----
  protected ouvrir(personneId: number, cle: string | null, libelle: string): void {
    this.recuperationPour.set(null);
    this.reaffecterVers.set(null);
    this.reaffecterPiece.set(null);
    this.cellule.set({ personneId, cle, libelle });
  }

  protected fermer(): void {
    this.cellule.set(null);
  }

  protected titrePanneau(): string {
    const c = this.cellule();
    const n = this.piecesCellule().length || this.proposesCellule().length;
    const nom = this.personneCellule()?.name ?? '—';
    return !c ? '' : c.cle === null ? `Matériel chez ${nom}` : `${pluriel(c.libelle, n)} chez ${nom}`;
  }

  // ---- actions on a piece ----
  /** Built from the lean line of the team list: the drawers only read the code, the label, the holder, the state and the warranty. */
  protected enMateriel(p: PieceEquipe, etat?: Materiel['etat']): Materiel {
    return { ...p, etat: etat ?? p.etat } as unknown as Materiel;
  }

  /** The consumable of a member, as the drawer « Déclarer une utilisation » wants it (declared in the holder's place). */
  protected declarer(q: ConsommableEquipe): void {
    this.utilisationPour.set({
      id: q.id, libelle: q.libelle, unite: q.unite, quantite: q.quantite, projet: q.projet,
      detenteur: { id: q.personneId, name: this.data()?.personnes.find((p) => p.id === q.personneId)?.name ?? '' },
      enStock: false, code: null,
    });
  }

  protected utilisationEnregistree(): void {
    this.utilisationPour.set(null);
    this.reload();
  }

  protected signaler(p: PieceEquipe, etat?: Materiel['etat']): void {
    this.etatPour.set(this.enMateriel(p, etat));
  }

  protected etatEnregistre(): void {
    this.etatPour.set(null);
    this.reload();
  }

  protected garantieJouable(p: PieceEquipe): boolean {
    return p.can.envoyerEnReparation && p.garantie?.statut === 'sous_garantie';
  }

  protected faireJouerGarantie(p: PieceEquipe): void {
    this.reparation.set({ materiel: this.enMateriel(p), mode: 'envoi' });
  }

  protected reparationEnregistree(): void {
    this.reparation.set(null);
    this.reload();
  }

  protected demanderRecuperation(p: PieceEquipe): void {
    this.recuperationMotif.set('');
    this.recuperationPour.set(p.id);
  }

  protected ouvrirRefus(id: number): void {
    this.motifRefus.set('');
    this.refus.set(this.refus() === id ? null : id);
  }

  /** `materiel:gerer` answers a proposal in the place of the person it was addressed to (the server checks it again). */
  protected repondre(mouvementId: number, accepter: boolean): void {
    if (this.busy() || (!accepter && !this.motifRefus().trim())) return;
    this.busy.set(true);
    this.service.repondre(mouvementId, accepter, accepter ? null : this.motifRefus().trim()).subscribe({
      next: () => {
        this.busy.set(false);
        this.refus.set(null);
        this.notifications.success(accepter ? 'Accepté à sa place.' : 'Refusé à sa place.');
        this.reload();
      },
      error: () => this.busy.set(false),
    });
  }

  protected envoyerRecuperation(p: PieceEquipe): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.service.recuperer(p.id, this.recuperationMotif().trim() || null).subscribe({
      next: () => {
        this.busy.set(false);
        this.recuperationPour.set(null);
        this.notifications.success(`Demande envoyée à ${p.detenteur?.name ?? 'la personne'} : elle doit l’accepter.`);
        this.reload();
      },
      error: () => this.busy.set(false),
    });
  }

  protected pieceAReaffecter(): PieceEquipe | null {
    const liste = this.reaffectables();
    return liste.find((p) => p.id === this.reaffecterPiece()) ?? liste[0] ?? null;
  }

  /** The panel of a piece opens below its button, inside a scrolling drawer: bring it into view. */
  protected montrer(liste: HTMLElement): void {
    setTimeout(() => liste.closest('.filters__panel')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
  }

  /** Chosen in the « Réaffecter » dropdown of a piece: proposes it to that person at once. */
  protected reaffecterA(piece: PieceEquipe, versId: number): void {
    this.reaffecterPiece.set(piece.id);
    this.reaffecterVers.set(versId);
    this.proposerReaffectation();
  }

  protected proposerReaffectation(): void {
    const piece = this.pieceAReaffecter();
    const vers = this.reaffecterVers();
    if (!piece || !vers || this.busy()) return;
    this.busy.set(true);
    const nom = this.destinataires().find((d) => d.id === vers)?.name ?? 'la personne';
    this.service.reaffecter(piece.id, vers, null).subscribe({
      next: () => {
        this.busy.set(false);
        this.reaffecterVers.set(null);
        this.notifications.success(`Proposition envoyée à ${nom} : ${piece.detenteur?.name ?? 'le détenteur'} garde la pièce jusqu’à sa réponse.`);
        this.reload();
      },
      error: () => this.busy.set(false),
    });
  }

  // ---- « Confier une pièce » ----
  protected ouvrirConfier(): void {
    this.service.mon().subscribe((m) => {
      this.mien.set(m);
      this.confier.set(true);
    });
  }

  protected confierFait(): void {
    this.confier.set(false);
    this.reload();
  }

  // ---- PDF ----
  protected telecharger(): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.service.equipePdf({ equipeId: this.equipeId(), projetId: this.projetId(), surveiller: this.surveiller() }).subscribe({
      next: (blob) => {
        this.busy.set(false);
        downloadBlob(blob, `materiel-equipe-${new Date().toISOString().slice(0, 10)}.pdf`);
      },
      error: () => this.busy.set(false),
    });
  }
}

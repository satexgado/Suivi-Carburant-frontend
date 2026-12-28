import { CrumbsComponent } from '../../../../shared/ui/crumbs/crumbs.component';
import { ConfirmDialogService } from '../../../../shared/ui/confirm-dialog/confirm-dialog.service';
import { LoadErrorComponent } from '../../../../shared/ui/load-error/load-error.component';
import { Component, DestroyRef, OnDestroy, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Observable } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { isRefusal } from '../../../../core/utils/is-refusal.util';
import { ApercuService } from '../../apercu/apercu.service';
import { ApercuLinkDirective } from '../../apercu/apercu-link.directive';
import { MaterielService } from '../materiel.service';
import { AuthService } from '../../../../core/services/auth.service';
import { NotificationService } from '../../../../core/services/notification.service';
import { FichierService } from '../../../fichiers/data/fichier.service';
import { Permission } from '../../../../core/models/auth/permission.enum';
import { downloadBlob } from '../../../../core/utils/download-blob.util';
import { Materiel, MaterielEtat, Mouvement } from '../../../../core/models/achats/materiel.model';
import { FcfaPipe } from '../../../../shared/pipes/fcfa.pipe';
import { DsBadgeComponent } from '../../../../design-system/ui/ds-badge/ds-badge.component';
import { DsCardComponent } from '../../../../design-system/ui/ds-card/ds-card.component';
import { DsFilterPopoverComponent } from '../../../../design-system/ui/ds-filter-popover/ds-filter-popover.component';
import { ImageLightboxComponent } from '../../../../shared/ui/image-lightbox/image-lightbox.component';
import { EtatDrawerComponent } from '../etat-drawer/etat-drawer.component';
import { MouvementFormComponent, MouvementMode } from '../mouvement-form/mouvement-form.component';
import { ReparationDrawerComponent, ReparationMode } from '../reparation-drawer/reparation-drawer.component';
import { MOUVEMENT_ICONE, shortDate, etatVariant, RETARD_HEURES } from '../materiel.util';

export const SORTIE_CAUSES = ['Perdue', 'Volée', 'Réformée'] as const;
export type SortieCause = (typeof SORTIE_CAUSES)[number];

/** One line of the history as the screen draws it. */
export interface Etape {
  id: number;
  icone: string;
  tone: 'bon' | 'moyen' | 'mauvais' | 'neutre';
  titre: string;
  sousTitre: string;
  citation: string | null;
  fichiers: { id: number }[];
  date: string;
}

/** A stretch of time spent in one state: the bar « État au fil du temps ». */
export interface Periode {
  etat: MaterielEtat;
  debut: string;
  fin: string;
  poids: number;
}

/** The file of a piece of equipment: where it is, its state, what can be done with it, and its whole history (the journal). */
@Component({
  selector: 'app-fiche-materiel',
  imports: [CrumbsComponent, LoadErrorComponent, ApercuLinkDirective, FormsModule, DatePipe, FcfaPipe, DsBadgeComponent, DsCardComponent, DsFilterPopoverComponent, EtatDrawerComponent, ReparationDrawerComponent, MouvementFormComponent, ImageLightboxComponent],
  templateUrl: './fiche-materiel.component.html',
  styleUrls: ['../materiel.shared.scss', './fiche-materiel.component.scss'],
})
export class FicheMaterielComponent implements OnInit, OnDestroy {
  private readonly service = inject(MaterielService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly notifications = inject(NotificationService);
  private readonly confirmation = inject(ConfirmDialogService);
  private readonly fichiers = inject(FichierService);
  private readonly auth = inject(AuthService);

  /** Set when shown in the side panel; the page reads the address instead. */
  readonly pieceId = input<number>();
  /** Something was done on the piece (the panel tells the screen behind). */
  readonly changed = output<void>();
  /** The piece no longer exists (taken back from the inventory) or cannot be read. */
  readonly removed = output<void>();

  protected readonly causes = SORTIE_CAUSES;
  private readonly apercu = inject(ApercuService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly materiel = signal<Materiel | null>(null);
  protected readonly loading = signal(true);
  protected readonly panne = signal(false);
  protected readonly busy = signal(false);
  /** The movement form open in its dropdown (built only while the dropdown is open). */
  protected readonly form = signal<MouvementMode | null>(null);

  // « Signaler l'état » (drawer)
  protected readonly etatOuvert = signal(false);
  /** The repair / warranty panel open (null = closed). */
  protected readonly reparationMode = signal<ReparationMode | null>(null);

  // « Sortir de l'inventaire »
  protected readonly sortieCause = signal<SortieCause>('Perdue');
  protected readonly sortieCommentaire = signal('');

  /** Answering a waiting proposal in somebody's place (`materiel:gerer`). */
  protected readonly refusOuvert = signal(false);
  protected readonly motifRefus = signal('');

  protected repondre(mouvementId: number, accepter: boolean): void {
    this.agir(this.service.repondre(mouvementId, accepter, accepter ? null : this.motifRefus().trim()), accepter ? 'Accepté à sa place.' : 'Refusé à sa place.');
  }

  protected annulerProposition(mouvementId: number): void {
    this.agir(this.service.annuler(mouvementId), 'Proposition annulée.');
  }

  private agir(request$: Observable<Mouvement>, message: string): void {
    this.busy.set(true);
    const suite = () => {
      this.busy.set(false);
      this.refusOuvert.set(false);
      this.motifRefus.set('');
      this.load();
    };
    request$.subscribe({
      next: () => {
        this.notifications.success(message);
        suite();
      },
      error: suite,
    });
  }

  /** The journal line of the proposal still waiting: who made it, when and why. */
  protected readonly proposition = computed(() => {
    const m = this.materiel();
    const id = m?.mouvementEnAttente?.id;
    return (m?.mouvements ?? []).find((x) => x.id === id) ?? null;
  });

  protected readonly canSortir = computed(() => !this.busy() && this.sortieCommentaire().trim().length > 0);

  /** The history, newest first. */
  protected readonly etapes = computed<Etape[]>(() => [...(this.materiel()?.mouvements ?? [])].reverse().map((m) => this.etape(m)));
  protected readonly periodes = computed<Periode[]>(() => this.computePeriodes(this.materiel()));
  /** Where the piece is and since when (« Chez Moussa Ndiaye depuis le 2 nov. 2026 »). */
  protected readonly depuis = computed(() => {
    const m = this.materiel();
    if (!m) return null;
    const mouvements = m.mouvements ?? [];
    const arrivee = [...mouvements].reverse().find((x) => ['reception', 'retour_stock'].includes(x.type) || (['remise', 'transfert'].includes(x.type) && x.statut === 'accepte'));
    return arrivee ? (arrivee.reponduLe ?? arrivee.createdAt) : null;
  });

  /** Preview of each photo of the history (object URLs of the stored images). */
  protected readonly thumbs = signal<Record<number, string>>({});
  /** The image shown full size in the viewer. */
  protected readonly viewer = signal<{ url: string; alt: string } | null>(null);

  private id = '';

  ngOnInit(): void {
    this.id = String(this.pieceId() ?? this.route.snapshot.paramMap.get('id') ?? '');
    this.load();
    // As a page, it reloads after an action done in a panel opened from it.
    if (!this.pieceId()) this.apercu.changed$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.load());
  }

  ngOnDestroy(): void {
    Object.values(this.thumbs()).forEach((u) => URL.revokeObjectURL(u));
  }

  protected load(): void {
    this.panne.set(false);
    this.service.get(this.id).subscribe({
      next: (m) => {
        if (this.materiel()) this.changed.emit();
        this.materiel.set(m);
        this.loading.set(false);
        this.loadThumbs(m);
      },
      error: (e) => {
        this.loading.set(false);
        // A network or server failure keeps the person where they are, with a way to try again.
        if (!isRefusal(e)) this.panne.set(true);
        else if (this.pieceId()) this.removed.emit();
        else void this.router.navigate(['/achats/mon-materiel']);
      },
    });
  }

  private loadThumbs(m: Materiel): void {
    for (const f of (m.mouvements ?? []).flatMap((x) => x.fichiers)) {
      if (this.thumbs()[f.id]) continue;
      this.fichiers.fetchBlob(f.id).subscribe({
        next: (blob) => {
          if (blob.type.startsWith('image/')) this.thumbs.update((t) => ({ ...t, [f.id]: URL.createObjectURL(blob) }));
        },
        error: () => undefined,
      });
    }
  }

  protected readonly etatVariant = etatVariant;
  protected readonly retardHeures = RETARD_HEURES;

  protected shortDate = shortDate;

  private etape(m: Mouvement): Etape {
    const par = m.auteur ? `Par ${m.auteur}${m.auteurRole ? `, ${m.auteurRole.toLowerCase()}` : ''}` : '';
    const reponse = m.reponduLe ? this.reponduLabel(m) : '';
    let titre = m.typeLabel;
    let sousTitre = par;
    let citation: string | null = m.note;

    switch (m.type) {
      case 'reception':
        titre = 'Reçu';
        sousTitre = [this.materiel()?.demande ? `Demande ${this.materiel()!.demande!.numero}` : null, m.etat ? `état à l’arrivée : ${m.etat}` : null].filter(Boolean).join(' · ');
        break;
      case 'remise':
        titre = m.statut === 'accepte' ? `Remis à ${m.vers ?? '—'}` : m.statut === 'en_attente' ? `Remise proposée à ${m.vers ?? '—'}` : m.statut === 'refuse' ? 'Remise refusée' : 'Remise annulée';
        sousTitre = [par, m.sansAccord ? 'sans attendre son accord' : reponse].filter(Boolean).join(' · ');
        break;
      case 'transfert':
        titre = m.statut === 'accepte' ? (m.sansAccord ? `Transféré à ${m.vers ?? '—'}` : 'Transfert accepté') : m.statut === 'en_attente' ? 'Transfert en attente de réponse' : m.statut === 'refuse' ? 'Transfert refusé' : 'Transfert annulé';
        sousTitre = [`${m.de ?? '—'} → ${m.vers ?? '—'}`, m.statut === 'refuse' ? `refusé par ${m.vers ?? '—'}` : m.sansAccord ? `sans attendre son accord · ${par.charAt(0).toLowerCase()}${par.slice(1)}` : reponse].filter(Boolean).join(' · ');
        citation = m.statut === 'refuse' ? (m.motif ?? m.note) : (m.motif ?? m.note);
        break;
      case 'recuperation':
        titre = m.statut === 'accepte' ? `Rendu à ${m.vers ?? '—'}` : m.statut === 'en_attente' ? `Reprise demandée par ${m.vers ?? '—'}` : m.statut === 'refuse' ? 'Reprise refusée' : 'Reprise annulée';
        sousTitre = [`${m.de ?? '—'} → ${m.vers ?? '—'}`, reponse].filter(Boolean).join(' · ');
        citation = m.motif ?? m.note;
        break;
      case 'retour_stock':
        titre = 'Remis au stock';
        sousTitre = par || `Par ${m.de ?? '—'}`;
        break;
      case 'etat':
        titre = `État signalé : ${m.etat ?? '—'}`;
        break;
      case 'entree_parc':
        titre = 'Entrée au parc existant';
        sousTitre = [m.note, m.vers ? `chez ${m.vers}` : 'au stock du projet'].filter(Boolean).join(' · ');
        citation = null;
        break;
      case 'reparation_debut':
        titre = 'Envoyé en réparation';
        citation = m.motif;
        sousTitre = [par, m.note].filter(Boolean).join(' · ');
        break;
      case 'reparation_fin':
        titre = m.motif === 'Irréparable' ? 'Déclaré irréparable' : `Retour de réparation${m.etat ? ` : état ${m.etat}` : ''}`;
        break;
      case 'sortie':
        titre = 'Sorti de l’inventaire';
        citation = m.motif ?? m.note;
        break;
    }

    return {
      id: m.id,
      icone: MOUVEMENT_ICONE[m.type],
      tone: m.type === 'etat' && m.etat ? m.etat : 'neutre',
      titre,
      sousTitre,
      citation: citation ? citation : null,
      fichiers: m.fichiers,
      date: m.createdAt,
    };
  }

  private reponduLabel(m: Mouvement): string {
    const same = m.reponduLe && new Date(m.reponduLe).toDateString() === new Date(m.createdAt).toDateString();
    const verbe = m.statut === 'accepte' ? 'accepté' : m.statut === 'refuse' ? 'refusé' : 'annulé';
    return same ? `${verbe} le jour même` : `${verbe} le ${shortDate(m.reponduLe!)}`;
  }

  /** From the reception to now: how long the piece stayed in each state (« bon » on arrival unless the reception says otherwise). */
  private computePeriodes(m: Materiel | null): Periode[] {
    if (!m) return [];
    const lignes = m.mouvements ?? [];
    const debut = lignes[0]?.createdAt ?? m.recuLe;
    const fin = m.statut === 'hors_service' && m.sortieLe ? m.sortieLe : new Date().toISOString();
    let courant: MaterielEtat = (lignes.find((x) => x.type === 'reception')?.etat ?? 'bon') as MaterielEtat;
    let depuis = debut;
    const result: Periode[] = [];
    const clore = (jusqua: string): void => {
      const poids = Math.max(0, new Date(jusqua).getTime() - new Date(depuis).getTime());
      if (poids > 0 || result.length === 0) result.push({ etat: courant, debut: depuis, fin: jusqua, poids: Math.max(poids, 1) });
    };
    for (const x of lignes.filter((l) => l.type === 'etat' && l.etat)) {
      if (x.etat === courant) continue;
      clore(x.createdAt);
      courant = x.etat!;
      depuis = x.createdAt;
    }
    clore(fin);
    return result;
  }

  /** A piece added by mistake (« matériel existant ») is taken back, as long as nothing happened to it. */
  protected retirer(): void {
    const m = this.materiel();
    if (!m || this.busy()) return;
    this.confirmation
      .confirm({ title: `Retirer ${m.code} de l’inventaire ?`, message: 'Cette pièce a été ajoutée par erreur et n’a eu aucun mouvement.', confirmLabel: 'Retirer', danger: true })
      .subscribe((oui) => oui && this.retirerEntree(m));
  }

  private retirerEntree(m: Materiel): void {
    this.busy.set(true);
    this.service.retirerEntree(m.id).subscribe({
      next: () => {
        this.busy.set(false);
        this.notifications.success('Pièce retirée de l’inventaire.');
        if (this.pieceId()) {
          this.changed.emit();
          this.removed.emit();
        } else void this.router.navigate(['/achats/inventaire']);
      },
      error: () => this.busy.set(false),
    });
  }

  protected openReparation(mode: ReparationMode): void {
    this.reparationMode.set(mode);
  }

  protected reparationEnregistree(): void {
    this.reparationMode.set(null);
    this.load();
  }

  /** « Garantie jusqu'au 12 mars 2027 · expire dans 20 jours » — null when no end date is known. */
  protected garantieLabel(m: Materiel): string | null {
    if (!m.garantieJusquAu || !m.garantie) return null;
    const date = shortDate(m.garantieJusquAu);
    if (m.garantie.statut === 'expiree') return `Garantie expirée le ${date}`;
    return m.garantie.bientot ? `Garantie jusqu’au ${date} · expire dans ${m.garantie.joursRestants} j` : `Garantie jusqu’au ${date}`;
  }

  protected openEtat(): void {
    this.etatOuvert.set(true);
  }

  /** The panel saved the state; with `remplacement`, goes on to the request form for the replacement. */
  protected etatEnregistre(remplacement: boolean): void {
    this.etatOuvert.set(false);
    if (remplacement) this.demanderRemplacement();
    else this.load();
  }

  protected sortir(): void {
    if (!this.canSortir()) return;
    const motif = `${this.sortieCause()} — ${this.sortieCommentaire().trim()}`.slice(0, 255);
    this.run(this.service.sortir(this.materiel()!.id, motif), 'Matériel sorti de l’inventaire.');
    this.sortieCommentaire.set('');
  }

  /** Opens the request form already filled with this piece (the purchasing side is told the piece is in a bad state). */
  protected demanderRemplacement(): void {
    const m = this.materiel()!;
    void this.router.navigate(['/achats/demandes/nouvelle'], {
      queryParams: { remplace: m.code, libelle: m.libelle, projet: m.projet?.id ?? undefined },
    });
  }

  protected setForm(mode: MouvementMode, open: boolean): void {
    this.form.update((current) => (open ? mode : current === mode ? null : current));
  }

  protected formDone(popover: { close(): void }): void {
    popover.close();
    this.load();
  }

  /** An image opens in the app's image viewer (zoom, pan); a PDF in a new tab; anything else is downloaded. */
  protected openFile(fichierId: number, alt = 'Photo jointe'): void {
    const known = this.thumbs()[fichierId];
    if (known) {
      this.viewer.set({ url: known, alt });
      return;
    }
    this.fichiers.fetchBlob(fichierId).subscribe((blob) => {
      if (blob.type.startsWith('image/')) this.viewer.set({ url: URL.createObjectURL(blob), alt });
      else if (blob.type === 'application/pdf') window.open(URL.createObjectURL(blob), '_blank');
      else downloadBlob(blob, 'piece-jointe');
    });
  }

  private run(request$: Observable<Mouvement>, success: string): void {
    this.busy.set(true);
    request$.subscribe({
      next: () => {
        this.busy.set(false);
        this.notifications.success(success);
        this.load();
      },
      error: () => this.busy.set(false),
    });
  }
}

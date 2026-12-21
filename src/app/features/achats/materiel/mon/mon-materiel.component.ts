import { LoadErrorComponent } from '../../../../shared/ui/load-error/load-error.component';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ApercuService } from '../../apercu/apercu.service';
import { ApercuLinkDirective } from '../../apercu/apercu-link.directive';
import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { Observable } from 'rxjs';
import { MaterielService } from '../materiel.service';
import { FichierService } from '../../../fichiers/data/fichier.service';
import { downloadBlob } from '../../../../core/utils/download-blob.util';
import { NotificationService } from '../../../../core/services/notification.service';
import { Materiel, MonMateriel, Mouvement, StockLigne } from '../../../../core/models/achats/materiel.model';
import { DsBadgeComponent, DsBadgeVariant } from '../../../../design-system/ui/ds-badge/ds-badge.component';
import { DsCardComponent } from '../../../../design-system/ui/ds-card/ds-card.component';
import { EmptyStateComponent } from '../../../../shared/ui/empty-state/empty-state.component';
import { ImageLightboxComponent } from '../../../../shared/ui/image-lightbox/image-lightbox.component';
import { DetiensListComponent } from './detiens-list/detiens-list.component';
import { EntrantsListComponent } from './entrants-list/entrants-list.component';
import { PreviewDrawerComponent } from '../../../../shared/ui/preview-drawer/preview-drawer.component';
import { EtatDrawerComponent } from '../etat-drawer/etat-drawer.component';
import { UtilisationDrawerComponent } from '../utilisation-drawer/utilisation-drawer.component';
import { TransfertCible, TransfertDrawerComponent, initials } from '../transfert-drawer/transfert-drawer.component';

type Panneau = 'accepter' | 'attente' | 'confies';

interface OpenForm {
  cible: TransfertCible;
  materiel: Materiel | null;
  stock: StockLigne | null;
}

/** « Mon matériel » — what I hold, what is offered to me (to accept or refuse), what I offered and nobody answered yet. */
@Component({
  selector: 'app-mon-materiel',
  imports: [LoadErrorComponent, ApercuLinkDirective, FormsModule, DsBadgeComponent, DsCardComponent, EmptyStateComponent, TransfertDrawerComponent, EtatDrawerComponent, UtilisationDrawerComponent, DetiensListComponent, EntrantsListComponent, ImageLightboxComponent, PreviewDrawerComponent],
  templateUrl: './mon-materiel.component.html',
  styleUrls: ['../materiel.shared.scss', './in-card.scss', './mon-materiel.component.scss'],
})
export class MonMaterielComponent implements OnInit, OnDestroy {
  private readonly service = inject(MaterielService);
  private readonly notifications = inject(NotificationService);
  private readonly router = inject(Router);
  private readonly fichiers = inject(FichierService);

  protected readonly data = signal<MonMateriel | null>(null);
  protected readonly loading = signal(true);
  protected readonly loadFailed = signal(false);
  protected readonly form = signal<OpenForm | null>(null);
  protected readonly busy = signal(false);
  /** The piece whose state is being reported (side panel, no change of page). */
  protected readonly etatPour = signal<Materiel | null>(null);
  /** The consumable whose use (or loss) is being declared. */
  protected readonly utilisationPour = signal<StockLigne | null>(null);
  /** Previews of the photos joined to the offers (object URLs of the stored images). */
  protected readonly thumbs = signal<Record<number, string>>({});
  /** The image shown full size in the viewer. */
  protected readonly viewer = signal<{ url: string; alt: string } | null>(null);
  /** `?mouvement=` — the offer a notification points to: the list outlines it and scrolls to it. */
  protected readonly focusOffre = signal<number | null>(null);

  /** The offers and what was handed to the team stay off the page until asked for: one side panel each, opened from the bottom bar. */
  protected readonly panneau = signal<Panneau | null>(null);
  /** A notification named an offer: its panel opens once the data is read. */
  private aOuvrir = false;

  protected readonly noteEntrants = computed(() => this.note(this.data()?.entrants ?? [], 'En attente de votre réponse'));
  protected readonly noteSortants = computed(() => this.note(this.data()?.sortants ?? [], 'En attente du destinataire'));

  private note(offres: Mouvement[], sinon: string): string {
    const retard = offres.filter((m) => m.enRetard).length;
    return retard > 0 ? `${retard} sans réponse depuis 48 h` : sinon;
  }

  /** « 7 pièces et 2 consommables », only when both kinds are there. */
  protected readonly detail = computed(() => {
    const d = this.data();
    if (!d || d.pieces.length === 0 || d.stocks.length === 0) return null;
    return `${d.pieces.length} pièce${d.pieces.length > 1 ? 's' : ''} et ${d.stocks.length} consommable${d.stocks.length > 1 ? 's' : ''}`;
  });

  /** One line about the folded section: who has the pieces, and whether one is in bad state. */
  protected readonly confiesResume = computed(() => {
    const confies = this.data()?.confies ?? [];
    const noms = [...new Set(confies.map((p) => p.detenteur?.name).filter((n): n is string => !!n))];
    const mauvais = confies.filter((p) => p.etat === 'mauvais').length;
    const chez = noms.length > 1 ? `Chez ${noms.slice(0, -1).join(', ')} et ${noms[noms.length - 1]}` : noms.length === 1 ? `Chez ${noms[0]}` : '';
    return [chez, mauvais > 0 ? `${mauvais} en mauvais état` : ''].filter((t) => t).join(' · ');
  });

  constructor() {
    inject(ApercuService)
      .changed$.pipe(takeUntilDestroyed())
      .subscribe(() => this.reload());
    // A notification clicked while already on this screen only changes the query string: the data is read again.
    inject(ActivatedRoute)
      .queryParamMap.pipe(takeUntilDestroyed())
      .subscribe((params) => {
        const id = Number(params.get('mouvement')) || null;
        this.focusOffre.set(id);
        this.aOuvrir = id !== null;
        if (id !== null && this.data()) this.reload();
      });
  }

  ngOnInit(): void {
    this.reload();
  }

  protected reload(): void {
    this.loadFailed.set(false);
    this.service.mon().subscribe({
      next: (d) => {
        this.data.set(d);
        this.loadThumbs(d.sortants);
        if (this.aOuvrir) {
          this.aOuvrir = false;
          if (d.entrants.some((m) => m.id === this.focusOffre())) this.panneau.set('accepter');
        }
        // A panel emptied by the last answer does not come back by itself with the next offer.
        if (this.panneau() === 'accepter' && d.entrants.length === 0) this.panneau.set(null);
        if (this.panneau() === 'attente' && d.sortants.length === 0) this.panneau.set(null);
        if (this.panneau() === 'confies' && d.confies.length === 0) this.panneau.set(null);
        this.loading.set(false);
      },
      error: () => {
        this.loadFailed.set(true);
        this.loading.set(false);
      },
    });
  }

  ngOnDestroy(): void {
    Object.values(this.thumbs()).forEach((u) => URL.revokeObjectURL(u));
  }

  private loadThumbs(offers: Mouvement[]): void {
    for (const f of offers.flatMap((m) => m.fichiers)) {
      if (this.thumbs()[f.id]) continue;
      this.fichiers.fetchBlob(f.id).subscribe({
        next: (blob) => {
          if (blob.type.startsWith('image/')) this.thumbs.update((t) => ({ ...t, [f.id]: URL.createObjectURL(blob) }));
        },
        error: () => undefined,
      });
    }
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

  protected initialsOf(name: string | null): string {
    return initials(name ?? '?');
  }

  /** « aujourd’hui », « hier », « il y a 3 jours » — the age of an offer, from a date the server wrote. */
  protected since(iso: string): string {
    const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
    if (days <= 0) return 'aujourd’hui';
    if (days === 1) return 'hier';
    return `il y a ${days} jours`;
  }

  protected etatVariant(etat: string): DsBadgeVariant {
    return etat === 'bon' ? 'success' : etat === 'moyen' ? 'warning' : 'danger';
  }

  protected open(cible: TransfertCible, materiel: Materiel | null, stock: StockLigne | null): void {
    this.form.set({ cible, materiel, stock });
  }

  /** The pending movements I proposed myself: the only ones the server lets me cancel. */
  protected readonly annulables = computed(() => (this.data()?.sortants ?? []).map((m) => m.id));

  protected remplacer(piece: Materiel): void {
    void this.router.navigate(['/achats/demandes/nouvelle'], { queryParams: { remplace: piece.code, libelle: piece.libelle, projet: piece.projet?.id ?? undefined } });
  }

  protected annulerProposition(mouvementId: number): void {
    this.run(this.service.annuler(mouvementId), 'Proposition annulée.');
  }

  protected etatEnregistre(remplacement: boolean): void {
    const piece = this.etatPour();
    this.etatPour.set(null);
    if (remplacement && piece) {
      void this.router.navigate(['/achats/demandes/nouvelle'], { queryParams: { remplace: piece.code, libelle: piece.libelle, projet: piece.projet?.id ?? undefined } });
    } else {
      this.reload();
    }
  }

  protected formDone(): void {
    this.form.set(null);
    this.reload();
  }

  protected cancel(m: Mouvement): void {
    this.run(this.service.annuler(m.id), 'Proposition annulée.');
  }

  private run(request$: Observable<Mouvement>, success: string): void {
    this.busy.set(true);
    request$.subscribe({
      next: () => {
        this.busy.set(false);
        this.notifications.success(success);
        this.reload();
      },
      error: () => {
        this.busy.set(false);
        this.reload(); // the offer may have been answered or cancelled meanwhile
      },
    });
  }
}

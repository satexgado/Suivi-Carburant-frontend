import { LoadErrorComponent } from '../../../../shared/ui/load-error/load-error.component';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ApercuService } from '../../apercu/apercu.service';
import { ApercuLinkDirective } from '../../apercu/apercu-link.directive';
import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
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
import { EtatDrawerComponent } from '../etat-drawer/etat-drawer.component';
import { UtilisationDrawerComponent, uniteAccordee } from '../utilisation-drawer/utilisation-drawer.component';
import { TransfertCible, TransfertDrawerComponent, initials } from '../transfert-drawer/transfert-drawer.component';

type MonTab = 'accepter' | 'detiens' | 'consommables' | 'confies' | 'attente';

interface OpenForm {
  cible: TransfertCible;
  materiel: Materiel | null;
  stock: StockLigne | null;
}

/** « Mon matériel » — what I hold, what is offered to me (to accept or refuse), what I offered and nobody answered yet. */
@Component({
  selector: 'app-mon-materiel',
  imports: [LoadErrorComponent, ApercuLinkDirective, FormsModule, DsBadgeComponent, DsCardComponent, EmptyStateComponent, TransfertDrawerComponent, EtatDrawerComponent, UtilisationDrawerComponent, DetiensListComponent, ImageLightboxComponent],
  templateUrl: './mon-materiel.component.html',
  styleUrls: ['../materiel.shared.scss', './mon-materiel.component.scss'],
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
  /** The offer being refused, with the reason typed so far. */
  protected readonly refusing = signal<number | null>(null);
  protected readonly refusMotif = signal('');
  protected readonly busy = signal(false);
  /** The piece whose state is being reported (side panel, no change of page). */
  protected readonly etatPour = signal<Materiel | null>(null);
  /** The consumable whose use (or loss) is being declared. */
  protected readonly utilisationPour = signal<StockLigne | null>(null);
  protected readonly uniteAccordee = uniteAccordee;
  /** Previews of the photos joined to the offers (object URLs of the stored images). */
  protected readonly thumbs = signal<Record<number, string>>({});
  /** The image shown full size in the viewer. */
  protected readonly viewer = signal<{ url: string; alt: string } | null>(null);
  protected readonly activeTab = signal<MonTab>('detiens');
  private tabChosen = false;

  /** The three sections, each with its size — same underlined tabs as the lists of requests. */
  protected readonly tabs = computed<{ id: MonTab; label: string; count: number }[]>(() => {
    const d = this.data();
    const tabs: { id: MonTab; label: string; count: number }[] = [
      { id: 'accepter', label: 'À accepter', count: d?.entrants.length ?? 0 },
      { id: 'detiens', label: 'Ce que je détiens', count: d?.pieces.length ?? 0 },
    ];
    if ((d?.stocks.length ?? 0) > 0) tabs.push({ id: 'consommables', label: 'Consommables', count: d?.stocks.length ?? 0 });
    // The section only exists for somebody who handed equipment over and may report its state.
    if ((d?.confies.length ?? 0) > 0) tabs.push({ id: 'confies', label: 'Matériel confié', count: d?.confies.length ?? 0 });
    tabs.push({ id: 'attente', label: 'J’attends une réponse', count: d?.sortants.length ?? 0 });

    return tabs;
  });

  constructor() {
    inject(ApercuService)
      .changed$.pipe(takeUntilDestroyed())
      .subscribe(() => this.reload());
  }

  ngOnInit(): void {
    this.reload();
  }

  protected reload(): void {
    this.loadFailed.set(false);
    this.service.mon().subscribe({
      next: (d) => {
        this.data.set(d);
        this.loadThumbs([...d.entrants, ...d.sortants]);
        // First load: open on what needs an answer from me, else on what I hold.
        if (!this.tabChosen) {
          this.tabChosen = true;
          this.activeTab.set(d.entrants.length > 0 ? 'accepter' : d.pieces.length === 0 && d.stocks.length > 0 ? 'consommables' : 'detiens');
        }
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

  protected accept(m: Mouvement): void {
    this.run(this.service.repondre(m.id, true, null), 'Matériel accepté : il est maintenant à votre nom.');
  }

  protected startRefuse(m: Mouvement): void {
    this.refusing.set(m.id);
    this.refusMotif.set('');
  }

  protected confirmRefuse(m: Mouvement): void {
    if (!this.refusMotif().trim()) return;
    this.run(this.service.repondre(m.id, false, this.refusMotif().trim()), 'Refus envoyé.');
    this.refusing.set(null);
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

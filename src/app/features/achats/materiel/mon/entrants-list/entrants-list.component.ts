import { etatVariant, RETARD_HEURES } from '../../materiel.util';
import { Component, OnDestroy, effect, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MaterielService } from '../../materiel.service';
import { FichierService } from '../../../../fichiers/data/fichier.service';
import { downloadBlob } from '../../../../../core/utils/download-blob.util';
import { NotificationService } from '../../../../../core/services/notification.service';
import { Mouvement } from '../../../../../core/models/achats/materiel.model';
import { DsBadgeComponent } from '../../../../../design-system/ui/ds-badge/ds-badge.component';
import { ImageLightboxComponent } from '../../../../../shared/ui/image-lightbox/image-lightbox.component';
import { initials } from '../../transfert-drawer/transfert-drawer.component';

/**
 * The pieces offered to me (handed over or transferred): one card per offer with what, who gives, in what state, why, the photos, and the answer
 * (accept, or refuse with a reason). Shared by « Mon matériel » › À accepter and by the side panel of the Accueil; the caller reloads on `answered`.
 */
@Component({
  selector: 'app-entrants-list',
  imports: [FormsModule, DsBadgeComponent, ImageLightboxComponent],
  templateUrl: './entrants-list.component.html',
  styleUrls: ['../in-card.scss', './entrants-list.component.scss'],
})
export class EntrantsListComponent implements OnDestroy {
  private readonly service = inject(MaterielService);
  private readonly notifications = inject(NotificationService);
  private readonly fichiers = inject(FichierService);

  readonly entrants = input.required<Mouvement[]>();
  /** The offer a notification pointed to: outlined and scrolled into view. */
  readonly focusId = input<number | null>(null);
  /** An offer was answered (accepted or refused), or found already answered: the caller reloads. */
  readonly answered = output<void>();

  /** The offer being refused, with the reason typed so far. */
  protected readonly refusing = signal<number | null>(null);
  protected readonly refusMotif = signal('');
  protected readonly busy = signal(false);
  /** Previews of the photos joined to the offers (object URLs of the stored images). */
  protected readonly thumbs = signal<Record<number, string>>({});
  protected readonly viewer = signal<{ url: string; alt: string } | null>(null);

  constructor() {
    effect(() => this.loadThumbs(this.entrants()));
    effect(() => {
      const id = this.focusId();
      if (id === null || !this.entrants().some((m) => m.id === id)) return;
      // The card only exists once this change has been rendered.
      setTimeout(() => document.getElementById(`offre-${id}`)?.scrollIntoView({ block: 'center' }));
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

  protected readonly etatVariant = etatVariant;
  protected readonly retardHeures = RETARD_HEURES;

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

  protected accept(m: Mouvement): void {
    this.run(m, true, null, 'Matériel accepté : il est maintenant à votre nom.');
  }

  protected startRefuse(m: Mouvement): void {
    this.refusing.set(m.id);
    this.refusMotif.set('');
  }

  protected confirmRefuse(m: Mouvement): void {
    const motif = this.refusMotif().trim();
    if (!motif) return;
    this.refusing.set(null);
    this.run(m, false, motif, 'Refus envoyé.');
  }

  private run(m: Mouvement, accepter: boolean, motif: string | null, success: string): void {
    this.busy.set(true);
    this.service.repondre(m.id, accepter, motif).subscribe({
      next: () => {
        this.busy.set(false);
        this.notifications.success(success);
        this.answered.emit();
      },
      error: () => {
        this.busy.set(false);
        this.answered.emit(); // the offer may have been answered or cancelled meanwhile
      },
    });
  }
}

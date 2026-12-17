import { Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Observable, concat, toArray } from 'rxjs';
import { MaterielService } from '../materiel.service';
import { NotificationService } from '../../../../core/services/notification.service';
import { Destinataire, Materiel, StockLigne } from '../../../../core/models/achats/materiel.model';
import { PreviewDrawerComponent } from '../../../../shared/ui/preview-drawer/preview-drawer.component';

export type TransfertCible = 'technicien' | 'stock';

interface Photo {
  file: File;
  url: string;
}

/** Initials of a name for the avatar: « Cheikh Ba » → « CB ». */
export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join('');
}

/**
 * « Transférer du matériel » — one panel to give several items to a person at once (they must accept), or to put them back in the
 * project's stock. 1. what (pieces followed one by one, quantities of consumables), 2. to whom, 3. why (optional) with the photos of
 * the departure. The server decides who may do what and re-checks every item; nothing moves before the receiver answers.
 */
@Component({
  selector: 'app-materiel-transfert-drawer',
  imports: [FormsModule, PreviewDrawerComponent],
  templateUrl: './transfert-drawer.component.html',
  styleUrl: './transfert-drawer.component.scss',
})
export class TransfertDrawerComponent {
  private readonly service = inject(MaterielService);
  private readonly notifications = inject(NotificationService);

  readonly open = input(false);
  /** What the person holds; the ones already waiting for an answer are left out here. */
  readonly pieces = input<Materiel[]>([]);
  readonly stocks = input<StockLigne[]>([]);
  /** The item the panel was opened from: ticked at the start. */
  readonly initialPiece = input<number | null>(null);
  readonly initialStock = input<number | null>(null);
  readonly initialCible = input<TransfertCible>('technicien');

  readonly closed = output<void>();
  readonly done = output<void>();

  protected readonly cible = signal<TransfertCible>('technicien');
  protected readonly selectedPieces = signal<ReadonlySet<number>>(new Set());
  protected readonly selectedStocks = signal<ReadonlySet<number>>(new Set());
  protected readonly quantites = signal<Record<number, string>>({});
  protected readonly destinataires = signal<Destinataire[]>([]);
  protected readonly recipient = signal<Destinataire | null>(null);
  protected readonly picking = signal(false);
  protected readonly search = signal('');
  protected readonly motif = signal('');
  protected readonly photos = signal<Photo[]>([]);
  protected readonly busy = signal(false);

  /** Pieces waiting for an answer cannot be offered twice. */
  protected readonly availablePieces = computed(() => this.pieces().filter((p) => p.can.transferer && !p.mouvementEnAttente));
  protected readonly availableStocks = computed(() => this.stocks().filter((s) => s.quantite > 0));

  protected readonly filteredDestinataires = computed(() => {
    const q = this.search().trim().toLowerCase();
    return this.destinataires().filter((d) => !q || d.name.toLowerCase().includes(q) || (d.role ?? '').toLowerCase().includes(q));
  });

  protected readonly count = computed(() => this.selectedPieces().size + this.selectedStocks().size);

  protected readonly quantitiesValid = computed(() =>
    this.availableStocks()
      .filter((s) => this.selectedStocks().has(s.id))
      .every((s) => {
        const q = parseFloat(this.quantites()[s.id] ?? '');
        return !Number.isNaN(q) && q > 0 && q <= s.quantite;
      }),
  );

  protected readonly valid = computed(() => this.count() > 0 && this.quantitiesValid() && (this.cible() === 'stock' || !!this.recipient()) && !this.busy());

  protected readonly submitLabel = computed(() => (this.cible() === 'stock' ? 'Remettre au stock du projet' : `Envoyer le transfert à ${this.recipient()?.name ?? '…'}`));

  constructor() {
    effect(() => {
      if (this.open()) untracked(() => this.reset());
    });
  }

  private reset(): void {
    this.cible.set(this.initialCible());
    this.selectedPieces.set(new Set(this.initialPiece() !== null ? [this.initialPiece()!] : []));
    this.selectedStocks.set(new Set(this.initialStock() !== null ? [this.initialStock()!] : []));
    this.quantites.set(Object.fromEntries(this.stocks().map((s) => [s.id, '1'])));
    this.recipient.set(null);
    this.picking.set(false);
    this.search.set('');
    this.motif.set('');
    this.clearPhotos();
    if (this.destinataires().length === 0) {
      this.service.destinataires().subscribe((r) => this.destinataires.set(r.data));
    }
  }

  protected initialsOf(name: string): string {
    return initials(name);
  }

  protected togglePiece(id: number): void {
    this.selectedPieces.update((set) => toggled(set, id));
  }

  protected toggleStock(id: number): void {
    this.selectedStocks.update((set) => toggled(set, id));
  }

  protected setQuantite(id: number, value: string): void {
    this.quantites.update((q) => ({ ...q, [id]: value }));
    // Typing a quantity means « this one »: tick the row.
    if (!this.selectedStocks().has(id)) this.toggleStock(id);
  }

  protected choose(d: Destinataire): void {
    this.recipient.set(d);
    this.picking.set(false);
    this.search.set('');
  }

  protected onPhotos(event: Event): void {
    const input = event.target as HTMLInputElement;
    const room = 5 - this.photos().length;
    const added = Array.from(input.files ?? []).slice(0, Math.max(0, room)).map((file) => ({ file, url: URL.createObjectURL(file) }));
    this.photos.update((list) => [...list, ...added]);
    input.value = '';
  }

  protected removePhoto(index: number): void {
    const removed = this.photos()[index];
    if (removed) URL.revokeObjectURL(removed.url);
    this.photos.update((list) => list.filter((_, i) => i !== index));
  }

  private clearPhotos(): void {
    this.photos().forEach((p) => URL.revokeObjectURL(p.url));
    this.photos.set([]);
  }

  protected close(): void {
    this.clearPhotos();
    this.closed.emit();
  }

  protected submit(): void {
    if (!this.valid()) return;
    const items = [
      ...this.availablePieces().filter((p) => this.selectedPieces().has(p.id)).map((p) => ({ materiel_id: p.id })),
      ...this.availableStocks().filter((s) => this.selectedStocks().has(s.id)).map((s) => ({ stock_id: s.id, quantite: parseFloat(this.quantites()[s.id]!) })),
    ];
    this.busy.set(true);

    if (this.cible() === 'stock') {
      // Giving back is immediate and has no receiver: one request per item, in order.
      const note = this.motif().trim() || null;
      const requests: Observable<unknown>[] = items.map((item) => this.service.retournerAuStock({ ...item, note }));
      concat(...requests).pipe(toArray()).subscribe({
        next: () => this.finish('Remis au stock du projet.'),
        error: () => this.fail(),
      });
      return;
    }

    const body = new FormData();
    body.append('vers_user_id', String(this.recipient()!.id));
    if (this.motif().trim()) body.append('motif', this.motif().trim());
    items.forEach((item, i) => {
      if ('materiel_id' in item) {
        body.append(`items[${i}][materiel_id]`, String(item.materiel_id));
      } else {
        body.append(`items[${i}][stock_id]`, String(item.stock_id));
        body.append(`items[${i}][quantite]`, String(item.quantite));
      }
    });
    this.photos().forEach((p, i) => body.append(`photos[${i}]`, p.file));
    this.service.transfererLot(body).subscribe({
      next: () => this.finish('Transfert envoyé : il attend la réponse de la personne.'),
      error: () => this.fail(),
    });
  }

  private finish(message: string): void {
    this.busy.set(false);
    this.notifications.success(message);
    this.clearPhotos();
    this.done.emit();
  }

  private fail(): void {
    this.busy.set(false);
    // Whatever was refused, the lists may have changed meanwhile: let the page reload them.
    this.done.emit();
  }
}

function toggled(set: ReadonlySet<number>, id: number): ReadonlySet<number> {
  const next = new Set(set);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  return next;
}

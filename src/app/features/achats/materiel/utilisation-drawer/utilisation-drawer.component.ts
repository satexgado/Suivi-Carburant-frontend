import { Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MaterielService } from '../materiel.service';
import { NotificationService } from '../../../../core/services/notification.service';
import { SiteOption, StockLigne } from '../../../../core/models/achats/materiel.model';
import { PreviewDrawerComponent } from '../../../../shared/ui/preview-drawer/preview-drawer.component';

export type UtilisationType = 'utilisation' | 'perte';

import { AuthService } from '../../../../core/services/auth.service';
/** « 3 bobines », « 5 rouleaux », « 1 paire »: the unit of a consumable agrees with its quantity. */
export function uniteAccordee(unite: string, quantite: number): string {
  if (quantite <= 1 || /[sx]$/.test(unite)) return unite;
  return unite.endsWith('eau') ? `${unite}x` : `${unite}s`;
}

/** An unit ending in « e » is feminine (bobine, boîte, paire, pièce) except the usual masculine ones (mètre, tube, câble…). */
function estFeminine(unite: string): boolean {
  return /e$/i.test(unite) && !/^(m[eè]tre|tube|c[aâ]ble|module|kilogramme|litre|sac|pack|lot|kit)/i.test(unite);
}

function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * « Déclarer une utilisation » — a holder tells what became of a consumable he holds: used on a site (where, for what, optional
 * photo) or lost / damaged (what happened, which tells the purchasing side). The quantity leaves his stock at once; the server
 * re-checks that the stock is his and that the quantity is there.
 */
@Component({
  selector: 'app-materiel-utilisation-drawer',
  imports: [FormsModule, PreviewDrawerComponent],
  templateUrl: './utilisation-drawer.component.html',
  styleUrl: './utilisation-drawer.component.scss',
})
export class UtilisationDrawerComponent {
  private readonly service = inject(MaterielService);
  private readonly notifications = inject(NotificationService);

  readonly open = input(false);
  readonly stock = input<StockLigne | null>(null);
  private readonly auth = inject(AuthService);
  /** Somebody else's consumable, or the project's: declared in their place. */
  private readonly autre = computed(() => {
    const s = this.stock();
    if (!s) return false;
    return s.enStock || (!!s.detenteur && s.detenteur.id !== this.auth.currentUser?.id);
  });
  protected readonly chez = computed(() => (!this.autre() ? 'chez vous' : this.stock()?.enStock ? 'au stock du projet' : `chez ${this.stock()!.detenteur!.name}`));
  readonly sites = input<SiteOption[]>([]);

  readonly closed = output<void>();
  readonly saved = output<void>();

  protected readonly type = signal<UtilisationType>('utilisation');
  protected readonly quantite = signal<string | number>(1);
  protected readonly date = signal(today());
  protected readonly lieu = signal('');
  protected readonly note = signal('');
  protected readonly photos = signal<{ file: File; url: string }[]>([]);
  protected readonly busy = signal(false);
  protected readonly maxDate = today();

  protected readonly qte = computed(() => {
    const q = Number(String(this.quantite()).replace(',', '.'));
    return Number.isFinite(q) ? q : 0;
  });
  protected readonly restant = computed(() => (this.stock()?.quantite ?? 0) - this.qte());
  protected readonly unite = computed(() => this.stock()?.unite ?? '');
  protected readonly siteNames = computed(() => this.sites().map((s) => `${s.region} — ${s.nom}`));

  protected readonly canSend = computed(() => {
    if (this.busy() || !this.stock() || this.qte() <= 0 || this.restant() < 0 || !this.date()) return false;
    return this.type() === 'perte' ? this.note().trim().length > 0 : this.lieu().trim().length > 0;
  });

  protected readonly libelleBouton = computed(() => {
    const q = this.qte();
    const nombre = q > 0 ? `${q} ${uniteAccordee(this.unite(), q)}` : '';
    const mot = this.type() === 'perte' ? 'perdu' : 'utilisé';
    const accord = mot + (estFeminine(this.unite()) ? 'e' : '') + (q > 1 ? 's' : '');
    return `Déclarer ${nombre} ${accord}`.replace(/\s+/g, ' ').trim();
  });

  constructor() {
    effect(() => {
      if (this.open() && this.stock()) {
        untracked(() => {
          this.type.set('utilisation');
          this.quantite.set(1);
          this.date.set(today());
          this.lieu.set('');
          this.note.set('');
          this.clearPhotos();
        });
      }
    });
  }

  protected restantLabel(): string {
    const r = this.restant();
    if (r < 0) return `Vous n’en avez que ${this.stock()?.quantite ?? 0}.`;
    return `${this.autre() ? 'Il restera' : 'Il vous restera'} ${r} ${uniteAccordee(this.unite(), r)}`;
  }

  protected quantiteLabel(): string {
    return uniteAccordee(this.unite(), this.stock()?.quantite ?? 0);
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

  protected send(): void {
    const stock = this.stock();
    if (!stock || !this.canSend()) return;
    const body = new FormData();
    body.append('stock_id', String(stock.id));
    body.append('type', this.type());
    body.append('quantite', String(this.qte()));
    body.append('date', this.date());
    if (this.type() === 'utilisation') body.append('lieu', this.lieu().trim());
    if (this.note().trim()) body.append('note', this.note().trim());
    this.photos().forEach((p, i) => body.append(`photos[${i}]`, p.file));
    this.busy.set(true);
    this.service.declarerUtilisation(body).subscribe({
      next: () => {
        this.busy.set(false);
        this.notifications.success(this.type() === 'perte' ? 'Perte déclarée : le responsable achat est prévenu.' : 'Utilisation enregistrée.');
        this.clearPhotos();
        this.saved.emit();
      },
      error: () => this.busy.set(false),
    });
  }
}

import { Component, DestroyRef, OnInit, computed, forwardRef, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Observable } from 'rxjs';
import { UnsavedChangesService } from '../../../../core/unsaved/unsaved-changes.service';
import { UnsavedEntry } from '../../../../core/unsaved/unsaved-entry';
import { MaterielService } from '../materiel.service';
import { NotificationService } from '../../../../core/services/notification.service';
import { Destinataire, Materiel, Mouvement, StockLigne } from '../../../../core/models/achats/materiel.model';
import { AuthService } from '../../../../core/services/auth.service';
import { Permission } from '../../../../core/models/auth/permission.enum';

export type MouvementMode = 'remise' | 'transfert' | 'retour';

/**
 * The small form shared by « Mon matériel », the inventory and the file of a piece: hand an item over (purchasing side), transfer it
 * (holder, with a reason) or give it back to the stock. Works on a piece or on a quantity of a consumable. The server decides who may
 * do what and re-checks the state; this form only collects the answer.
 */
@Component({
  selector: 'app-materiel-mouvement-form',
  imports: [FormsModule],
  providers: [{ provide: UnsavedEntry, useExisting: forwardRef(() => MouvementFormComponent) }],
  templateUrl: './mouvement-form.component.html',
  styleUrl: './mouvement-form.component.scss',
})
export class MouvementFormComponent extends UnsavedEntry implements OnInit {
  private readonly service = inject(MaterielService);
  private readonly notifications = inject(NotificationService);
  private readonly auth = inject(AuthService);

  readonly mode = input.required<MouvementMode>();
  /** A piece followed one by one, or a line of consumables. */
  readonly materiel = input<Materiel | null>(null);
  readonly stock = input<StockLigne | null>(null);
  /** Inside a dropdown: no card of its own (border, background, padding) and no title. */
  readonly bare = input(false);

  readonly done = output<Mouvement>();
  readonly cancelled = output<void>();

  protected readonly destinataires = signal<Destinataire[]>([]);
  protected readonly versId = signal<number | null>(null);
  protected readonly quantite = signal('');
  protected readonly motif = signal('');
  protected readonly busy = signal(false);

  protected readonly libelle = computed(() => this.materiel()?.libelle ?? this.stock()?.libelle ?? '');
  protected readonly isStock = computed(() => !!this.stock());
  /** Who holds it now: null for the project's stock (or when the screen only lists one's own). */
  private readonly detenteurId = computed(() => this.materiel()?.detenteur?.id ?? this.stock()?.detenteur?.id ?? null);
  /** Moving what is not one's own with `materiel:gerer`: applied at once, nobody is waited for. */
  protected readonly immediat = computed(() => {
    const moi = this.auth.currentUser?.id;
    const chezMoi = !!this.stock() && !this.stock()!.enStock && this.detenteurId() === null;
    return this.auth.hasPermission(Permission.MaterielGerer) && !chezMoi && this.detenteurId() !== moi;
  });
  /** The current holder cannot receive what they already have. */
  protected readonly choix = computed(() => this.destinataires().filter((d) => d.id !== this.detenteurId()));
  protected readonly needsRecipient = computed(() => this.mode() !== 'retour');
  protected readonly title = computed(() => ({ remise: 'Remettre', transfert: 'Transférer', retour: 'Remettre au stock du projet' })[this.mode()]);

  protected readonly valid = computed(() => {
    if (this.needsRecipient() && !this.versId()) return false;
    if (this.mode() === 'transfert' && this.motif().trim().length < 3) return false;
    if (this.isStock()) {
      const q = parseFloat(this.quantite());
      if (Number.isNaN(q) || q <= 0 || q > (this.stock()?.quantite ?? 0)) return false;
    }
    return !this.busy();
  });

  constructor() {
    super();
    // Leaving the page asks too.
    inject(DestroyRef).onDestroy(inject(UnsavedChangesService).register({ isDirty: () => this.isDirty(), markSaved: () => this.discard() }));
  }

  isDirty(): boolean {
    return this.versId() !== null || String(this.quantite() ?? '') !== '' || this.motif().trim() !== '';
  }

  discard(): void {
    this.versId.set(null);
    this.quantite.set('');
    this.motif.set('');
  }

  /** « Annuler » is a decision: nothing is asked. */
  protected annuler(): void {
    this.discard();
    this.cancelled.emit();
  }

  ngOnInit(): void {
    if (this.needsRecipient()) {
      this.service.destinataires().subscribe((r) => this.destinataires.set(r.data));
    }
  }

  protected submit(): void {
    if (!this.valid()) return;
    const target = this.materiel() ? { materiel_id: this.materiel()!.id } : { stock_id: this.stock()!.id, quantite: parseFloat(this.quantite()) };
    const note = this.motif().trim() || null;
    let request$: Observable<Mouvement>;
    if (this.mode() === 'remise') request$ = this.service.remettre({ ...target, vers_user_id: this.versId()!, note });
    else if (this.mode() === 'transfert') request$ = this.service.transferer({ ...target, vers_user_id: this.versId()!, motif: this.motif().trim() });
    else request$ = this.service.retournerAuStock({ ...target, note });

    this.busy.set(true);
    request$.subscribe({
      next: (mouvement) => {
        this.busy.set(false);
        this.notifications.success(this.mode() === 'retour' ? 'Remis au stock du projet.' : mouvement.statut === 'accepte' ? 'Matériel remis : la personne est prévenue.' : 'Proposition envoyée : elle attend la réponse de la personne.');
        this.discard();
        this.done.emit(mouvement);
      },
      error: () => this.busy.set(false),
    });
  }
}

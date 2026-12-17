import { Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MaterielService } from '../materiel.service';
import { AuthService } from '../../../../core/services/auth.service';
import { NotificationService } from '../../../../core/services/notification.service';
import { Permission } from '../../../../core/models/auth/permission.enum';
import { Materiel, MaterielEtat } from '../../../../core/models/achats/materiel.model';
import { PreviewDrawerComponent } from '../../../../shared/ui/preview-drawer/preview-drawer.component';

export type ReparationMode = 'envoi' | 'retour' | 'garantie';

const TITLES: Record<ReparationMode, string> = {
  envoi: 'Envoyer en réparation',
  retour: 'Retour de réparation',
  garantie: 'Garantie',
};

/**
 * The three panels of the repair side of a piece: send it to the repairer, record its return (repaired with its new state, or
 * irreparable → it leaves the fleet), and set the end of its warranty. The purchasing side only; the server re-checks everything and
 * keeps the cost for who holds `materiel:prix`.
 */
@Component({
  selector: 'app-materiel-reparation-drawer',
  imports: [FormsModule, PreviewDrawerComponent],
  templateUrl: './reparation-drawer.component.html',
  styleUrl: './reparation-drawer.component.scss',
})
export class ReparationDrawerComponent {
  private readonly service = inject(MaterielService);
  private readonly notifications = inject(NotificationService);
  private readonly auth = inject(AuthService);

  readonly mode = input<ReparationMode | null>(null);
  readonly materiel = input<Materiel | null>(null);

  readonly closed = output<void>();
  readonly saved = output<void>();

  protected readonly today = new Date().toISOString().slice(0, 10);
  protected readonly canPrix = computed(() => this.auth.hasPermission(Permission.MaterielPrix));
  protected readonly title = computed(() => (this.mode() ? TITLES[this.mode()!] : ''));
  protected readonly busy = signal(false);

  // envoi
  protected readonly motif = signal('');
  protected readonly prestataire = signal('');
  protected readonly retourPrevu = signal('');
  protected readonly sousGarantie = signal(false);
  // retour
  protected readonly dateRetour = signal(this.today);
  protected readonly issue = signal<'reparee' | 'irreparable'>('reparee');
  protected readonly etat = signal<MaterielEtat>('bon');
  protected readonly cout = signal<string | number | null>('');
  protected readonly note = signal('');
  // garantie
  protected readonly garantieDate = signal('');

  protected readonly canSend = computed(() => {
    if (this.busy()) return false;
    switch (this.mode()) {
      case 'envoi':
        return this.motif().trim().length >= 3;
      case 'retour':
        return !!this.dateRetour() && (this.issue() === 'reparee' || this.note().trim().length > 0);
      default:
        return true;
    }
  });

  constructor() {
    effect(() => {
      const m = this.materiel();
      if (this.mode() && m) {
        untracked(() => {
          this.motif.set('');
          this.prestataire.set('');
          this.retourPrevu.set('');
          this.sousGarantie.set(m.garantie?.statut === 'sous_garantie');
          this.dateRetour.set(this.today);
          this.issue.set('reparee');
          this.etat.set('bon');
          this.cout.set('');
          this.note.set('');
          this.garantieDate.set(m.garantieJusquAu ?? '');
        });
      }
    });
  }

  protected close(): void {
    this.closed.emit();
  }

  protected send(): void {
    const m = this.materiel();
    if (!m || !this.canSend()) return;
    this.busy.set(true);
    const done = (message: string) => ({
      next: () => {
        this.busy.set(false);
        this.notifications.success(message);
        this.saved.emit();
      },
      error: () => this.busy.set(false),
    });
    switch (this.mode()) {
      case 'envoi':
        this.service
          .envoyerEnReparation(m.id, { motif: this.motif().trim(), prestataire: this.prestataire().trim() || null, retourPrevu: this.retourPrevu() || null, sousGarantie: this.sousGarantie() })
          .subscribe(done('Matériel envoyé en réparation.'));
        break;
      case 'retour': {
        const irreparable = this.issue() === 'irreparable';
        const cout = this.canPrix() && this.cout() !== '' && this.cout() !== null ? Number(this.cout()) : null;
        this.service
          .retourReparation(m.id, { date: this.dateRetour(), irreparable, etat: irreparable ? null : this.etat(), cout, note: this.note().trim() || null })
          .subscribe(done(irreparable ? 'Matériel déclaré irréparable : il sort de l’inventaire.' : 'Retour de réparation enregistré.'));
        break;
      }
      default:
        this.service.modifierGarantie(m.id, this.garantieDate() || null).subscribe(done('Garantie mise à jour.'));
    }
  }
}

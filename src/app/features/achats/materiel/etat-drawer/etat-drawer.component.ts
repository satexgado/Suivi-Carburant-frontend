import { Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MaterielService } from '../materiel.service';
import { AuthService } from '../../../../core/services/auth.service';
import { NotificationService } from '../../../../core/services/notification.service';
import { Permission } from '../../../../core/models/auth/permission.enum';
import { Materiel, MaterielEtat } from '../../../../core/models/achats/materiel.model';
import { PreviewDrawerComponent } from '../../../../shared/ui/preview-drawer/preview-drawer.component';

export const ETATS: { value: MaterielEtat; label: string; hint: string }[] = [
  { value: 'bon', label: 'Bon', hint: 'fonctionne normalement' },
  { value: 'moyen', label: 'Moyen', hint: 'usé ou abîmé, utilisable' },
  { value: 'mauvais', label: 'Mauvais', hint: 'hors d’usage ou dangereux' },
];

/**
 * « Signaler l'état » — the side panel shared by the file of a piece and « Mon matériel » (so a click there no longer leaves the page).
 * Bad state needs a description and a photo (asked here, not by the server: the client is the one that asks); the server decides who
 * may report and re-checks everything.
 */
@Component({
  selector: 'app-materiel-etat-drawer',
  imports: [FormsModule, PreviewDrawerComponent],
  templateUrl: './etat-drawer.component.html',
  styleUrl: './etat-drawer.component.scss',
})
export class EtatDrawerComponent {
  private readonly service = inject(MaterielService);
  private readonly notifications = inject(NotificationService);
  private readonly auth = inject(AuthService);

  readonly open = input(false);
  readonly materiel = input<Materiel | null>(null);

  readonly closed = output<void>();
  /** The state is saved; `remplacement` when the person asked for a replacement request on top. */
  readonly saved = output<boolean>();

  protected readonly etats = ETATS;
  protected readonly choisi = signal<MaterielEtat>('bon');
  protected readonly note = signal('');
  protected readonly photos = signal<{ file: File; url: string }[]>([]);
  protected readonly busy = signal(false);

  protected readonly canDemanderRemplacement = computed(() => this.auth.hasPermission(Permission.MaterielDemander));
  protected readonly canSend = computed(() => {
    const etat = this.choisi();
    if (this.busy()) return false;
    if (etat === 'bon') return true;
    return etat === 'moyen' || (this.note().trim().length > 0 && this.photos().length > 0);
  });

  constructor() {
    effect(() => {
      if (this.open() && this.materiel()) {
        untracked(() => {
          this.choisi.set(this.materiel()!.etat);
          this.note.set('');
          this.clearPhotos();
        });
      }
    });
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

  protected send(remplacement = false): void {
    if (!this.canSend() || !this.materiel()) return;
    const body = new FormData();
    body.append('etat', this.choisi());
    if (this.note().trim()) body.append('note', this.note().trim());
    this.photos().forEach((p, i) => body.append(`photos[${i}]`, p.file));
    this.busy.set(true);
    this.service.signalerEtat(this.materiel()!.id, body).subscribe({
      next: () => {
        this.busy.set(false);
        this.notifications.success('État enregistré.');
        this.clearPhotos();
        this.saved.emit(remplacement);
      },
      error: () => this.busy.set(false),
    });
  }
}

import { Component, ElementRef, HostListener, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { ConversationListItem } from '../../models/messagerie.model';
import { MessagerieService } from '../../services/messagerie.service';
import { couleurAvatar, heureListe } from '../../../features/messagerie/messagerie.util';

/**
 * Topbar « Messages » — like the notification bell: an unread badge and a small panel listing the discussions with new
 * messages. The count is polled by the shell (it also feeds the dot of the rail entry); the list is read on opening.
 */
@Component({
  selector: 'app-messagerie-bell',
  imports: [RouterLink],
  templateUrl: './messagerie-bell.component.html',
  styleUrl: './messagerie-bell.component.scss',
})
export class MessagerieBellComponent {
  private readonly elementRef = inject(ElementRef);
  private readonly router = inject(Router);
  protected readonly service = inject(MessagerieService);

  protected readonly open = signal(false);
  protected readonly items = signal<ConversationListItem[]>([]);
  protected readonly chargement = signal(false);

  protected readonly heure = heureListe;
  protected readonly couleur = couleurAvatar;

  protected toggle(): void {
    const next = !this.open();
    this.open.set(next);
    if (!next) return;
    this.chargement.set(true);
    this.service.conversations('tout', '').subscribe({
      next: (r) => {
        this.items.set(r.conversations.filter((c) => c.nonLus > 0));
        this.chargement.set(false);
      },
      error: () => this.chargement.set(false),
    });
  }

  protected ouvrir(c: ConversationListItem): void {
    this.open.set(false);
    void this.router.navigate(['/messages'], { queryParams: { c: c.id } });
  }

  protected fermer(): void {
    this.open.set(false);
  }

  @HostListener('document:click', ['$event'])
  protected onDocumentClick(event: MouseEvent): void {
    if (this.open() && !this.elementRef.nativeElement.contains(event.target)) this.open.set(false);
  }

  @HostListener('document:keydown.escape')
  protected onEscape(): void {
    this.open.set(false);
  }
}

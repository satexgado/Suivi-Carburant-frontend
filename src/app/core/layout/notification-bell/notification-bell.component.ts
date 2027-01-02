import { Component, DestroyRef, ElementRef, HostListener, OnInit, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { NotificationCenterService } from '../../services/notification-center.service';
import { AppNotification } from '../../models/notification.model';
import { AccueilService } from '../../../features/accueil/accueil.service';
import { TacheLigne } from '../../../features/accueil/accueil.util';
import { InfoLigne, marquerLues, parJour, tachesDe } from '../../../features/notifications/notifications.util';
import { InfosListComponent } from '../../../features/notifications/ui/infos-list.component';
import { TachesListComponent } from '../../../features/notifications/ui/taches-list.component';

/**
 * Topbar bell — the red number counts what waits for an action (the tasks of the Accueil); unread information is a plain dot.
 * On a phone it opens the « Notifications » page: a panel that small would only be a worse copy of it.
 */
@Component({
  selector: 'app-notification-bell',
  imports: [RouterLink, InfosListComponent, TachesListComponent],
  templateUrl: './notification-bell.component.html',
  styleUrl: './notification-bell.component.scss',
})
export class NotificationBellComponent implements OnInit {
  private static readonly TACHES_MAX = 3;
  private static readonly INFOS_MAX = 4;

  private readonly elementRef = inject(ElementRef);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);
  private readonly accueil = inject(AccueilService);
  protected readonly center = inject(NotificationCenterService);

  protected readonly open = signal(false);
  /** null: not read yet. */
  private readonly toutes = signal<TacheLigne[] | null>(null);
  private readonly items = signal<AppNotification[] | null>(null);
  protected readonly echec = signal(false);

  protected readonly chargement = computed(() => !this.echec() && (this.toutes() === null || this.items() === null));
  protected readonly nombreTaches = computed(() => this.toutes()?.length ?? 0);
  protected readonly taches = computed(() => (this.toutes() ?? []).slice(0, NotificationBellComponent.TACHES_MAX));
  protected readonly autresTaches = computed(() => this.nombreTaches() - this.taches().length);
  protected readonly infos = computed<InfoLigne[]>(() =>
    parJour(this.items() ?? [])
      // The panel has no day headings: a line of yesterday says so itself.
      .flatMap((j) => j.lignes.map((l) => (j.label === 'Hier' ? { ...l, quand: 'Hier' } : l)))
      .slice(0, NotificationBellComponent.INFOS_MAX),
  );
  protected readonly etiquette = computed(() => {
    const parts = [
      this.center.aFaire() > 0 ? `${this.center.aFaire()} à faire` : '',
      this.center.unreadCount() > 0 ? `${this.center.unreadCount()} non lue${this.center.unreadCount() > 1 ? 's' : ''}` : '',
    ].filter(Boolean);
    // Commas, not brackets: the figure of the badge (« 9 ») must appear as a word of the name (WCAG 2.5.3).
    return parts.length ? `Notifications, ${parts.join(', ')}` : 'Notifications';
  });

  ngOnInit(): void {
    this.center.refreshCounts();
    this.center.startPolling(this.destroyRef);
  }

  protected toggle(): void {
    if (window.innerWidth <= 768) {
      void this.router.navigateByUrl('/notifications');
      return;
    }
    this.open.update((o) => !o);
    if (this.open()) this.charger();
  }

  protected charger(): void {
    this.echec.set(false);
    this.accueil.load().subscribe({
      next: (data) => {
        const taches = tachesDe(data);
        this.toutes.set(taches);
        this.center.aFaire.set(taches.length);
      },
      error: () => this.echec.set(true),
    });
    this.center.list(1, 30).subscribe({ next: (r) => this.items.set(r.data), error: () => this.echec.set(true) });
  }

  protected ouvrirInfo(n: AppNotification): void {
    this.fermer();
    if (!n.readAt) this.center.markRead([n.id]);
    this.center.openTarget(n);
  }

  protected toutLire(): void {
    this.center.markRead();
    this.items.update((items) => items && marquerLues(items, null));
  }

  protected voirTout(): void {
    this.fermer();
    void this.router.navigateByUrl('/notifications');
  }

  protected fermer(): void {
    this.open.set(false);
  }

  @HostListener('document:click', ['$event'])
  protected onDocumentClick(event: MouseEvent): void {
    // composedPath: the clicked line may already have left the page (a list re-rendered by the click itself).
    if (this.open() && !event.composedPath().includes(this.elementRef.nativeElement)) this.fermer();
  }

  @HostListener('document:keydown.escape')
  protected onEscape(): void {
    if (!this.open()) return;
    this.fermer();
    this.elementRef.nativeElement.querySelector('button')?.focus();
  }
}

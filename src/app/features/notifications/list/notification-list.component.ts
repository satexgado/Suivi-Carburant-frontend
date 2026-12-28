import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Permission } from '../../../core/models/auth/permission.enum';
import { AppNotification, NotificationModule } from '../../../core/models/notification.model';
import { AuthService } from '../../../core/services/auth.service';
import { NotificationCenterService } from '../../../core/services/notification-center.service';
import { DsCardComponent } from '../../../design-system/ui/ds-card/ds-card.component';
import { LoadErrorComponent } from '../../../shared/ui/load-error/load-error.component';
import { AccueilService } from '../../accueil/accueil.service';
import { TacheLigne } from '../../accueil/accueil.util';
import { InfoLigne, MODULES, marquerLues, parJour, tachesDe } from '../notifications.util';
import { InfosListComponent } from '../ui/infos-list.component';
import { TachesListComponent } from '../ui/taches-list.component';

/** « Notifications »: what waits for an action first (the tasks of the Accueil), then the information, by day. */
@Component({
  selector: 'app-notification-list',
  imports: [FormsModule, DsCardComponent, LoadErrorComponent, InfosListComponent, TachesListComponent],
  templateUrl: './notification-list.component.html',
  styleUrl: './notification-list.component.scss',
})
export class NotificationListComponent implements OnInit {
  private static readonly PER_PAGE = 30;
  private static readonly TACHES_MAX = 5;

  private readonly accueil = inject(AccueilService);
  private readonly auth = inject(AuthService);
  protected readonly center = inject(NotificationCenterService);

  protected readonly toutesTaches = signal<TacheLigne[] | null>(null);
  protected readonly tachesEchec = signal(false);
  protected readonly tachesDepliees = signal(false);
  protected readonly taches = computed(() => (this.tachesDepliees() ? this.toutesTaches() : this.toutesTaches()?.slice(0, NotificationListComponent.TACHES_MAX)) ?? []);
  protected readonly tachesCachees = computed(() => (this.toutesTaches()?.length ?? 0) - this.taches().length);

  protected readonly items = signal<AppNotification[]>([]);
  protected readonly jours = computed(() => parJour(this.items()));
  protected readonly loading = signal(true);
  protected readonly loadError = signal(false);
  protected readonly aSuivre = signal(false);

  protected readonly nonLues = signal(false);
  protected readonly module = signal<NotificationModule | ''>('');
  /** Only the modules this account takes part in; the messages are open to everyone. */
  protected readonly modules = (Object.keys(MODULES) as NotificationModule[])
    .filter((m) => m === 'messages' || Object.values(Permission).some((p) => p.startsWith(m === 'achats' ? 'materiel:' : 'ravitaillement:') && this.auth.hasPermission(p)))
    .map((m) => ({ value: m, label: MODULES[m].label }));

  protected readonly resume = computed(() => {
    const t = this.toutesTaches();
    if (t === null) return '';
    const n = this.center.unreadCount();
    const parts = [t.length > 0 ? `${t.length} ${t.length > 1 ? 'tâches' : 'tâche'} à faire` : '', n > 0 ? `${n} ${n > 1 ? 'informations' : 'information'} à lire` : ''].filter(Boolean);
    return parts.length ? `${parts.join(' et ')}.` : 'Vous êtes à jour.';
  });

  private page = 1;
  /** Answers of a filter that was changed meanwhile are ignored. */
  private demande = 0;

  ngOnInit(): void {
    this.center.refreshCounts();
    this.chargerTaches();
    this.recharger();
  }

  protected chargerTaches(): void {
    this.tachesEchec.set(false);
    this.accueil.load().subscribe({
      next: (data) => {
        const taches = tachesDe(data);
        this.toutesTaches.set(taches);
        this.center.aFaire.set(taches.length);
      },
      error: () => this.tachesEchec.set(true),
    });
  }

  protected filtrer(filtre: { nonLues?: boolean; module?: NotificationModule | '' }): void {
    if (filtre.nonLues !== undefined) this.nonLues.set(filtre.nonLues);
    if (filtre.module !== undefined) this.module.set(filtre.module);
    this.recharger();
  }

  protected recharger(): void {
    this.page = 1;
    this.items.set([]);
    this.charger();
  }

  protected suite(): void {
    // Lines read since then have left the « Non lues » of the server: the next page is counted from those still unread.
    this.page = this.nonLues() ? Math.floor(this.items().filter((n) => !n.readAt).length / NotificationListComponent.PER_PAGE) + 1 : this.page + 1;
    this.charger();
  }

  protected ouvrir(n: AppNotification): void {
    this.lire([n]);
    this.center.openTarget(n);
  }

  /** Unfolding a gathered line shows everything it holds: it is read. */
  protected groupe(l: InfoLigne): void {
    this.lire(l.items);
  }

  protected toutLire(): void {
    this.center.markRead();
    this.items.update((items) => marquerLues(items, null));
  }

  private lire(notifications: AppNotification[]): void {
    const ids = notifications.filter((n) => !n.readAt).map((n) => n.id);
    if (ids.length === 0) return;
    this.center.markRead(ids);
    this.items.update((items) => marquerLues(items, ids));
  }

  private charger(): void {
    const demande = ++this.demande;
    this.loading.set(true);
    this.loadError.set(false);
    this.center.list(this.page, NotificationListComponent.PER_PAGE, { unread: this.nonLues(), module: this.module() || null }).subscribe({
      next: (r) => {
        if (demande !== this.demande) return;
        // A notification received meanwhile shifts the pages: the ones already on screen are not added twice.
        const vues = new Set(this.items().map((n) => n.id));
        this.items.update((items) => [...items, ...r.data.filter((n) => !vues.has(n.id))]);
        this.aSuivre.set(r.meta.current_page < r.meta.last_page);
        this.loading.set(false);
      },
      error: () => {
        if (demande !== this.demande) return;
        this.loading.set(false);
        this.loadError.set(true);
      },
    });
  }
}

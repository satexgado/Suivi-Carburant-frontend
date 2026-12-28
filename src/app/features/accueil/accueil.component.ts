import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { BACKOFFICE_NAV_ITEMS } from '../../core/config/nav-items';
import { Permission } from '../../core/models/auth/permission.enum';
import { ActivityLog } from '../../core/models/admin/activity-log.model';
import { AuthService } from '../../core/services/auth.service';
import { NotificationCenterService } from '../../core/services/notification-center.service';
import { FormDraftService } from '../../core/services/form-draft.service';
import { canSeeNavItem } from '../../core/utils/nav-visibility.util';
import { DsCardComponent } from '../../design-system/ui/ds-card/ds-card.component';
import { FcfaPipe } from '../../shared';
import { LoadErrorComponent } from '../../shared/ui/load-error/load-error.component';
import { ActivityLogService } from '../admin/activity-log/data/activity-log.service';
import { DemandeActionsService } from '../ravitaillement/data/demande-actions.service';
import { DemandeCarburantService } from '../ravitaillement/data/demande-carburant.service';
import { DemandesService } from '../achats/demandes/demandes.service';
import { DemandeAction, DemandeActionDrawerComponent } from '../achats/demandes/drawers/demande-action-drawer.component';
import { RattacherDrawerComponent } from '../achats/catalogue/rattacher-drawer/rattacher-drawer.component';
import { actionKind } from '../achats/traitement/traitement.util';
import { DemandeMateriel } from '../../core/models/achats/demande-materiel.model';
import { NomARattacher } from '../../core/models/achats/article.model';
import { PiecesDrawerComponent } from './pieces-drawer.component';
import { CarburantDrawerComponent, CarburantMode } from './carburant-drawer.component';
import { Accueil } from './accueil.model';
import { AccueilService } from './accueil.service';
import { AccueilVue, BrouillonSaisie, TacheLigne, construireVue, dateCourte, ligneDepart, phraseResume } from './accueil.util';

/** The clock of the greeting: « Jeudi 17 décembre ». */
function jourLabel(now: Date): string {
  const s = now.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  return s.charAt(0).toUpperCase() + s.slice(1);
}

const DASHBOARD_LINKS: { route: string; sous: string }[] = [
  { route: '/carburant/tableau-de-bord', sous: 'Dépenses, tendance, anomalies' },
  { route: '/achats/tableau-de-bord', sous: 'Montants engagés, délais, budgets' },
  { route: '/statistiques', sous: 'Rapports enregistrés' },
];

/**
 * « Accueil » — what the signed-in user has to do, one screen: what is addressed to them alone, then the queues they share with
 * their colleagues, oldest first. Every number comes from `GET /api/accueil` (the server decides, by permission, what each user
 * may see); this screen only phrases it. A queue that is empty is a sentence with a check, not a row.
 */
@Component({
  selector: 'app-accueil',
  imports: [RouterLink, DatePipe, NgTemplateOutlet, FcfaPipe, DsCardComponent, LoadErrorComponent, RattacherDrawerComponent, PiecesDrawerComponent, DemandeActionDrawerComponent, CarburantDrawerComponent],
  templateUrl: './accueil.component.html',
  styleUrl: './accueil.component.scss',
})
export class AccueilComponent {
  protected readonly authService = inject(AuthService);
  private readonly service = inject(AccueilService);
  private readonly drafts = inject(FormDraftService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly notifications = inject(NotificationCenterService);
  private readonly demandeService = inject(DemandeCarburantService);
  private readonly demandeActions = inject(DemandeActionsService);
  private readonly activityLog = inject(ActivityLogService);
  private readonly demandesService = inject(DemandesService);

  /** The side panels opened from a line of the page (the work is done here, without changing page). */
  protected readonly rattacherOuvert = signal(false);
  protected readonly piecesOuvertes = signal(false);
  protected readonly carburantOuvert = signal(false);
  protected readonly carburantMode = signal<CarburantMode>('valider');
  protected readonly carburantIds = signal<number[]>([]);
  protected readonly demandeOuverte = signal<DemandeMateriel | null>(null);
  protected readonly demandeAction = signal<DemandeAction | null>(null);
  /** The requests of the queue the panel was opened from (oldest first), and the one on screen. */
  private readonly demandeIds = signal<number[]>([]);
  protected readonly demandePosition = computed(() => {
    const d = this.demandeOuverte();
    const ids = this.demandeIds();
    const index = d ? ids.indexOf(d.id) : -1;
    return index >= 0 ? { index, total: ids.length } : null;
  });

  protected readonly data = signal<Accueil | null>(null);
  protected readonly loading = signal(true);
  protected readonly failed = signal(false);
  protected readonly activite = signal<ActivityLog[]>([]);
  protected readonly redoing = signal(false);
  protected readonly dateCourte = dateCourte;

  protected readonly jour = jourLabel(new Date());
  protected readonly prenom = computed(() => (this.authService.currentUser?.name ?? '').split(' ')[0]);

  protected readonly vue = computed<AccueilVue | null>(() => {
    const d = this.data();
    return d ? construireVue(d, this.brouillon()) : null;
  });
  protected readonly resume = computed(() => {
    const v = this.vue();
    return v ? phraseResume(v) : null;
  });
  protected readonly depart = computed(() => {
    const v = this.vue();
    return v ? ligneDepart(v) : null;
  });

  protected readonly peutDemanderMateriel = this.authService.hasPermission(Permission.MaterielDemander);
  protected readonly peutVoirMonMateriel = this.authService.hasAnyPermission([Permission.MaterielDemander, Permission.MaterielEtat]);
  protected readonly peutSaisir = this.authService.hasPermission(Permission.RavitaillementWrite);
  protected readonly peutVoirHistorique = this.authService.hasAnyPermission([Permission.RavitaillementRead, Permission.RavitaillementValidate]);
  /** The primary button pinned to the bottom of a phone: for whoever has no shared queue (a requester), the most frequent creation. */
  protected readonly boutonFixe = computed(() => {
    const v = this.vue();
    if (!v || v.aDesFiles) return null;
    if (this.peutSaisir) return { label: 'Nouvelle demande de carburant', route: '/saisie' };
    if (this.peutDemanderMateriel) return { label: 'Demander du matériel', route: '/achats/demandes/nouvelle' };
    return null;
  });

  /** The dashboards this user may open (the same gates as the menu). */
  protected readonly tableauxDeBord = BACKOFFICE_NAV_ITEMS.filter((item) => DASHBOARD_LINKS.some((l) => l.route === item.route))
    .filter((item) => canSeeNavItem(item, this.authService))
    .map((item) => ({ ...item, sous: DASHBOARD_LINKS.find((l) => l.route === item.route)!.sous }));

  /** The draft of the Saisie left on this device (read once: it does not change while this page is on screen). */
  private readonly brouillon = signal<BrouillonSaisie | null>(this.lireBrouillon());

  /** `?faire=<line>` (the « À faire » of the notifications): that line opens as if its button had been pressed, once the page is loaded. */
  private aFaire: string | null = null;

  constructor() {
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      this.aFaire = params.get('faire');
      if (this.data()) this.faireDemandee();
    });
    this.charger();
    if (this.authService.isFullAccess) {
      this.activityLog.list({ per_page: 4 }).subscribe({ next: (r) => this.activite.set(r.data), error: () => this.activite.set([]) });
    }
  }

  protected charger(): void {
    this.loading.set(true);
    this.failed.set(false);
    this.service.load().subscribe({
      next: (data) => {
        // Reloaded because something was just done here: the number on the bell follows.
        if (this.data()) this.notifications.refreshCounts();
        this.data.set(data);
        this.loading.set(false);
        this.faireDemandee();
      },
      error: () => {
        this.failed.set(true);
        this.loading.set(false);
      },
    });
  }

  private faireDemandee(): void {
    const id = this.aFaire;
    if (!id) return;
    this.aFaire = null;
    // Taken off the address: a reload or « back » must not open the panel again.
    void this.router.navigate([], { relativeTo: this.route, queryParams: {}, replaceUrl: true }).then(() => {
      const v = this.vue();
      const ligne = v ? [...v.pourVous, ...v.files].find((l) => l.id === id) : undefined;
      if (ligne) this.agir(ligne);
    });
  }

  /** « Refaire » needs the whole rejected request (plate, driver, place…): it is read once, then the Saisie opens with it. */
  protected agir(ligne: TacheLigne): void {
    switch (ligne.action.kind) {
      case 'rattacher':
        this.rattacherOuvert.set(true);
        return;
      case 'pieces':
        this.piecesOuvertes.set(true);
        return;
      case 'carburant':
        if (this.ouvrirCarburant(ligne)) return;
        break;
      case 'demande':
        if (ligne.cible !== undefined) {
          this.demandeIds.set(ligne.cibles ?? [ligne.cible]);
          this.ouvrirDemande(ligne.cible, ligne.action.route);
          return;
        }
        break;
      case 'refaire':
        if (ligne.cible !== undefined) {
          this.refaire(ligne.cible);
          return;
        }
        break;
    }
    void this.router.navigateByUrl(ligne.action.route);
  }

  /**
   * The fuel queues open in the dossier panel — when this user may read a fuel request at all (`GET /demandes-carburant/{id}`: read or validate; the ones to
   * regularise are also open to who can create the missing record). Otherwise the page of the queue opens instead, never a refused request.
   */
  private ouvrirCarburant(ligne: TacheLigne): boolean {
    const ids = ligne.cibles ?? [];
    const mode: CarburantMode = ligne.id === 'carburant_a_valider' ? 'valider' : ligne.id === 'anomalies_hautes' ? 'anomalies' : 'regulariser';
    const peutLire = this.authService.hasAnyPermission([Permission.RavitaillementRead, Permission.RavitaillementValidate]);
    if (ids.length === 0 || (mode !== 'regulariser' && !peutLire)) return false;
    this.carburantIds.set(ids);
    this.carburantMode.set(mode);
    this.carburantOuvert.set(true);
    return true;
  }

  /** The oldest request of a queue opens in the panel of the step it is at; when this user has no step on it, its page opens instead. */
  private ouvrirDemande(id: number, repli: string): void {
    this.redoing.set(true);
    this.demandesService.get(id).subscribe({
      next: (demande) => {
        this.redoing.set(false);
        const action = this.actionDe(demande);
        if (!action) {
          void this.router.navigateByUrl(`/achats/demandes/${demande.id}`);
          return;
        }
        this.demandeOuverte.set(demande);
        this.demandeAction.set(action);
      },
      error: () => {
        this.redoing.set(false);
        void this.router.navigateByUrl(repli);
      },
    });
  }

  /** A decision was taken in the panel: that request leaves the walk and the one that follows opens (the previous one when it was the last). */
  protected decidee(demande: DemandeMateriel): void {
    const ids = this.demandeIds();
    const index = ids.indexOf(demande.id);
    const restantes = ids.filter((id) => id !== demande.id);
    this.demandeIds.set(restantes);
    this.ouvrirSuivante(index < 0 ? 0 : index);
  }

  /** Opens the request at `index` in the walk; those this user can no longer act on leave it, and the panel closes when none is left. */
  private ouvrirSuivante(index: number): void {
    const ids = this.demandeIds();
    const cible = ids[Math.min(index, ids.length - 1)];
    if (cible === undefined) {
      this.fermerDemande();
      return;
    }
    this.demandesService.get(cible).subscribe({
      next: (demande) => {
        // The user shut the panel while the next one was loading.
        if (!this.demandeOuverte()) return;
        const action = this.actionDe(demande);
        if (!action) {
          this.demandeIds.update((all) => all.filter((id) => id !== cible));
          this.ouvrirSuivante(index);
          return;
        }
        this.demandeOuverte.set(demande);
        this.demandeAction.set(action);
      },
      error: () => this.fermerDemande(),
    });
  }

  /** Previous / next in the queue: the neighbour opens at the step it is at (its own action), the panel stays open. */
  protected voisine(sens: -1 | 1): void {
    const d = this.demandeOuverte();
    const ids = this.demandeIds();
    const cible = d ? ids[ids.indexOf(d.id) + sens] : undefined;
    if (cible === undefined) return;
    this.demandesService.get(cible).subscribe({
      next: (demande) => {
        const action = this.actionDe(demande);
        if (!action) {
          // Nothing for this user on that one any more (another person took it): it leaves the walk.
          this.demandeIds.update((all) => all.filter((id) => id !== cible));
          this.voisine(sens);
          return;
        }
        this.demandeOuverte.set(demande);
        this.demandeAction.set(action);
      },
      error: () => undefined,
    });
  }

  private actionDe(demande: DemandeMateriel): DemandeAction | null {
    switch (actionKind(demande)) {
      case 'estimer':
        return 'estimation';
      case 'besoin':
        return 'besoin';
      case 'prix':
        return 'prix';
      case 'commande':
        return 'prix-reels';
      case 'livraison':
        return 'livraison';
      default:
        return null;
    }
  }

  protected fermerDemande(): void {
    this.demandeAction.set(null);
    this.demandeOuverte.set(null);
  }

  /** « Créer l'article » belongs to the catalogue (its form): it opens there on this name. */
  protected creerArticle(nom: NomARattacher): void {
    this.rattacherOuvert.set(false);
    void this.router.navigate(['/admin/achats-catalogue'], { state: { creer: nom } });
  }

  private refaire(id: number): void {
    this.redoing.set(true);
    this.demandeService.get(id).subscribe({
      next: (demande) => {
        this.redoing.set(false);
        this.demandeActions.redo(demande);
      },
      error: () => this.redoing.set(false),
    });
  }

  protected modifier(id: number): void {
    this.demandeActions.edit({ id });
  }

  private lireBrouillon(): BrouillonSaisie | null {
    if (!this.authService.hasPermission(Permission.RavitaillementWrite)) return null;
    const draft = this.drafts.peek('saisie-form');
    if (!draft) return null;
    const value = (draft.value ?? {}) as Record<string, unknown>;
    const matricule = typeof value['matricule'] === 'string' && value['matricule'].trim() !== '' ? (value['matricule'] as string) : null;
    // A draft with nothing typed in is not worth offering.
    const saisi = matricule !== null || !!value['montant'] || !!value['kmAvant'];

    return saisi ? { matricule, savedAt: draft.savedAt } : null;
  }
}

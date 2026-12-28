import { Component, DestroyRef, HostListener, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subject, interval } from 'rxjs';
import { debounceTime, filter } from 'rxjs/operators';
import { DsBadgeComponent } from '../../design-system/ui/ds-badge/ds-badge.component';
import { ApercuLinkDirective } from '../achats/apercu/apercu-link.directive';
import { ConversationDetail, ConversationListItem, OngletMessagerie, PanneauEquipe, PanneauPersonne, PanneauSujet } from '../../core/models/messagerie.model';
import { MessagerieService } from '../../core/services/messagerie.service';
import { NouvelleDiscussionComponent } from './nouvelle-discussion/nouvelle-discussion.component';
import { ThreadComponent } from './thread/thread.component';
import { ICONES_SUJET, couleurAvatar, heureListe } from './messagerie.util';

const ONGLETS: { id: OngletMessagerie; label: string }[] = [
  { id: 'tout', label: 'Tout' },
  { id: 'personnes', label: 'Personnes' },
  { id: 'equipes', label: 'Équipes' },
  { id: 'sujets', label: 'Sujets' },
];

/** « Messages »: the list of discussions, the open thread, and what the thread is about (3 panes on a computer, one screen at a time on a phone). */
@Component({
  selector: 'app-messagerie-page',
  imports: [FormsModule, RouterLink, DsBadgeComponent, ThreadComponent, NouvelleDiscussionComponent, ApercuLinkDirective],
  templateUrl: './messagerie-page.component.html',
  styleUrl: './messagerie-page.component.scss',
})
export class MessageriePageComponent implements OnInit {
  private readonly service = inject(MessagerieService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly onglets = ONGLETS;
  protected readonly onglet = signal<OngletMessagerie>('tout');
  protected readonly q = signal('');
  protected readonly liste = signal<ConversationListItem[]>([]);
  protected readonly chargement = signal(true);
  protected readonly erreurListe = signal(false);
  protected readonly detail = signal<ConversationDetail | null>(null);
  protected readonly nouvelle = signal(false);
  protected readonly menu = signal(false);

  /** The « ⋯ » menu closes on a click anywhere else and on Escape, like the other menus of the application. */
  @HostListener('document:click', ['$event'])
  protected surClicDocument(event: MouseEvent): void {
    if (this.menu() && !(event.target as Element | null)?.closest('.ms__menu-wrap')) this.menu.set(false);
  }

  @HostListener('document:keydown.escape')
  protected surEchap(): void {
    this.menu.set(false);
  }

  /** The side panel (members, element, common teams) is closed until asked for, like WhatsApp's « Infos du groupe ». */
  protected readonly infos = signal(false);

  protected basculerInfos(): void {
    this.infos.update((v) => !v);
  }

  protected titreInfos(d: ConversationDetail): string {
    return d.conversation.type === 'equipe' ? 'Infos du groupe' : d.conversation.type === 'sujet' || d.conversation.type === 'aide' ? 'Infos de la discussion' : 'Infos du contact';
  }
  private readonly recherche$ = new Subject<void>();

  private readonly params = toSignal(this.route.queryParamMap);
  protected readonly selectionId = computed(() => {
    const c = Number(this.params()?.get('c'));
    return Number.isInteger(c) && c > 0 ? c : null;
  });
  protected readonly pEquipe = computed<PanneauEquipe | null>(() => {
    const p = this.detail()?.panneau;
    return p?.genre === 'equipe' ? p : null;
  });
  protected readonly pSujet = computed<PanneauSujet | null>(() => {
    const p = this.detail()?.panneau;
    return p?.genre === 'sujet' ? p : null;
  });
  protected readonly pPersonne = computed<PanneauPersonne | null>(() => {
    const p = this.detail()?.panneau;
    return p?.genre === 'personne' ? p : null;
  });
  /** Whether « ⋯ » holds something the header does not already offer (the element's sheet, the team's equipment). */
  protected readonly aDesExtras = computed(() => {
    const d = this.detail();
    return !!d && (d.epingle?.type === 'materiel' || !!d.epingle?.route || !!this.pEquipe()?.peutVoirMateriel || !!this.pPersonne()?.peutVoirMateriel);
  });
  protected readonly equipes = computed(() => this.liste().filter((c) => c.type === 'equipe'));

  protected readonly heureListe = heureListe;
  protected readonly couleur = couleurAvatar;
  protected readonly icones = ICONES_SUJET;

  ngOnInit(): void {
    this.charger(true);
    this.recherche$.pipe(debounceTime(250), takeUntilDestroyed(this.destroyRef)).subscribe(() => this.charger(false));
    interval(15_000)
      .pipe(
        filter(() => document.visibilityState === 'visible'),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => this.charger(false));
  }

  protected charger(premier: boolean): void {
    this.service.conversations(this.onglet(), this.q()).subscribe({
      next: (r) => {
        this.liste.set(r.conversations);
        this.chargement.set(false);
        this.erreurListe.set(false);
        // On a computer the first discussion opens by itself; on a phone the list stays the screen.
        if (premier && this.selectionId() === null && !window.matchMedia('(max-width: 760px)').matches && r.conversations[0]) {
          this.ouvrir(r.conversations[0].id, true);
        }
      },
      error: () => {
        this.chargement.set(false);
        if (premier) this.erreurListe.set(true);
      },
    });
  }

  protected choisirOnglet(o: OngletMessagerie): void {
    this.onglet.set(o);
    this.charger(false);
  }

  protected surRecherche(v: string): void {
    this.q.set(v);
    this.recherche$.next();
  }

  protected ouvrir(id: number, remplacer = false): void {
    this.menu.set(false);
    this.detail.set(null);
    void this.router.navigate([], { relativeTo: this.route, queryParams: { c: id }, replaceUrl: remplacer });
  }

  protected retour(): void {
    this.detail.set(null);
    void this.router.navigate([], { relativeTo: this.route, queryParams: {} });
  }

  protected surChargement(d: ConversationDetail): void {
    this.detail.set(d);
    // The thread has marked itself read: the list and the top bar follow.
    this.liste.update((l) => l.map((c) => (c.id === d.conversation.id ? { ...c, nonLus: 0 } : c)));
  }

  protected basculerSourdine(): void {
    const d = this.detail();
    if (!d) return;
    const muet = !d.conversation.muet;
    this.service.sourdine(d.conversation.id, muet).subscribe({
      next: () => {
        this.detail.set({ ...d, conversation: { ...d.conversation, muet } });
        this.liste.update((l) => l.map((c) => (c.id === d.conversation.id ? { ...c, muet } : c)));
        this.service.refreshNonLus();
      },
      error: () => {},
    });
  }

  protected ouverte(id: number): void {
    this.nouvelle.set(false);
    this.charger(false);
    this.ouvrir(id);
  }
}

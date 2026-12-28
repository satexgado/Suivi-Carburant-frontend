import { Component, DestroyRef, ElementRef, HostListener, Injector, afterNextRender, effect, inject, input, output, signal, computed, untracked, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { interval } from 'rxjs';
import { filter } from 'rxjs/operators';
import { DsBadgeComponent } from '../../../design-system/ui/ds-badge/ds-badge.component';
import { Carte, ConversationDetail, FilItem, FilMessage, Personne } from '../../../core/models/messagerie.model';
import { MessagerieService } from '../../../core/services/messagerie.service';
import { ImageLightboxComponent } from '../../../shared/ui/image-lightbox/image-lightbox.component';
import { downloadBlob } from '../../../core/utils/download-blob.util';
import { ApercuLinkDirective } from '../../achats/apercu/apercu-link.directive';
import { ElementPickerComponent } from '../element-picker/element-picker.component';
import { couleurAvatar, fusionnerFil, heure, Ligne, lignesDuFil, segmenter, tailleLisible } from '../messagerie.util';

/**
 * The thread of one discussion: the pinned line (about an element), the messages and the composer.
 * Shared by the Messages page and by the drawer of an element's page; the header and the side panel belong to the host.
 */
@Component({
  selector: 'app-thread',
  imports: [FormsModule, RouterLink, DsBadgeComponent, ElementPickerComponent, ImageLightboxComponent, ApercuLinkDirective],
  templateUrl: './thread.component.html',
  styleUrl: './thread.component.scss',
})
export class ThreadComponent {
  private static readonly POLL_MS = 8_000;

  private readonly service = inject(MessagerieService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);

  readonly conversationId = input<number | null>(null);
  /** In a drawer: no pinned line (the element's own page is behind it). */
  readonly compact = input(false);

  readonly loaded = output<ConversationDetail>();
  readonly sent = output<void>();

  protected readonly detail = signal<ConversationDetail | null>(null);
  protected readonly erreur = signal(false);
  protected readonly envoi = signal(false);
  protected readonly erreurEnvoi = signal<string | null>(null);
  protected readonly texte = signal('');
  protected readonly fichiers = signal<File[]>([]);
  protected readonly cite = signal<Carte | null>(null);
  protected readonly choixLien = signal(false);
  protected readonly suggestions = signal<Personne[]>([]);
  protected readonly mentionsChoisies = signal<Personne[]>([]);

  private readonly zone = viewChild<ElementRef<HTMLElement>>('zone');
  private readonly saisie = viewChild<ElementRef<HTMLTextAreaElement>>('saisie');

  /** Older pages loaded on request; the 8-second refresh only brings the latest page, so they are kept apart and merged. */
  private readonly anciens = signal<FilItem[]>([]);
  private readonly plusAncien = signal<boolean | null>(null);
  protected readonly chargementAnciens = signal(false);
  /** Messages from others that arrived while the reader was away from the bottom (they are not marked read until seen). */
  protected readonly nouveaux = signal(0);
  private nonVu = false;

  protected readonly fil = computed<FilItem[]>(() => {
    return fusionnerFil(this.anciens(), this.detail()?.fil ?? []);
  });
  protected readonly precedents = computed(() => this.plusAncien() ?? this.detail()?.aPrecedents ?? false);
  protected readonly lignes = computed<Ligne[]>(() => lignesDuFil(this.fil()));
  protected readonly noms = computed(() => this.fil().flatMap((i) => (i.kind === 'message' ? i.mentions.map((m) => m.name) : [])));
  /** Whom one may mention here: everybody who reads the discussion except oneself. */
  protected readonly candidats = computed<Personne[]>(() => {
    const p = this.detail()?.panneau;
    if (!p) return [];
    const liste = p.genre === 'equipe' ? p.membres : p.genre === 'sujet' ? p.participants : p.personne ? [p.personne] : [];
    return liste.filter((x) => !x.estMoi);
  });
  protected readonly placeholder = computed(() => {
    const c = this.detail()?.conversation;
    const t = c?.type === 'aide' ? null : c?.titre;
    return t ? `Écrire à ${t}…` : 'Écrire un message…';
  });
  protected readonly peutCiter = computed(() => (this.service.typesElements()?.length ?? 1) > 0);
  protected readonly peutEnvoyer = computed(() => this.texte().trim().length > 0 && !this.envoi());

  protected readonly heure = heure;
  protected readonly couleur = couleurAvatar;
  protected readonly taille = tailleLisible;
  /** Object URLs of the images already fetched (key: attachment id) and the one open in the viewer. */
  protected readonly apercus = signal<Record<number, string>>({});
  protected readonly agrandi = signal<{ src: string; alt: string } | null>(null);
  private readonly demandes = new Set<number>();

  protected chargerApercus(d: ConversationDetail): void {
    for (const item of d.fil) {
      if (item.kind !== 'message') continue;
      for (const f of item.fichiers) {
        if (!f.image || this.demandes.has(f.id)) continue;
        this.demandes.add(f.id);
        this.service.fichier(item.id, f.id).subscribe({
          next: (blob) => this.apercus.update((a) => ({ ...a, [f.id]: URL.createObjectURL(blob) })),
          error: () => this.demandes.delete(f.id),
        });
      }
    }
  }

  /** What a screen reader says for an attached picture: who sent it — a generated file name says nothing. */
  protected texteImage(m: FilMessage): string {
    return m.estMoi ? 'Image jointe par vous' : m.auteur ? `Image jointe par ${m.auteur.name}` : 'Image jointe';
  }

  protected agrandir(f: { id: number }, m: FilMessage): void {
    const src = this.apercus()[f.id];
    if (src) this.agrandi.set({ src, alt: this.texteImage(m) });
  }

  protected telecharger(messageId: number, f: { id: number; nom: string }): void {
    this.service.fichier(messageId, f.id).subscribe((blob) => downloadBlob(blob, f.nom));
  }

  /** The « cite an element » picker closes on a click anywhere else and on Escape, like the other pop-ups. */
  @HostListener('document:click', ['$event'])
  protected surClicDocument(event: MouseEvent): void {
    if (this.choixLien() && !(event.target as Element | null)?.closest('.th__lien, .th__outil--lien')) this.choixLien.set(false);
  }

  @HostListener('document:keydown.escape')
  protected surEchap(): void {
    this.choixLien.set(false);
  }

  constructor() {
    this.service.chargerTypesElements();
    this.destroyRef.onDestroy(() => Object.values(this.apercus()).forEach((u) => URL.revokeObjectURL(u)));
    effect(() => {
      const id = this.conversationId();
      untracked(() => {
        this.detail.set(null);
        this.anciens.set([]);
        this.plusAncien.set(null);
        this.nouveaux.set(0);
        this.nonVu = false;
        this.erreur.set(false);
        this.texte.set('');
        this.fichiers.set([]);
        this.cite.set(null);
        this.mentionsChoisies.set([]);
        this.suggestions.set([]);
        this.choixLien.set(false);
        if (id !== null) this.charger(id, true);
      });
    });
    interval(ThreadComponent.POLL_MS)
      .pipe(
        filter(() => document.visibilityState === 'visible' && this.conversationId() !== null),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => this.charger(this.conversationId()!, false));
  }

  /** Whether the reader is at (or within a few lines of) the bottom of the thread. */
  private procheDuBas(): boolean {
    const el = this.zone()?.nativeElement;
    return !el || el.scrollHeight - el.scrollTop - el.clientHeight < 80;
  }

  private marquerLu(id: number): void {
    this.service.marquerLu(id).subscribe({ next: () => this.service.refreshNonLus(), error: () => {} });
  }

  /** `forcer`: the reader just sent a message, so the thread follows it whatever the scroll position. */
  private charger(id: number, premier: boolean, forcer = false): void {
    this.service.detail(id).subscribe({
      next: (d) => {
        if (this.conversationId() !== id) return;
        const avant = this.fil();
        const dernierConnu = avant.reduce((m, i) => (i.kind === 'message' && i.id > m ? i.id : m), 0);
        const suivre = premier || forcer || this.procheDuBas();
        this.detail.set(d);
        this.chargerApercus(d);
        this.loaded.emit(d);
        if (suivre) {
          this.nouveaux.set(0);
          this.nonVu = false;
          // The window is capped (one in, one out): compare the end of the thread, not its length.
          const fin = (f: FilItem[]) => (f.length ? f[f.length - 1].kind + f[f.length - 1].id : '');
          if (premier || fin(avant) !== fin(this.fil())) this.versLeBas();
        } else {
          // Reading higher up: do not move the thread, say what arrived, and leave it unread until it is seen.
          const arrives = d.fil.filter((i) => i.kind === 'message' && !i.estMoi && i.id > dernierConnu).length;
          if (arrives > 0) {
            this.nouveaux.update((n) => n + arrives);
            this.nonVu = true;
          }
        }
        if (!this.nonVu) this.marquerLu(id);
      },
      error: () => {
        if (premier) this.erreur.set(true);
      },
    });
  }

  /** Loads the page of messages older than the oldest one shown, and keeps the reader on the line they were reading. */
  protected afficherPrecedents(): void {
    const id = this.conversationId();
    const plusAnciens = this.fil().find((i) => i.kind === 'message');
    if (id === null || !plusAnciens || this.chargementAnciens()) return;
    this.chargementAnciens.set(true);
    this.service.detail(id, plusAnciens.id).subscribe({
      next: (d) => {
        if (this.conversationId() !== id) return;
        const el = this.zone()?.nativeElement;
        // The line being read stays where it is on screen once the older ones are inserted above it.
        const ancre = el?.querySelector('.th__msg');
        const haut = ancre?.getBoundingClientRect().top ?? 0;
        this.anciens.update((a) => [...d.fil, ...a]);
        this.plusAncien.set(d.aPrecedents);
        this.chargerApercus(d);
        this.chargementAnciens.set(false);
        setTimeout(() => {
          if (el && ancre) el.scrollTop += ancre.getBoundingClientRect().top - haut;
        });
      },
      error: () => this.chargementAnciens.set(false),
    });
  }

  /** Reaching the bottom reads what arrived meanwhile. */
  protected surDefilement(): void {
    if (this.nonVu && this.procheDuBas()) this.aToutVu();
  }

  protected allerAuxNouveaux(): void {
    this.versLeBas();
    this.aToutVu();
  }

  private aToutVu(): void {
    const id = this.conversationId();
    this.nouveaux.set(0);
    this.nonVu = false;
    if (id !== null) this.marquerLu(id);
  }

  protected recharger(): void {
    const id = this.conversationId();
    if (id !== null) {
      this.erreur.set(false);
      this.charger(id, true);
    }
  }

  /** After the next render, so the message that just arrived is counted in the height; instant, as a smooth scroll aims at a stale height. */
  private versLeBas(): void {
    afterNextRender(
      () => {
        const el = this.zone()?.nativeElement;
        if (el) el.scrollTop = el.scrollHeight;
      },
      { injector: this.injector },
    );
  }

  protected segments(m: FilMessage) {
    return segmenter(m.corps, m.mentions.map((x) => x.name));
  }

  // ───── composer ─────

  protected surSaisie(valeur: string): void {
    this.texte.set(valeur);
    const el = this.saisie()?.nativeElement;
    const avant = valeur.slice(0, el?.selectionStart ?? valeur.length);
    const m = /(?:^|\s)@([^\s@]*)$/.exec(avant);
    if (!m) {
      this.suggestions.set([]);
      return;
    }
    const motif = m[1].toLowerCase();
    this.suggestions.set(this.candidats().filter((p) => p.name.toLowerCase().includes(motif)).slice(0, 6));
  }

  protected insererArobase(): void {
    const el = this.saisie()?.nativeElement;
    if (!el) return;
    const v = this.texte();
    const sep = v === '' || /\s$/.test(v) ? '' : ' ';
    this.texte.set(v + sep + '@');
    el.focus();
    setTimeout(() => this.surSaisie(this.texte()));
  }

  protected choisirMention(p: Personne): void {
    const v = this.texte().replace(/@([^\s@]*)$/, '@' + p.name + ' ');
    this.texte.set(v);
    this.mentionsChoisies.update((l) => (l.some((x) => x.id === p.id) ? l : [...l, p]));
    this.suggestions.set([]);
    this.saisie()?.nativeElement.focus();
  }

  protected touche(event: KeyboardEvent): void {
    if (event.key === 'Escape' && this.suggestions().length) {
      this.suggestions.set([]);
      event.stopPropagation();
      return;
    }
    if (event.key === 'Enter' && this.suggestions().length) {
      event.preventDefault();
      this.choisirMention(this.suggestions()[0]);
      return;
    }
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      this.envoyer();
    }
  }

  protected ajouterFichiers(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.fichiers.update((l) => [...l, ...Array.from(input.files ?? [])].slice(0, 5));
    input.value = '';
  }

  protected retirerFichier(i: number): void {
    this.fichiers.update((l) => l.filter((_, k) => k !== i));
  }

  protected citer(carte: Carte): void {
    this.cite.set(carte);
    this.choixLien.set(false);
  }

  protected envoyer(): void {
    const id = this.conversationId();
    const corps = this.texte().trim();
    if (id === null || !corps || this.envoi()) return;
    this.envoi.set(true);
    this.erreurEnvoi.set(null);
    const cite = this.cite();
    this.service
      .envoyer(id, corps, this.mentionsChoisies().map((p) => p.id), cite ? { type: cite.type, id: cite.id } : null, this.fichiers())
      .subscribe({
        next: () => {
          this.texte.set('');
          this.fichiers.set([]);
          this.cite.set(null);
          this.mentionsChoisies.set([]);
          this.envoi.set(false);
          this.sent.emit();
          this.charger(id, false, true);
          setTimeout(() => this.versLeBas(), 150);
        },
        error: () => {
          this.envoi.set(false);
          this.erreurEnvoi.set('Le message n’est pas parti. Vérifiez votre connexion et réessayez : ce que vous avez écrit est conservé.');
        },
      });
  }
}

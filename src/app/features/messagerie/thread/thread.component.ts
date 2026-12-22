import { Component, DestroyRef, ElementRef, HostListener, effect, inject, input, output, signal, computed, untracked, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { interval } from 'rxjs';
import { filter } from 'rxjs/operators';
import { DsBadgeComponent } from '../../../design-system/ui/ds-badge/ds-badge.component';
import { Carte, ConversationDetail, FilMessage, Personne } from '../../../core/models/messagerie.model';
import { MessagerieService } from '../../../core/services/messagerie.service';
import { ImageLightboxComponent } from '../../../shared/ui/image-lightbox/image-lightbox.component';
import { downloadBlob } from '../../../core/utils/download-blob.util';
import { ApercuLinkDirective } from '../../achats/apercu/apercu-link.directive';
import { ElementPickerComponent } from '../element-picker/element-picker.component';
import { couleurAvatar, heure, Ligne, lignesDuFil, segmenter, tailleLisible } from '../messagerie.util';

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

  protected readonly lignes = computed<Ligne[]>(() => lignesDuFil(this.detail()?.fil ?? []));
  protected readonly noms = computed(() => this.detail()?.fil.flatMap((i) => (i.kind === 'message' ? i.mentions.map((m) => m.name) : [])) ?? []);
  /** Whom one may mention here: everybody who reads the discussion except oneself. */
  protected readonly candidats = computed<Personne[]>(() => {
    const p = this.detail()?.panneau;
    if (!p) return [];
    const liste = p.genre === 'equipe' ? p.membres : p.genre === 'sujet' ? p.participants : p.personne ? [p.personne] : [];
    return liste.filter((x) => !x.estMoi);
  });
  protected readonly placeholder = computed(() => {
    const t = this.detail()?.conversation.titre;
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

  protected agrandir(f: { id: number; nom: string }): void {
    const src = this.apercus()[f.id];
    if (src) this.agrandi.set({ src, alt: f.nom });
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

  private charger(id: number, premier: boolean): void {
    this.service.detail(id).subscribe({
      next: (d) => {
        if (this.conversationId() !== id) return;
        const ancien = this.detail()?.fil.length ?? 0;
        this.detail.set(d);
        this.chargerApercus(d);
        this.loaded.emit(d);
        if (premier || d.fil.length !== ancien) setTimeout(() => this.versLeBas(premier ? 'auto' : 'smooth'));
        this.service.marquerLu(id).subscribe({ next: () => this.service.refreshNonLus(), error: () => {} });
      },
      error: () => {
        if (premier) this.erreur.set(true);
      },
    });
  }

  protected recharger(): void {
    const id = this.conversationId();
    if (id !== null) {
      this.erreur.set(false);
      this.charger(id, true);
    }
  }

  private versLeBas(comportement: ScrollBehavior): void {
    const el = this.zone()?.nativeElement;
    el?.scrollTo({ top: el.scrollHeight, behavior: comportement });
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
          this.charger(id, false);
          setTimeout(() => this.versLeBas('smooth'), 150);
        },
        error: () => {
          this.envoi.set(false);
          this.erreurEnvoi.set('Le message n’est pas parti. Vérifiez votre connexion et réessayez : ce que vous avez écrit est conservé.');
        },
      });
  }
}

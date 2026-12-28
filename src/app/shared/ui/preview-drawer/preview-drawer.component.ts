import { Component, DestroyRef, ElementRef, HostListener, booleanAttribute, effect, inject, input, output, untracked } from '@angular/core';
import { CdkTrapFocus } from '@angular/cdk/a11y';
import { ConfirmDialogService } from '../confirm-dialog/confirm-dialog.service';

/** Panels open at once: the page behind stays still (no second scrollbar) until the last one closes. */
let panneauxOuverts = 0;
const verrouillerPage = (verrouiller: boolean): void => {
  panneauxOuverts = Math.max(0, panneauxOuverts + (verrouiller ? 1 : -1));
  document.documentElement.classList.toggle('scroll-locked', panneauxOuverts > 0);
};

/**
 * Generic slide-over panel — backdrop + panel sliding in from the right,
 * closable via the × button, a backdrop click, or Escape. The caller
 * supplies the body via <ng-content>; this shell only owns the title,
 * close affordance, and open/close mechanics, so it's reusable for any
 * "quick preview without navigating away" need, not just dossier
 * assignments.
 */
@Component({
  selector: 'app-preview-drawer',
  standalone: true,
  imports: [CdkTrapFocus],
  templateUrl: './preview-drawer.component.html',
  styleUrl: './preview-drawer.component.scss',
})
export class PreviewDrawerComponent {
  readonly open = input(false);
  readonly title = input('');
  /** Wider panel with an unpadded body, for content that brings its own padding (e.g. a full dossier). */
  readonly wide = input(false);
  /** The body neither pads nor scrolls: the content lays out its own regions (a list that scrolls, a form and a footer that stay in view). */
  readonly fill = input(false);

  /** A small line above the title. */
  readonly eyebrow = input('');
  /** On a phone the panel rises from the bottom and leaves the screen it is about visible above it. */
  readonly sheet = input(false, { transform: booleanAttribute });

  /** For a form: what was typed is not thrown away by a click beside the panel, and × or Escape ask first. */
  readonly guard = input(false, { transform: booleanAttribute });

  readonly closed = output<void>();

  private readonly host: ElementRef<HTMLElement> = inject(ElementRef);
  private readonly confirmation = inject(ConfirmDialogService);
  private readonly touched = new Set<HTMLInputElement>();
  /** Panels opened from inside this one: what is typed in them is lost with this one. */
  private readonly parent = inject(PreviewDrawerComponent, { optional: true, skipSelf: true });
  private readonly enfants = new Set<PreviewDrawerComponent>();
  private verrouille = false;

  /** Locks (or frees) the page behind once per panel, whatever the number of times it is told. */
  private verrouillage(ouvert: boolean): boolean {
    if (ouvert !== this.verrouille) verrouillerPage(ouvert);
    return ouvert;
  }

  constructor() {
    this.parent?.enfants.add(this);
    inject(DestroyRef).onDestroy(() => {
      this.parent?.enfants.delete(this);
      this.verrouille = this.verrouillage(false);
    });
    effect(() => {
      const ouvert = this.open();
      untracked(() => (this.verrouille = this.verrouillage(ouvert)));
    });
    // A panel that closes (or shows something else) starts again from nothing typed.
    effect(() => {
      this.open();
      this.title();
      this.touched.clear();
    });
  }

  protected noter(event: Event): void {
    const field = event.target as HTMLInputElement;
    // A field of a panel opened on top of this one belongs to that one; a search box is not an entry.
    if (field.type !== 'search' && field.closest('.preview-drawer__panel') === this.panel()) this.touched.add(field);
  }

  /** Something is typed here or in a panel on top: for whatever would close this one from outside (the browser's « back »). */
  aSaisie(): boolean {
    return (this.open() && this.saisieEnCours()) || [...this.enfants].some((e) => e.aSaisie());
  }

  /** The person agreed to lose what was typed. */
  oublier(): void {
    this.touched.clear();
    this.enfants.forEach((e) => e.oublier());
  }

  private saisieEnCours(): boolean {
    return this.guard() && [...this.touched].some((f) => f.isConnected && (['checkbox', 'radio', 'file'].includes(f.type) || f.value !== ''));
  }

  protected onBackdrop(): void {
    if (!this.saisieEnCours()) this.close();
  }

  protected close(): void {
    if (!this.saisieEnCours()) {
      this.closed.emit();
      return;
    }
    this.confirmation
      .confirm({ title: 'Abandonner la saisie ?', message: 'Ce que vous avez saisi dans ce panneau sera perdu.', confirmLabel: 'Abandonner', cancelLabel: 'Continuer la saisie', danger: true })
      .subscribe((oui) => {
        if (oui) this.closed.emit();
      });
  }

  private panel(): Element | null {
    return this.host.nativeElement.querySelector(':scope > .preview-drawer__panel');
  }

  /** Escape closes one thing at a time: an open list, menu, image or question first, then the panel on top. */
  @HostListener('document:keydown.escape', ['$event'])
  protected onEscape(event?: Event): void {
    if (!this.open() || event?.defaultPrevented) return;
    const panel = this.panel();
    if (panel?.querySelector('.filters__panel:not(.filters__panel--hidden)') || document.querySelector('.confirm-dialog__panel, .image-lightbox__panel')) return;
    const panels = document.querySelectorAll('.preview-drawer__panel');
    if (panels.length < 2 || panels[panels.length - 1] === panel) this.close();
  }
}

import { Component, ElementRef, HostListener, inject, input, output } from '@angular/core';
import { CdkTrapFocus } from '@angular/cdk/a11y';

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

  readonly closed = output<void>();

  private readonly host: ElementRef<HTMLElement> = inject(ElementRef);

  protected close(): void {
    this.closed.emit();
  }

  @HostListener('document:keydown.escape')
  protected onEscape(): void {
    // Panels can be stacked (a code opened from a panel): only the last one in the page answers.
    const panels = document.querySelectorAll('.preview-drawer__panel');
    const mine = this.host.nativeElement.querySelector(':scope > .preview-drawer__panel');
    if (this.open() && (panels.length < 2 || panels[panels.length - 1] === mine)) {
      this.close();
    }
  }
}

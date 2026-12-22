import { Component, HostListener, booleanAttribute, input, output } from '@angular/core';
import { CdkTrapFocus } from '@angular/cdk/a11y';

/** Generic large centered modal — same backdrop/panel/CdkTrapFocus/Escape pattern already used by
 * PreviewDrawerComponent (side drawer) and ConfirmDialogComponent (small centered dialog), sized
 * for content that needs real width (e.g. a multi-step wizard), owned by whichever screen opens
 * it (no global service). */
@Component({
  selector: 'app-modal-shell',
  standalone: true,
  imports: [CdkTrapFocus],
  templateUrl: './modal-shell.component.html',
  styleUrl: './modal-shell.component.scss',
})
export class ModalShellComponent {
  readonly open = input(false);
  readonly title = input('');
  /** A compact dialog sized to its content (a short form) instead of the wide work area. */
  readonly compact = input(false, { transform: booleanAttribute });

  readonly closed = output<void>();

  protected close(): void {
    this.closed.emit();
  }

  @HostListener('document:keydown.escape')
  protected onEscape(): void {
    if (this.open()) this.close();
  }
}

import { Component, ElementRef, HostListener, inject, input, signal } from '@angular/core';

/**
 * Generic action-menu trigger + panel — generalizes the hand-rolled
 * "signal open + HostListener(document:click) + position:absolute panel"
 * idiom already used independently by export-menu, notifications-bell,
 * global-search and ds-searchable-select. Panel content is projected
 * (not data-driven) so each screen keeps full control over routerLink
 * targets and per-item permission guards — see .ds-dropdown-menu__item(--danger)
 * and .ds-dropdown-menu__divider in styles/_primitives.scss.
 */
@Component({
  selector: 'ds-dropdown-menu',
  standalone: true,
  templateUrl: './ds-dropdown-menu.component.html',
  styleUrl: './ds-dropdown-menu.component.scss',
})
export class DsDropdownMenuComponent {
  private readonly elementRef = inject(ElementRef);

  readonly ariaLabel = input.required<string>();
  readonly variant = input<'kebab' | 'labeled'>('kebab');
  readonly label = input('Actions');
  readonly align = input<'start' | 'end'>('end');
  readonly disabled = input(false);

  protected readonly open = signal(false);

  protected toggle(): void {
    if (this.disabled()) return;
    this.open.set(!this.open());
  }

  protected close(): void {
    this.open.set(false);
  }

  @HostListener('document:click', ['$event'])
  protected onDocumentClick(event: MouseEvent): void {
    if (this.open() && !this.elementRef.nativeElement.contains(event.target)) {
      this.open.set(false);
    }
  }

  @HostListener('document:keydown.escape')
  protected onEscape(): void {
    this.open.set(false);
  }
}

import { Component, ElementRef, HostListener, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

/**
 * Single reusable "?" affordance for contextual help — same open/close-on-outside-click
 * shape as export-menu.component.ts / chart-renderer's chart-type-dropdown, so every
 * popover in the app behaves identically. Drop next to any label/section that could
 * confuse a first-time user; optionally deep-links to a Help Center chapter.
 */
@Component({
  selector: 'app-help-tooltip',
  imports: [RouterLink],
  templateUrl: './help-tooltip.component.html',
  styleUrl: './help-tooltip.component.scss',
})
export class HelpTooltipComponent {
  private static nextId = 0;

  private readonly elementRef = inject(ElementRef);

  /** Unique per instance so `aria-describedby` on the trigger can target this instance's panel, not just any one on the page. */
  protected readonly panelId = `help-tooltip-panel-${HelpTooltipComponent.nextId++}`;

  readonly text = input.required<string>();
  /** Help-center chapter id (see help-chapters.ts) for an optional "En savoir plus" link. */
  readonly chapterId = input<string>();
  readonly label = input('Aide');
  /** Help center route — backoffice screens use the default, portal screens pass '/portal/aide'. */
  readonly basePath = input('/aide');

  protected readonly open = signal(false);
  /** Host-relative `left` offset (px) for the panel, clamped so it never crosses either
   * viewport edge — see recomputePosition(). Null until first computed (panel closed). */
  protected readonly panelLeft = signal<number | null>(null);
  /** Whether the panel opens below (default) or above the trigger — see recomputePosition(). */
  protected readonly panelPlacement = signal<'below' | 'above'>('below');

  private static readonly PANEL_WIDTH = 240;
  /** Rough upper bound, not a measured value (same pragmatic estimate as PANEL_WIDTH) — enough
   * for ~4 lines of text plus the optional "En savoir plus" link, to decide whether the panel
   * should flip above the trigger instead of opening below into too little space. */
  private static readonly PANEL_MAX_HEIGHT = 140;
  private static readonly VIEWPORT_MARGIN = 12;

  protected toggle(): void {
    this.open.update((v) => !v);
    if (this.open()) {
      this.recomputePosition();
    }
  }

  protected close(): void {
    this.open.set(false);
  }

  @HostListener('document:click', ['$event.target'])
  protected onDocumentClick(target: EventTarget | null): void {
    if (this.open() && target instanceof Node && !this.elementRef.nativeElement.contains(target)) {
      this.close();
    }
  }

  @HostListener('document:keydown.escape')
  protected onEscape(): void {
    this.close();
  }

  @HostListener('window:resize')
  protected onResize(): void {
    if (this.open()) {
      this.recomputePosition();
    }
  }

  /** The panel is `position: absolute` anchored to this host (small "?" icon), which by
   * default opens flush-left (`left: 0`) — fine until the host sits near the right edge of
   * a narrow container (e.g. a 420px drawer), where a 240px panel would overflow past the
   * viewport. Same clamp-math approach as onboarding-tour.component.ts's popoverLeft(). */
  private recomputePosition(): void {
    const hostRect = this.elementRef.nativeElement.getBoundingClientRect();
    const idealViewportLeft = hostRect.left;
    const minViewportLeft = HelpTooltipComponent.VIEWPORT_MARGIN;
    const maxViewportLeft = window.innerWidth - HelpTooltipComponent.PANEL_WIDTH - HelpTooltipComponent.VIEWPORT_MARGIN;
    const clampedViewportLeft = Math.min(Math.max(idealViewportLeft, minViewportLeft), maxViewportLeft);
    this.panelLeft.set(clampedViewportLeft - hostRect.left);

    const spaceBelow = window.innerHeight - hostRect.bottom;
    this.panelPlacement.set(
      spaceBelow < HelpTooltipComponent.PANEL_MAX_HEIGHT + HelpTooltipComponent.VIEWPORT_MARGIN ? 'above' : 'below'
    );
  }
}

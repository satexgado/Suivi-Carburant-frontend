import { Component, DestroyRef, HostListener, OnInit, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationCancel, NavigationEnd, NavigationError, Router } from '@angular/router';
import { fromEvent } from 'rxjs';
import { filter } from 'rxjs/operators';
import { CdkTrapFocus } from '@angular/cdk/a11y';
import { AuthService } from '../../../core/services/auth.service';
import { OnboardingService } from '../../../core/services/onboarding.service';
import { OnboardingStep, TooltipPlacement } from '../../../core/config/onboarding-steps';

const HIGHLIGHT_CLASS = 'onboarding-tour__highlight';
const MAX_LOCATE_ATTEMPTS = 20;
const LOCATE_RETRY_MS = 100;
const POPOVER_WIDTH = 300;
/** Rough upper bound, not a measured value (same pragmatic estimate as HelpTooltipComponent.PANEL_MAX_HEIGHT) —
 * generous enough for this popover's title + body + action buttons, to decide whether it should flip to the
 * opposite side instead of opening into too little space. */
const POPOVER_MAX_HEIGHT_ESTIMATE = 220;
const VIEWPORT_MARGIN = 12;
const BUSY_CHECK_MS = 300;

/** Something is being done on the screen: a panel or a window is open, a field has the focus, a form has been changed. */
function userBusy(): boolean {
  const actif = document.activeElement;
  return !!document.querySelector('.overlay-backdrop, form.ng-dirty') || (!!actif && actif.matches('input, textarea, select') && !actif.closest('.onboarding-tour__popover'));
}

/**
 * Sequential popover tour — mounted once per shell (BackofficeShellComponent /
 * PortalShellComponent), gated on `!onboardingService.tourCompleted()`. Steps can span
 * multiple routes (see OnboardingStep.route); the tour navigates there and polls for the
 * target element, since a lazy-loaded route's content isn't in the DOM the instant
 * navigation resolves. A step whose target never appears (wrong permission, slow render)
 * is skipped rather than blocking the tour.
 */
@Component({
  selector: 'app-onboarding-tour',
  imports: [CdkTrapFocus],
  templateUrl: './onboarding-tour.component.html',
  styleUrl: './onboarding-tour.component.scss',
})
export class OnboardingTourComponent implements OnInit {
  private readonly router = inject(Router);
  private readonly authService = inject(AuthService);
  private readonly onboardingService = inject(OnboardingService);
  private readonly destroyRef = inject(DestroyRef);

  readonly steps = input.required<OnboardingStep[]>();

  protected readonly visibleSteps = computed(() =>
    this.steps().filter(
      (step) =>
        (!step.permissions?.length || this.authService.hasAnyPermission(step.permissions)) &&
        (!step.requiresFullAccess || this.authService.isFullAccess)
    )
  );

  protected readonly currentIndex = signal(0);
  protected readonly currentStep = computed<OnboardingStep | null>(() => this.visibleSteps()[this.currentIndex()] ?? null);
  protected readonly targetRect = signal<DOMRect | null>(null);
  protected readonly ready = signal(false);
  /** The tour steps aside while the user is doing something, and comes back afterwards: it never covers an action. */
  protected readonly deferred = signal(userBusy());

  private currentTarget: Element | null = null;
  private locateTimer: ReturnType<typeof setTimeout> | null = null;
  /** True while a navigateByUrl() call we triggered ourselves (in locateCurrentTarget) is in
   * flight — lets the NavigationEnd handler below tell "the tour moved the user" apart from
   * "the user moved themselves" without a wall of route-comparison logic. */
  private isSelfNavigating = false;
  /** Watches the located target (own size changes) and document.body (a proxy for a sibling —
   * e.g. an async report widget above it — shifting the target's position without resizing the
   * target itself) so targetRect gets refreshed after layout settles, not just at the instant
   * the target was first found. */
  private resizeObserver: ResizeObserver | null = null;

  ngOnInit(): void {
    this.locateInitialTarget();

    // Panels and typing are DOM facts no signal announces: looked at a few times a second while the tour is on.
    const watch = setInterval(() => this.deferred.set(userBusy()), BUSY_CHECK_MS);
    this.destroyRef.onDestroy(() => clearInterval(watch));

    this.router.events
      .pipe(
        filter(
          (e): e is NavigationEnd | NavigationCancel | NavigationError =>
            e instanceof NavigationEnd || e instanceof NavigationCancel || e instanceof NavigationError
        ),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe((event) => {
        if (this.isSelfNavigating) {
          this.isSelfNavigating = false;
          return;
        }
        if (event instanceof NavigationEnd) {
          this.handleExternalNavigation();
        }
      });

    // position: fixed means the popover doesn't move with the page — without this it drifts
    // away from its target as soon as the user scrolls. capture: true because 'scroll' doesn't
    // bubble, which also covers scrollable ancestors without enumerating them.
    fromEvent(window, 'scroll', { capture: true, passive: true })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.syncTargetRect());

    this.destroyRef.onDestroy(() => this.resizeObserver?.disconnect());
  }

  /** The user navigated on their own (sidebar click, browser back/forward, typed URL — not a
   * click inside this tour). Re-locate the current step's target on the new page: shell-level
   * targets (sidebar, search, help link) are visible on every route and just get repositioned;
   * anything route-specific won't be found, and rather than forcing the user back to where the
   * tour expects them (surprising and unwanted), the tour closes itself, same as "Passer". */
  private handleExternalNavigation(): void {
    const step = this.currentStep();
    if (!step) {
      return;
    }
    this.clearHighlight();
    this.ready.set(false);
    // Deferred: RouterOutlet hasn't necessarily swapped views yet at the moment NavigationEnd
    // fires — querying synchronously here can transiently still match the page being left,
    // latching onto a node that's about to be destroyed. A tick is enough to let the swap land.
    setTimeout(() => this.pollForTarget(step.targetSelector, 0, () => this.finish()), 0);
  }

  protected next(): void {
    this.clearHighlight();
    if (this.currentIndex() + 1 < this.visibleSteps().length) {
      this.currentIndex.update((i) => i + 1);
      this.locateCurrentTarget();
    } else {
      this.finish();
    }
  }

  protected skip(): void {
    this.finish();
  }

  @HostListener('document:keydown.escape')
  protected onEscape(): void {
    // An Escape meant for an open panel does not dismiss the tour for good.
    if (this.currentStep() && !this.deferred() && !userBusy()) {
      this.skip();
    }
  }

  private finish(): void {
    this.clearHighlight();
    this.ready.set(false);
    this.onboardingService.complete().subscribe();
  }

  /** Called on "Suivant" (next()) — forcing navigation here is a direct response to the user
   * actively engaging with the tour, so it's expected. See locateInitialTarget() for why the
   * very first mount must NOT do the same. */
  private locateCurrentTarget(): void {
    const step = this.currentStep();
    if (!step) {
      return;
    }

    if (this.router.url.split('?')[0] !== step.route) {
      this.isSelfNavigating = true;
      this.router.navigateByUrl(step.route);
    }

    // Target never showed up (permission mismatch not caught above, or a slow/broken render) —
    // skip rather than stall the tour indefinitely.
    this.pollForTarget(step.targetSelector, 0, () => this.next());
  }

  /** The tour's very first mount — unlike locateCurrentTarget() (called from next(), a direct
   * response to the user clicking "Suivant"), forcing navigation here would override wherever
   * the user actually is (a deep link, a real nav click, a bookmark) before they've interacted
   * with the tour at all. Bug found in practice: logging in and landing straight on /dashboard
   * force-redirected to /vehicles because the old ngOnInit() unconditionally navigated to the
   * first step's route. Same "the tour adapts to the user, not the other way around" rule
   * handleExternalNavigation() already applies mid-tour — first step's targets (sidebar,
   * search) are shell-level and found on any route anyway, so no navigation is lost for the
   * common case; a route-specific first step simply finish()es instead of yanking the user
   * away, same as skipping. */
  private locateInitialTarget(): void {
    const step = this.currentStep();
    if (!step) {
      return;
    }
    this.pollForTarget(step.targetSelector, 0, () => this.finish());
  }

  private pollForTarget(selector: string, attempt: number, onNotFound: () => void): void {
    if (this.locateTimer) {
      clearTimeout(this.locateTimer);
      this.locateTimer = null;
    }

    const target = document.querySelector(selector);
    if (target) {
      this.ready.set(true);
      this.currentTarget = target;
      target.classList.add(HIGHLIGHT_CLASS);
      // Clear the previous target's rect immediately: the deferred capture below only lands a
      // frame from now, and leaving a stale rect in place until then lets popoverTop/Bottom/etc.
      // compute a position from the OLD target combined with the NEW step's placement — a
      // combination that was never validated and can render off-screen for a frame or two.
      this.targetRect.set(null);

      // The target may be off-screen (a dashboard that's grown taller, a widget reorder, etc.) —
      // bring it into view before measuring, otherwise the popover positions itself from a rect
      // that's partially or fully outside the viewport. One frame lets the scroll land first.
      target.scrollIntoView({ block: 'center', behavior: 'instant' });
      requestAnimationFrame(() => this.syncTargetRect());

      this.resizeObserver?.disconnect();
      this.resizeObserver = new ResizeObserver(() => requestAnimationFrame(() => this.syncTargetRect()));
      this.resizeObserver.observe(target);
      this.resizeObserver.observe(document.body);
      return;
    }

    if (attempt >= MAX_LOCATE_ATTEMPTS) {
      onNotFound();
      return;
    }

    this.ready.set(false);
    this.locateTimer = setTimeout(() => this.pollForTarget(selector, attempt + 1, onNotFound), LOCATE_RETRY_MS);
  }

  private clearHighlight(): void {
    this.resizeObserver?.disconnect();
    this.currentTarget?.classList.remove(HIGHLIGHT_CLASS);
    this.currentTarget = null;
  }

  @HostListener('window:resize')
  protected onResize(): void {
    this.syncTargetRect();
  }

  private syncTargetRect(): void {
    if (this.currentTarget) {
      this.targetRect.set(this.currentTarget.getBoundingClientRect());
    }
  }

  /** Flips 'bottom'↔'top' when the target sits too close to that edge of the viewport for the
   * popover to fit — same principle as HelpTooltipComponent.recomputePosition()'s spaceBelow
   * check, adapted to this component's 4-direction placement model. 'left'/'right' are left as
   * configured (no known case where those overflow in practice). */
  protected readonly effectivePlacement = computed<TooltipPlacement | null>(() => {
    const rect = this.targetRect();
    const placement = this.currentStep()?.placement ?? null;
    if (!rect || !placement) return placement;

    if (placement === 'bottom') {
      const spaceBelow = window.innerHeight - rect.bottom;
      const spaceAbove = rect.top;
      if (spaceBelow < POPOVER_MAX_HEIGHT_ESTIMATE + VIEWPORT_MARGIN && spaceAbove > spaceBelow) return 'top';
    } else if (placement === 'top') {
      const spaceAbove = rect.top;
      const spaceBelow = window.innerHeight - rect.bottom;
      if (spaceAbove < POPOVER_MAX_HEIGHT_ESTIMATE + VIEWPORT_MARGIN && spaceBelow > spaceAbove) return 'bottom';
    }
    return placement;
  });

  /** position: fixed, so DOMRect's viewport-relative values need no scroll-offset math. */
  protected popoverTop(): number | null {
    const rect = this.targetRect();
    const placement = this.effectivePlacement();
    if (!rect) return null;
    if (placement === 'bottom') return rect.bottom + VIEWPORT_MARGIN;
    if (placement === 'right' || placement === 'left') return rect.top;
    return null;
  }

  protected popoverBottom(): number | null {
    const rect = this.targetRect();
    if (!rect || this.effectivePlacement() !== 'top') return null;
    return window.innerHeight - rect.top + VIEWPORT_MARGIN;
  }

  protected popoverLeft(): number | null {
    const rect = this.targetRect();
    const placement = this.effectivePlacement();
    if (!rect) return null;
    if (placement === 'bottom' || placement === 'top') {
      return Math.max(VIEWPORT_MARGIN, Math.min(rect.left, window.innerWidth - POPOVER_WIDTH - VIEWPORT_MARGIN));
    }
    if (placement === 'right') return rect.right + VIEWPORT_MARGIN;
    return null;
  }

  protected popoverRight(): number | null {
    const rect = this.targetRect();
    if (!rect || this.currentStep()?.placement !== 'left') return null;
    return window.innerWidth - rect.left + VIEWPORT_MARGIN;
  }
}

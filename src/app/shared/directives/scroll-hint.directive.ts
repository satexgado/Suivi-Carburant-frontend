import { AfterViewInit, Directive, ElementRef, OnDestroy, inject, signal } from '@angular/core';

/**
 * A row of tabs or chips that scrolls sideways on a phone: it says so. The side where more is hidden fades out (`.scroll-hint-start` /
 * `.scroll-hint-end`, styled in `_primitives.scss`), and the selected tab (`aria-selected` or `aria-current`) is brought into view — otherwise the
 * last tab (« À régulariser », « À livrer ») can sit entirely off screen with nothing to show it exists.
 */
@Directive({
  selector: '[appScrollHint]',
  host: {
    '[class.scroll-hint-start]': 'start()',
    '[class.scroll-hint-end]': 'end()',
    '(scroll)': 'update()',
  },
})
export class ScrollHintDirective implements AfterViewInit, OnDestroy {
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  protected readonly start = signal(false);
  protected readonly end = signal(false);

  private resize?: ResizeObserver;
  private mutation?: MutationObserver;

  ngAfterViewInit(): void {
    this.update();
    this.revealSelected();
    if (typeof ResizeObserver !== 'undefined') {
      this.resize = new ResizeObserver(() => this.update());
      this.resize.observe(this.el);
    }
    if (typeof MutationObserver !== 'undefined') {
      this.mutation = new MutationObserver(() => {
        this.update();
        this.revealSelected();
      });
      this.mutation.observe(this.el, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-selected', 'aria-current'] });
    }
  }

  ngOnDestroy(): void {
    this.resize?.disconnect();
    this.mutation?.disconnect();
  }

  protected update(): void {
    const el = this.el;
    this.start.set(el.scrollLeft > 1);
    this.end.set(el.scrollLeft + el.clientWidth < el.scrollWidth - 1);
  }

  private revealSelected(): void {
    const el = this.el;
    if (el.scrollWidth <= el.clientWidth + 1) return;
    const selected = el.querySelector<HTMLElement>('[aria-selected="true"], [aria-current="true"]');
    if (!selected) return;
    const delta = selected.getBoundingClientRect().left - el.getBoundingClientRect().left - (el.clientWidth - selected.offsetWidth) / 2;
    if (Math.abs(delta) > 1) el.scrollLeft += delta;
  }
}

import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

export interface Crumb {
  label: string;
  link: string | unknown[];
}

/**
 * The breadcrumb of a detail page, in the look of the fuel-request page: accent links, chevrons, the current page in bold.
 * `trail` is the way back (each a link); the current page is the content.
 */
@Component({
  selector: 'app-crumbs',
  imports: [RouterLink],
  template: `
    <nav class="crumbs" aria-label="Fil d'Ariane">
      @for (c of trail(); track c.label) {
        <a [routerLink]="c.link" class="crumbs__link">{{ c.label }}</a>
        <i class="fas fa-chevron-right crumbs__sep" aria-hidden="true"></i>
      }
      <span class="crumbs__current" [class.mono]="mono()" aria-current="page"><ng-content /></span>
    </nav>
  `,
  styles: `
    .crumbs { display: flex; align-items: center; gap: var(--space-2); min-width: 0; font-size: var(--text-sm); color: var(--color-text-secondary); }
    .crumbs__link { color: var(--color-accent); font-weight: var(--font-weight-semibold); text-decoration: none; @media (hover: hover) { &:hover { text-decoration: underline; } } }
    .crumbs__sep { font-size: var(--text-2xs); color: var(--color-text-tertiary); }
    .crumbs__current { color: var(--color-text-primary); font-weight: var(--font-weight-semibold); }
  `,
})
export class CrumbsComponent {
  readonly trail = input.required<Crumb[]>();
  readonly mono = input(false);
}

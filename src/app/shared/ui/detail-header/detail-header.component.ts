import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

/**
 * Header of an entity detail page (vehicle, chauffeur): breadcrumb back to the list, optional avatar, title with its
 * badge, a sub-line, and the actions on the right. Content slots: `[headerAvatar]`, `[headerBadge]`, `[headerSub]`,
 * `[headerActions]`.
 */
@Component({
  selector: 'app-detail-header',
  imports: [RouterLink],
  template: `
    <header class="detail-header">
      <div class="detail-header__main">
        <ng-content select="[headerAvatar]" />
        <div class="detail-header__text">
          <nav class="detail-header__crumb" aria-label="Fil d'Ariane">
            <a [routerLink]="crumbLink()">{{ crumbLabel() }}</a>
          </nav>
          <div class="detail-header__title-row">
            <h1 class="detail-header__title" [class.mono]="mono()">{{ title() }}</h1>
            <ng-content select="[headerBadge]" />
          </div>
          <div class="detail-header__sub text-sm">
            <ng-content select="[headerSub]" />
          </div>
        </div>
      </div>
      <div class="detail-header__actions">
        <ng-content select="[headerActions]" />
      </div>
    </header>
  `,
})
export class DetailHeaderComponent {
  readonly crumbLabel = input.required<string>();
  readonly crumbLink = input.required<string | unknown[]>();
  readonly title = input.required<string>();
  readonly mono = input(false);
}

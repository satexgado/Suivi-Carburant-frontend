import { Component, input } from '@angular/core';

/**
 * Thin indeterminate bar fixed to the very top of the viewport — visual
 * feedback for in-flight HTTP requests app-wide, driven by
 * LoadingService.globalLoading() via loading.interceptor.ts. Purely
 * presentational: the caller controls visibility via `active`.
 */
@Component({
  selector: 'ds-progress-bar',
  standalone: true,
  template: `
    @if (active()) {
      <div class="ds-progress-bar" role="progressbar" aria-label="Chargement en cours">
        <div class="ds-progress-bar__fill"></div>
      </div>
    }
  `,
  styleUrl: './ds-progress-bar.component.scss',
})
export class DsProgressBarComponent {
  readonly active = input(false);
}

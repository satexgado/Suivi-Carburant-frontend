import { Component, input } from '@angular/core';

/**
 * Tapping-fingers loader (adapted from Uiverse.io by Pradeepsaranbishnoi) used by the global
 * loading overlay in app.html. Purely presentational and decorative (aria-hidden) — the caller
 * owns the role/label. `skin` is any CSS color; the fingers' brightness steps are relative, so a
 * single tone is enough.
 */
@Component({
  selector: 'ds-hand-loader',
  standalone: true,
  template: `
    <div class="hand" aria-hidden="true" [style.--skin-color]="skin()">
      <div class="finger"></div>
      <div class="finger"></div>
      <div class="finger"></div>
      <div class="finger"></div>
      <div class="palm"></div>
      <div class="thumb"></div>
    </div>
  `,
  styleUrl: './ds-hand-loader.component.scss',
})
export class DsHandLoaderComponent {
  /** Default: deep brown, a black person's hand. */
  readonly skin = input('#5a3825');
}

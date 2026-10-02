import { Component } from '@angular/core';

interface LoaderCube {
  left: number;
  top: number;
  delay: number;
}

/**
 * Isometric cube-wave loader (adapted from Uiverse.io by Pradeepsaranbishnoi) used by the global
 * loading overlay in app.html. Purely presentational and decorative (aria-hidden) — the caller
 * owns the role/label. 63 cubes on an 8×8 grid (the top-left cell is empty, as in the original);
 * each cube's offset and animation delay (50ms per diagonal step) are computed here instead of
 * the original's ~60 hand-written nth-child rules.
 */
@Component({
  selector: 'ds-cube-loader',
  standalone: true,
  template: `
    <div class="loader" aria-hidden="true">
      <div class="cubes">
        @for (cube of cubes; track $index) {
          <div class="cube" [style.left.px]="cube.left" [style.top.px]="cube.top" [style.animation-delay.ms]="cube.delay">
            <div class="side"></div>
            <div class="side"></div>
            <div class="side"></div>
            <div class="side"></div>
            <div class="side"></div>
            <div class="side"></div>
          </div>
        }
      </div>
    </div>
  `,
  styleUrl: './ds-cube-loader.component.scss',
})
export class DsCubeLoaderComponent {
  protected readonly cubes: LoaderCube[] = Array.from({ length: 63 }, (_, index) => {
    const n = index + 1;
    const col = n % 8;
    const row = Math.floor(n / 8);
    return { left: col * 20, top: row * 20, delay: (col + row) * 50 };
  });
}

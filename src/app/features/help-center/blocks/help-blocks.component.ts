import { Component, input } from '@angular/core';
import { HelpBlock } from '../../../core/utils/help-markdown.util';

/** Draws the blocks of one section of an article (text, list, steps, « astuce » / « attention » boxes). Shared by the page and the panel. */
@Component({
  selector: 'app-help-blocks',
  template: `
    @for (b of blocs(); track $index) {
      @switch (b.genre) {
        @case ('texte') { <p class="hb__p" [innerHTML]="b.html"></p> }
        @case ('liste') {
          <ul class="hb__liste" [class.hb__liste--coches]="coches()">
            @for (i of b.items; track $index) { <li><span [innerHTML]="i"></span></li> }
          </ul>
        }
        @case ('etapes') {
          <ol class="hb__etapes">
            @for (e of b.items; track $index) {
              <li>
                <span class="hb__num" aria-hidden="true">{{ $index + 1 }}</span>
                <div>
                  @if (e.titre) { <strong class="hb__etape">{{ e.titre }}</strong> }
                  @if (e.html) { <p class="hb__p" [innerHTML]="e.html"></p> }
                </div>
              </li>
            }
          </ol>
        }
        @case ('note') {
          <div class="hb__note" [class.hb__note--attention]="b.ton === 'attention'">
            <i class="fas" [class.fa-lightbulb]="b.ton === 'astuce'" [class.fa-exclamation-triangle]="b.ton === 'attention'" aria-hidden="true"></i>
            <div>
              <strong>{{ b.titre }}</strong>
              <p class="hb__p" [innerHTML]="b.html"></p>
            </div>
          </div>
        }
      }
    }
  `,
  styleUrl: './help-blocks.component.scss',
})
export class HelpBlocksComponent {
  readonly blocs = input.required<HelpBlock[]>();
  /** Lists drawn as things to have at hand (« Avant de commencer »). */
  readonly coches = input(false);
}

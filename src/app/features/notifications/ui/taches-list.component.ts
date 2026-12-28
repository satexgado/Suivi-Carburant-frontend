import { Component, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TacheLigne } from '../../accueil/accueil.util';
import { MODULES, attente, lienTache, moduleTache } from '../notifications.util';

/** The lines of « À faire », in the bell (`compact`) and on the page: one button each, which opens the place where it is done. */
@Component({
  selector: 'app-taches-list',
  imports: [RouterLink],
  template: `
    <ul class="nl">
      @for (t of taches(); track t.id; let premiere = $first) {
        <li class="nl__row nl__row--tache" [class.nl__row--compact]="compact()">
          <span class="nl__tile" [class]="'nl__tile--' + module(t)" aria-hidden="true"><i [class]="modules[module(t)].icon"></i></span>
          <div class="nl__body">
            <p class="nl__titre nl__titre--fort">{{ t.titre }}</p>
            <p class="nl__detail" [title]="t.detail">{{ t.detail }}</p>
          </div>
          @if (attente(t); as a) {
            <span class="nl__attente" [class.nl__attente--retard]="t.enRetard">{{ a }}</span>
          }
          <a class="btn nl__action" [class.btn--primary]="premiere" [class.btn--secondary]="!premiere" [routerLink]="chemin(t)" [queryParams]="params(t)" [attr.aria-label]="t.action.label + ' : ' + t.titre" (click)="ouvert.emit()">{{ t.action.label }}</a>
        </li>
      }
    </ul>
  `,
  styleUrl: './notification-lists.scss',
})
export class TachesListComponent {
  readonly taches = input.required<TacheLigne[]>();
  readonly compact = input(false);
  readonly ouvert = output<void>();

  protected readonly modules = MODULES;
  protected readonly module = moduleTache;
  protected readonly attente = attente;

  protected chemin(t: TacheLigne): string {
    return lienTache(t).split('?')[0];
  }

  protected params(t: TacheLigne): Record<string, string> | null {
    return t.action.kind === 'lien' ? null : { faire: t.id };
  }
}

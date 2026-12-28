import { Component, input, output, signal } from '@angular/core';
import { AppNotification } from '../../../core/models/notification.model';
import { InfoLigne, MODULES, heure, sansGuillemets } from '../notifications.util';

/** The lines of « À savoir », in the bell (`compact`) and on the page, where a gathered line unfolds in place. */
@Component({
  selector: 'app-infos-list',
  template: `
    <ul class="nl">
      @for (l of lignes(); track l.id) {
        <li class="nl__item" [class.nl__item--nonlue]="l.nonLue">
          <button
            type="button"
            class="nl__row nl__row--info"
            [class.nl__row--compact]="compact()"
            [attr.aria-expanded]="l.items.length > 1 && !compact() ? ouvertes().has(l.id) : null"
            (click)="choisir(l)"
          >
            <span class="nl__dot" aria-hidden="true"></span>
            <span class="nl__tile" [class]="'nl__tile--' + l.module" aria-hidden="true"><i [class]="modules[l.module].icon"></i></span>
            <span class="nl__body">
              <span class="nl__titre">@if (l.nonLue) { <span class="sr-only">Non lue : </span> }{{ l.titre }}</span>
              @if (l.detail) { <span class="nl__detail">{{ l.detail }}</span> }
            </span>
            <span class="nl__quand">{{ l.quand }}</span>
            @if (l.items.length > 1 && !compact()) {
              <i class="fas fa-chevron-down nl__chevron" [class.nl__chevron--ouvert]="ouvertes().has(l.id)" aria-hidden="true"></i>
            }
          </button>
          @if (l.items.length > 1 && !compact() && ouvertes().has(l.id)) {
            <ul class="nl__kids">
              @for (n of l.items; track n.id) {
                <li>
                  <button type="button" class="nl__kid" (click)="ouvrir.emit(n)"><span>{{ nom(n) }}</span><span class="nl__quand">{{ heure(n.createdAt) }}</span></button>
                </li>
              }
            </ul>
          }
        </li>
      }
    </ul>
  `,
  styleUrl: './notification-lists.scss',
})
export class InfosListComponent {
  readonly lignes = input.required<InfoLigne[]>();
  readonly compact = input(false);
  /** One notification was chosen: it opens. */
  readonly ouvrir = output<AppNotification>();
  /** A gathered line was chosen: unfolded here (the page), or to be shown elsewhere (the bell). */
  readonly groupe = output<InfoLigne>();

  protected readonly modules = MODULES;
  protected readonly heure = heure;
  protected readonly ouvertes = signal<ReadonlySet<string>>(new Set());

  protected nom(n: AppNotification): string {
    return n.groupe ? sansGuillemets(n.groupe.objet) : n.titre;
  }

  protected choisir(l: InfoLigne): void {
    if (l.items.length === 1) {
      this.ouvrir.emit(l.items[0]);
      return;
    }
    if (!this.compact()) {
      this.ouvertes.update((s) => {
        const next = new Set(s);
        if (!next.delete(l.id)) next.add(l.id);
        return next;
      });
    }
    this.groupe.emit(l);
  }
}

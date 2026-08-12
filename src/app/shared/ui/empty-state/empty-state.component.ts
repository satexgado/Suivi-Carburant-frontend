import { Component, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-empty-state',
  imports: [RouterLink],
  templateUrl: './empty-state.component.html',
  styleUrl: './empty-state.component.scss',
})
export class EmptyStateComponent {
  readonly icon = input('fas fa-inbox');
  readonly title = input('Aucun élément');
  readonly message = input('Il n’y a rien à afficher pour le moment.');
  readonly actionLabel = input<string>();
  /** Help-center chapter id (help-chapters.ts) — renders an additional "En savoir plus" link. Purely additive, existing callers unaffected. */
  readonly helpChapter = input<string>();
  /** '/aide' for backoffice screens (default), '/portal/aide' for portal screens. */
  readonly helpBasePath = input('/aide');

  readonly action = output<void>();

  onAction(): void {
    this.action.emit();
  }
}

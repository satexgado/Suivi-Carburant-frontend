import { Component, input, output } from '@angular/core';
import { EmptyStateComponent } from '../empty-state/empty-state.component';

/**
 * « The loading failed » — shown in place of the content, never the « nothing here » message: an empty list must only be
 * announced after an answer that says so.
 */
@Component({
  selector: 'app-load-error',
  imports: [EmptyStateComponent],
  template: `<app-empty-state icon="fas fa-exclamation-triangle" [title]="title()" [message]="message()" actionLabel="Réessayer" (action)="retry.emit()" />`,
  styles: ':host { display: block; }',
})
export class LoadErrorComponent {
  readonly title = input('Impossible de charger cet écran');
  readonly message = input('Les données n’ont pas pu être récupérées. Vérifiez votre connexion puis réessayez.');
  readonly retry = output<void>();
}

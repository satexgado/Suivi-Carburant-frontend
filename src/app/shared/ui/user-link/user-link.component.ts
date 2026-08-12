import { Component, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';

/**
 * Drop-in replacement for a plain staff-name text node: renders a link to the user's
 * admin detail page when the viewer has full access and an id is available, otherwise
 * falls back to plain text — so callers never need their own @if for either condition.
 */
@Component({
  selector: 'app-user-link',
  imports: [RouterLink],
  templateUrl: './user-link.component.html',
  styleUrl: './user-link.component.scss',
})
export class UserLinkComponent {
  protected readonly authService = inject(AuthService);

  readonly userId = input.required<number | null | undefined>();
  readonly name = input.required<string>();
}

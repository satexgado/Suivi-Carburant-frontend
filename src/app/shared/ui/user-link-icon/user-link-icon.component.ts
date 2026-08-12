import { Component, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';

/**
 * Small standalone "voir le profil" affordance for contexts where the staff name itself
 * can't host a link — inside a <select>'s current-value area, or next to an element that
 * already owns its own click behavior (a filter button, a reassignment dropdown). Renders
 * nothing when the viewer lacks full access or no id is available, so it can sit
 * unconditionally beside existing markup without callers needing their own @if.
 */
@Component({
  selector: 'app-user-link-icon',
  imports: [RouterLink],
  templateUrl: './user-link-icon.component.html',
})
export class UserLinkIconComponent {
  protected readonly authService = inject(AuthService);

  readonly userId = input.required<number | null | undefined>();
}

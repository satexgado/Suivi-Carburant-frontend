import { Component, input, output } from '@angular/core';

/**
 * Persistent (no timer/progress-bar, unlike UndoToastComponent) bottom-center notice for
 * concurrent-edit detection — shown by any *-detail screen when RemoteUpdateWatcherService
 * flags a mismatch. Caller controls visibility via @if, unlike UndoToastComponent's
 * always-mounted app-wide stack.
 */
@Component({
  selector: 'app-refresh-toast',
  imports: [],
  templateUrl: './refresh-toast.component.html',
  styleUrl: './refresh-toast.component.scss',
})
export class RefreshToastComponent {
  readonly message = input.required<string>();
  readonly refresh = output<void>();
  readonly dismiss = output<void>();
}

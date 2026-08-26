import { Component, input, output } from '@angular/core';

/**
 * Persistent (no timer/progress-bar, unlike UndoToastComponent) bottom-center notice for
 * concurrent-edit detection — shown by any *-detail screen when RemoteUpdateWatcherService
 * flags a mismatch. Caller controls visibility via @if, unlike UndoToastComponent's
 * always-mounted app-wide stack. Also reused, mounted once at the app root, for the
 * service-worker update flow (AppUpdateService) — `variant="danger"` for its
 * unrecoverable-state case, default styling for its plain "update ready" case.
 */
@Component({
  selector: 'app-refresh-toast',
  imports: [],
  templateUrl: './refresh-toast.component.html',
  styleUrl: './refresh-toast.component.scss',
})
export class RefreshToastComponent {
  readonly message = input.required<string>();
  readonly variant = input<'default' | 'danger'>('default');
  readonly refresh = output<void>();
  readonly dismiss = output<void>();
}

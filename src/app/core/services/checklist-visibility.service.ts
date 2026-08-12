import { Injectable, signal } from '@angular/core';

/**
 * Lets the Help Center's "Rouvrir la checklist de démarrage" button (a different route
 * than the Dashboard, where the checklist itself lives) force it visible one more time
 * even after every item is already checked off. The checklist's actual completion state
 * stays 100% derived from DashboardSummary — this only overrides the auto-hide.
 */
@Injectable({ providedIn: 'root' })
export class ChecklistVisibilityService {
  readonly forceShow = signal(false);

  show(): void {
    this.forceShow.set(true);
  }

  reset(): void {
    this.forceShow.set(false);
  }
}

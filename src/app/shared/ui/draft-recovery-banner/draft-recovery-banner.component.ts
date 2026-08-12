import { Component, input, output } from '@angular/core';

/**
 * "Nous avons retrouvé un brouillon..." banner — dropped at the top of any of the 7
 * autosaved forms (see FormDraftService), driven by that service's draftAvailable/
 * draftSavedAt signals passed in as inputs. Never claims to reflect server state — the
 * message is always phrased around "vos modifications non enregistrées" so a local
 * draft can never be confused with the live record (smart-defaults audit precedent).
 */
@Component({
  selector: 'app-draft-recovery-banner',
  imports: [],
  templateUrl: './draft-recovery-banner.component.html',
  styleUrl: './draft-recovery-banner.component.scss',
})
export class DraftRecoveryBannerComponent {
  readonly visible = input(false);
  readonly savedAt = input<Date | null>(null);

  readonly restore = output<void>();
  readonly discard = output<void>();

  protected timeAgo(): string {
    const savedAt = this.savedAt();
    if (!savedAt) {
      return '';
    }
    const diffMs = Date.now() - savedAt.getTime();
    const minutes = Math.floor(diffMs / 60000);
    if (minutes < 1) return "à l'instant";
    if (minutes < 60) return `il y a ${minutes} min`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `il y a ${hours} h`;
    const days = Math.floor(hours / 24);
    return `il y a ${days} j`;
  }
}

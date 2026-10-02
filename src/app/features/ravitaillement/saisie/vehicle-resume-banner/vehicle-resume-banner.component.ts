import { Component, input, output } from '@angular/core';
import { DatePipe } from '@angular/common';

/**
 * "Repris de la demande du {date}" banner (S5) — shown once a typed matricule
 * resolves to a real Vehicle with a prior demande, offering to pre-fill
 * région/site/projet/motif from it. Distinct from app-draft-recovery-banner
 * (which restores an unsaved local draft of THIS same form): this reads the
 * server's history for the recognized vehicle, not browser storage, so the
 * copy is phrased around "cette demande" rather than "vos modifications".
 */
@Component({
  selector: 'app-vehicle-resume-banner',
  imports: [DatePipe],
  templateUrl: './vehicle-resume-banner.component.html',
  styleUrl: './vehicle-resume-banner.component.scss',
})
export class VehicleResumeBannerComponent {
  readonly visible = input(false);
  readonly date = input<string | null>(null);

  readonly ignore = output<void>();
  readonly apply = output<void>();
}

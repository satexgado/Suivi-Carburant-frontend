import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { EntityPreviewService } from '../../../core/services/entity-preview.service';
import { DsBadgeComponent } from '../../../design-system/ui/ds-badge/ds-badge.component';
import { PreviewDrawerComponent } from '../preview-drawer/preview-drawer.component';

/**
 * App-wide Chauffeur quick-preview drawer — mounted once at the app root (see App),
 * driven by EntityPreviewService so any screen holding a chauffeurId can trigger it
 * without navigating away. Body markup mirrors what chauffeur-list.component.html
 * used to render inline before this was extracted (see plan: tiroirs
 * véhicule/chauffeur), plus a loading state for the by-id fetch path.
 */
@Component({
  selector: 'app-chauffeur-preview-drawer',
  imports: [RouterLink, DsBadgeComponent, PreviewDrawerComponent],
  templateUrl: './chauffeur-preview-drawer.component.html',
})
export class ChauffeurPreviewDrawerComponent {
  protected readonly entityPreview = inject(EntityPreviewService);
}

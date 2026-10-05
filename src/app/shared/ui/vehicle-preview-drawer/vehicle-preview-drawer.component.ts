import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { EntityPreviewService } from '../../../core/services/entity-preview.service';
import { PreviewDrawerComponent } from '../preview-drawer/preview-drawer.component';
import { DsBadgeComponent } from '../../../design-system/ui/ds-badge/ds-badge.component';

/**
 * App-wide Vehicle quick-preview drawer — mounted once at the app root (see App),
 * driven by EntityPreviewService so any screen holding a vehicleId can trigger it
 * without navigating away. Body markup mirrors what vehicle-list.component.html
 * used to render inline before this was extracted (see plan: tiroirs
 * véhicule/chauffeur), plus a loading state for the by-id fetch path.
 */
@Component({
  selector: 'app-vehicle-preview-drawer',
  imports: [RouterLink, PreviewDrawerComponent, DsBadgeComponent],
  templateUrl: './vehicle-preview-drawer.component.html',
})
export class VehiclePreviewDrawerComponent {
  protected readonly entityPreview = inject(EntityPreviewService);

  protected year(dateMiseEnCirculation?: string): string | null {
    return dateMiseEnCirculation ? new Date(dateMiseEnCirculation).getFullYear().toString() : null;
  }
}

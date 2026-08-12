import { Component, input, output } from '@angular/core';
import { DsCardComponent } from '../../../design-system/ui/ds-card/ds-card.component';
import { HelpTooltipComponent } from '../../../shared/ui/help-tooltip/help-tooltip.component';

/** Clickable icon/title/description card — "Rapports par défaut" and "Mes rapports" grids. */
@Component({
  selector: 'app-report-card',
  imports: [DsCardComponent, HelpTooltipComponent],
  templateUrl: './report-card.component.html',
  styleUrl: './report-card.component.scss',
})
export class ReportCardComponent {
  readonly icon = input('fas fa-chart-bar');
  readonly title = input.required<string>();
  readonly description = input<string>('');
  /** Only "Mes rapports" cards show a delete button — default reports are read-only. */
  readonly deletable = input(false);
  /** Only default-report cards show "Personnaliser ce rapport". */
  readonly customizable = input(false);
  /** True once this report is pinned to the dashboard (as `report:{id}`) — flips the pin button to its "remove" state. */
  readonly pinnedToDashboard = input(false);

  readonly run = output<void>();
  readonly customize = output<void>();
  readonly delete = output<void>();
  readonly togglePin = output<void>();
}

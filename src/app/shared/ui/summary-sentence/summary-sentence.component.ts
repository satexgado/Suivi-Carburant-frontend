import { Component, input } from '@angular/core';
import { SentenceSegment } from '../../../core/models/common/sentence.model';

/** The one-paragraph summary at the top of a detail page, built server-side as segments (no innerHTML). */
@Component({
  selector: 'app-summary-sentence',
  template: `<p class="summary-sentence" data-testid="summary-sentence">@for (segment of segments(); track $index) {<span [class.summary-sentence__strong]="segment.emphasis === 'strong'" [class.summary-sentence__warning]="segment.emphasis === 'warning'">{{ segment.text }}</span>}</p>`,
})
export class SummarySentenceComponent {
  readonly segments = input.required<SentenceSegment[]>();
}

import { Component, input, output } from '@angular/core';

@Component({
  selector: 'app-justificatif-thumbnail',
  templateUrl: './justificatif-thumbnail.component.html',
  styleUrl: './justificatif-thumbnail.component.scss',
})
export class JustificatifThumbnailComponent {
  readonly url = input<string | null>(null);
  readonly loading = input(false);
  readonly alt = input.required<string>();
  readonly missingLabel = input('Aucun document joint');
  readonly clickable = input(false);

  readonly enlarge = output<{ url: string; alt: string }>();

  onClick(url: string): void {
    if (this.clickable()) {
      this.enlarge.emit({ url, alt: this.alt() });
    }
  }
}

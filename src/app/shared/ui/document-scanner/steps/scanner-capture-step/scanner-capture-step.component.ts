import { Component, ElementRef, input, output, signal, viewChild } from '@angular/core';
import { fileToImage, downscaleToCanvas } from '../../utils/canvas.util';

@Component({
  selector: 'app-scanner-capture-step',
  standalone: true,
  templateUrl: './scanner-capture-step.component.html',
  styleUrl: './scanner-capture-step.component.scss',
})
export class ScannerCaptureStepComponent {
  readonly maxWorkingDimension = input(2000);

  readonly imagePicked = output<HTMLCanvasElement>();

  protected readonly fileInput = viewChild<ElementRef<HTMLInputElement>>('fileInput');
  protected readonly loading = signal(false);
  protected readonly errorMessage = signal<string | null>(null);

  protected triggerPick(): void {
    this.fileInput()?.nativeElement.click();
  }

  protected async onFileSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    input.value = '';
    if (!file) return;

    this.errorMessage.set(null);
    this.loading.set(true);
    try {
      const img = await fileToImage(file);
      const canvas = downscaleToCanvas(img, this.maxWorkingDimension());
      this.imagePicked.emit(canvas);
    } catch {
      this.errorMessage.set("Impossible de charger cette image. Réessayez avec un fichier JPEG/PNG.");
    } finally {
      this.loading.set(false);
    }
  }
}

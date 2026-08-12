import { DecimalPipe } from '@angular/common';
import {
  Component,
  forwardRef,
  input,
  signal,
  computed,
} from '@angular/core';
import {
  ControlValueAccessor,
  NG_VALUE_ACCESSOR,
} from '@angular/forms';
import { ModalShellComponent } from '../modal-shell/modal-shell.component';
import { DocumentScannerComponent, ScanSessionResult } from '../document-scanner';

export interface FileUploadValue {
  file: File;
  name: string;
  size: number;
  type: string;
}

@Component({
  selector: 'app-file-upload',
  imports: [DecimalPipe, ModalShellComponent, DocumentScannerComponent],
  templateUrl: './file-upload.component.html',
  styleUrl: './file-upload.component.scss',
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => FileUploadComponent),
      multi: true,
    },
  ],
})
export class FileUploadComponent implements ControlValueAccessor {
  readonly label = input('Choisir un fichier');
  readonly hint = input('Glissez-déposez ou cliquez pour sélectionner');
  readonly accept = input('*/*');
  readonly maxSizeMo = input(10);
  readonly disabled = input(false);
  /** Set to false to hide the "Scanner un document" affordance — e.g. a spreadsheet import slot,
   * where photographing a document makes no sense. */
  readonly allowScanner = input(true);

  protected readonly scannerOpen = signal(false);

  protected readonly selectedFile = signal<FileUploadValue | null>(null);
  protected readonly dragOver = signal(false);
  protected readonly errorMessage = signal<string | null>(null);

  protected readonly fileLabel = computed(() => {
    const file = this.selectedFile();
    return file ? file.name : this.label();
  });

  private onChange: (value: FileUploadValue | null) => void = () => {};
  private onTouched: () => void = () => {};
  private isDisabled = false;

  writeValue(value: FileUploadValue | null): void {
    this.selectedFile.set(value);
  }

  registerOnChange(fn: (value: FileUploadValue | null) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.isDisabled = isDisabled;
  }

  protected onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (file) {
      this.applyFile(file);
    }
    input.value = '';
  }

  protected onDrop(event: DragEvent): void {
    event.preventDefault();
    this.dragOver.set(false);
    if (this.isDisabled || this.disabled()) {
      return;
    }
    const file = event.dataTransfer?.files?.[0];
    if (file) {
      this.applyFile(file);
    }
  }

  protected onDragOver(event: DragEvent): void {
    event.preventDefault();
    if (!this.isDisabled && !this.disabled()) {
      this.dragOver.set(true);
    }
  }

  protected onDragLeave(event: DragEvent): void {
    event.preventDefault();
    this.dragOver.set(false);
  }

  protected clearFile(event: Event): void {
    event.stopPropagation();
    this.errorMessage.set(null);
    this.selectedFile.set(null);
    this.onChange(null);
    this.onTouched();
  }

  protected openScanner(): void {
    this.errorMessage.set(null);
    this.scannerOpen.set(true);
  }

  protected onScanComplete(result: ScanSessionResult): void {
    const horodatage = new Date().toISOString().replace(/[:.]/g, '-');
    const file = new File([result.pdfBlob], `document-scanne-${horodatage}.pdf`, { type: 'application/pdf' });
    this.scannerOpen.set(false);
    this.applyFile(file);
  }

  private applyFile(file: File): void {
    const maxBytes = this.maxSizeMo() * 1024 * 1024;
    if (file.size > maxBytes) {
      this.errorMessage.set(`Le fichier dépasse ${this.maxSizeMo()} Mo.`);
      return;
    }

    const value: FileUploadValue = {
      file,
      name: file.name,
      size: file.size,
      type: file.type,
    };

    this.errorMessage.set(null);
    this.selectedFile.set(value);
    this.onChange(value);
    this.onTouched();
  }
}

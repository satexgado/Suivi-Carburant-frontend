import {
  Component,
  DestroyRef,
  forwardRef,
  inject,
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
import { fileIcon } from '../../../core/utils/file-icon.util';
import { formatBytes } from '../../../core/utils/file-size.util';
import { isPreparableImage, preparePhoto } from '../../../core/utils/image-compress.util';

export interface FileUploadValue {
  file: File;
  name: string;
  size: number;
  type: string;
}

const DEFAULT_HINT = 'Glissez-déposez ou cliquez pour sélectionner';

@Component({
  selector: 'app-file-upload',
  imports: [ModalShellComponent, DocumentScannerComponent],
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
  readonly hint = input(DEFAULT_HINT);
  readonly accept = input('*/*');
  readonly maxSizeMo = input(10);
  readonly disabled = input(false);
  /** Set to false to hide the "Scanner un document" affordance — e.g. a spreadsheet import slot,
   * where photographing a document makes no sense. */
  readonly allowScanner = input(true);

  /** DC-10 — on a touch screen there is no drag-and-drop: the default hint talks about touching, not dragging. */
  private readonly touchDevice = typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches;
  protected readonly hintText = computed(() => {
    if (this.hint() !== DEFAULT_HINT || !this.touchDevice) return this.hint();
    return this.accept().startsWith('image') ? 'Touchez pour prendre ou choisir une photo' : 'Touchez pour choisir un fichier';
  });

  protected readonly scannerOpen = signal(false);

  protected readonly selectedFile = signal<FileUploadValue | null>(null);
  protected readonly dragOver = signal(false);
  protected readonly errorMessage = signal<string | null>(null);
  /** A photo is being prepared (converted to a light JPEG) — a second or two on a phone. */
  protected readonly preparing = signal(false);

  protected readonly fileLabel = computed(() => {
    const file = this.selectedFile();
    return file ? file.name : this.label();
  });

  protected readonly previewUrl = signal<string | null>(null);
  protected readonly isImagePreview = computed(() => (this.selectedFile()?.type ?? '').startsWith('image/'));
  protected readonly fileIcon = fileIcon;
  protected readonly formatBytes = formatBytes;
  private previewObjectUrl: string | null = null;

  private onChange: (value: FileUploadValue | null) => void = () => {};
  private onTouched: () => void = () => {};
  private isDisabled = false;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.revokePreviewUrl());
  }

  writeValue(value: FileUploadValue | null): void {
    this.selectedFile.set(value);
    this.setPreview(value?.file ?? null);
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
    if (!file) {
      input.value = '';
      return;
    }
    // The input is only emptied once the file has been read: on iOS the picked photo is a temporary copy.
    void this.applyFile(file).finally(() => (input.value = ''));
  }

  protected onDrop(event: DragEvent): void {
    event.preventDefault();
    this.dragOver.set(false);
    if (this.isDisabled || this.disabled()) {
      return;
    }
    const file = event.dataTransfer?.files?.[0];
    if (file) {
      void this.applyFile(file);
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
    this.setPreview(null);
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
    void this.applyFile(file);
  }

  /**
   * `accept` only filters the OS file picker — a drag-and-drop (or a renamed file) bypassed it, and
   * the wrong format was only rejected by the server at submit time (audit B-23). Same token
   * grammar as the HTML attribute: "image/*", "application/pdf", ".jpg".
   */
  private matchesAccept(file: File): boolean {
    const tokens = this.accept()
      .split(',')
      .map((token) => token.trim().toLowerCase())
      .filter(Boolean);
    if (tokens.length === 0 || tokens.includes('*/*')) return true;
    const name = file.name.toLowerCase();
    const type = file.type.toLowerCase();
    return tokens.some((token) => {
      if (token.startsWith('.')) return name.endsWith(token);
      if (token === 'image/*') {
        // Some browsers report an empty MIME type for .heic — fall back to the extension.
        return type.startsWith('image/') || (type === '' && /\.(jpe?g|png|heic|heif|webp|gif|bmp)$/.test(name));
      }
      if (token.endsWith('/*')) return type.startsWith(token.slice(0, -1));
      return type === token;
    });
  }

  private async applyFile(original: File): Promise<void> {
    if (!this.matchesAccept(original)) {
      const expected = this.accept().trim().toLowerCase() === 'image/*' ? 'une image (JPG, PNG, HEIC…)' : this.accept().split(',').join(', ');
      this.errorMessage.set(`Format non accepté. Formats attendus : ${expected}.`);
      return;
    }

    // A phone photo (3–12 Mo, HEIC on an iPhone) is redrawn as a light JPEG before anything else: lighter upload,
    // readable everywhere, and it spares the iPhones whose original-file uploads reached the server empty.
    let file = original;
    if (isPreparableImage(original)) {
      this.errorMessage.set(null);
      this.preparing.set(true);
      try {
        file = await preparePhoto(original);
      } finally {
        this.preparing.set(false);
      }
    }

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
    this.setPreview(file);
    this.onChange(value);
    this.onTouched();
  }

  private setPreview(file: File | null): void {
    this.revokePreviewUrl();
    if (file && file.type.startsWith('image/')) {
      const url = URL.createObjectURL(file);
      this.previewObjectUrl = url;
      this.previewUrl.set(url);
    }
  }

  private revokePreviewUrl(): void {
    if (this.previewObjectUrl) {
      URL.revokeObjectURL(this.previewObjectUrl);
      this.previewObjectUrl = null;
    }
    this.previewUrl.set(null);
  }
}

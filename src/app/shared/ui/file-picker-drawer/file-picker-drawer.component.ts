import { Component, input, output } from '@angular/core';
import { DatePipe } from '@angular/common';
import { PreviewDrawerComponent } from '../preview-drawer/preview-drawer.component';
import { EmptyStateComponent } from '../empty-state/empty-state.component';
import { DsPaginationComponent } from '../../../design-system/ui/ds-pagination/ds-pagination.component';
import { Fichier } from '../../../core/models/fichier/fichier.model';
import { PaginationMeta } from '../../../core/models/common/pagination.model';
import { formatBytes } from '../../../core/utils/file-size.util';
import { fileIcon } from '../../../core/utils/file-icon.util';

/**
 * Reusable "choisir un fichier existant" picker (plan Bloc 3) — a purely
 * presentational shell on top of PreviewDrawerComponent. The caller owns the
 * actual FichierService/PortalFichierService query (search/filter/paginate)
 * and passes the resulting page down; this component only renders it and
 * emits user intent (search, page, pick) back up. Reused identically by the
 * dossier-detail "pièces jointes" section and the Nouveau dossier form.
 */
@Component({
  selector: 'app-file-picker-drawer',
  standalone: true,
  imports: [DatePipe, PreviewDrawerComponent, EmptyStateComponent, DsPaginationComponent],
  templateUrl: './file-picker-drawer.component.html',
  styleUrl: './file-picker-drawer.component.scss',
})
export class FilePickerDrawerComponent {
  readonly open = input(false);
  readonly title = input('Choisir un fichier existant');
  readonly files = input<Fichier[]>([]);
  readonly meta = input<PaginationMeta | null>(null);
  readonly loading = input(false);
  readonly search = input('');

  readonly closed = output<void>();
  readonly picked = output<Fichier>();
  readonly pageChange = output<number>();
  readonly searchChange = output<string>();

  protected readonly formatBytes = formatBytes;
  protected readonly fileIcon = fileIcon;

  protected onSearch(value: string): void {
    this.searchChange.emit(value);
  }

  protected pick(fichier: Fichier): void {
    this.picked.emit(fichier);
  }
}

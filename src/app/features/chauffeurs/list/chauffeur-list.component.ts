import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { EmptyStateComponent } from '../../../shared';
import { ChauffeurService } from '../data/chauffeur.service';
import { Chauffeur } from '../../../core/models/chauffeur/chauffeur.model';
import { ChauffeurFilter } from '../../../core/models/chauffeur/chauffeur-filter.model';
import { PaginationMeta } from '../../../core/models/common/pagination.model';
import { AuthService } from '../../../core/services/auth.service';
import { NotificationService } from '../../../core/services/notification.service';
import { ConfirmDialogService } from '../../../shared/ui/confirm-dialog/confirm-dialog.service';
import { Permission } from '../../../core/models/auth/permission.enum';
import { DsCardComponent } from '../../../design-system/ui/ds-card/ds-card.component';
import { DsBadgeComponent } from '../../../design-system/ui/ds-badge/ds-badge.component';
import { DsPaginationComponent } from '../../../design-system/ui/ds-pagination/ds-pagination.component';

@Component({
  selector: 'app-chauffeur-list',
  imports: [RouterLink, EmptyStateComponent, DsCardComponent, DsBadgeComponent, DsPaginationComponent],
  templateUrl: './chauffeur-list.component.html',
  styleUrl: './chauffeur-list.component.scss',
})
export class ChauffeurListComponent implements OnInit {
  private readonly chauffeurService = inject(ChauffeurService);
  private readonly notifications = inject(NotificationService);
  private readonly confirmDialog = inject(ConfirmDialogService);
  protected readonly authService = inject(AuthService);
  protected readonly Permission = Permission;

  protected readonly rows = signal<Chauffeur[]>([]);
  protected readonly meta = signal<PaginationMeta | null>(null);
  protected readonly loading = signal(false);
  protected readonly search = signal('');

  private filter: ChauffeurFilter = { page: 1, per_page: 20 };

  ngOnInit(): void {
    this.load();
  }

  protected onSearch(value: string): void {
    this.search.set(value);
    this.filter = { ...this.filter, search: value, page: 1 };
    this.load();
  }

  protected onPageChange(page: number): void {
    this.filter = { ...this.filter, page };
    this.load();
  }

  protected deleteChauffeur(chauffeur: Chauffeur): void {
    this.confirmDialog
      .confirm({
        title: 'Supprimer le chauffeur',
        message: `Supprimer le chauffeur "${chauffeur.nom}" ?`,
        danger: true,
      })
      .subscribe((confirmed) => {
        if (!confirmed) return;
        this.chauffeurService.delete(chauffeur.id).subscribe({
          next: () => {
            this.notifications.success(`${chauffeur.nom} supprimé.`);
            this.load();
          },
          error: () => this.notifications.error("Impossible de supprimer ce chauffeur."),
        });
      });
  }

  private load(): void {
    this.loading.set(true);
    this.chauffeurService.list(this.filter).subscribe({
      next: (response) => {
        this.rows.set(response.data);
        this.meta.set(response.meta);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }
}

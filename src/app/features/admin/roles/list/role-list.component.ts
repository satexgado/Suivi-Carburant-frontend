import { LoadErrorComponent } from '../../../../shared/ui/load-error/load-error.component';
import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { EmptyStateComponent, PreviewDrawerComponent } from '../../../../shared';
import { RoleService } from '../data/role.service';
import { PermissionCatalogService } from '../data/permission-catalog.service';
import { AdminUserService } from '../../users/data/admin-user.service';
import { Role } from '../../../../core/models/admin/role.model';
import { PermissionCatalogItem } from '../../../../core/models/admin/permission-catalog-item.model';
import { AdminUser } from '../../../../core/models/admin/admin-user.model';
import { NotificationService } from '../../../../core/services/notification.service';
import { ConfirmDialogService } from '../../../../shared/ui/confirm-dialog/confirm-dialog.service';
import { UndoToastService } from '../../../../shared/ui/undo-toast/undo-toast.service';
import { DeferredDeleteService } from '../../../../core/services/deferred-delete.service';
import { groupPermissionsByCatalog, PermissionGroup } from '../../../../core/utils/permission-group.util';
import { DsCardComponent } from '../../../../design-system/ui/ds-card/ds-card.component';
import { DsBadgeComponent } from '../../../../design-system/ui/ds-badge/ds-badge.component';
import { DsAvatarComponent } from '../../../../design-system/ui/ds-avatar/ds-avatar.component';
import { ScrollMemoryService } from '../../../../core/services/scroll-memory.service';
import { matchesSearch } from '../../../../core/utils/normalize-for-search.util';

@Component({
  selector: 'app-role-list',
  imports: [LoadErrorComponent, RouterLink, EmptyStateComponent, PreviewDrawerComponent, DsCardComponent, DsBadgeComponent, DsAvatarComponent],
  templateUrl: './role-list.component.html',
  styleUrl: './role-list.component.scss',
})
export class RoleListComponent implements OnInit, OnDestroy {
  private readonly roleService = inject(RoleService);
  private readonly permissionCatalogService = inject(PermissionCatalogService);
  private readonly userService = inject(AdminUserService);
  private readonly notifications = inject(NotificationService);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly undoToast = inject(UndoToastService);
  private readonly deferredDelete = inject(DeferredDeleteService);
  private readonly scrollMemory = inject(ScrollMemoryService);
  private static readonly SCROLL_KEY = 'role-list';

  protected readonly rows = signal<Role[]>([]);
  protected readonly loading = signal(false);
  protected readonly loadFailed = signal(false);
  protected readonly search = signal('');

  /** Client-side filter — RoleService.list() is unpaginated (small catalog by design), no need for a backend round-trip. */
  protected readonly filteredRows = computed(() => {
    const term = this.search().trim();
    if (!term) {
      return this.rows();
    }
    return this.rows().filter((role) => matchesSearch(role.label, term) || matchesSearch(role.name, term));
  });

  /** Fixed-length placeholder array for skeleton rows while loading(). */
  protected readonly skeletonRows = Array.from({ length: 5 }, (_, i) => i);

  private permissionCatalog: PermissionCatalogItem[] = [];

  protected readonly previewOpen = signal(false);
  protected readonly previewLoading = signal(false);
  protected readonly previewRole = signal<Role | null>(null);
  protected readonly previewPermissionGroups = signal<PermissionGroup[]>([]);
  protected readonly previewUsers = signal<AdminUser[]>([]);

  ngOnInit(): void {
    this.load(true);
    this.permissionCatalogService.list().subscribe((response) => {
      this.permissionCatalog = response.data;
    });
  }

  /** Bloc I — remembers scroll position for up to 10 minutes so returning from a detail screen doesn't reset to the top. */
  ngOnDestroy(): void {
    this.scrollMemory.save(RoleListComponent.SCROLL_KEY, window.scrollY);
  }

  protected onSearch(value: string): void {
    this.search.set(value);
  }

  protected openRolePreview(role: Role): void {
    this.previewOpen.set(true);
    this.previewLoading.set(true);
    this.previewRole.set(role);
    this.previewPermissionGroups.set([]);
    this.previewUsers.set([]);

    forkJoin({
      detail: this.roleService.get(role.id),
      users: this.userService.list({ role: role.name, per_page: 100 }),
    }).subscribe({
      next: ({ detail, users }) => {
        this.previewPermissionGroups.set(groupPermissionsByCatalog(detail.permissionIds, this.permissionCatalog));
        this.previewUsers.set(users.data);
        this.previewLoading.set(false);
      },
      error: () => {
        this.previewLoading.set(false);
        this.notifications.error("Impossible de charger l'aperçu du rôle.");
        this.previewOpen.set(false);
      },
    });
  }

  protected closePreview(): void {
    this.previewOpen.set(false);
  }

  protected deleteRole(role: Role): void {
    this.confirmDialog
      .confirm({ title: 'Supprimer le rôle', message: `Supprimer le rôle "${role.label}" ?`, danger: true })
      .subscribe((confirmed) => {
        if (!confirmed) return;
        const svc = this.roleService;
        this.deferredDelete.scheduleListDeletion({
          rows: this.rows,
          match: (r) => r.id === role.id,
          key: `roles:${role.id}`,
          message: `${role.label} supprimé.`,
          delete$: () => svc.delete(role.id),
          onDeleted: () => this.load(),
        });
      });
  }

  protected load(restoreScroll = false): void {
    this.loading.set(true);
    this.loadFailed.set(false);
    this.roleService.list().subscribe({
      next: (roles) => {
        this.rows.set(roles.filter((r) => !this.undoToast.isPending(`roles:${r.id}`)));
        this.loading.set(false);
        if (restoreScroll) {
          const savedScrollTop = this.scrollMemory.restore(RoleListComponent.SCROLL_KEY);
          if (savedScrollTop !== null) {
            setTimeout(() => window.scrollTo({ top: savedScrollTop }));
          }
        }
      },
      error: () => {
        this.loadFailed.set(true);
        this.loading.set(false);
      },
    });
  }
}

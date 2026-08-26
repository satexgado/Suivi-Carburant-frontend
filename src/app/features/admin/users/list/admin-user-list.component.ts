import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, debounceTime, distinctUntilChanged } from 'rxjs';
import { RouterLink } from '@angular/router';
import { EmptyStateComponent, PreviewDrawerComponent } from '../../../../shared';
import { AdminUserService } from '../data/admin-user.service';
import { RoleService } from '../../roles/data/role.service';
import { PermissionCatalogService } from '../../roles/data/permission-catalog.service';
import { AdminUser } from '../../../../core/models/admin/admin-user.model';
import { AdminUserFilter } from '../../../../core/models/admin/admin-user-filter.model';
import { Role } from '../../../../core/models/admin/role.model';
import { PermissionCatalogItem } from '../../../../core/models/admin/permission-catalog-item.model';
import { PaginationMeta } from '../../../../core/models/common/pagination.model';
import { NotificationService } from '../../../../core/services/notification.service';
import { ConfirmDialogService } from '../../../../shared/ui/confirm-dialog/confirm-dialog.service';
import { groupPermissionsByCatalog, PermissionGroup } from '../../../../core/utils/permission-group.util';
import { DsCardComponent } from '../../../../design-system/ui/ds-card/ds-card.component';
import { DsBadgeComponent } from '../../../../design-system/ui/ds-badge/ds-badge.component';
import { DsAvatarComponent } from '../../../../design-system/ui/ds-avatar/ds-avatar.component';
import { DsPaginationComponent } from '../../../../design-system/ui/ds-pagination/ds-pagination.component';
import { ScrollMemoryService } from '../../../../core/services/scroll-memory.service';

@Component({
  selector: 'app-admin-user-list',
  imports: [
    RouterLink,
    EmptyStateComponent,
    PreviewDrawerComponent,
    DsCardComponent,
    DsBadgeComponent,
    DsAvatarComponent,
    DsPaginationComponent,
  ],
  templateUrl: './admin-user-list.component.html',
  styleUrl: './admin-user-list.component.scss',
})
export class AdminUserListComponent implements OnInit, OnDestroy {
  private readonly userService = inject(AdminUserService);
  private readonly roleService = inject(RoleService);
  private readonly permissionCatalogService = inject(PermissionCatalogService);
  private readonly notifications = inject(NotificationService);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly scrollMemory = inject(ScrollMemoryService);
  private static readonly SCROLL_KEY = 'admin-user-list';

  protected readonly rows = signal<AdminUser[]>([]);
  protected readonly meta = signal<PaginationMeta | null>(null);
  protected readonly loading = signal(false);
  protected readonly search = signal('');
  protected readonly roleFilter = signal('');
  protected readonly statusFilter = signal<'' | 'true' | 'false'>('');
  protected readonly roles = signal<Role[]>([]);
  protected readonly sortField = signal<string | null>(null);
  protected readonly sortDirection = signal<'asc' | 'desc'>('asc');

  /** Fixed-length placeholder array for skeleton rows while loading(). */
  protected readonly skeletonRows = Array.from({ length: 5 }, (_, i) => i);

  private filter: AdminUserFilter = { page: 1, per_page: 10 };
  private permissionCatalog: PermissionCatalogItem[] = [];

  /** Debounces rapid typing into a single request per pause, instead of one per keystroke. */
  private readonly searchChanges = new Subject<string>();
  private readonly searchSubscription = this.searchChanges
    .pipe(debounceTime(250), distinctUntilChanged(), takeUntilDestroyed())
    .subscribe((value) => {
      this.filter = { ...this.filter, search: value, page: 1 };
      this.load();
    });

  protected readonly previewOpen = signal(false);
  protected readonly previewLoading = signal(false);
  protected readonly previewUser = signal<AdminUser | null>(null);
  protected readonly previewRole = signal<Role | null>(null);
  protected readonly previewPermissionGroups = signal<PermissionGroup[]>([]);

  ngOnInit(): void {
    this.load(true);
    this.roleService.list().subscribe((roles) => this.roles.set(roles));
    this.permissionCatalogService.list().subscribe((response) => {
      this.permissionCatalog = response.data;
    });
  }

  /** Bloc I — remembers scroll position for up to 10 minutes so returning from a detail screen doesn't reset to the top. */
  ngOnDestroy(): void {
    this.scrollMemory.save(AdminUserListComponent.SCROLL_KEY, window.scrollY);
  }

  protected onSearch(value: string): void {
    this.search.set(value);
    this.searchChanges.next(value);
  }

  protected onRoleFilterChange(value: string): void {
    this.roleFilter.set(value);
    this.filter = { ...this.filter, role: value || undefined, page: 1 };
    this.load();
  }

  protected onStatusFilterChange(value: string): void {
    this.statusFilter.set(value as '' | 'true' | 'false');
    this.filter = { ...this.filter, is_active: value === '' ? undefined : value === 'true', page: 1 };
    this.load();
  }

  protected onPageChange(page: number): void {
    this.filter = { ...this.filter, page };
    this.load();
  }

  protected onSortFieldChange(field: string): void {
    this.sortField.set(field || null);
    this.sortDirection.set('asc');
    this.filter = { ...this.filter, sort: field || undefined, direction: field ? 'asc' : undefined, page: 1 };
    this.load();
  }

  protected toggleSortDirection(): void {
    const next = this.sortDirection() === 'asc' ? 'desc' : 'asc';
    this.sortDirection.set(next);
    this.filter = { ...this.filter, direction: next };
    this.load();
  }

  protected openUserPreview(user: AdminUser): void {
    this.previewOpen.set(true);
    this.previewLoading.set(true);
    this.previewUser.set(user);
    this.previewRole.set(null);
    this.previewPermissionGroups.set([]);

    const role = this.roles().find((r) => r.name === user.role);
    if (!role) {
      this.previewLoading.set(false);
      return;
    }

    this.roleService.get(role.id).subscribe({
      next: (detail) => {
        this.previewRole.set(detail);
        this.previewPermissionGroups.set(groupPermissionsByCatalog(detail.permissionIds, this.permissionCatalog));
        this.previewLoading.set(false);
      },
      error: () => {
        this.previewLoading.set(false);
        this.notifications.error("Impossible de charger l'aperçu du rôle.");
      },
    });
  }

  protected closePreview(): void {
    this.previewOpen.set(false);
  }

  protected toggleStatus(user: AdminUser): void {
    const nextActive = !user.isActive;
    const verb = nextActive ? 'réactiver' : 'désactiver';
    this.confirmDialog
      .confirm({ title: `Confirmer`, message: `Voulez-vous ${verb} le compte de "${user.name}" ?` })
      .subscribe((confirmed) => {
        if (!confirmed) return;
        this.userService.updateStatus(user.id, nextActive).subscribe(() => {
          this.notifications.success(nextActive ? 'Compte réactivé.' : 'Compte désactivé.');
          this.load();
        });
      });
  }

  private load(restoreScroll = false): void {
    this.loading.set(true);
    this.userService.list(this.filter).subscribe({
      next: (response) => {
        this.rows.set(response.data);
        this.meta.set(response.meta);
        this.loading.set(false);
        if (restoreScroll) {
          const savedScrollTop = this.scrollMemory.restore(AdminUserListComponent.SCROLL_KEY);
          if (savedScrollTop !== null) {
            setTimeout(() => window.scrollTo({ top: savedScrollTop }));
          }
        }
      },
      error: () => this.loading.set(false),
    });
  }
}

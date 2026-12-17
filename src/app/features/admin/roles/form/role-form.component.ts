import { UnsavedChangesService } from '../../../../core/unsaved/unsaved-changes.service';
import { UnsavedGuardDirective } from '../../../../core/unsaved/unsaved-guard.directive';
import { Component, OnInit, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { RoleService } from '../data/role.service';
import { PermissionCatalogService } from '../data/permission-catalog.service';
import { NotificationService } from '../../../../core/services/notification.service';
import { RolePayload } from '../../../../core/models/admin/role.model';
import { groupPermissionsByCatalog, PermissionGroup } from '../../../../core/utils/permission-group.util';
import { DsCardComponent } from '../../../../design-system/ui/ds-card/ds-card.component';
import { HelpTooltipComponent } from '../../../../shared';
import { SCREEN_OPENING_PERMISSIONS } from '../../../../core/guards/permission.guard';

@Component({
  selector: 'app-role-form',
  imports: [UnsavedGuardDirective, ReactiveFormsModule, RouterLink, DsCardComponent, HelpTooltipComponent],
  templateUrl: './role-form.component.html',
  styleUrl: './role-form.component.scss',
})
export class RoleFormComponent implements OnInit {
  private readonly unsaved = inject(UnsavedChangesService);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly roleService = inject(RoleService);
  private readonly permissionCatalogService = inject(PermissionCatalogService);
  private readonly notifications = inject(NotificationService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  protected readonly saving = signal(false);
  protected readonly editingId = signal<number | null>(null);
  protected readonly isSystem = signal(false);
  protected readonly permissionGroups = signal<PermissionGroup[]>([]);
  protected readonly selectedPermissionIds = signal<Set<number>>(new Set());
  private readonly permissionNamesById = signal<Map<number, string>>(new Map());

  protected readonly form = this.fb.group({
    name: ['', [Validators.required, Validators.maxLength(100), Validators.pattern(/^[a-z0-9-]+$/)]],
    label: ['', [Validators.required, Validators.maxLength(150)]],
    description: [''],
    isFullAccess: [false],
  });

  ngOnInit(): void {
    this.permissionCatalogService.list().subscribe((response) => {
      // Group the full catalog (not just a role's selected subset) — passing
      // every item's own id as the filter is a no-op filter, so this reuses
      // the same shared grouping logic as the role/user preview drawers.
      this.permissionGroups.set(groupPermissionsByCatalog(response.data.map((item) => item.id), response.data));
      this.permissionNamesById.set(new Map(response.data.map((item) => [item.id, item.name])));
    });

    this.route.paramMap.subscribe((params) => {
      const idParam = params.get('id');

      if (!idParam) {
        this.editingId.set(null);
        this.isSystem.set(false);
        this.form.reset({ name: '', label: '', description: '', isFullAccess: false });
        this.selectedPermissionIds.set(new Set());
        return;
      }

      const id = Number(idParam);
      this.editingId.set(id);
      this.roleService.get(id).subscribe((role) => {
        this.isSystem.set(role.isSystem);
        this.form.patchValue({
          name: role.name,
          label: role.label,
          description: role.description ?? '',
          isFullAccess: role.isFullAccess,
        });
        this.selectedPermissionIds.set(new Set(role.permissionIds));
        if (role.isSystem) {
          this.form.disable();
        }
      });
    });
  }

  /**
   * True when the role is not full-access and none of its permissions opens a screen: its users
   * are signed out right after logging in (guard has no landing page for them). Shown as a
   * warning above the save button (audit B-07). Waits for the catalog so it never flashes on load.
   */
  protected opensNoScreen(): boolean {
    const names = this.permissionNamesById();
    if (names.size === 0 || this.form.controls.isFullAccess.value) return false;
    return ![...this.selectedPermissionIds()].some((id) => SCREEN_OPENING_PERMISSIONS.includes(names.get(id) ?? ''));
  }

  protected isChecked(permissionId: number): boolean {
    return this.selectedPermissionIds().has(permissionId);
  }

  protected togglePermission(permissionId: number): void {
    const next = new Set(this.selectedPermissionIds());
    if (next.has(permissionId)) {
      next.delete(permissionId);
    } else {
      next.add(permissionId);
    }
    this.selectedPermissionIds.set(next);
  }

  protected invalidFieldsCount(): number {
    return Object.values(this.form.controls).filter((control) => control.invalid).length;
  }

  protected submit(): void {
    if (this.isSystem()) {
      return;
    }
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const raw = this.form.getRawValue();
    const payload: RolePayload = {
      name: raw.name,
      label: raw.label,
      description: raw.description || null,
      isFullAccess: raw.isFullAccess,
      permissionIds: Array.from(this.selectedPermissionIds()),
    };

    this.saving.set(true);
    const id = this.editingId();
    const request = id ? this.roleService.updateOne(id, payload) : this.roleService.createOne(payload);

    request.subscribe({
      next: () => {
        this.unsaved.markSaved();
        this.notifications.success(id ? 'Rôle modifié.' : 'Rôle créé.');
        this.router.navigate(['/admin/roles']);
      },
      error: () => this.saving.set(false),
    });
  }
}

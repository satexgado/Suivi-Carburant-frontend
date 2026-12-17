import { UnsavedChangesService } from '../../../../core/unsaved/unsaved-changes.service';
import { UnsavedGuardDirective } from '../../../../core/unsaved/unsaved-guard.directive';
import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AdminUserService } from '../data/admin-user.service';
import { RoleService } from '../../roles/data/role.service';
import { NotificationService } from '../../../../core/services/notification.service';
import { AdminUserPayload } from '../../../../core/models/admin/admin-user.model';
import { Role } from '../../../../core/models/admin/role.model';
import { DsCardComponent } from '../../../../design-system/ui/ds-card/ds-card.component';
import { DraftRecoveryBannerComponent } from '../../../../shared';
import { FormDraftHandle, FormDraftService } from '../../../../core/services/form-draft.service';

@Component({
  selector: 'app-admin-user-form',
  imports: [UnsavedGuardDirective, ReactiveFormsModule, RouterLink, DsCardComponent, DraftRecoveryBannerComponent],
  templateUrl: './admin-user-form.component.html',
  styleUrl: './admin-user-form.component.scss',
})
export class AdminUserFormComponent implements OnInit {
  private readonly unsaved = inject(UnsavedChangesService);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly userService = inject(AdminUserService);
  private readonly roleService = inject(RoleService);
  private readonly notifications = inject(NotificationService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly formDraftService = inject(FormDraftService);
  private readonly destroyRef = inject(DestroyRef);
  protected draft!: FormDraftHandle;

  protected readonly saving = signal(false);
  protected readonly editingId = signal<number | null>(null);
  protected readonly roles = signal<Role[]>([]);
  /** Concurrent-edit detection — captured on load, sent as If-Unmodified-Since on submit. */
  protected readonly loadedUpdatedAt = signal<string | undefined>(undefined);

  protected readonly form = this.fb.group({
    name: ['', [Validators.required, Validators.maxLength(255)]],
    username: ['', [Validators.required, Validators.pattern(/^[a-z0-9._-]+$/i), Validators.maxLength(50)]],
    email: ['', [Validators.email, Validators.maxLength(191)]],
    telephone: ['', [Validators.maxLength(30)]],
    password: [''],
    role: ['', Validators.required],
  });

  ngOnInit(): void {
    this.roleService.list().subscribe((roles) => this.roles.set(roles));

    this.route.paramMap.subscribe((params) => {
      const idParam = params.get('id');

      if (!idParam) {
        this.editingId.set(null);
        const presetRole = this.route.snapshot.queryParamMap.get('role') ?? '';
        this.form.reset({
          name: '',
          username: '',
          email: '',
          telephone: '',
          password: '',
          role: presetRole,
        });
        this.form.controls.password.addValidators([Validators.required, Validators.minLength(8)]);
        this.form.controls.password.updateValueAndValidity();
        this.draft = this.formDraftService.attach('admin-user-form', this.form, this.destroyRef, { excludeKeys: ['password'] });
        return;
      }

      const id = Number(idParam);
      this.editingId.set(id);
      this.draft = this.formDraftService.attach(`admin-user-form:edit:${id}`, this.form, this.destroyRef, {
        excludeKeys: ['password'],
      });
      // Password isn't required (or returned) when editing — leaving it blank keeps the current one.
      this.form.controls.password.clearValidators();
      this.form.controls.password.addValidators(Validators.minLength(8));
      this.form.controls.password.updateValueAndValidity();
      this.userService.get(id).subscribe((user) => {
        this.form.patchValue({
          name: user.name,
          username: user.username,
          email: user.email ?? '',
          telephone: user.telephone ?? '',
          role: user.role,
        });
        this.loadedUpdatedAt.set(user.updatedAt);
      });
    });
  }

  protected restoreDraft(): void {
    this.draft.restore();
  }

  protected invalidFieldsCount(): number {
    return Object.values(this.form.controls).filter((control) => control.invalid).length;
  }

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const raw = this.form.getRawValue();
    const payload: AdminUserPayload = {
      name: raw.name,
      username: raw.username,
      email: raw.email || undefined,
      telephone: raw.telephone || undefined,
      role: raw.role,
    };
    if (raw.password) {
      payload.password = raw.password;
    }

    this.saving.set(true);
    const id = this.editingId();
    const request = id ? this.userService.updateOne(id, payload, this.loadedUpdatedAt()) : this.userService.createOne(payload);

    request.subscribe({
      next: () => {
        this.unsaved.markSaved();
        this.notifications.success(id ? 'Utilisateur modifié.' : 'Utilisateur créé.');
        this.draft.clear();
        this.router.navigate(['/admin/users']);
      },
      error: () => this.saving.set(false),
    });
  }
}

import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { AdminUserService } from '../data/admin-user.service';
import { RoleService } from '../../roles/data/role.service';
import { ClientService } from '../../../clients/data/client.service';
import { NotificationService } from '../../../../core/services/notification.service';
import { AdminUserPayload } from '../../../../core/models/admin/admin-user.model';
import { Role } from '../../../../core/models/admin/role.model';
import { clientDisplayName } from '../../../../core/utils/client-display-name.util';
import { suggestUsername } from '../../../../core/utils/suggest-username.util';
import { DsCardComponent } from '../../../../design-system/ui/ds-card/ds-card.component';
import {
  DsSearchableSelectComponent,
  SearchableSelectOption,
  SearchableSelectSuggestions,
} from '../../../../design-system/ui/ds-searchable-select/ds-searchable-select.component';
import { DraftRecoveryBannerComponent } from '../../../../shared';
import { FormDraftHandle, FormDraftService } from '../../../../core/services/form-draft.service';

@Component({
  selector: 'app-admin-user-form',
  imports: [ReactiveFormsModule, RouterLink, DsCardComponent, DsSearchableSelectComponent, DraftRecoveryBannerComponent],
  templateUrl: './admin-user-form.component.html',
  styleUrl: './admin-user-form.component.scss',
})
export class AdminUserFormComponent implements OnInit {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly userService = inject(AdminUserService);
  private readonly roleService = inject(RoleService);
  private readonly clientService = inject(ClientService);
  private readonly notifications = inject(NotificationService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly formDraftService = inject(FormDraftService);
  private readonly destroyRef = inject(DestroyRef);
  protected draft!: FormDraftHandle;

  protected readonly saving = signal(false);
  protected readonly editingId = signal<number | null>(null);
  protected readonly roles = signal<Role[]>([]);
  protected readonly isClientRole = signal(false);
  /** Concurrent-edit detection — captured on load, sent as If-Unmodified-Since on submit. */
  protected readonly loadedUpdatedAt = signal<string | undefined>(undefined);

  /** Edit mode / query-param preselect fallback label — see the dossier-form and vehicle-form equivalents for the same rationale. */
  protected readonly clientInitialOption = signal<SearchableSelectOption | null>(null);

  /** Client is a long/growing list — debounced server search instead of a full preload. */
  protected readonly clientSearch = (query: string): Observable<SearchableSelectOption[]> =>
    this.clientService
      .list({ search: query, per_page: 20 })
      .pipe(map((response) => response.data.map((c) => ({ id: c.id, label: clientDisplayName(c) }))));

  protected readonly clientSuggestions = (): Observable<SearchableSelectSuggestions> => this.clientService.suggestions();

  /** Lazy "Tous" page for the Client combobox — same alphabetical default order as the rest of the app's client list. */
  protected readonly clientLoadAll = (offset: number, limit: number): Observable<SearchableSelectOption[]> =>
    this.clientService
      .list({ page: Math.floor(offset / limit) + 1, per_page: limit })
      .pipe(map((response) => response.data.map((c) => ({ id: c.id, label: clientDisplayName(c) }))));

  protected readonly form = this.fb.group({
    name: ['', [Validators.required, Validators.maxLength(255)]],
    username: ['', [Validators.required, Validators.pattern(/^[a-z0-9._-]+$/i), Validators.maxLength(50)]],
    email: ['', [Validators.email, Validators.maxLength(191)]],
    telephone: ['', [Validators.maxLength(30)]],
    password: [''],
    role: ['', Validators.required],
    clientId: this.fb.control<number | null>(null),
  });

  ngOnInit(): void {
    this.roleService.list().subscribe((roles) => this.roles.set(roles));

    this.form.controls.role.valueChanges.subscribe((role) => {
      this.isClientRole.set(role === 'client');
    });

    this.route.paramMap.subscribe((params) => {
      const idParam = params.get('id');

      if (!idParam) {
        this.editingId.set(null);
        // Pre-fill role/clientId when arriving from a "create account for this
        // client" shortcut (client-list/client-detail) — query params only,
        // never used when editing an existing user.
        const query = this.route.snapshot.queryParamMap;
        const presetRole = query.get('role') ?? '';
        const presetClientId = query.get('clientId');
        this.form.reset({
          name: '',
          username: '',
          email: '',
          telephone: '',
          password: '',
          role: presetRole,
          clientId: presetClientId ? Number(presetClientId) : null,
        });
        this.form.controls.password.addValidators([Validators.required, Validators.minLength(8)]);
        this.form.controls.password.updateValueAndValidity();
        this.clientInitialOption.set(null);
        this.draft = this.formDraftService.attach('admin-user-form', this.form, this.destroyRef, { excludeKeys: ['password'] });
        if (presetClientId && presetRole === 'client') {
          this.prefillFromClient(Number(presetClientId));
        } else if (presetClientId) {
          this.loadClientInitialOption(Number(presetClientId));
        }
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
          clientId: user.clientId ?? null,
        });
        this.loadedUpdatedAt.set(user.updatedAt);
        this.clientInitialOption.set(null);
        if (user.clientId) {
          this.loadClientInitialOption(user.clientId);
        }
      });
    });
  }

  /** Fallback label for the searchable select's edit-mode/preselect display — see `clientInitialOption` doc above. */
  private loadClientInitialOption(clientId: number): void {
    this.clientService.get(clientId).subscribe((client) => {
      this.clientInitialOption.set({ id: client.id, label: clientDisplayName(client) });
    });
  }

  /** Draft restore can't be a plain `form.patchValue()` (the default `FormDraftHandle.restore()`
   * behavior) — clientId is a raw id, and the Client searchable select needs it resolved via
   * loadClientInitialOption() or it'd render the fallback "id as label" (a bare number) instead
   * of the client's actual name. Same fix as vehicle-form's restoreDraft(). */
  protected restoreDraft(): void {
    this.draft.restore((value) => {
      const draftValue = value as { clientId?: number | null } & Record<string, unknown>;
      this.form.patchValue(draftValue);
      if (draftValue.clientId) {
        this.loadClientInitialOption(draftValue.clientId);
      }
    });
  }

  /**
   * Reached from client-detail's "Créer un compte portail" link
   * (/admin/users/new?role=client&clientId=X) — pre-fills the account's
   * contact fields from the client so the two never drift apart, and
   * suggests an editable username (final uniqueness checked server-side).
   */
  private prefillFromClient(clientId: number): void {
    this.clientService.get(clientId).subscribe((client) => {
      this.form.patchValue({
        name: clientDisplayName(client),
        email: client.email ?? '',
        telephone: client.telephone ?? '',
        username: suggestUsername(client),
      });
      this.clientInitialOption.set({ id: client.id, label: clientDisplayName(client) });
    });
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
      clientId: this.isClientRole() ? raw.clientId : null,
    };
    if (raw.password) {
      payload.password = raw.password;
    }

    this.saving.set(true);
    const id = this.editingId();
    const request = id ? this.userService.updateOne(id, payload, this.loadedUpdatedAt()) : this.userService.createOne(payload);

    request.subscribe({
      next: () => {
        this.notifications.success(id ? 'Utilisateur modifié.' : 'Utilisateur créé.');
        this.draft.clear();
        this.router.navigate(['/admin/users']);
      },
      error: () => this.saving.set(false),
    });
  }
}

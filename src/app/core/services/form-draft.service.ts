import { DestroyRef, Injectable, Signal, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormGroup } from '@angular/forms';
import { debounceTime } from 'rxjs';
import { AuthService } from './auth.service';
import { StorageService } from './storage.service';

interface DraftRecord {
  value: unknown;
  savedAt: string;
}

export interface FormDraftHandle {
  /** True once a stored draft was found for this form on attach — cleared after restore()/discard(). */
  readonly draftAvailable: Signal<boolean>;
  readonly draftSavedAt: Signal<Date | null>;
  /** Applies the stored draft. Pass `apply` for forms whose shape a plain patchValue can't
   * reconstruct (e.g. FormArrays that need rebuilding) — otherwise defaults to form.patchValue(). */
  restore(apply?: (value: unknown) => void): void;
  /** Discards the stored draft without applying it — the user chose to start fresh. */
  discard(): void;
  /** Clears the draft after a successful submit — a saved record must never look like an unsaved one. */
  clear(): void;
}

/**
 * Autosave + draft recovery — 2s after the user stops typing (debounceTime), the form's raw
 * value is written to localStorage (via StorageService) under a key namespaced by user id, so
 * drafts never leak between two accounts on a shared machine (same precaution as
 * workspace_preferences — see the smart-defaults audit). Call attach() once from ngOnInit;
 * the returned handle drives an <app-draft-recovery-banner> in the template.
 */
@Injectable({ providedIn: 'root' })
export class FormDraftService {
  private readonly storage = inject(StorageService);
  private readonly authService = inject(AuthService);

  /**
   * @param formKey Stable per-screen key (e.g. 'vehicle-form', or 'vehicle-form:edit:42' in edit mode
   * — so a draft never gets offered/applied against the wrong record).
   * @param options.excludeKeys Top-level control names never written to the stored snapshot — a
   * password field must never sit in localStorage, even short-lived (see admin-user-form).
   */
  attach(formKey: string, form: FormGroup, destroyRef: DestroyRef, options?: { excludeKeys?: string[] }): FormDraftHandle {
    const key = this.storageKey(formKey);
    const existing = this.readDraft(key);
    const excludeKeys = options?.excludeKeys ?? [];

    const draftAvailable = signal(existing !== null);
    const draftSavedAt = signal<Date | null>(existing ? new Date(existing.savedAt) : null);

    form.valueChanges.pipe(debounceTime(2000), takeUntilDestroyed(destroyRef)).subscribe((value) => {
      // While a stored draft is on offer and nobody has typed yet, the changes are the screen's own
      // (autofill from the last entry, defaults…): writing them would replace the very draft the
      // banner is about to restore. Once the user types, they carry on fresh — the offer is withdrawn.
      // The same holds with no draft on offer: a form nobody typed in (autofill, the reset after sending) is not work to recover.
      if (!form.dirty) return;
      draftAvailable.set(false);
      const sanitized = excludeKeys.length ? { ...(value as object) } : value;
      excludeKeys.forEach((k) => delete (sanitized as Record<string, unknown>)[k]);
      const record: DraftRecord = { value: sanitized, savedAt: new Date().toISOString() };
      this.storage.setItem(key, JSON.stringify(record));
    });

    return {
      draftAvailable,
      draftSavedAt,
      restore: (apply) => {
        const record = this.readDraft(key);
        if (record) {
          if (apply) {
            apply(record.value);
          } else {
            form.patchValue(record.value as object);
          }
        }
        draftAvailable.set(false);
      },
      discard: () => {
        this.storage.removeItem(key);
        draftAvailable.set(false);
      },
      clear: () => {
        this.storage.removeItem(key);
        draftAvailable.set(false);
      },
    };
  }

  /** What a form left on this device, without attaching to it (the Accueil offers « Terminer la saisie commencée »). */
  peek(formKey: string): { value: unknown; savedAt: Date } | null {
    const record = this.readDraft(this.storageKey(formKey));
    if (!record) return null;
    const savedAt = new Date(record.savedAt);

    return Number.isNaN(savedAt.getTime()) ? null : { value: record.value, savedAt };
  }

  private storageKey(formKey: string): string {
    const userId = this.authService.currentUser?.id ?? 'anon';
    return `draft:${userId}:${formKey}`;
  }

  private readDraft(key: string): DraftRecord | null {
    const raw = this.storage.getItem(key);
    if (!raw) {
      return null;
    }
    try {
      return JSON.parse(raw) as DraftRecord;
    } catch {
      return null;
    }
  }
}

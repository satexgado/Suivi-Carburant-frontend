import { DestroyRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, FormGroup } from '@angular/forms';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from './auth.service';
import { FormDraftService } from './form-draft.service';
import { StorageService } from './storage.service';

describe('FormDraftService', () => {
  const store = new Map<string, string>();
  const KEY = 'draft:7:saisie';

  const destroyRef = { onDestroy: () => () => undefined } as unknown as DestroyRef;
  const makeForm = () => new FormGroup({ matricule: new FormControl(''), montant: new FormControl<number | null>(null) });

  beforeEach(() => {
    vi.useFakeTimers();
    store.clear();
    TestBed.configureTestingModule({
      providers: [
        {
          provide: StorageService,
          useValue: {
            getItem: (k: string) => store.get(k) ?? null,
            setItem: (k: string, v: string) => void store.set(k, v),
            removeItem: (k: string) => void store.delete(k),
          },
        },
        { provide: AuthService, useValue: { currentUser: { id: 7 } } },
      ],
    });
  });

  afterEach(() => vi.useRealTimers());

  it('does not overwrite an offered draft with the screen\'s own autofill', () => {
    const saved = JSON.stringify({ value: { matricule: 'DK 118 AB', montant: 25000 }, savedAt: new Date().toISOString() });
    store.set(KEY, saved);
    const form = makeForm();
    const handle = TestBed.inject(FormDraftService).attach('saisie', form, destroyRef);
    expect(handle.draftAvailable()).toBe(true);

    form.patchValue({ montant: null, matricule: '' }); // autofill / defaults: not typed by the user (pristine)
    vi.advanceTimersByTime(2500);
    expect(store.get(KEY)).toBe(saved);

    handle.restore();
    expect(form.value).toEqual({ matricule: 'DK 118 AB', montant: 25000 });
  });

  it('keeps saving once the user types, and withdraws the offer', () => {
    store.set(KEY, JSON.stringify({ value: { matricule: 'OLD', montant: 1 }, savedAt: new Date().toISOString() }));
    const form = makeForm();
    const handle = TestBed.inject(FormDraftService).attach('saisie', form, destroyRef);

    form.controls.montant.setValue(300);
    form.controls.montant.markAsDirty();
    vi.advanceTimersByTime(2500);

    expect(handle.draftAvailable()).toBe(false);
    expect(JSON.parse(store.get(KEY) as string).value.montant).toBe(300);
  });

  it('saves normally when there was no draft to offer', () => {
    const form = makeForm();
    TestBed.inject(FormDraftService).attach('saisie', form, destroyRef);
    form.controls.matricule.setValue('TH 204 CD'); // set by the screen: nothing to keep
    vi.advanceTimersByTime(2500);
    expect(store.has(KEY)).toBe(false);

    form.controls.matricule.markAsDirty();
    form.controls.matricule.setValue('TH 204 CD');
    vi.advanceTimersByTime(2500);
    expect(JSON.parse(store.get(KEY) as string).value.matricule).toBe('TH 204 CD');
  });
});

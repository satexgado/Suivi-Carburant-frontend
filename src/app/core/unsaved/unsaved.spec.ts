import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom, of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { ConfirmDialogService } from '../../shared/ui/confirm-dialog/confirm-dialog.service';
import { UnsavedChangesService } from './unsaved-changes.service';
import { UnsavedGuardDirective } from './unsaved-guard.directive';

@Component({ imports: [UnsavedGuardDirective], template: '<div appUnsavedGuard><input type="text" /><input type="search" /></div>' })
class Host {}

function build(answer: boolean) {
  const confirm = vi.fn(() => of(answer));
  TestBed.configureTestingModule({ providers: [{ provide: ConfirmDialogService, useValue: { confirm } }] });
  const fixture = TestBed.createComponent(Host);
  fixture.detectChanges();
  const [text, search] = fixture.nativeElement.querySelectorAll('input') as NodeListOf<HTMLInputElement>;
  const type = (el: HTMLInputElement) => el.dispatchEvent(new Event('input', { bubbles: true }));
  return { fixture, confirm, text, search, type, unsaved: TestBed.inject(UnsavedChangesService) };
}

describe('unsaved entry', () => {
  it('lets one leave freely when nothing was entered, a search not counting', async () => {
    const { confirm, search, type, unsaved } = build(false);
    type(search);

    expect(await firstValueFrom(unsaved.mayLeave())).toBe(true);
    expect(confirm).not.toHaveBeenCalled();
  });

  it('asks once something was typed, and stops asking after a save', async () => {
    const { confirm, text, type, unsaved } = build(false);
    type(text);

    expect(await firstValueFrom(unsaved.mayLeave())).toBe(false);
    expect(confirm).toHaveBeenCalledOnce();
    unsaved.markSaved();
    expect(unsaved.isDirty()).toBe(false);
  });

  it('forgets a screen that is gone', () => {
    const { fixture, text, type, unsaved } = build(true);
    type(text);
    fixture.destroy();

    expect(unsaved.isDirty()).toBe(false);
  });
});

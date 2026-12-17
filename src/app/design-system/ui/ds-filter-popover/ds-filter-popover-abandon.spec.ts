import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { UnsavedEntry } from '../../../core/unsaved/unsaved-entry';
import { ConfirmDialogService } from '../../../shared/ui/confirm-dialog/confirm-dialog.service';
import { DsFilterPopoverComponent } from './ds-filter-popover.component';

@Component({ selector: 'app-fake-entry', template: '', providers: [{ provide: UnsavedEntry, useExisting: FakeEntry }] })
class FakeEntry extends UnsavedEntry {
  dirty = false;
  isDirty() {
    return this.dirty;
  }
  discard() {
    this.dirty = false;
  }
}

@Component({ imports: [DsFilterPopoverComponent, FakeEntry], template: '<ds-filter-popover><app-fake-entry /></ds-filter-popover><button id="beside" (click)="count = count + 1"></button>' })
class Host {
  count = 0;
}

function build(answer: boolean) {
  const confirm = vi.fn(() => of(answer));
  TestBed.configureTestingModule({ providers: [{ provide: ConfirmDialogService, useValue: { confirm } }] });
  const fixture = TestBed.createComponent(Host);
  document.body.appendChild(fixture.nativeElement);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  el.querySelector<HTMLButtonElement>('ds-filter-popover button')!.click();
  fixture.detectChanges();
  const entry = () => fixture.debugElement.query(By.directive(FakeEntry))?.componentInstance as FakeEntry | undefined;
  const clickBeside = () => {
    el.querySelector<HTMLButtonElement>('#beside')!.click();
    fixture.detectChanges();
  };
  return { fixture, confirm, entry, clickBeside };
}

describe('a form in a dropdown', () => {
  it('closes without a question when nothing was entered', () => {
    const { confirm, entry, clickBeside, fixture } = build(false);
    clickBeside();

    expect(entry()).toBeUndefined();
    expect(confirm).not.toHaveBeenCalled();
    expect(fixture.componentInstance.count).toBe(1);
  });

  it('asks first, stays open on refusal and swallows the click', () => {
    const { confirm, entry, clickBeside, fixture } = build(false);
    entry()!.dirty = true;
    clickBeside();

    expect(confirm).toHaveBeenCalledOnce();
    expect(entry()).toBeDefined();
    expect(fixture.componentInstance.count).toBe(0);
  });

  it('leaves alone a click that answers a question asked by someone else', () => {
    const { confirm, entry, fixture } = build(false);
    entry()!.dirty = true;
    const dialog = document.body.appendChild(document.createElement('app-confirm-dialog'));
    dialog.appendChild(document.createElement('button')).click();
    fixture.detectChanges();

    expect(confirm).not.toHaveBeenCalled();
    expect(entry()).toBeDefined();
    dialog.remove();
  });

  it('closes once the entry is given up', () => {
    const { entry, clickBeside } = build(true);
    entry()!.dirty = true;
    clickBeside();

    expect(entry()).toBeUndefined();
  });
});

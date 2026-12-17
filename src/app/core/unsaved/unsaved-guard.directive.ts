import { Directive, OnDestroy, inject, input } from '@angular/core';
import { ControlContainer } from '@angular/forms';
import { UnsavedChangesService, UnsavedSource } from './unsaved-changes.service';

/**
 * Put on a form (or the block that holds its fields): leaving the page then asks first if something was entered. A field
 * typed or picked counts, and so does a dirty Angular form (pickers that change the value without a native event).
 */
@Directive({
  selector: '[appUnsavedGuard]',
  host: { '(input)': 'note($event)', '(change)': 'note($event)' },
})
export class UnsavedGuardDirective implements UnsavedSource, OnDestroy {
  /** `false` switches the guard off (a screen whose entry is already kept as a draft). */
  readonly appUnsavedGuard = input<boolean | ''>('');

  private readonly form = inject(ControlContainer, { optional: true, self: true });
  private readonly unregister = inject(UnsavedChangesService).register(this);
  private touched = false;

  protected note(event: Event): void {
    if ((event.target as HTMLInputElement).type !== 'search') this.touched = true;
  }

  isDirty(): boolean {
    return this.appUnsavedGuard() !== false && (this.touched || !!this.form?.dirty);
  }

  markSaved(): void {
    this.touched = false;
    this.form?.control?.markAsPristine();
  }

  ngOnDestroy(): void {
    this.unregister();
  }
}

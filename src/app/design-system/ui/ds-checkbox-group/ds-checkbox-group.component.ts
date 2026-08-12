import { Component, input, signal } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';

export interface CheckboxGroupOption {
  value: string;
  label: string;
}

export interface CheckboxGroupSection {
  label: string;
  options: CheckboxGroupOption[];
}

let nextInstanceId = 0;

/**
 * Grouped multi-select checkboxes (e.g. file extensions by category) — same visual
 * language as the permission matrix on role-form (.checkbox-group* in _primitives.scss,
 * generalized from that screen's local .permission-group* rules). Implements
 * ControlValueAccessor so it binds to a FormControl<string[]> directly, unlike the
 * CSV-string workaround it's meant to replace on document-type-form.
 */
@Component({
  selector: 'ds-checkbox-group',
  standalone: true,
  templateUrl: './ds-checkbox-group.component.html',
  styleUrl: './ds-checkbox-group.component.scss',
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: DsCheckboxGroupComponent,
      multi: true,
    },
  ],
})
export class DsCheckboxGroupComponent implements ControlValueAccessor {
  protected readonly instanceId = `ds-checkbox-group-${nextInstanceId++}`;

  readonly groups = input.required<CheckboxGroupSection[]>();
  readonly ariaLabel = input<string>();

  protected readonly selected = signal<readonly string[]>([]);
  protected readonly cvaDisabled = signal(false);

  private onChangeFn: (value: string[]) => void = () => {};
  private onTouchedFn: () => void = () => {};

  protected isChecked(value: string): boolean {
    return this.selected().includes(value);
  }

  protected toggle(value: string): void {
    const current = this.selected();
    const next = current.includes(value) ? current.filter((v) => v !== value) : [...current, value];
    this.selected.set(next);
    this.onChangeFn([...next]);
    this.onTouchedFn();
  }

  writeValue(value: string[] | null): void {
    this.selected.set(value ?? []);
  }

  registerOnChange(fn: (value: string[]) => void): void {
    this.onChangeFn = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouchedFn = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.cvaDisabled.set(isDisabled);
  }
}

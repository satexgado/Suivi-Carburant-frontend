import { AbstractControl, ValidationErrors } from '@angular/forms';

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * A period filter holds [from, to] as Y-m-d days, either of which may stay empty (« depuis le… », « jusqu'au… ») — but not both:
 * a filter with no bound at all filters nothing, and the server would report it as not applied. The first day comes before the last.
 */
export function periodRangeValidator(control: AbstractControl<string | string[]>): ValidationErrors | null {
  const value = control.value;
  if (!Array.isArray(value)) {
    return { periodFormat: true };
  }
  const from = value[0] ?? '';
  const to = value[1] ?? '';

  if (!from && !to) {
    return { required: true };
  }
  if ((from && !ISO_DAY.test(from)) || (to && !ISO_DAY.test(to))) {
    return { periodFormat: true };
  }
  if (from && to && from > to) {
    return { periodOrder: true };
  }
  return null;
}

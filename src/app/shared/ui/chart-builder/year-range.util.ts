import { AbstractControl, ValidationErrors } from '@angular/forms';

/**
 * Parses "2000~2004, 2010, 1986~1981" into a sorted, deduplicated, fully
 * expanded list of years as strings (reversed ranges are normalized).
 * Returns null if any comma-separated token is malformed.
 */
export function parseYearRange(input: string): string[] | null {
  const tokens = input
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);
  if (!tokens.length) {
    return null;
  }

  const years = new Set<number>();
  for (const token of tokens) {
    const single = /^\d{4}$/.exec(token);
    const range = /^(\d{4})\s*~\s*(\d{4})$/.exec(token);
    if (single) {
      years.add(Number(single[0]));
    } else if (range) {
      const [a, b] = [Number(range[1]), Number(range[2])];
      const [start, end] = a <= b ? [a, b] : [b, a];
      for (let y = start; y <= end; y++) {
        years.add(y);
      }
    } else {
      return null;
    }
  }
  return [...years].sort((a, b) => a - b).map(String);
}

export function yearRangeValidator(control: AbstractControl<string | string[]>): ValidationErrors | null {
  const raw = control.value;
  if (typeof raw !== 'string') {
    // Wrong control shape for this validator (should be Validators.required for a
    // multiselect filter) — never throw, just report invalid either way.
    return { yearRangeFormat: true };
  }
  const value = raw.trim();
  if (!value) {
    return { required: true };
  }
  return parseYearRange(value) ? null : { yearRangeFormat: true };
}
